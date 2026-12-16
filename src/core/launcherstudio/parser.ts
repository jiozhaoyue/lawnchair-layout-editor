/**
 * Launcher Layout Studio 的 JSON 布局导入（terrythlu/launcher-layout-studio-editor-en 公开示例 schema）。
 *
 * 文件形如：
 *   {
 *     "version": 2,
 *     "exportedAt": "...",
 *     "grid": { "cols": 5, "rows": 6 },
 *     "dock": [ { id, type, x, y, spanX, spanY, packageName, activityName } ],
 *     "pages": [ { index, title, items: [ ... ] } ],
 *     "homePageIndex": 0
 *   }
 *
 * 仅做只读导入，转换为统一 LauncherLayout。
 */
import type {
  GridConfig,
  LauncherLayout,
  LayoutItem,
  ScreenModel,
} from "../model/types";

interface StudioRef {
  packageName?: string;
  activityName?: string;
}

interface StudioItem {
  id?: string;
  type?: string;
  x?: number;
  y?: number;
  spanX?: number;
  spanY?: number;
  packageName?: string;
  activityName?: string;
  title?: string;
  appRefs?: StudioRef[];
  provider?: string;
}

interface StudioPage {
  index?: number;
  title?: string;
  items?: StudioItem[];
}

interface StudioBackup {
  version?: number;
  grid?: { cols?: number; rows?: number };
  dock?: StudioItem[];
  pages?: StudioPage[];
  homePageIndex?: number;
}

function studioRefToItem(ref: StudioRef, screenRank: number, index: number): LayoutItem {
  return {
    kind: "app",
    id: `studio-${ref.packageName ?? "app"}-${index}`,
    title: ref.activityName?.split(".").pop() ?? ref.packageName ?? "",
    packageName: ref.packageName ?? "",
    activityName: ref.activityName ?? "",
    intentUri: "",
    placement: {
      container: "desktop",
      screenRank,
      cellX: 0,
      cellY: 0,
      spanX: 1,
      spanY: 1,
      rank: index,
    },
  };
}

function studioItemToItem(item: StudioItem, screenRank: number, fallbackId: number): LayoutItem {
  const placement = {
    container: "desktop" as const,
    screenRank,
    cellX: Number(item.x ?? 0),
    cellY: Number(item.y ?? 0),
    spanX: Math.max(1, Number(item.spanX ?? 1)),
    spanY: Math.max(1, Number(item.spanY ?? 1)),
  };
  const id = `studio-${item.id ?? fallbackId}`;

  if (item.type === "folder") {
    return {
      kind: "folder",
      id,
      title: item.title ?? "Folder",
      packageName: "",
      activityName: "",
      intentUri: "",
      placement,
      children: (item.appRefs ?? []).map((ref, idx) =>
        studioRefToItem(ref, screenRank, idx),
      ),
    };
  }
  if (item.type === "widget") {
    return {
      kind: "widget",
      id,
      title: item.title ?? "",
      packageName: "",
      activityName: "",
      intentUri: "",
      provider: item.provider ?? "",
      placement,
    };
  }
  return {
    kind: "app",
    id,
    title: item.title ?? item.activityName?.split(".").pop() ?? item.packageName ?? "",
    packageName: item.packageName ?? "",
    activityName: item.activityName ?? "",
    intentUri: "",
    placement,
  };
}

/**
 * 解析 Launcher Layout Studio 的 `launcher-backup.json`。
 * 非该格式时抛出 `NOT_LAUNCHER_STUDIO_JSON`。
 */
export function parseLauncherStudioJson(text: string): LauncherLayout {
  let raw: StudioBackup;
  try {
    raw = JSON.parse(text) as StudioBackup;
  } catch {
    throw new Error("NOT_LAUNCHER_STUDIO_JSON: invalid JSON");
  }
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pages)) {
    throw new Error("NOT_LAUNCHER_STUDIO_JSON: pages array missing");
  }
  const grid: GridConfig = {
    cols: Math.max(1, Number(raw.grid?.cols ?? 4)),
    rows: Math.max(1, Number(raw.grid?.rows ?? 6)),
    dockCols: Math.max(1, Array.isArray(raw.dock) ? raw.dock.length : 4),
    defaultScreenRank: Math.max(0, Number(raw.homePageIndex ?? 0)),
  };
  const screens: ScreenModel[] = raw.pages.map((page, idx) => {
    const rank = Number(page.index ?? idx);
    return {
      id: rank,
      rank,
      items: (page.items ?? []).map((item, i) => studioItemToItem(item, rank, i)),
    };
  });
  const hotseat: LayoutItem[] = (raw.dock ?? []).map((item, idx) => {
    const li = studioItemToItem(item, 0, idx);
    li.placement = { ...li.placement, container: "hotseat", screenRank: idx, cellX: idx, cellY: 0 };
    return li;
  });
  return {
    sourceFormat: "lawnchair",
    grid,
    screens,
    hotseat,
    warnings: [],
  };
}
