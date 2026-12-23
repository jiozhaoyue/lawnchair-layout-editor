/**
 * Lawnchair 备份解析器 —— 把 Lawnchair 的 `launcher_<行>_<列>_<热座>.db`
 * 解析成本项目统一的 LauncherLayout 模型。
 *
 * 表结构（设备实测，launcher_6_4_4.db）：
 *   favorites(_id, title, intent, container, screen, cellX, cellY, spanX, spanY,
 *             itemType, appWidgetId, icon, appWidgetProvider, modified, restored,
 *             profileId, rank, options, appWidgetSource)
 *
 * 语义（与 AOSP Launcher3 一致）：
 *   container = -100 → 桌面
 *   container = -101 → 热座（Dock）
 *   container > 0    → 属于该 _id 的文件夹内部
 *   itemType  = 0    → 应用/快捷方式
 *   itemType  = 1    → 小组件
 *   itemType  = 2    → 文件夹
 *   options FLAG_LARGE_FOLDER = 0x100，滚动位 0x200 / 0x400 / 0x800
 *
 * 大文件夹封面预览（用户 2026-12-08 明确给定，已写入项目 spec 规则 17A）：
 *   2×2 → 3 个大图标 + 末位 1 个 4 宫格小预览（记作 3+4）
 *   3×3 → 8 个大图标 + 末位 1 个 4 宫格小预览（记作 8+4）
 *
 * 本文件只做「读」，落库写入由项目内 apply_layout 侧负责。
 */
import type { SqlDatabase } from "../sql";
import type {
  GridConfig,
  LauncherLayout,
  LayoutItem,
  LawnchairBranch,
  ScreenModel,
} from "../model/types";
import { componentParts, parseNovaIntent } from "../nova/parser";

/** favorites 表一行 */
export interface LawnchairRow {
  _id: number;
  title: string | null;
  intent: string | null;
  container: number;
  screen: number;
  cellX: number;
  cellY: number;
  spanX: number;
  spanY: number;
  itemType: number;
  appWidgetId: number;
  appWidgetProvider: string | null;
  profileId: number;
  rank: number;
  options: number;
  /** favorites.icon：部分设备把应用图标 PNG 直接缓存在库里 */
  icon?: Uint8Array | null;
}

export const CONTAINER_DESKTOP = -100;
export const CONTAINER_HOTSEAT = -101;

export const ITEM_TYPE_APP = 0;
export const ITEM_TYPE_WIDGET = 1;
export const ITEM_TYPE_FOLDER = 2;

export const FLAG_LARGE_FOLDER = 0x100;
export const FLAG_LARGE_FOLDER_SCROLL = 0x200;
export const FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL = 0x400;
export const FLAG_LARGE_FOLDER_HIDE_SCROLL_BAR = 0x800;

/** Decoupled inner grid encoded in options bits [12..15] (cols) and [16..19] (rows). */
export const LARGE_FOLDER_GRID_COLS_SHIFT = 12;
export const LARGE_FOLDER_GRID_ROWS_SHIFT = 16;
export const LARGE_FOLDER_GRID_MASK = 0x0f;
export const LARGE_FOLDER_MAX_INNER_GRID = 8;

/** All options bits introduced by the gridfork large-folder implementation. */
export const FORK_FOLDER_OPTIONS_MASK = 0x000fff00;

/** Decode the decoupled inner grid from folder options (defaults 2x2 tile -> 3x3). */
export function getLargeFolderInnerGrid(
  options: number,
  spanX: number,
  spanY: number,
): { cols: number; rows: number } {
  const rawCols = (options >>> LARGE_FOLDER_GRID_COLS_SHIFT) & LARGE_FOLDER_GRID_MASK;
  const rawRows = (options >>> LARGE_FOLDER_GRID_ROWS_SHIFT) & LARGE_FOLDER_GRID_MASK;
  const cols =
    rawCols >= 1 && rawCols <= LARGE_FOLDER_MAX_INNER_GRID
      ? rawCols
      : spanX === 2 && spanY === 2
        ? 3
        : Math.max(1, spanX);
  const rows =
    rawRows >= 1 && rawRows <= LARGE_FOLDER_MAX_INNER_GRID
      ? rawRows
      : spanX === 2 && spanY === 2
        ? 3
        : Math.max(1, spanY);
  return { cols, rows };
}

