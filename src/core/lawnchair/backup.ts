/**
 * Lawnchair 15/16 `.lawnchairbackup` 备份包支持。
 *
 * 备份是一个 ZIP，至少包含：
 *   launcher.db                —— favorites 表（与 `launcher_<r>_<c>_<h>.db` 同一 schema）
 *   info.pb                    —— protobuf，BackupInfo（网格 + 主屏页数 + 时间）
 *   com.android.launcher3.prefs.xml —— SharedPreferences（网格尺寸等）
 * 其余成员（preferences、preferences.preferences_pb、screenshot.png 等）原样保留。
 *
 * 参考公开格式说明（gsteinLTU/lawnchair-legacy-migrate 的 README 与 convert.py，
 * 以及 bennyfactor/groundskeeper 的 proto/lawnchair.proto），本项目独立实现。
 */
import JSZip from "jszip";
import { openSqlite } from "../sql";
import type { LauncherLayout } from "../model/types";
import { parseDbFilename, parseLawnchairDb } from "./parser";

/** BackupInfo 的 GridState（info.pb field 7）解析结果 */
export interface BackupGridState {
  gridSize: string;
  hotseatCount: number;
  deviceType: number;
}

export interface LawnchairBackupInfo {
  lawnchairVersion?: number;
  backupVersion?: number;
  createdAtSeconds?: number;
  contents?: number;
  previewWidth?: number;
  previewHeight?: number;
  previewDarkText?: boolean;
  gridState?: BackupGridState;
}

export interface ParsedLawnchairBackup {
  /** 解析后的布局；`sourceFormat` 为 `lawnchair` */
  layout: LauncherLayout;
  /** 原始备份 ZIP 字节，导出 `.lawnchairbackup` 时作为模板 */
  archiveBytes: Uint8Array;
  /** 备份内 launcher.db 的成员名（通常为 `launcher.db`） */
  dbMemberName: string;
  /** 备份元数据（info.pb），存在时给出 */
  info?: LawnchairBackupInfo;
}

/* ---------- 最小 protobuf wire 读取器 ---------- */

interface ProtoField {
  field: number;
  wire: number;
  value: number | Uint8Array;
}

function readVarint(data: Uint8Array, pos: number): [number, number] {
  let shift = 0;
  let result = 0;
  while (shift < 70) {
    if (pos >= data.length) break;
    const byte = data[pos];
    pos += 1;
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [result, pos];
    shift += 7;
  }
  throw new Error("Invalid protobuf varint");
}

function readFields(data: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let pos = 0;
  while (pos < data.length) {
    const [key, afterKey] = readVarint(data, pos);
    const field = Math.floor(key / 8);
    const wire = key & 7;
    pos = afterKey;
    if (wire === 0) {
      const [value, next] = readVarint(data, pos);
      pos = next;
      fields.push({ field, wire, value });
    } else if (wire === 2) {
      const [len, afterLen] = readVarint(data, pos);
      pos = afterLen + len;
      if (pos > data.length) throw new Error("Truncated protobuf field");
      fields.push({ field, wire, value: data.subarray(afterLen, afterLen + len) });
    } else if (wire === 1) {
      fields.push({ field, wire, value: data.subarray(pos, pos + 8) });
      pos += 8;
    } else if (wire === 5) {
      fields.push({ field, wire, value: data.subarray(pos, pos + 4) });
      pos += 4;
    } else {
      throw new Error(`Unsupported protobuf wire type ${wire}`);
    }
  }
  return fields;
}

function asNumber(v: number | Uint8Array | undefined): number | undefined {
  return typeof v === "number" ? v : undefined;
}

/** 解析 info.pb（BackupInfo）。缺少或损坏时返回 undefined。 */
export function parseBackupInfo(bytes: Uint8Array): LawnchairBackupInfo | undefined {
  try {
    const fields = readFields(bytes);
    const info: LawnchairBackupInfo = {};
    for (const f of fields) {
      if (f.field === 1 && f.wire === 0) info.lawnchairVersion = asNumber(f.value);
      if (f.field === 2 && f.wire === 0) info.backupVersion = asNumber(f.value);
      if (f.field === 3 && f.wire === 2) {
        // Timestamp { seconds = 1; nanos = 2; }
        for (const ts of readFields(f.value as Uint8Array)) {
          if (ts.field === 1 && ts.wire === 0) info.createdAtSeconds = asNumber(ts.value);
        }
      }
      if (f.field === 4 && f.wire === 0) info.contents = asNumber(f.value);
      if (f.field === 5 && f.wire === 0) info.previewWidth = asNumber(f.value);
      if (f.field === 6 && f.wire === 0) info.previewHeight = asNumber(f.value);
      if (f.field === 7 && f.wire === 2) {
        // GridState { grid_size=1, hotseat_count=2, device_type=3 }
        const state: BackupGridState = { gridSize: "", hotseatCount: 0, deviceType: 0 };
        for (const g of readFields(f.value as Uint8Array)) {
          if (g.field === 1 && g.wire === 2) state.gridSize = new TextDecoder().decode(g.value as Uint8Array);
          if (g.field === 2 && g.wire === 0) state.hotseatCount = asNumber(g.value) ?? 0;
          if (g.field === 3 && g.wire === 0) state.deviceType = asNumber(g.value) ?? 0;
        }
        info.gridState = state;
      }
      if (f.field === 8 && f.wire === 0) info.previewDarkText = f.value !== 0;
    }
    return info;
  } catch {
    return undefined;
  }
}

