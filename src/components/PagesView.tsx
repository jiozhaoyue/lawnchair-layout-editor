import React, { CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import {
  DOCK_MAX_COLS,
  DOCK_MIN_COLS,
  FOLDER_MAX_SPAN,
  GRID_MAX_COLS,
  GRID_MAX_ROWS,
  GRID_MIN_COLS,
  GRID_MIN_ROWS,
  isAppItemPlaced,
  type DockEdge,
  type GridEdge,
} from "../core/editor/layoutOperations";
import { classifyAppPackage, type AppSourceCategory } from "../core/model/appLabels";
import { getLargeFolderInnerGrid } from "../core/lawnchair/parser";
import { useI18n } from "../i18n/I18nProvider";
import type { EffectiveFolderDisplayConfig } from "../core/model/folderGrids";
import type {
  FolderItem,
  InstalledAppSummary,
  LauncherLayout,
  LayoutItem,
  ScreenModel,
} from "../core/model/types";
import DockArrow from "./DockArrow";
import FolderModal from "./FolderModal";
import { IconGraphic } from "./IconGraphic";
import {
  isIconFullyOutsideRect,
  type FolderModalDragContext,
  type HoverTargetState,
  type PointerDragSession,
} from "./PointerDragLayer";

/**
 * 格子尺寸 —— 必须与真机像素级一致，禁止写死。
 *
 * 真值来源（Lawnchair PR #7558 源码公式）：
 *   DeviceProfile.java 第 1197-1203 行：
 *     workspaceWidth  = cellWidthPx  * numColumns + borderSpace.x * (numColumns - 1)
 *     workspaceHeight = cellHeightPx * numRows    + borderSpace.y * (numRows - 1)
 *
 * 设备实测（256 / M2007J17C / 1080×2400 / 440dpi）：
 *   工作区宽 = 1080 - 44(左边距) - 44(右边距) = 992 物理 px
 *   单格宽   = 992 / 4 = 248 物理 px
 *   单格高   = 260.33 物理 px
 *   density  = 440 / 160 = 2.75
 *   → 单格 CSS = 90.18 × 94.67
 *
 * 这些值由 `gridMetrics(layout)` 从布局模型推导，支持任意机型。
 */
const DEFAULT_DEVICE = {
  screenW: 1080,
  screenH: 2400,
  dpi: 440,
  sideMarginPx: 44, // 左右各 22px 内边距合计 44，AOSP dynamic_grid 默认
  borderSpacePx: 0, // 256 实测 borderSpace = 0（4×248 = 992 = 工作区宽）
  cellHeightPx: 260.33, // 256 实测
};

export interface GridMetrics {
  /** 单格宽，CSS px */
  cellW: number;
  /** 单格高，CSS px */
  cellH: number;
  /** density（dpi/160） */
  density: number;
}

/** 从布局网格与设备参数推导真实格子尺寸（CSS px）。 */
export function gridMetrics(
  cols: number,
  rows: number,
  device: Partial<typeof DEFAULT_DEVICE> = {},
): GridMetrics {
  const d = { ...DEFAULT_DEVICE, ...device };
  const density = d.dpi / 160;
  const workW = d.screenW - d.sideMarginPx;
  const cellWpx = (workW - d.borderSpacePx * (cols - 1)) / cols;
  const cellHpx = d.cellHeightPx;
  return {
    cellW: cellWpx / density,
    cellH: cellHpx / density,
    density,
  };
}

/**
 * 大文件夹封面渲染 —— 严格按 Lawnchair 大文件夹 PR 的真实规格。
 *
 * 规格（设备实测 + 用户明确给定）：
 *   2×2 → 3 个大图标 + 末位 1 个 4 宫格小预览（记作 3+4）
 *   3×3 → 8 个大图标 + 末位 1 个 4 宫格小预览（记作 8+4）
 *   1×1 → 普通文件夹，按 fallbackPreviewCols 均分预览
 *
 * 也就是说：封面格子总数 = spanX × spanY；
 * 当子项数 > 格子总数时，最后一格变成 2×2 的四宫格，装后 4 个。
 */
const FolderCover: React.FC<{
  children: LayoutItem[];
  spanX: number;
  spanY: number;
  options?: number;
  fallbackPreviewCols: number;
}> = ({ children, spanX, spanY, options = 0, fallbackPreviewCols }) => {
  const tileCells = Math.max(1, Math.round(spanX)) * Math.max(1, Math.round(spanY));
  const isLarge = tileCells > 1;
  const inner = isLarge
    ? getLargeFolderInnerGrid(options, Math.round(spanX), Math.round(spanY))
    : { cols: Math.max(1, Math.min(3, fallbackPreviewCols)), rows: Math.max(1, Math.min(3, fallbackPreviewCols)) };
  const cols = inner.cols;
  const rows = inner.rows;
  const totalCells = cols * rows;
  const overflow = children.length > totalCells;
  // 大图标个数：溢出时留最后一格给四宫格
  const bigCount = overflow ? totalCells - 1 : Math.min(children.length, totalCells);
  const overflowKids = overflow ? children.slice(bigCount, bigCount + 4) : [];

  const previewCols = isLarge ? cols : Math.max(1, Math.min(3, fallbackPreviewCols));

  return (
    <div
      className="grid-folder-container"
      style={{
        gridTemplateColumns: `repeat(${previewCols}, 1fr)`,
        gridTemplateRows: `repeat(${isLarge ? rows : previewCols}, 1fr)`,
        gap: previewCols >= 4 ? "1px" : "2px",
      }}
    >
      {children.slice(0, bigCount).map((child) => (
        <IconGraphic item={child} className="grid-folder-item" key={child.id} />
      ))}
      {overflow && (
        <div className="grid-folder-overflow">
          {[0, 1, 2, 3].map((i) => {
            const kid = overflowKids[i];
            return kid ? (
              <IconGraphic item={kid} className="grid-folder-overflow-item" key={kid.id} />
            ) : (
              <span key={`empty-${i}`} />
            );
          })}
        </div>
      )}
    </div>
  );
};

type ExclusiveCatalogFilter = "all" | AppSourceCategory;

/**
 * 分类页签的标签与提示由 i18n 提供，键名与分类 key 一一对应，
 * 组件内不再持有任何界面文案。
 */
const APP_CATEGORY_KEYS: ExclusiveCatalogFilter[] = ["all", "user", "google", "samsung", "system"];

interface PagesViewProps {
  layout: LauncherLayout;
  folderDisplay: EffectiveFolderDisplayConfig;
  editable?: boolean;
  placedPrimaryKeys?: Set<string>;
  openFolderId: string | null;
  onOpenFolderChange: (folderId: string | null) => void;
  dragSession: PointerDragSession | null;
  hoverTarget: HoverTargetState | null;
  onBeginDrag: (
    origin: "primary" | "donor",
    item: LayoutItem,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
    folderModal?: FolderModalDragContext,
  ) => void;
  onUnwrapFolder?: (folderId: string) => void;
  onResizeGrid?: (edge: GridEdge, delta: 1 | -1) => void;
  onResizeDock?: (edge: DockEdge, delta: 1 | -1) => void;
  onAddScreen?: () => void;
  onRemoveScreen?: (screenRank: number) => void;
  onRenameFolder?: (folderId: string, newTitle: string) => void;
  /** 拖动文件夹右下角把手改尺寸；由布局层校验边界、重叠与分支支持 */
  onResizeFolder?: (folderId: string, spanX: number, spanY: number) => void;
  /** 修改文件夹 options 位标志（如独立内部网格、滚动、封面模式） */
  onUpdateFolderOptions?: (folderId: string, options: number) => void;
}

function catalogAppToDraggableItem(app: InstalledAppSummary, index: number): LayoutItem {
  return {
    kind: "app",
    id: `catalog:${app.packageName}/${app.activityName}:${index}`,
    title: app.title,
    packageName: app.packageName,
    activityName: app.activityName,
    intentUri:
      app.packageName && app.activityName
        ? `#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;launchFlags=0x10200000;component=${app.packageName}/${app.activityName};end`
        : "",
    placement: {
      container: "drawer",
      screenRank: 0,
      cellX: 0,
      cellY: 0,
      spanX: 1,
      spanY: 1,
    },
    iconBytes: app.iconBytes,
    iconUrl: app.iconUrl,
    isWorkProfile: app.isWorkProfile,
  };
}

function isItemAlreadyInPrimary(item: LayoutItem, placedKeys: Set<string> | undefined): boolean {
  if (!placedKeys || placedKeys.size === 0) return false;
  if (item.kind === "folder") {
    return (
      item.children.length > 0 &&
      item.children.every((child) => isItemAlreadyInPrimary(child, placedKeys))
    );
  }
  if (item.kind === "widget" || item.kind === "launcherAction") return false;
  return isAppItemPlaced(item, placedKeys);
}

function attachDragThreshold(
  e: React.PointerEvent<HTMLElement>,
  onStart: (clientX: number, clientY: number, shiftKey: boolean) => void,
  onClick?: () => void,
): void {
  if (e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();

  const startX = e.clientX;
  const startY = e.clientY;
  const pointerId = e.pointerId;
  let started = false;

  const cleanup = (): void => {
    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleUp);
    window.removeEventListener("pointercancel", cleanup);
  };

  const handleMove = (me: PointerEvent): void => {
    if (me.pointerId !== pointerId || started) return;
    if (Math.hypot(me.clientX - startX, me.clientY - startY) >= 5) {
      started = true;
      cleanup();
      onStart(me.clientX, me.clientY, me.shiftKey);
    }
  };

  const handleUp = (ue: PointerEvent): void => {
    if (ue.pointerId !== pointerId) return;
    cleanup();
    if (!started && onClick) {
      onClick();
    }
  };

  window.addEventListener("pointermove", handleMove);
  window.addEventListener("pointerup", handleUp);
  window.addEventListener("pointercancel", cleanup);
}

/**
 * 文件夹尺寸调整把手 —— 拖右下角改文件夹占格。
 *
 * 只在可编辑画布且当前项是文件夹时渲染。指针移动量按单格尺寸换算成行列数，
 * 松手时回调目标尺寸；具体合法性（边界、重叠、分支支持）由布局层校验。
 */
const FolderResizeHandle: React.FC<{
  spanX: number;
  spanY: number;
  metrics: GridMetrics;
  onCommit: (spanX: number, spanY: number) => void;
}> = ({ spanX, spanY, metrics, onCommit }) => {
  const { t } = useI18n();
  const [preview, setPreview] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<{ x: number; y: number; spanX: number; spanY: number } | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLSpanElement>): void => {
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    startRef.current = { x: event.clientX, y: event.clientY, spanX, spanY };
    setPreview({ x: spanX, y: spanY });
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLSpanElement>): void => {
    const start = startRef.current;
    if (!start) return;
    event.stopPropagation();
    const dx = Math.round((event.clientX - start.x) / metrics.cellW);
    const dy = Math.round((event.clientY - start.y) / metrics.cellH);
    setPreview({
      x: Math.max(1, Math.min(FOLDER_MAX_SPAN, start.spanX + dx)),
      y: Math.max(1, Math.min(FOLDER_MAX_SPAN, start.spanY + dy)),
    });
  };

  const finish = (event: React.PointerEvent<HTMLSpanElement>): void => {
    const start = startRef.current;
    if (!start) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const finalSpan = preview ?? { x: start.spanX, y: start.spanY };
    startRef.current = null;
    setPreview(null);
    if (finalSpan.x !== start.spanX || finalSpan.y !== start.spanY) {
      onCommit(finalSpan.x, finalSpan.y);
    }
  };

  return (
    <span
      className="folder-resize-handle"
      role="button"
      tabIndex={0}
      aria-label={t("folder.resizeHandle")}
      title={`${preview?.x ?? spanX}×${preview?.y ?? spanY}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <i className="fas fa-up-right-and-down-left-from-center" aria-hidden="true" />
    </span>
  );
};

const GridAppItem: React.FC<{
  item: LayoutItem;
  origin: "primary" | "donor";
  folderPreviewCols: 2 | 3 | 4 | 5;
  isBeingDragged?: boolean;
  alreadyPlaced?: boolean;
  editable?: boolean;
  onBeginDrag: (
    origin: "primary" | "donor",
    item: LayoutItem,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
  ) => void;
  onOpenFolder: (folderId: string) => void;
  onResizeFolder?: (folderId: string, spanX: number, spanY: number) => void;
  metrics: GridMetrics;
}> = ({
  item,
  origin,
  folderPreviewCols,
  isBeingDragged = false,
  alreadyPlaced = false,
  editable = false,
  onBeginDrag,
  onOpenFolder,
  onResizeFolder,
  metrics,
}) => {
  const { t } = useI18n();
  const classes = ["grid-app"];
  if (item.kind === "widget") classes.push("grid-widget");
  if (item.kind === "folder") classes.push("grid-folder");
  if (alreadyPlaced) classes.push("item-already-placed");
  if (isBeingDragged) classes.push("item-dragging-source");

  const isWidget = item.kind === "widget";
  const inset = isWidget ? 3 : 0;
  const style: CSSProperties = {
    position: "absolute",
    left: item.placement.cellX * metrics.cellW + inset,
    top: item.placement.cellY * metrics.cellH + inset,
    width: item.placement.spanX * metrics.cellW - inset * 2,
    height: item.placement.spanY * metrics.cellH - inset * 2,
  };
  const label = item.kind === "launcherAction" ? "" : item.title;
  const baseTip =
    item.kind === "folder"
      ? t("folder.openHint", {
          name: item.title || t("folder.unnamed"),
          count: item.children.length,
        })
      : isWidget
        ? t("folder.widgetHint", {
            name: label,
            cols: item.placement.spanX,
            rows: item.placement.spanY,
          })
        : item.isWorkProfile
          ? t("folder.workProfileHint", { name: label })
          : label;
  const tooltip = alreadyPlaced ? `${baseTip} — ${t("folder.alreadyOnPrimary")}` : baseTip;
  const maxMini = folderPreviewCols * folderPreviewCols;

  return (
    <div
      className={classes.join(" ")}
      style={style}
      title={tooltip}
      data-item-id={item.id}
      onPointerDown={(e) =>
        attachDragThreshold(
          e,
          (cx, cy, shift) => onBeginDrag(origin, item, cx, cy, shift),
          item.kind === "folder" ? () => onOpenFolder(item.id) : undefined,
        )
      }
    >
      {item.kind === "folder" ? (
        <div className="grid-app-icon">
          <FolderCover
            children={item.children}
            spanX={item.placement.spanX}
            spanY={item.placement.spanY}
            options={item.options}
            fallbackPreviewCols={folderPreviewCols}
          />
          {alreadyPlaced && (
            <span className="placed-check-badge" title={t("folder.allAppsOnPrimary")}>
              <i className="fas fa-check" aria-hidden="true" />
            </span>
          )}
          {editable && onResizeFolder && origin === "primary" && (
            <FolderResizeHandle
              spanX={Math.round(item.placement.spanX)}
              spanY={Math.round(item.placement.spanY)}
              metrics={metrics}
              onCommit={(sx, sy) => onResizeFolder(item.id, sx, sy)}
            />
          )}
        </div>
      ) : isWidget ? (
        <div className="widget-card-body">
          <i className="fas fa-th-large widget-glyph" />
          <span className="widget-provider-name">{label}</span>
          <span className="widget-span-badge">
            {item.placement.spanX}×{item.placement.spanY}
          </span>
        </div>
      ) : (
        <div className="position-relative">
          <IconGraphic item={item} showWorkBadge />
          {alreadyPlaced && (
            <span className="placed-check-badge" title={t("folder.alreadyOnPrimary")}>
              <i className="fas fa-check" aria-hidden="true" />
            </span>
          )}
        </div>
      )}
      {!isWidget && <div className="grid-app-title">{label}</div>}
    </div>
  );
};

interface CellOccupantMeta {
  occupied: boolean;
  canGroup: boolean;
  occupantId?: string;
}

const ScreenCanvas: React.FC<{
  screen: ScreenModel;
  pageNumber: number;
  isDefault: boolean;
  rows: number;
  cols: number;
  folderPreviewCols: 2 | 3 | 4 | 5;
  editable: boolean;
  canDelete: boolean;
  origin: "primary" | "donor";
  placedPrimaryKeys?: Set<string>;
  dragSession: PointerDragSession | null;
  hoverTarget: HoverTargetState | null;
  onBeginDrag: (
    origin: "primary" | "donor",
    item: LayoutItem,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
  ) => void;
  onOpenFolder: (folderId: string) => void;
  onRemoveScreen?: (screenRank: number) => void;
  onResizeFolder?: (folderId: string, spanX: number, spanY: number) => void;
  metrics: GridMetrics;
}> = ({
  screen,
  pageNumber,
  isDefault,
  rows,
  cols,
  folderPreviewCols,
  editable,
  canDelete,
  origin,
  placedPrimaryKeys,
  dragSession,
  hoverTarget,
  onBeginDrag,
  onOpenFolder,
  onRemoveScreen,
  onResizeFolder,
  metrics,
}) => {
  const { t } = useI18n();
  const cellMetaMap = useMemo(() => {
    const map = new Map<string, CellOccupantMeta>();
    for (const item of screen.items) {
      const x0 = Math.floor(item.placement.cellX + 1e-4);
      const y0 = Math.floor(item.placement.cellY + 1e-4);
      const x1 = Math.ceil(
        item.placement.cellX + Math.max(0.5, item.placement.spanX) - 1e-4,
      );
      const y1 = Math.ceil(
        item.placement.cellY + Math.max(0.5, item.placement.spanY) - 1e-4,
      );
      const canGroup = item.kind !== "widget";
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          map.set(`${x}:${y}`, { occupied: true, canGroup, occupantId: item.id });
        }
      }
    }
    return map;
  }, [screen.items]);

  const canDraggedItemGroup = dragSession ? dragSession.item.kind !== "widget" : false;
  const shiftReplaceActive = Boolean(dragSession?.shiftKey);

  const cells: React.ReactNode[] = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const meta = cellMetaMap.get(`${x}:${y}`);
      const isOccupied = Boolean(meta?.occupied);
      const isSelf = Boolean(dragSession && meta?.occupantId === dragSession.item.id);
      const showReplaceHint =
        editable && Boolean(dragSession) && shiftReplaceActive && isOccupied && !isSelf;
      const showCenterFolderHint =
        editable &&
        Boolean(dragSession) &&
        !shiftReplaceActive &&
        canDraggedItemGroup &&
        Boolean(meta?.canGroup) &&
        !isSelf;

      const isHovered =
        editable &&
        Boolean(dragSession) &&
        hoverTarget?.kind === "desktop-cell" &&
        hoverTarget.screenRank === screen.rank &&
        hoverTarget.cellX === x &&
        hoverTarget.cellY === y;

      const cellClasses = ["grid-cell-slot"];
      if (isHovered && hoverTarget) {
        if (!hoverTarget.allowed) {
          cellClasses.push("drop-blocked");
        } else if (hoverTarget.action === "replace") {
          cellClasses.push("drop-replace");
        } else if (hoverTarget.action === "folder-merge") {
          cellClasses.push("drop-folder-merge");
        } else if (
          (hoverTarget.action === "push" || hoverTarget.action === "swap") &&
          hoverTarget.effectiveDirection
        ) {
          cellClasses.push(`drop-push-${hoverTarget.effectiveDirection}`);
        } else {
          cellClasses.push("drop-empty");
        }
      }

      cells.push(
        <div
          key={`${x}:${y}`}
          className={cellClasses.join(" ")}
          style={{
            left: x * metrics.cellW,
            top: y * metrics.cellH,
            width: metrics.cellW,
            height: metrics.cellH,
          }}
          data-cell={`${screen.rank}:${x}:${y}`}
          data-editable={editable ? "true" : "false"}
          data-occupied={isOccupied ? "true" : "false"}
          data-can-group={meta?.canGroup ? "true" : "false"}
          data-occupant-id={meta?.occupantId}
        >
          {showReplaceHint && (
            <div
              className={`cell-center-replace-zone${
                isHovered && hoverTarget?.action === "replace" && hoverTarget.allowed
                  ? " active"
                  : ""
              }`}
            >
              {isHovered && hoverTarget?.action === "replace" && hoverTarget.allowed ? (
                <span className="replace-merge-pill">
                  <i className="fas fa-exchange-alt me-1" />
                  {t("drag.replace")}
                </span>
              ) : (
                <i className="fas fa-exchange-alt" aria-hidden="true" />
              )}
            </div>
          )}
          {showCenterFolderHint && (
            <div
              className={`cell-center-folder-zone${
                isHovered && hoverTarget?.action === "folder-merge" && hoverTarget.allowed
                  ? " active"
                  : ""
              }`}
            >
              {isHovered && hoverTarget?.action === "folder-merge" && hoverTarget.allowed ? (
                <span className="folder-merge-pill">
                  <i className="fas fa-folder-plus me-1" />
                  {t("drag.folder")}
                </span>
              ) : (
                <i className="fas fa-folder-plus" aria-hidden="true" />
              )}
            </div>
          )}
        </div>,
      );
    }
  }

  return (
    <div className="screen-frame" data-screen-rank={screen.rank}>
      <div className="screen-frame-header">
        <span>
          {t("page.pageLabel", { number: pageNumber })}
          {isDefault && (
            <span className="screen-home-badge" title={t("page.defaultHomeScreen")}>
              {t("page.defaultLabel")}
            </span>
          )}
        </span>
        {editable && canDelete && screen.items.length === 0 && onRemoveScreen && (
          <button
            type="button"
            className="screen-delete-btn"
            onClick={() => onRemoveScreen(screen.rank)}
            title={t("page.removeEmpty")}
          >
            <i className="fas fa-trash-alt me-1" aria-hidden="true" />
            {t("page.remove")}
          </button>
        )}
      </div>
      <div className="desktop-container" style={{ backgroundImage: "url(/phone_wallpaper.jpg)" }}>
        <div className="desktop-container-overlay">
          <div
            className={`desktop-grid${dragSession && editable ? " drag-active-surface" : ""}`}
            style={{
              width: cols * metrics.cellW,
              height: rows * metrics.cellH,
              position: "relative",
            }}
          >
            {cells}
            {screen.items.map((item) => (
              <GridAppItem
                key={item.id}
                item={item}
                origin={origin}
                folderPreviewCols={folderPreviewCols}
                isBeingDragged={dragSession?.origin === origin && dragSession.item.id === item.id}
                alreadyPlaced={!editable && isItemAlreadyInPrimary(item, placedPrimaryKeys)}
                editable={editable}
                onBeginDrag={onBeginDrag}
                onOpenFolder={onOpenFolder}
                onResizeFolder={onResizeFolder}
                metrics={metrics}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const PagesView: React.FC<PagesViewProps> = ({
  layout,
  folderDisplay,
  editable = false,
  placedPrimaryKeys,
  openFolderId,
  onOpenFolderChange,
  dragSession,
  hoverTarget,
  onBeginDrag,
  onUnwrapFolder,
  onResizeGrid,
  onResizeDock,
  onAddScreen,
  onRemoveScreen,
  onRenameFolder,
  onResizeFolder,
  onUpdateFolderOptions,
}) => {
  const { t } = useI18n();
  const origin: "primary" | "donor" = editable ? "primary" : "donor";
  // 格子尺寸从布局网格推导，与真机像素级对齐（不写死）
  const metrics = useMemo(
    () => gridMetrics(layout.grid.cols, layout.grid.rows),
    [layout.grid.cols, layout.grid.rows],
  );
  const screens = useMemo(
    () => [...layout.screens].sort((a, b) => a.rank - b.rank),
    [layout.screens],
  );
  const [selectedRank, setSelectedRank] = useState(
    layout.grid.defaultScreenRank || screens[0]?.rank || 0,
  );
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 768px)").matches : false,
  );
  const [appSearch, setAppSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ExclusiveCatalogFilter>("all");
  const stripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 768px)");
    const listener = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    if (!screens.some((s) => s.rank === selectedRank)) {
      setSelectedRank(screens[0]?.rank ?? 0);
    }
  }, [screens, selectedRank]);

  const openFolder = useMemo<FolderItem | undefined>(() => {
    if (!openFolderId) return undefined;
    const allTop = [...screens.flatMap((s) => s.items), ...layout.hotseat];
    return allTop.find(
      (item): item is FolderItem => item.id === openFolderId && item.kind === "folder",
    );
  }, [openFolderId, screens, layout.hotseat]);

  const isFolderHiddenDuringOutsideDrag = Boolean(
    openFolder &&
    dragSession?.folderModal?.folderId === openFolder.id &&
    dragSession.folderModal.exitedBounds,
  );

  const jumpToScreen = (rank: number): void => {
    setSelectedRank(rank);
    if (!isMobile && stripRef.current) {
      const targetEl = stripRef.current.querySelector<HTMLElement>(`[data-screen-rank="${rank}"]`);
      targetEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  const stepScreen = (delta: -1 | 1): void => {
    const idx = screens.findIndex((s) => s.rank === selectedRank);
    const nextIdx = Math.max(0, Math.min(screens.length - 1, idx + delta));
    const target = screens[nextIdx];
    if (target) jumpToScreen(target.rank);
  };

  const visibleScreens = isMobile ? screens.filter((s) => s.rank === selectedRank) : screens;

  const dockSlotMap = useMemo(() => {
    const map = new Map<number, LayoutItem>();
    for (const item of layout.hotseat) {
      map.set(Math.round(item.placement.cellX), item);
    }
    return map;
  }, [layout.hotseat]);

  const searchMatchedCatalog = useMemo(() => {
    const list = layout.appCatalog ?? [];
    const q = appSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (app) => app.title.toLowerCase().includes(q) || app.packageName.toLowerCase().includes(q),
    );
  }, [layout.appCatalog, appSearch]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ExclusiveCatalogFilter, number> = {
      all: searchMatchedCatalog.length,
      user: 0,
      google: 0,
      samsung: 0,
      system: 0,
    };
    for (const app of searchMatchedCatalog) {
      counts[classifyAppPackage(app.packageName)] += 1;
    }
    return counts;
  }, [searchMatchedCatalog]);

  const filteredCatalog = useMemo(() => {
    if (selectedCategory === "all") return searchMatchedCatalog;
    return searchMatchedCatalog.filter(
      (app) => classifyAppPackage(app.packageName) === selectedCategory,
    );
  }, [searchMatchedCatalog, selectedCategory]);

  const totalCatalogCount = layout.appCatalog?.length ?? 0;
  const isCatalogFiltered = Boolean(appSearch.trim()) || selectedCategory !== "all";

  const canShrinkRows = layout.grid.rows > GRID_MIN_ROWS;
  const canExpandRows = layout.grid.rows < GRID_MAX_ROWS;
  const canShrinkCols = layout.grid.cols > GRID_MIN_COLS;
  const canExpandCols = layout.grid.cols < GRID_MAX_COLS;
  const canShrinkDock =
    layout.grid.dockCols > DOCK_MIN_COLS && layout.hotseat.length < layout.grid.dockCols;
  const canExpandDock = layout.grid.dockCols < DOCK_MAX_COLS;

  const isTrashHovered = hoverTarget?.kind === "trash" && hoverTarget.allowed;
  const canDraggedItemGroup = dragSession ? dragSession.item.kind !== "widget" : false;
  const shiftReplaceActive = Boolean(dragSession?.shiftKey);

  const openFolderDims = openFolder
    ? folderDisplay.resolveOpenGrid(openFolder.children.length)
    : { cols: 4, rows: 4 };

  return (
    <div className="pages-view">
      {editable ? (
        dragSession?.origin === "primary" ? (
          <div
            className={`trash-drop-zone${isTrashHovered ? " trash-hovered" : ""}`}
            data-drop-zone="trash"
          >
            <i className="fas fa-trash-alt me-2" />
            {t("page.dropToRemove", {
              name: dragSession.item.title || dragSession.item.kind,
            })}
          </div>
        ) : (
          <div className="editor-gesture-hint">
            <span>
              <i className="fas fa-arrows-alt me-1" />
              {t("page.dragToEdge")}
            </span>
            <span>
              <i className="fas fa-folder-plus me-1" />
              {t("page.dropCenterFolder")}
            </span>
            <span>
              {t("page.shiftDropHint", { key: "Shift" })}
            </span>
            <span>
              <i className="fas fa-folder-open me-1" />
              {t("page.clickFolderToOpen")}
            </span>
          </div>
        )
      ) : (
        <div className="editor-gesture-hint">
          <span>
            <i className="fas fa-hand-rock me-1" aria-hidden="true" />
            {t("page.referenceDragHint")}
          </span>
          <span>
            <i className="fas fa-folder-open me-1" aria-hidden="true" />
            {t("page.referenceFolderHint")}
          </span>
          <span>
            <i className="fas fa-check-circle text-success me-1" aria-hidden="true" />
            {t("page.referencePlacedHint")}
          </span>
        </div>
      )}

      <div className="workspace-matrix">
        {/* Top Full-Width Row Edge Control */}
        {editable && onResizeGrid && (
          <div className="grid-edge-bar grid-edge-horizontal">
            <button
              type="button"
              className="edge-btn"
              disabled={!canShrinkRows}
              onClick={() => onResizeGrid("top", -1)}
              title={t("gridControls.removeRowTop")}
              aria-label={t("gridControls.removeRowTop")}
            >
              <i className="fas fa-minus" aria-hidden="true" />
            </button>
            <span className="edge-label">
              {t("grid.edgeTopLabel", { count: layout.grid.rows })}
            </span>
            <button
              type="button"
              className="edge-btn"
              disabled={!canExpandRows}
              onClick={() => onResizeGrid("top", 1)}
              title={t("gridControls.addRowTop")}
              aria-label={t("gridControls.addRowTop")}
            >
              <i className="fas fa-plus" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="workspace-middle-band">
          {/* Left Almost-Full-Height Column Edge Control */}
          {editable && onResizeGrid && (
            <div className="grid-edge-bar grid-edge-vertical">
              <button
                type="button"
                className="edge-btn"
                disabled={!canExpandCols}
                onClick={() => onResizeGrid("left", 1)}
                title={t("gridControls.addColumnLeft")}
                aria-label={t("gridControls.addColumnLeft")}
              >
                <i className="fas fa-plus" aria-hidden="true" />
              </button>
              <span className="edge-label-vertical">
                {t("grid.edgeColsLabel", { count: layout.grid.cols })}
              </span>
              <button
                type="button"
                className="edge-btn"
                disabled={!canShrinkCols}
                onClick={() => onResizeGrid("left", -1)}
                title={t("gridControls.removeColumnLeft")}
                aria-label={t("gridControls.removeColumnLeft")}
              >
                <i className="fas fa-minus" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Side-by-Side Screens Strip (Desktop) / Single Screen Selector (Mobile) */}
          <div className="screens-strip" ref={stripRef}>
            {visibleScreens.map((screen) => {
              const pageIdx = screens.findIndex((s) => s.rank === screen.rank);
              return (
                <ScreenCanvas
                  key={screen.id}
                  screen={screen}
                  pageNumber={pageIdx + 1}
                  isDefault={screen.rank === layout.grid.defaultScreenRank}
                  rows={layout.grid.rows}
                  cols={layout.grid.cols}
                  folderPreviewCols={folderDisplay.previewGridCols}
                  editable={editable}
                  canDelete={screens.length > 1}
                  origin={origin}
                  placedPrimaryKeys={placedPrimaryKeys}
                  dragSession={dragSession}
                  hoverTarget={hoverTarget}
                  onBeginDrag={onBeginDrag}
                  onOpenFolder={onOpenFolderChange}
                  onRemoveScreen={onRemoveScreen}
                  onResizeFolder={onResizeFolder}
                  metrics={metrics}
                />
              );
            })}
          </div>

          {/* Right Almost-Full-Height Column Edge Control */}
          {editable && onResizeGrid && (
            <div className="grid-edge-bar grid-edge-vertical">
              <button
                type="button"
                className="edge-btn"
                disabled={!canExpandCols}
                onClick={() => onResizeGrid("right", 1)}
                title={t("gridControls.addColumnRight")}
                aria-label={t("gridControls.addColumnRight")}
              >
                <i className="fas fa-plus" aria-hidden="true" />
              </button>
              <span className="edge-label-vertical">
                {t("grid.edgeColsLabel", { count: layout.grid.cols })}
              </span>
              <button
                type="button"
                className="edge-btn"
                disabled={!canShrinkCols}
                onClick={() => onResizeGrid("right", -1)}
                title={t("gridControls.removeColumnRight")}
                aria-label={t("gridControls.removeColumnRight")}
              >
                <i className="fas fa-minus" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Full-Width Row Edge Control */}
        {editable && onResizeGrid && (
          <div className="grid-edge-bar grid-edge-horizontal">
            <button
              type="button"
              className="edge-btn"
              disabled={!canShrinkRows}
              onClick={() => onResizeGrid("bottom", -1)}
              title={t("gridControls.removeRowBottom")}
              aria-label={t("gridControls.removeRowBottom")}
            >
              <i className="fas fa-minus" aria-hidden="true" />
            </button>
            <span className="edge-label">
              {t("grid.edgeBottomLabel", { count: layout.grid.rows })}
            </span>
            <button
              type="button"
              className="edge-btn"
              disabled={!canExpandRows}
              onClick={() => onResizeGrid("bottom", 1)}
              title={t("gridControls.addRowBottom")}
              aria-label={t("gridControls.addRowBottom")}
            >
              <i className="fas fa-plus" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Shared Hotseat / Dock with Left & Right Expand/Shrink Controls */}
      <div className="dock-band">
        {editable && onResizeDock && (
          <div className="dock-edge-controls">
            <button
              type="button"
              className="edge-btn"
              disabled={!canExpandDock}
              onClick={() => onResizeDock("left", 1)}
              title={t("gridControls.addDockLeft")}
              aria-label={t("gridControls.addDockLeft")}
            >
              <i className="fas fa-plus" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="edge-btn"
              disabled={!canShrinkDock}
              onClick={() => onResizeDock("left", -1)}
              title={t("gridControls.removeDockLeft")}
              aria-label={t("gridControls.removeDockLeft")}
            >
              <i className="fas fa-minus" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="dock-surface" style={{ backgroundImage: "url(/phone_wallpaper.jpg)" }}>
          <div className="dock-surface-overlay">
            <DockArrow />
            <div
              className={`desktop-grid drawer-grid${dragSession && editable ? " drag-active-surface" : ""}`}
              style={{
                width: layout.grid.dockCols * metrics.cellW,
                height: metrics.cellH,
                position: "relative",
              }}
            >
              {Array.from({ length: layout.grid.dockCols }, (_, slot) => {
                const slotItem = dockSlotMap.get(slot);
                const isOccupied = Boolean(slotItem);
                const canGroup = Boolean(slotItem && slotItem.kind !== "widget");
                const isSelf = Boolean(dragSession && slotItem?.id === dragSession.item.id);
                const showReplaceHint =
                  editable && Boolean(dragSession) && shiftReplaceActive && isOccupied && !isSelf;
                const showCenterFolderHint =
                  editable &&
                  Boolean(dragSession) &&
                  !shiftReplaceActive &&
                  canDraggedItemGroup &&
                  canGroup &&
                  !isSelf;

                const isHovered =
                  editable &&
                  Boolean(dragSession) &&
                  hoverTarget?.kind === "dock-slot" &&
                  hoverTarget.slot === slot;
                const slotClasses = ["grid-cell-slot"];
                if (isHovered && hoverTarget) {
                  if (!hoverTarget.allowed) {
                    slotClasses.push("drop-blocked");
                  } else if (hoverTarget.action === "replace") {
                    slotClasses.push("drop-replace");
                  } else if (hoverTarget.action === "folder-merge") {
                    slotClasses.push("drop-folder-merge");
                  } else if (
                    (hoverTarget.action === "push" || hoverTarget.action === "swap") &&
                    hoverTarget.effectiveDirection
                  ) {
                    slotClasses.push(`drop-push-${hoverTarget.effectiveDirection}`);
                  } else {
                    slotClasses.push("drop-empty");
                  }
                }
                return (
                  <div
                    key={`dock-slot-${slot}`}
                    className={slotClasses.join(" ")}
                    style={{
                      left: slot * metrics.cellW,
                      top: 0,
                      width: metrics.cellW,
                      height: metrics.cellH,
                    }}
                    data-dock-slot={slot}
                    data-editable={editable ? "true" : "false"}
                    data-occupied={isOccupied ? "true" : "false"}
                    data-can-group={canGroup ? "true" : "false"}
                    data-occupant-id={slotItem?.id}
                  >
                    {showReplaceHint && (
                      <div
                        className={`cell-center-replace-zone${
                          isHovered && hoverTarget?.action === "replace" && hoverTarget.allowed
                            ? " active"
                            : ""
                        }`}
                      >
                        {isHovered && hoverTarget?.action === "replace" && hoverTarget.allowed ? (
                          <span className="replace-merge-pill">
                            <i className="fas fa-exchange-alt me-1" />
                            {t("drag.replace")}
                          </span>
                        ) : (
                          <i className="fas fa-exchange-alt" aria-hidden="true" />
                        )}
                      </div>
                    )}
                    {showCenterFolderHint && (
                      <div
                        className={`cell-center-folder-zone${
                          isHovered && hoverTarget?.action === "folder-merge" && hoverTarget.allowed
                            ? " active"
                            : ""
                        }`}
                      >
                        {isHovered &&
                        hoverTarget?.action === "folder-merge" &&
                        hoverTarget.allowed ? (
                          <span className="folder-merge-pill">
                            <i className="fas fa-folder-plus me-1" />
                            {t("drag.folder")}
                          </span>
                        ) : (
                          <i className="fas fa-folder-plus" aria-hidden="true" />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {layout.hotseat.map((item) => (
                <GridAppItem
                  key={item.id}
                  item={item}
                  origin={origin}
                  folderPreviewCols={folderDisplay.previewGridCols}
                  isBeingDragged={dragSession?.origin === origin && dragSession.item.id === item.id}
                  alreadyPlaced={!editable && isItemAlreadyInPrimary(item, placedPrimaryKeys)}
                  onBeginDrag={onBeginDrag}
                  onOpenFolder={onOpenFolderChange}
                  metrics={metrics}
                />
              ))}
            </div>
            <div className="dock-caption">
              {t("grid.dockCaption", { count: layout.grid.dockCols })}
            </div>
          </div>
        </div>

        {editable && onResizeDock && (
          <div className="dock-edge-controls">
            <button
              type="button"
              className="edge-btn"
              disabled={!canExpandDock}
              onClick={() => onResizeDock("right", 1)}
              title={t("gridControls.addDockRight")}
              aria-label={t("gridControls.addDockRight")}
            >
              <i className="fas fa-plus" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="edge-btn"
              disabled={!canShrinkDock}
              onClick={() => onResizeDock("right", -1)}
              title={t("gridControls.removeDockRight")}
              aria-label={t("gridControls.removeDockRight")}
            >
              <i className="fas fa-minus" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Screen Navigation Bar + Arrows + Add Page */}
      <div className="screen-nav-bar">
        <div className="btn-group">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => stepScreen(-1)}
            disabled={selectedRank === screens[0]?.rank}
            aria-label={t("page.previousScreen")}
          >
            <i className="fas fa-chevron-left" aria-hidden="true" />
          </button>
          {screens.map((screen, index) => (
            <button
              key={screen.id}
              type="button"
              className={`btn btn-sm ${
                screen.rank === selectedRank ? "btn-primary active" : "btn-outline-primary"
              }`}
              onClick={() => jumpToScreen(screen.rank)}
            >
              {index + 1}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => stepScreen(1)}
            disabled={selectedRank === screens[screens.length - 1]?.rank}
            aria-label={t("page.nextScreen")}
          >
            <i className="fas fa-chevron-right" aria-hidden="true" />
          </button>
        </div>

        {editable && onAddScreen && (
          <button
            type="button"
            className="btn btn-sm btn-outline-primary ms-2"
            onClick={onAddScreen}
          >
            <i className="fas fa-plus me-1" aria-hidden="true" />
            {t("page.add")}
          </button>
        )}
      </div>

      {/* Collapsible App Drawer / Installed Apps Catalog */}
      {layout.appCatalog && totalCatalogCount > 0 && (
        <details className="app-catalog-drawer mt-3">
          <summary>
            {isCatalogFiltered
              ? t("catalog.summaryFiltered", {
                  shown: filteredCatalog.length,
                  total: totalCatalogCount,
                })
              : t("catalog.summaryAll", { count: totalCatalogCount })}
          </summary>
          <div className="app-catalog-body">
            <div className="app-catalog-toolbar mb-2">
              <input
                type="search"
                className="form-control form-control-sm app-catalog-search"
                placeholder={t("catalog.searchPlaceholder")}
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
              />
              <div className="app-filter-chips" role="tablist" aria-label={t("catalog.filterAria")}>
                {APP_CATEGORY_KEYS.map((key) => {
                  const isActive = selectedCategory === key;
                  const count = categoryCounts[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`app-filter-chip${isActive ? " active" : ""}`}
                      title={t(`categories.${key}Tooltip`)}
                      onClick={() => setSelectedCategory(key)}
                    >
                      {t(`categories.${key}`)} <span className="chip-count">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="app-catalog-grid">
              {filteredCatalog.map((app, idx) => {
                const draggableItem = catalogAppToDraggableItem(app, idx);
                const alreadyPlaced = isAppItemPlaced(draggableItem, placedPrimaryKeys);
                return (
                  <div
                    key={`${app.packageName}/${app.activityName}:${app.isWorkProfile ? "w" : "m"}`}
                    className={`app-catalog-chip${alreadyPlaced ? " item-already-placed" : ""}`}
                    onPointerDown={(e) =>
                      attachDragThreshold(e, (cx, cy, shift) =>
                        onBeginDrag("donor", draggableItem, cx, cy, shift),
                      )
                    }
                    title={
                      alreadyPlaced
                        ? `${app.title} (${t("folder.alreadyOnPrimary")})\n${app.packageName}`
                        : `${app.title}\n${app.packageName}`
                    }
                  >
                    <IconGraphic item={draggableItem} className="catalog-chip-icon" showWorkBadge />
                    <span className="catalog-chip-label">{app.title}</span>
                    {alreadyPlaced && (
                      <span className="catalog-placed-pill" title={t("folder.alreadyOnPrimary")}>
                        <i className="fas fa-check" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </details>
      )}

      {/* Open Folder Modal */}
      {openFolder && (
        <FolderModal
          folder={openFolder}
          openGridCols={openFolderDims.cols}
          openGridRows={openFolderDims.rows}
          gridModeLabel={folderDisplay.summaryLabel}
          readOnly={!editable}
          isHiddenForOutsideDrag={isFolderHiddenDuringOutsideDrag}
          draggingItemId={dragSession?.origin === origin ? dragSession.item.id : undefined}
          hoverTarget={hoverTarget}
          placedPrimaryKeys={placedPrimaryKeys}
          onClose={() => onOpenFolderChange(null)}
          onRename={onRenameFolder}
          onResizeFolder={onResizeFolder}
          onUpdateFolderOptions={onUpdateFolderOptions}
          onUnwrapSingle={onUnwrapFolder}
          onBeginPointerDrag={(child, cx, cy, shift, cardBounds) =>
            onBeginDrag(origin, child, cx, cy, shift, {
              folderId: openFolder.id,
              cardRect: cardBounds,
              exitedBounds: isIconFullyOutsideRect(cx, cy, cardBounds),
            })
          }
        />
      )}
    </div>
  );
};

export default PagesView;