/** Encode a decoupled inner grid into folder options without modifying other bits. */
export function setLargeFolderInnerGrid(options: number, cols: number, rows: number): number {
  const c = Math.max(0, Math.min(LARGE_FOLDER_MAX_INNER_GRID, Math.trunc(cols)));
  const r = Math.max(0, Math.min(LARGE_FOLDER_MAX_INNER_GRID, Math.trunc(rows)));
  const clearMask =
    (LARGE_FOLDER_GRID_MASK << LARGE_FOLDER_GRID_COLS_SHIFT) |
    (LARGE_FOLDER_GRID_MASK << LARGE_FOLDER_GRID_ROWS_SHIFT);
  return (options & ~clearMask) | (c << LARGE_FOLDER_GRID_COLS_SHIFT) | (r << LARGE_FOLDER_GRID_ROWS_SHIFT);
}

/** Strip fork-only large-folder bits so upstream main receives a clean options integer. */
export function stripForkFolderOptions(options: number): number {
  return (options >>> 0) & ~FORK_FOLDER_OPTIONS_MASK;
}

/**
 * 识别库来自 Lawnchair 的哪个分支。
 *
 * 判据（设备实测 + README 记录，两条独立特征）：
 *  - 存在任意 `itemType=2` 且 `spanX*spanY > 1` 的文件夹 → 大文件夹 PR 版
 *  - 所有文件夹都是 1×1，且 `options` 均不含 FLAG_LARGE_FOLDER → 稳定版
 *
 * 稳定版根本不写大文件夹，所以只要出现跨格文件夹就一定是 PR 版。
 */
export function detectLawnchairBranch(rows: LawnchairRow[]): LawnchairBranch {
  const folders = rows.filter((r) => r.itemType === ITEM_TYPE_FOLDER);
  const hasLargeSpan = folders.some((r) => r.spanX * r.spanY > 1);
  const hasLargeFlag = folders.some((r) => (r.options & FLAG_LARGE_FOLDER) !== 0);
  return hasLargeSpan || hasLargeFlag ? "large-folder" : "stable";
}

/**
 * 稳定版不支持大文件夹：请求 2×2 / 3×3 时必须拒绝并说明原因，
 * 而不是悄悄写成 1×1 让用户以为改成功了。
 */
export function assertLargeFolderSupported(
  branch: LawnchairBranch,
  spanX: number,
  spanY: number,
): { ok: boolean; reason?: string } {
  if (spanX * spanY <= 1) return { ok: true };
  if (branch === "large-folder") return { ok: true };
  return {
    ok: false,
    reason:
      "当前数据库来自 Lawnchair 稳定版，不支持跨格大文件夹。请改用大文件夹 PR 版（PR #7558）的库。",
  };
}

/** 从 database 文件名解析网格与热座数：launcher_6_4_4.db → rows=6 cols=4 hotseat=4 */
export function parseDbFilename(filename: string): {
  rows: number;
  cols: number;
  hotseat: number;
} | null {
  const m = filename.match(/launcher_(\d+)_(\d+)_(\d+)\.db/i);
  if (!m) return null;
  return { rows: Number(m[1]), cols: Number(m[2]), hotseat: Number(m[3]) };
}

