/**
 * Lawnchair 桌面数据库序列化器 —— 把 LauncherLayout 写回 launcher_<行>_<列>_<热座>.db。
 *
 * 设计原则（与项目铁律一致）：
 *  1. favorites.modified 必须写 0。写时间戳会被 Lawnchair 判为库损坏并整库重建。
 *  2. 文件夹子项：itemType=0、container=文件夹 _id、spanX=spanY=1、rank=0..n-1 连续。
 *  3. 大文件夹 options 保持设备实测值 1280（0x500 = FLAG_LARGE_FOLDER | SCROLL_HORIZONTAL）。
 *  4. 只重建 favorites 表内容，其余表与 schema 原样保留。
 *  5. 导出后必须 am force-stop + am start 才生效（Lawnchair 会用内存旧数据）。
 */
import type { SqlDatabase } from "../sql";
import type { LauncherLayout, LawnchairBranch } from "../model/types";
import {
  CONTAINER_DESKTOP,
  CONTAINER_HOTSEAT,
  FLAG_LARGE_FOLDER,
  FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL,
  ITEM_TYPE_APP,
  ITEM_TYPE_FOLDER,
  ITEM_TYPE_WIDGET,
  stripForkFolderOptions,
} from "./parser";

/** 设备实测的大文件夹 options 值 */
export const LARGE_FOLDER_OPTIONS =
  FLAG_LARGE_FOLDER | FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL; // 0x500 = 1280

export interface LawnchairExportResult {
  bytes: Uint8Array;
  stats: {
    screens: number;
    folders: number;
    apps: number;
    hotseat: number;
    droppedIds: number;
  };
}

/** intent URI 生成：从 package + activity 还原 AOSP 格式 */
function buildIntentUri(packageName: string, activityName: string): string {
  if (!packageName) return "";
  const component = activityName
    ? `${packageName}/${activityName}`
    : `${packageName}/.MainActivity`;
  return (
    "#Intent;action=android.intent.action.MAIN;" +
    "category=android.intent.category.LAUNCHER;" +
    "launchFlags=0x10200000;" +
    `component=${component};end`
  );
}

/**
 * 把 layout 写回数据库。
 * @param db 已打开的 Lawnchair 数据库（会就地修改）
 */
export interface SerializeLawnchairOptions {
  /**
   * Export compatibility target:
   *  - "large-folder" (default): preserves fork spans, scroll flags, and decoupled inner grid bits.
   *  - "stable": safely downgrades all folders to 1x1 and strips fork-only options bits so upstream main loads cleanly.
   */
  targetBranch?: LawnchairBranch;
}

