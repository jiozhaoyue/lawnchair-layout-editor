/**
 * Microsoft Launcher 备份只读导入。
 *
 * 备份是 ZIP：
 *   <BackupName>/
 *     launcher_backup_main.bak   —— 扁平 JSON 对象 Record<string, string>
 *
 * 关键键（见 Kenya-West/microsoft-launcher-layout-editor 的 BACKUP_FORMAT.md 公开说明）：
 *   KeyForAllWorkspaceScreens     页面 id 列表 JSON（如 [1,2,3,4]）
 *   HOME_SCREEN_DEFAULT_SCREEN    默认页
 *   icon_size_key_cachetrue/false 网格 JSON（columns, rows, dockerNums, dockRows ...）
 *   switch_for_sub_grid           true 时坐标以 2× 子格存储
 *   KeyForAllDesktopShortcuts     桌面/文件夹/热座应用与快捷方式
 *   KeyForAllDesktopFolders       文件夹
 *   KeyForAllDesktopWidgets       小组件
 *
 * 仅做导入：读成 LauncherLayout 后可转换导出为 Nova / Samsung / Lawnchair。
 * 不写回 Microsoft 格式，不复制原项目代码。
 */
import JSZip from "jszip";
import type {
  GridConfig,
  LauncherLayout,
  LayoutItem,
  ScreenModel,
} from "../model/types";
import { componentParts } from "../nova/parser";

interface MsItem {
  id?: number;
  itemType?: number;
  container?: number;
  screenId?: number;
  rank?: number;
  cellX?: number;
  cellY?: number;
  spanX?: number;
  spanY?: number;
  title?: string;
  intent?: string;
  appWidgetId?: number;
  providerName?: { mPackage?: string; mClass?: string };
  bitmap?: { icon?: string };
  user?: number;
}

interface MsGridConfig {
  columns?: number;
  rows?: number;
  dockerNums?: number;
  dockRows?: number;
  appDrawerColumns?: number;
  appDrawerRows?: number;
}

