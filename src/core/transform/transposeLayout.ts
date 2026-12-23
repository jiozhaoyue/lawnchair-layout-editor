/**
 * Pure orientation transposition & layout audit helpers aligned with Lawnchair Gridfork.
 */
import {
  FLAG_LARGE_FOLDER,
  getLargeFolderInnerGrid,
} from "../lawnchair/parser";
import type { LauncherLayout, LayoutItem, ScreenModel } from "../model/types";

export interface TransposeOptions {
  targetRows: number;
  targetCols: number;
  targetHotseat?: number;
}

export interface LayoutAuditIssue {
  severity: "error" | "warn";
  code:
    | "overlap"
    | "out-of-bounds"
    | "duplicate-app"
    | "empty-folder"
    | "single-item-folder"
    | "folder-overflow";
  screenRank?: number;
  message: string;
}

export interface LayoutAuditReport {
  ok: boolean;
  totalApps: number;
  totalFolders: number;
  largeFolders: number;
  issues: LayoutAuditIssue[];
}

function itemSpan(item: LayoutItem): { sx: number; sy: number } {
  if (item.kind === "folder" || item.kind === "widget") {
    return {
      sx: Math.max(1, Math.round(item.placement.spanX || 1)),
      sy: Math.max(1, Math.round(item.placement.spanY || 1)),
    };
  }
  return { sx: 1, sy: 1 };
}

function cloneItemWithPos(
  item: LayoutItem,
  screenId: number,
  screenRank: number,
  cellX: number,
  cellY: number,
  spanX: number,
  spanY: number,
): LayoutItem {
  return {
    ...item,
    placement: {
      ...item.placement,
      container: "desktop",
      screenId,
      screenRank,
      cellX,
      cellY,
      spanX,
      spanY,
    },
    ...(item.kind === "folder"
      ? {
          children: item.children.map((c, idx) => ({
            ...c,
            placement: {
              ...c.placement,
              screenId,
              screenRank,
              rank: idx,
            },
          })),
        }
      : {}),
  };
}

/**
 * Reflows every desktop item from the source layout into a target grid
 * (e.g. portrait 10×6 ↔ landscape 6×10) with zero overlap, zero dropped items,
 * and full preservation of large-folder spans and decoupled inner-grid options.
 */
export function transposeLayoutToOrientation(
  layout: LauncherLayout,
  options: TransposeOptions,
): LauncherLayout {
  const dstRows = Math.max(3, Math.min(20, Math.round(options.targetRows)));
  const dstCols = Math.max(3, Math.min(20, Math.round(options.targetCols)));
  const dstHotseat = Math.max(
    1,
    Math.min(20, Math.round(options.targetHotseat ?? layout.grid.dockCols)),
  );

  const occupancy = new Map<number, boolean[][]>();
  const screenItems = new Map<number, LayoutItem[]>();

  const gridFor = (rank: number): boolean[][] => {
    let g = occupancy.get(rank);
    if (!g) {
      g = Array.from({ length: dstRows }, () => Array<boolean>(dstCols).fill(false));
      occupancy.set(rank, g);
    }
    return g;
  };

  const canPlace = (rank: number, x: number, y: number, sx: number, sy: number): boolean => {
    if (x < 0 || y < 0 || x + sx > dstCols || y + sy > dstRows) return false;
    const g = gridFor(rank);
    for (let dy = 0; dy < sy; dy += 1) {
      for (let dx = 0; dx < sx; dx += 1) {
        if (g[y + dy][x + dx]) return false;
      }
    }
    return true;
  };

  const mark = (rank: number, x: number, y: number, sx: number, sy: number): void => {
    const g = gridFor(rank);
    for (let dy = 0; dy < sy; dy += 1) {
      for (let dx = 0; dx < sx; dx += 1) {
        g[y + dy][x + dx] = true;
      }
    }
  };

  const orderedScreens = [...layout.screens].sort((a, b) => a.rank - b.rank);
  for (const srcScreen of orderedScreens) {
    const sorted = [...srcScreen.items].sort((a, b) =>
      a.placement.cellY !== b.placement.cellY
        ? a.placement.cellY - b.placement.cellY
        : a.placement.cellX - b.placement.cellX,
    );

    for (const item of sorted) {
      const { sx: rawX, sy: rawY } = itemSpan(item);
      const sx = Math.min(rawX, dstCols);
      const sy = Math.min(rawY, dstRows);

      let placedRank = srcScreen.rank;
      let placedX = -1;
      let placedY = -1;

      while (placedX < 0) {
        for (let y = 0; y <= dstRows - sy && placedX < 0; y += 1) {
          for (let x = 0; x <= dstCols - sx && placedX < 0; x += 1) {
            if (canPlace(placedRank, x, y, sx, sy)) {
              placedX = x;
              placedY = y;
            }
          }
        }
        if (placedX < 0) placedRank += 1;
      }

      mark(placedRank, placedX, placedY, sx, sy);
      const list = screenItems.get(placedRank) ?? [];
      list.push(cloneItemWithPos(item, placedRank, placedRank, placedX, placedY, sx, sy));
      screenItems.set(placedRank, list);
    }
  }

  const maxRank = Math.max(0, ...screenItems.keys());
  const screens: ScreenModel[] = [];
  for (let rank = 0; rank <= maxRank; rank += 1) {
    const items = screenItems.get(rank);
    if (items && items.length > 0) {
      screens.push({ id: rank, rank, items });
    }
  }
  const denseScreens = screens.map((s, idx) => ({
    id: idx,
    rank: idx,
    items: s.items.map((it) => ({
      ...it,
      placement: { ...it.placement, screenId: idx, screenRank: idx },
    })),
  }));

  const dbFilename = `launcher_${dstRows}_${dstCols}_${dstHotseat}.db`;
  return {
    ...layout,
    grid: {
      ...layout.grid,
      rows: dstRows,
      cols: dstCols,
      dockCols: dstHotseat,
      defaultScreenRank: Math.min(layout.grid.defaultScreenRank, Math.max(0, denseScreens.length - 1)),
    },
    screens: denseScreens,
    ...(layout.lawnchairDbFilename ? { lawnchairDbFilename: dbFilename } : {}),
  };
}