export function serializeLawnchairDb(
  db: SqlDatabase,
  layout: LauncherLayout,
  options?: SerializeLawnchairOptions,
): LawnchairExportResult {
  const targetBranch: LawnchairBranch = options?.targetBranch ?? "large-folder";
  const downgradeToStable = targetBranch === "stable";
  const stats = { screens: layout.screens.length, folders: 0, apps: 0, hotseat: 0, droppedIds: 0 };

  // 1. 清空 favorites（保留表结构与 schema 版本）
  db.run("DELETE FROM favorites");

  // 预编译插入语句；modified 固定写 0（铁律 21）
  const insert = db.prepare(
    `INSERT INTO favorites
       (_id, title, intent, container, screen, cellX, cellY, spanX, spanY,
        itemType, appWidgetId, appWidgetProvider, modified, restored, profileId,
        rank, options, appWidgetSource)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );

  let nextId = 1;

  const writeRow = (row: {
    id: number;
    title: string;
    intent: string;
    container: number;
    screen: number;
    cellX: number;
    cellY: number;
    spanX: number;
    spanY: number;
    itemType: number;
    appWidgetId?: number;
    appWidgetProvider?: string | null;
    profileId?: number;
    rank?: number;
    options?: number;
  }) => {
    insert.run([
      row.id,
      row.title,
      row.intent,
      row.container,
      row.screen,
      row.cellX,
      row.cellY,
      row.spanX,
      row.spanY,
      row.itemType,
      row.appWidgetId ?? -1,
      row.appWidgetProvider ?? null,
      0, // modified 必须为 0
      0,
      row.profileId ?? 0,
      row.rank ?? 0,
      row.options ?? 0,
      -1,
    ]);
  };

  // 2. 逐页写入
  for (const screen of layout.screens) {
    const screenId = screen.rank; // 用稠密 rank 作为 screen 值
    for (const item of screen.items) {
      if (item.kind === "folder") {
        const folderId = nextId++;
        const rawSpanX = Math.max(1, Math.min(5, item.placement.spanX || 1));
        const rawSpanY = Math.max(1, Math.min(5, item.placement.spanY || rawSpanX));
        const span = downgradeToStable ? 1 : rawSpanX;
        const spanY = downgradeToStable ? 1 : rawSpanY;
        const baseOptions = item.options ?? 0;
        const folderOptions = downgradeToStable
          ? stripForkFolderOptions(baseOptions)
          : span * spanY > 1
            ? (baseOptions & FLAG_LARGE_FOLDER) !== 0
              ? baseOptions
              : baseOptions | LARGE_FOLDER_OPTIONS
            : baseOptions;
        writeRow({
          id: folderId,
          title: item.title,
          intent: "",
          container: CONTAINER_DESKTOP,
          screen: screenId,
          cellX: item.placement.cellX,
          cellY: item.placement.cellY,
          spanX: span,
          spanY,
          itemType: ITEM_TYPE_FOLDER,
          options: folderOptions,
        });
        stats.folders++;
        // 子项：span=1、cell=0、rank 连续
        item.children.forEach((child, i) => {
          const pkg = child.packageName;
          writeRow({
            id: nextId++,
            title: child.title,
            intent: child.intentUri || buildIntentUri(pkg, child.activityName),
            container: folderId,
            screen: screenId,
            cellX: 0,
            cellY: 0,
            spanX: 1,
            spanY: 1,
            itemType: ITEM_TYPE_APP,
            profileId: child.isWorkProfile ? 1 : 0,
            rank: i,
          });
          stats.apps++;
        });
      } else if (item.kind === "widget") {
        writeRow({
          id: nextId++,
          title: item.title,
          intent: item.intentUri,
          container: CONTAINER_DESKTOP,
          screen: screenId,
          cellX: item.placement.cellX,
          cellY: item.placement.cellY,
          spanX: Math.max(1, item.placement.spanX),
          spanY: Math.max(1, item.placement.spanY),
          itemType: ITEM_TYPE_WIDGET,
          appWidgetId: item.appWidgetId,
          appWidgetProvider: item.provider,
        });
      } else {
        writeRow({
          id: nextId++,
          title: item.title,
          intent: item.intentUri || buildIntentUri(item.packageName, item.activityName),
          container: CONTAINER_DESKTOP,
          screen: screenId,
          cellX: item.placement.cellX,
          cellY: item.placement.cellY,
          spanX: 1,
          spanY: 1,
          itemType: ITEM_TYPE_APP,
          profileId: item.isWorkProfile ? 1 : 0,
        });
        stats.apps++;
      }
    }
  }

  // 3. 热座
  layout.hotseat.forEach((item, i) => {
    const pkg = item.packageName;
    writeRow({
      id: nextId++,
      title: item.title,
      intent: item.intentUri || buildIntentUri(pkg, item.activityName),
      container: CONTAINER_HOTSEAT,
      screen: 0,
      cellX: i,
      cellY: 0,
      spanX: 1,
      spanY: 1,
      itemType: ITEM_TYPE_APP,
      profileId: item.isWorkProfile ? 1 : 0,
      rank: i,
    });
    stats.hotseat++;
  });

  insert.free();

  const bytes = db.export();
  return { bytes, stats };
}

/** 仅做校验，不写库：检查 layout 是否能在目标网格放下且无重叠 */
export function validateLayoutFits(
  layout: LauncherLayout,
): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  const { cols, rows } = layout.grid;
  for (const screen of layout.screens) {
    const occupied = new Set<string>();
    for (const item of screen.items) {
      const p = item.placement;
      const label =
        item.kind === "folder"
          ? `文件夹「${item.title}」(${p.spanX}×${p.spanY})`
          : item.kind === "widget"
            ? `小组件「${item.title}」`
            : `应用「${item.title}」`;
      if (p.cellX < 0 || p.cellY < 0 || p.cellX + p.spanX > cols || p.cellY + p.spanY > rows) {
        problems.push(`第 ${screen.rank + 1} 页 ${label} 超出网格 ${cols}×${rows}`);
      }
      for (let dx = 0; dx < p.spanX; dx++) {
        for (let dy = 0; dy < p.spanY; dy++) {
          const key = `${p.cellX + dx},${p.cellY + dy}`;
          if (occupied.has(key)) {
            problems.push(`第 ${screen.rank + 1} 页 ${label} 与已有项在 (${key}) 重叠`);
          }
          occupied.add(key);
        }
      }
    }
  }
  return { ok: problems.length === 0, problems };
}