/** 从 SharedPreferences XML 读取网格 `pref_workspaceColumns / pref_workspaceRows / pref_hotseatColumns`。 */
export function parseBackupPrefsGrid(xml: string | undefined): {
  cols?: number;
  rows?: number;
  hotseat?: number;
} | undefined {
  if (!xml) return undefined;
  const readInt = (name: string): number | undefined => {
    const m = xml.match(new RegExp(`name="${name}"[^>]*value="(\\d+)"`)) ||
      xml.match(new RegExp(`<int[^>]*name="${name}"[^>]*value="(\\d+)"`));
    return m ? Number(m[1]) : undefined;
  };
  const cols = readInt("pref_workspaceColumns");
  const rows = readInt("pref_workspaceRows");
  const hotseat = readInt("pref_hotseatColumns");
  if (cols === undefined && rows === undefined && hotseat === undefined) return undefined;
  return { cols, rows, hotseat };
}

/** 从 info.pb 的 gridSize（`"cols,rows"`）推断网格。 */
function parseInfoGridSize(gridSize: string | undefined): {
  cols?: number;
  rows?: number;
} | undefined {
  if (!gridSize) return undefined;
  const m = gridSize.trim().match(/^(\d+)\s*,\s*(\d+)$/);
  if (!m) return undefined;
  return { cols: Number(m[1]), rows: Number(m[2]) };
}

const LAWNCHAIR_BACKUP_DB_MEMBERS = ["launcher.db", "launcher_6_4_4.db"];

/**
 * 解析 `.lawnchairbackup`（Lawnchair 15/16 ZIP 备份）字节。
 *
 * 只读取 `launcher.db`（及其它命名的 launcher 数据库成员）并保留整个 ZIP 供导出时重打包。
 */
export async function parseLawnchairBackup(
  bytes: Uint8Array,
  filename = "backup.lawnchairbackup",
): Promise<ParsedLawnchairBackup> {
  const zip = await JSZip.loadAsync(bytes);
  const members = Object.keys(zip.files).filter((name) => !zip.files[name].dir);

  // 找到 launcher.db 成员（允许子目录前缀）
  const dbMember =
    members.find((name) => /(^|\/)launcher\.db$/i.test(name)) ??
    members.find((name) => LAWNCHAIR_BACKUP_DB_MEMBERS.some((m) => name.endsWith(m))) ??
    members.find((name) => /(^|\/)launcher_\d+_\d+_\d+\.db$/i.test(name));
  if (!dbMember) {
    throw new Error("NOT_LAWNCHAIR_BACKUP: launcher.db not found in archive");
  }

  const dbBytes = await zip.file(dbMember)!.async("uint8array");
  const infoBytes = members.includes("info.pb")
    ? await zip.file("info.pb")!.async("uint8array")
    : undefined;
  const info = infoBytes ? parseBackupInfo(infoBytes) : undefined;

  const prefsMember = members.find((name) => /com\.android\.launcher3\.prefs\.xml$/i.test(name));
  const prefsXml = prefsMember ? await zip.file(prefsMember)!.async("string") : undefined;

  const db = await openSqlite(dbBytes);
  let layout: LauncherLayout;
  try {
    // 用文件名解不出网格时，靠 info.pb / prefs / 内容推断；parseLawnchairDb 自身支持内容推断
    layout = parseLawnchairDb(dbMember.split("/").pop() ?? "launcher.db", db);
  } finally {
    db.close();
  }

  // 以 info.pb / prefs 的网格覆盖文件名缺失信息（launcher.db 这个文件名不带行列）
  const infoGrid = parseInfoGridSize(info?.gridState?.gridSize);
  const prefsGrid = parseBackupPrefsGrid(prefsXml);
  const fromName = parseDbFilename(filename);
  const cols = infoGrid?.cols ?? prefsGrid?.cols ?? layout.grid.cols ?? fromName?.cols;
  const rows = infoGrid?.rows ?? prefsGrid?.rows ?? layout.grid.rows ?? fromName?.rows;
  const dock =
    info?.gridState?.hotseatCount || prefsGrid?.hotseat || layout.grid.dockCols || 0;

  const merged: LauncherLayout = {
    ...layout,
    grid: {
      ...layout.grid,
      cols: cols || layout.grid.cols,
      rows: rows || layout.grid.rows,
      dockCols: dock || layout.grid.dockCols,
    },
    backupTimestamp: info?.createdAtSeconds ? info.createdAtSeconds * 1000 : layout.backupTimestamp,
    sourceFormat: "lawnchair",
    lawnchairDbFilename: filename,
  };

  return {
    layout: merged,
    archiveBytes: bytes,
    dbMemberName: dbMember,
    info,
  };
}

/**
 * 用给定布局重建 `.lawnchairbackup`：保留原 ZIP 的所有 OTHER 成员，
 * 只替换 `launcher.db`（favorites 重写）。若模板内没有 launcher.db，则新建一个。
 *
 * @param archiveBytes 原始 `.lawnchairbackup` 字节（必须来自 parseLawnchairBackup）
 * @param dbBytes 已重建的 launcher.db 字节
 * @param dbMemberName 需要替换的成员名
 */
export async function rebuildLawnchairBackup(
  archiveBytes: Uint8Array,
  dbBytes: Uint8Array,
  dbMemberName = "launcher.db",
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(archiveBytes);
  zip.file(dbMemberName, dbBytes);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