function decodeBase64Image(raw: string | undefined): Uint8Array | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/\s+/g, "");
  if (!cleaned) return undefined;
  try {
    if (typeof atob === "function") {
      const bin = atob(cleaned);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    }
    const buf = (globalThis as { Buffer?: { from(s: string, enc: string): Uint8Array } }).Buffer;
    if (buf) return new Uint8Array(buf.from(cleaned, "base64"));
  } catch {
    return undefined;
  }
  return undefined;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function asNumber(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function itemKindFromMs(item: MsItem): "app" | "widget" | "folder" {
  if (item.itemType === 2) return "folder";
  if (item.itemType === 4 || item.itemType === 5) return "widget";
  return "app";
}

function msItemToLayoutItem(
  item: MsItem,
  screenRank: number,
  subgrid: boolean,
  children: LayoutItem[] = [],
): LayoutItem {
  const kind = itemKindFromMs(item);
  const scale = subgrid ? 2 : 1;
  const cellX = asNumber(item.cellX) / scale;
  const cellY = asNumber(item.cellY) / scale;
  const spanX = Math.max(1, asNumber(item.spanX, 1) / scale);
  const spanY = Math.max(1, asNumber(item.spanY, 1) / scale);
  const parsedIntent = item.intent ?? "";
  const compMatch = parsedIntent.match(/component=([^;]+)/);
  const pkgMatch = parsedIntent.match(/package=([^;]+)/);
  const parts = componentParts(
    compMatch ? decodeURIComponent(compMatch[1]) : undefined,
    pkgMatch ? decodeURIComponent(pkgMatch[1]) : "",
  );
  const iconBytes = decodeBase64Image(item.bitmap?.icon);
  const title = item.title ?? parts.packageName ?? "";

  if (kind === "widget") {
    return {
      kind: "widget",
      id: `ms-${item.id ?? `${screenRank}-${cellX}-${cellY}`}`,
      title,
      packageName: "",
      activityName: "",
      intentUri: parsedIntent,
      provider: item.providerName?.mClass ?? item.providerName?.mPackage ?? "",
      ...(item.appWidgetId !== undefined && item.appWidgetId >= 0
        ? { appWidgetId: item.appWidgetId }
        : {}),
      placement: {
        container: "desktop",
        screenId: item.screenId,
        screenRank,
        cellX,
        cellY,
        spanX,
        spanY,
      },
    };
  }

  if (kind === "folder") {
    return {
      kind: "folder",
      id: `ms-${item.id ?? `${screenRank}-${cellX}-${cellY}`}`,
      title: title || "Folder",
      packageName: "",
      activityName: "",
      intentUri: "",
      placement: {
        container: "desktop",
        screenId: item.screenId,
        screenRank,
        cellX,
        cellY,
        spanX,
        spanY,
      },
      children,
    };
  }

  return {
    kind: "app",
    id: `ms-${item.id ?? `${screenRank}-${cellX}-${cellY}`}`,
    title,
    packageName: parts.packageName,
    activityName: parts.activityName,
    intentUri: parsedIntent,
    ...(iconBytes ? { iconBytes } : {}),
    placement: {
      container: "desktop",
      screenId: item.screenId,
      screenRank,
      cellX,
      cellY,
      spanX,
      spanY,
      rank: item.rank,
    },
    isWorkProfile: asNumber(item.user) > 0,
  };
}

/**
 * 解析 Microsoft Launcher 备份 ZIP。
 * 非该格式时抛出 `NOT_MICROSOFT_LAUNCHER_BACKUP`。
 */
export async function parseMicrosoftLauncherBackup(
  bytes: Uint8Array,
): Promise<LauncherLayout> {
  const zip = await JSZip.loadAsync(bytes);
  const members = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  const bakMember = members.find((name) => /(^|\/)launcher_backup_main\.bak$/i.test(name));
  if (!bakMember) {
    throw new Error("NOT_MICROSOFT_LAUNCHER_BACKUP: launcher_backup_main.bak not found");
  }
  const rawText = await zip.file(bakMember)!.async("string");
  let flat: Record<string, string>;
  try {
    flat = JSON.parse(rawText) as Record<string, string>;
  } catch {
    throw new Error("NOT_MICROSOFT_LAUNCHER_BACKUP: invalid .bak JSON");
  }
  if (!flat || typeof flat !== "object" || Array.isArray(flat)) {
    throw new Error("NOT_MICROSOFT_LAUNCHER_BACKUP: unexpected .bak shape");
  }

  const gridRaw =
    flat["icon_size_key_cachetrue"] ?? flat["icon_size_key_cachefalse"] ?? "{}";
  const gridCfg = safeJsonParse<MsGridConfig>(gridRaw, {});
  const subgrid = flat["switch_for_sub_grid"] === "true";

  const screenIds = safeJsonParse<number[]>(flat["KeyForAllWorkspaceScreens"] ?? "[]", []);
  const shortcuts = safeJsonParse<MsItem[]>(flat["KeyForAllDesktopShortcuts"] ?? "[]", []);
  const folders = safeJsonParse<MsItem[]>(flat["KeyForAllDesktopFolders"] ?? "[]", []);
  const widgets = safeJsonParse<MsItem[]>(flat["KeyForAllDesktopWidgets"] ?? "[]", []);

  // 文件夹子项：container == folder.id
  const childrenByFolder = new Map<number, MsItem[]>();
  for (const s of shortcuts) {
    if (typeof s.container === "number" && s.container > 0) {
      const list = childrenByFolder.get(s.container) ?? [];
      list.push(s);
      childrenByFolder.set(s.container, list);
    }
  }

  const screenRankOfId = new Map<number, number>();
  screenIds.forEach((id, idx) => screenRankOfId.set(id, idx));

  const desktopItems = [
    ...shortcuts.filter((s) => s.container === -100),
    ...folders.filter((f) => f.container === -100),
    ...widgets.filter((w) => w.container === -100),
  ];

  const screenRanks = new Set<number>();
  for (const it of desktopItems) {
    const id = asNumber(it.screenId);
    screenRanks.add(screenRankOfId.get(id) ?? Math.max(0, id));
  }
  const sortedRanks = [...screenRanks].sort((a, b) => a - b);
  if (sortedRanks.length === 0) sortedRanks.push(0);

  const screens: ScreenModel[] = sortedRanks.map((rank) => {
    const items: LayoutItem[] = [];
    for (const it of desktopItems) {
      const id = asNumber(it.screenId);
      const itRank = screenRankOfId.get(id) ?? Math.max(0, id);
      if (itRank !== rank) continue;
      if (it.itemType === 2) {
        const kids = (childrenByFolder.get(asNumber(it.id)) ?? [])
          .slice()
          .sort((a, b) => asNumber(a.rank) - asNumber(b.rank))
          .map((c) => msItemToLayoutItem(c, rank, subgrid));
        items.push(msItemToLayoutItem(it, rank, subgrid, kids));
      } else {
        items.push(msItemToLayoutItem(it, rank, subgrid));
      }
    }
    return { id: rank, rank, items };
  });

  const dockItems = shortcuts
    .filter((s) => s.container === -101)
    .slice()
    .sort((a, b) => asNumber(a.screenId) - asNumber(b.screenId));
  const hotseat: LayoutItem[] = dockItems.map((it, idx) => {
    const li = msItemToLayoutItem(it, 0, false);
    li.placement = { ...li.placement, container: "hotseat", screenRank: idx, cellX: idx, cellY: 0 };
    return li;
  });

  const grid: GridConfig = {
    cols: Math.max(1, asNumber(gridCfg.columns, 4)),
    rows: Math.max(1, asNumber(gridCfg.rows, 6)),
    dockCols: Math.max(hotseat.length, asNumber(gridCfg.dockerNums, 5)),
    defaultScreenRank: Math.max(
      0,
      Math.min(
        screens.length - 1,
        screenRankOfId.get(asNumber(flat["HOME_SCREEN_DEFAULT_SCREEN"])) ??
          asNumber(flat["HOME_SCREEN_DEFAULT_SCREEN"], 0),
      ),
    ),
  };

  const warnings: string[] = [];
  if (subgrid) warnings.push("Microsoft Launcher sub-grid coordinates were scaled to whole cells.");

  return {
    sourceFormat: "samsung", // 复用现有模型；导入后可转换为 Nova / Samsung / Lawnchair
    grid,
    screens,
    hotseat,
    warnings,
  };
}