/** 读 favorites 全表 */
export function readFavorites(db: SqlDatabase): LawnchairRow[] {
  const stmt = db.prepare(
    `SELECT _id, title, intent, container, screen, cellX, cellY, spanX, spanY,
            itemType, appWidgetId, appWidgetProvider, profileId, rank, options, icon
       FROM favorites`,
  );
  const rows: LawnchairRow[] = [];
  let hasIconColumn = true;
  while (stmt.step()) {
    const r = stmt.getAsObject();
    const rawIcon = r.icon;
    const icon =
      rawIcon instanceof Uint8Array && rawIcon.byteLength > 0
        ? rawIcon
        : Array.isArray(rawIcon) && rawIcon.length > 0
          ? Uint8Array.from(rawIcon as number[])
          : undefined;
    rows.push({
      _id: Number(r._id),
      title: (r.title as string) ?? null,
      intent: (r.intent as string) ?? null,
      container: Number(r.container),
      screen: Number(r.screen),
      cellX: Number(r.cellX),
      cellY: Number(r.cellY),
      spanX: Number(r.spanX),
      spanY: Number(r.spanY),
      itemType: Number(r.itemType),
      appWidgetId: Number(r.appWidgetId ?? -1),
      appWidgetProvider: (r.appWidgetProvider as string) ?? null,
      profileId: Number(r.profileId ?? 0),
      rank: Number(r.rank ?? 0),
      options: Number(r.options ?? 0),
      ...(icon ? { icon } : {}),
    });
  }
  stmt.free();
  if (!hasIconColumn) return rows;
  return rows;
}

/**
 * 从包名推导真机图标文件路径。
 * 图标由 `public/icons/<包名把点换成下划线>.png` 提供，
 * 与 `public/icons/index.json` 索引一致；缺失时返回 undefined，界面回退首字母。
 */
export function iconPathForPackage(pkg: string): string | undefined {
  if (!pkg) return undefined;
  return `/icons/${pkg.replace(/\./g, "_")}.png`;
}

/** 把一行 app item 转成 LayoutItem */
function toAppItem(row: LawnchairRow, screenRank: number, rank?: number): LayoutItem {
  const parsed = parseNovaIntent(row.intent);
  // parseNovaIntent 返回的是 `component` / `package` 字段（与 Nova 对齐），
  // 不是 `packageName` / `activityName`。用 componentParts 统一拆出包名与 Activity。
  const fromComponent = componentParts(parsed.component, parsed.package ?? "");
  const packageName = fromComponent.packageName;
  const activityName = fromComponent.activityName;
  const iconBytes = row.icon && row.icon.byteLength > 0 ? row.icon : undefined;
  return {
    kind: "app",
    id: `lc-${row._id}`,
    title: row.title ?? packageName,
    packageName,
    activityName,
    intentUri: row.intent ?? "",
    ...(iconBytes ? { iconBytes } : {}),
    iconUrl: iconPathForPackage(packageName),
    placement: {
      container: "desktop",
      screenId: row.screen,
      screenRank,
      cellX: row.cellX,
      cellY: row.cellY,
      spanX: row.spanX,
      spanY: row.spanY,
      rank,
    },
    isWorkProfile: row.profileId !== 0,
  };
}

/** 把一行 folder item 连同子项转成 FolderItem */
function toFolderItem(
  row: LawnchairRow,
  children: LawnchairRow[],
  screenRank: number,
): LayoutItem {
  const kids = children
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((c) => toAppItem(c, screenRank, c.rank));
  return {
    kind: "folder",
    id: `lc-${row._id}`,
    title: row.title ?? "Folder",
    packageName: "",
    activityName: "",
    intentUri: row.intent ?? "",
    placement: {
      container: "desktop",
      screenId: row.screen,
      screenRank,
      cellX: row.cellX,
      cellY: row.cellY,
      spanX: row.spanX,
      spanY: row.spanY,
    },
    children: kids,
    options: row.options,
  };
}

/**
 * 主解析入口：把 launcher DB 字节解析成 LauncherLayout。
 * @param bytes  .db 文件字节
 * @param filename 用于推断 rows/cols/hotseat（launcher_6_4_4.db）
 */