/** Runs structural integrity & gridfork-aware audit checks on a layout. */
export function auditLayout(layout: LauncherLayout): LayoutAuditReport {
  const issues: LayoutAuditIssue[] = [];
  const { cols, rows } = layout.grid;
  const seenApps = new Map<string, string>();
  let totalApps = 0;
  let totalFolders = 0;
  let largeFolders = 0;

  const trackApp = (item: LayoutItem, location: string): void => {
    if (item.kind !== "app") return;
    totalApps += 1;
    if (!item.packageName) return;
    const key = `${item.isWorkProfile ? "W" : "P"}:${item.packageName}/${item.activityName || "*"}`;
    const prev = seenApps.get(key);
    if (prev) {
      issues.push({
        severity: "warn",
        code: "duplicate-app",
        message: `${item.title || item.packageName} (${prev} ↔ ${location})`,
      });
    } else {
      seenApps.set(key, location);
    }
  };

  for (const screen of layout.screens) {
    const occ = new Map<string, string>();
    for (const item of screen.items) {
      const { sx, sy } = itemSpan(item);
      const x0 = Math.round(item.placement.cellX);
      const y0 = Math.round(item.placement.cellY);
      const label = item.title || item.packageName || item.kind;
      if (x0 < 0 || y0 < 0 || x0 + sx > cols || y0 + sy > rows) {
        issues.push({
          severity: "error",
          code: "out-of-bounds",
          screenRank: screen.rank,
          message: `P${screen.rank + 1} ${label} (${x0},${y0} ${sx}×${sy}) > ${cols}×${rows}`,
        });
      }
      for (let dy = 0; dy < sy; dy += 1) {
        for (let dx = 0; dx < sx; dx += 1) {
          const cellKey = `${x0 + dx},${y0 + dy}`;
          const prev = occ.get(cellKey);
          if (prev) {
            issues.push({
              severity: "error",
              code: "overlap",
              screenRank: screen.rank,
              message: `P${screen.rank + 1} (${cellKey}): ${prev} ↔ ${label}`,
            });
          } else {
            occ.set(cellKey, label);
          }
        }
      }

      if (item.kind === "folder") {
        totalFolders += 1;
        const isLarge = sx * sy > 1 || ((item.options ?? 0) & FLAG_LARGE_FOLDER) !== 0;
        if (isLarge) largeFolders += 1;
        if (item.children.length === 0) {
          issues.push({
            severity: "warn",
            code: "empty-folder",
            screenRank: screen.rank,
            message: `P${screen.rank + 1} ${label}`,
          });
        } else if (item.children.length === 1) {
          issues.push({
            severity: "warn",
            code: "single-item-folder",
            screenRank: screen.rank,
            message: `P${screen.rank + 1} ${label}`,
          });
        }
        if (isLarge) {
          const inner = getLargeFolderInnerGrid(item.options ?? 0, sx, sy);
          const capacity = inner.cols * inner.rows - 1 + 4;
          if (item.children.length > capacity) {
            issues.push({
              severity: "warn",
              code: "folder-overflow",
              screenRank: screen.rank,
              message: `P${screen.rank + 1} ${label}: ${item.children.length}/${capacity} (${inner.cols}×${inner.rows})`,
            });
          }
        }
        item.children.forEach((child) => trackApp(child, `P${screen.rank + 1}/${label}`));
      } else if (item.kind === "app") {
        trackApp(item, `P${screen.rank + 1}`);
      }
    }
  }

  layout.hotseat.forEach((item, idx) => trackApp(item, `Dock#${idx + 1}`));

  return {
    ok: !issues.some((i) => i.severity === "error"),
    totalApps,
    totalFolders,
    largeFolders,
    issues,
  };
}