export function parseLawnchairDb(
  filename: string,
  db: SqlDatabase,
): LauncherLayout {
  const fromName = parseDbFilename(filename);
  const warnings: string[] = [];

  // 推断网格：优先文件名，否则从最大 cellX/cellY 推
  const rows = readFavorites(db);
  let inferredCols = 0;
  let inferredRows = 0;
  for (const r of rows) {
    if (r.container === CONTAINER_DESKTOP) {
      inferredCols = Math.max(inferredCols, r.cellX + r.spanX);
      inferredRows = Math.max(inferredRows, r.cellY + r.spanY);
    }
  }
  const grid: GridConfig = {
    rows: fromName?.rows ?? inferredRows,
    cols: fromName?.cols ?? inferredCols,
    dockCols: fromName?.hotseat ?? 0,
    defaultScreenRank: 0,
  };

  // 按 container 分组
  const desktopRows = rows.filter((r) => r.container === CONTAINER_DESKTOP);
  const hotseatRows = rows.filter((r) => r.container === CONTAINER_HOTSEAT);
  const branch = detectLawnchairBranch(rows);
  const childByParent = new Map<number, LawnchairRow[]>();
  for (const r of rows) {
    if (r.container > 0) {
      const list = childByParent.get(r.container) ?? [];
      list.push(r);
      childByParent.set(r.container, list);
    }
  }

  // 收集实际存在的页，按 screen 升序压成稠密 rank
  const screenIds = [...new Set(desktopRows.map((r) => r.screen))].sort((a, b) => a - b);
  warnings.push(
    `Lawnchair 库：桌面页 ${screenIds.length} 个（screen=${screenIds.join(",")}）｜` +
      `桌面项 ${desktopRows.length}｜热座项 ${hotseatRows.length}｜` +
      `文件夹 ${[...childByParent.keys()].length}｜库内总行 ${rows.length}`,
  );
  const screenRankOf = new Map<number, number>();
  screenIds.forEach((id, i) => screenRankOf.set(id, i));

  const screens: ScreenModel[] = screenIds.map((id, rank) => {
    const items = desktopRows
      .filter((r) => r.screen === id)
      .map((r) => {
        if (r.itemType === ITEM_TYPE_FOLDER) {
          const kids = childByParent.get(r._id) ?? [];
          if (kids.length === 0) warnings.push(`文件夹「${r.title}」没有子项`);
          if (kids.length > r.spanX * r.spanY) {
            warnings.push(
              `文件夹「${r.title}」有 ${kids.length} 个应用，超过 ${r.spanX}×${r.spanY} 封面容量，将走溢出 4 宫格预览`,
            );
          }
          return toFolderItem(r, kids, rank);
        }
        if (r.itemType === ITEM_TYPE_WIDGET) {
          return {
            kind: "widget" as const,
            id: `lc-${r._id}`,
            title: r.title ?? "",
            packageName: "",
            activityName: "",
            intentUri: r.intent ?? "",
            provider: r.appWidgetProvider ?? "",
            appWidgetId: r.appWidgetId >= 0 ? r.appWidgetId : undefined,
            placement: {
              container: "desktop" as const,
              screenId: r.screen,
              screenRank: rank,
              cellX: r.cellX,
              cellY: r.cellY,
              spanX: r.spanX,
              spanY: r.spanY,
            },
          };
        }
        return toAppItem(r, rank);
      });
    return { id, rank, items };
  });

  const hotseat = hotseatRows
    .slice()
    .sort((a, b) => a.cellX - b.cellX)
    .map((r, i) => {
      const item = toAppItem(r, 0, i);
      item.placement.container = "hotseat";
      item.placement.screenRank = i;
      return item;
    });

  if (hotseat.length === 0) warnings.push("热座为空（设备实测 hotseat 无项目）");

  return {
    sourceFormat: "lawnchair",
    grid,
    screens,
    hotseat,
    lawnchairBranch: branch,
    lawnchairDbFilename: filename,
    warnings,
  };
}

/**
 * 大文件夹封面可见图标布局（用户给定的 3+4 / 8+4 规格）。
 * 返回每个位置要画的图标数量含义：
 *   bigSlots 个大图标 + 1 个 4 宫格溢出槽（仅当子项数 > spanX*spanY）
 */
export function largeFolderCoverLayout(spanX: number, spanY: number, childCount: number) {
  const totalCells = spanX * spanY;
  const overflow = childCount > totalCells;
  const bigCount = overflow ? totalCells - 1 : childCount;
  const overflowCount = overflow ? Math.min(4, childCount - bigCount) : 0;
  return { totalCells, overflow, bigCount, overflowCount };
}
