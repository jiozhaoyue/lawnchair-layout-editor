import React, { useRef } from "react";
import { isAppItemPlaced } from "../core/editor/layoutOperations";
import {
  FLAG_LARGE_FOLDER,
  FLAG_LARGE_FOLDER_HIDE_SCROLL_BAR,
  FLAG_LARGE_FOLDER_SCROLL,
  FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL,
  LARGE_FOLDER_MAX_INNER_GRID,
  getLargeFolderInnerGrid,
  setLargeFolderInnerGrid,
} from "../core/lawnchair/parser";
import type { FolderItem, LayoutItem } from "../core/model/types";
import { useI18n } from "../i18n/I18nProvider";
import { IconGraphic } from "./IconGraphic";
import type { FolderCardBounds, HoverTargetState } from "./PointerDragLayer";

interface FolderModalProps {
  folder: FolderItem;
  openGridCols: number;
  openGridRows: number;
  gridModeLabel?: string;
  readOnly?: boolean;
  isHiddenForOutsideDrag?: boolean;
  draggingItemId?: string;
  hoverTarget: HoverTargetState | null;
  placedPrimaryKeys?: Set<string>;
  onClose: () => void;
  onRename?: (folderId: string, newTitle: string) => void;
  onUnwrapSingle?: (folderId: string) => void;
  onResizeFolder?: (folderId: string, spanX: number, spanY: number) => void;
  onUpdateFolderOptions?: (folderId: string, options: number) => void;
  onBeginPointerDrag: (
    item: LayoutItem,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
    cardBounds: FolderCardBounds,
  ) => void;
}

const FolderModal: React.FC<FolderModalProps> = ({
  folder,
  openGridCols,
  openGridRows,
  gridModeLabel,
  readOnly = false,
  isHiddenForOutsideDrag = false,
  draggingItemId,
  hoverTarget,
  placedPrimaryKeys,
  onClose,
  onRename,
  onUnwrapSingle,
  onResizeFolder,
  onUpdateFolderOptions,
  onBeginPointerDrag,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const { t, locale } = useI18n();
  const isZh = locale === "zh-CN";
  const FLAG_COVER_MODE = 0x10;
  const rawOptions = folder.options ?? 0;
  const spanX = Math.max(1, Math.round(folder.placement.spanX || 1));
  const spanY = Math.max(1, Math.round(folder.placement.spanY || 1));
  const isLargeTile = spanX * spanY > 1;
  const innerGrid = getLargeFolderInnerGrid(rawOptions, spanX, spanY);
  const isScroll = (rawOptions & FLAG_LARGE_FOLDER_SCROLL) !== 0;
  const isHorizontal = (rawOptions & FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL) !== 0;
  const hideScrollBar = (rawOptions & FLAG_LARGE_FOLDER_HIDE_SCROLL_BAR) !== 0;
  const isCoverMode = (rawOptions & FLAG_COVER_MODE) !== 0;
  const toggleBit = (flag: number, enabled: boolean): number =>
    enabled ? rawOptions | flag : rawOptions & ~flag;
  const pendingRef = useRef<{
    item: LayoutItem;
    startX: number;
    startY: number;
    pointerId: number;
  } | null>(null);

  const cols = Math.max(1, Math.min(7, openGridCols));
  const rows = Math.max(1, Math.min(7, openGridRows));
  const pageSize = Math.max(1, cols * rows);
  const totalPages = Math.max(1, Math.ceil(folder.children.length / pageSize));
  const modalMaxWidth = Math.min(620, Math.max(336, cols * 78 + 44));
  const showUnwrapSingle = !readOnly && folder.children.length === 1 && Boolean(onUnwrapSingle);
  const showSubheader = Boolean(gridModeLabel) || showUnwrapSingle;

  return (
    <div
      className={`folder-modal-backdrop${
        isHiddenForOutsideDrag ? " folder-hidden-during-drag" : ""
      }`}
      onClick={onClose}
    >
      <div
        ref={cardRef}
        className="folder-modal-card"
        style={{ width: `min(${modalMaxWidth}px, 94vw)` }}
        data-drop-zone={!readOnly ? "folder-interior" : undefined}
        data-folder-id={!readOnly ? folder.id : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="folder-modal-header">
          {readOnly ? (
            <h5 className="folder-title-readonly mb-0">
              {folder.title || t("folder.unnamed")}
            </h5>
          ) : (
            <input
              type="text"
              className="folder-title-input"
              aria-label={t("folder.nameAria")}
              placeholder={t("folder.unnamed")}
              value={folder.title}
              onChange={(e) => onRename?.(folder.id, e.target.value)}
            />
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-light folder-close-btn"
            onClick={onClose}
            aria-label={t("folder.close")}
          >
            <i className="fas fa-times" aria-hidden="true" />
          </button>
        </div>

        {showSubheader && (
          <div className="folder-modal-subheader">
            {gridModeLabel && (
              <span className="folder-grid-pill" title={t("folder.gridPillTitle")}>
                <i className="fas fa-th me-1" aria-hidden="true" />
                {t("folder.gridPill", { cols, rows })}
              </span>
            )}
            {showUnwrapSingle && onUnwrapSingle && (
              <button
                type="button"
                className="btn btn-sm btn-outline-info"
                onClick={() => {
                  onUnwrapSingle(folder.id);
                  onClose();
                }}
                title={t("folder.unwrapSingleTitle")}
              >
                <i className="fas fa-compress-arrows-alt me-1" aria-hidden="true" />
                {t("folder.unwrapSingle")}
              </button>
            )}
          </div>
        )}

        {!readOnly && (onResizeFolder || onUpdateFolderOptions) && (
          <div
            className="px-3 py-2 mb-2 rounded small d-flex flex-column gap-2"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
          >
            {onResizeFolder && (
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="text-muted">{isZh ? "占格尺寸:" : "Tile span:"}</span>
                {([1, 2, 3, 4] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`btn btn-sm py-0 px-2 ${spanX === s && spanY === s ? "btn-primary" : "btn-outline-secondary"}`}
                    onClick={() => onResizeFolder(folder.id, s, s)}
                  >
                    {s}×{s}
                  </button>
                ))}
                <span className="text-muted ms-auto">
                  {spanX}×{spanY}
                </span>
              </div>
            )}
            {onUpdateFolderOptions && isLargeTile && (
              <>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className="text-muted">{isZh ? "内部网格(独立):" : "Inner grid:"}</span>
                  {(
                    [
                      [2, 2],
                      [3, 3],
                      [3, 4],
                      [4, 4],
                      [4, 5],
                      [5, 5],
                    ] as const
                  ).map(([c, r]) => (
                    <button
                      key={`${c}x${r}`}
                      type="button"
                      className={`btn btn-sm py-0 px-2 ${innerGrid.cols === c && innerGrid.rows === r ? "btn-info" : "btn-outline-secondary"}`}
                      onClick={() =>
                        onUpdateFolderOptions(
                          folder.id,
                          setLargeFolderInnerGrid(rawOptions | FLAG_LARGE_FOLDER, c, r),
                        )
                      }
                    >
                      {c}×{r}
                    </button>
                  ))}
                  <label className="d-inline-flex align-items-center gap-1 ms-auto mb-0">
                    <input
                      type="number"
                      className="form-control form-control-sm py-0 px-1 text-center"
                      style={{ width: 42 }}
                      min={1}
                      max={LARGE_FOLDER_MAX_INNER_GRID}
                      value={innerGrid.cols}
                      onChange={(e) =>
                        onUpdateFolderOptions(
                          folder.id,
                          setLargeFolderInnerGrid(rawOptions | FLAG_LARGE_FOLDER, Number(e.target.value) || 1, innerGrid.rows),
                        )
                      }
                    />
                    ×
                    <input
                      type="number"
                      className="form-control form-control-sm py-0 px-1 text-center"
                      style={{ width: 42 }}
                      min={1}
                      max={LARGE_FOLDER_MAX_INNER_GRID}
                      value={innerGrid.rows}
                      onChange={(e) =>
                        onUpdateFolderOptions(
                          folder.id,
                          setLargeFolderInnerGrid(rawOptions | FLAG_LARGE_FOLDER, innerGrid.cols, Number(e.target.value) || 1),
                        )
                      }
                    />
                  </label>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <label className="export-checkbox mb-0">
                    <input
                      type="checkbox"
                      checked={isScroll}
                      onChange={(e) =>
                        onUpdateFolderOptions(folder.id, toggleBit(FLAG_LARGE_FOLDER_SCROLL, e.target.checked))
                      }
                    />
                    {isZh ? "内滚动" : "Scroll inside"}
                  </label>
                  {isScroll && (
                    <>
                      <label className="export-checkbox mb-0">
                        <input
                          type="checkbox"
                          checked={isHorizontal}
                          onChange={(e) =>
                            onUpdateFolderOptions(folder.id, toggleBit(FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL, e.target.checked))
                          }
                        />
                        {isZh ? "横向翻页" : "Horizontal"}
                      </label>
                      <label className="export-checkbox mb-0">
                        <input
                          type="checkbox"
                          checked={!hideScrollBar}
                          onChange={(e) =>
                            onUpdateFolderOptions(folder.id, toggleBit(FLAG_LARGE_FOLDER_HIDE_SCROLL_BAR, !e.target.checked))
                          }
                        />
                        {isZh ? "滚动条" : "Scrollbar"}
                      </label>
                    </>
                  )}
                  <label className="export-checkbox mb-0">
                    <input
                      type="checkbox"
                      checked={isCoverMode}
                      onChange={(e) =>
                        onUpdateFolderOptions(folder.id, toggleBit(FLAG_COVER_MODE, e.target.checked))
                      }
                    />
                    {isZh ? "封面模式" : "Cover mode"}
                  </label>
                  <span className="text-muted ms-auto" style={{ fontSize: "0.7rem" }}>
                    opt=0x{(rawOptions >>> 0).toString(16)}
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        <div className="folder-modal-hints">
          {readOnly ? (
            <>
              <span>
                <i className="fas fa-hand-rock me-1" />
                {t("folder.hintDragOutside")}
              </span>
              <span>
                <i className="fas fa-times-circle me-1" />
                {t("folder.hintEscCancel", { key: "Esc" })}
              </span>
            </>
          ) : (
            <>
              <span>
                <i className="fas fa-pen me-1" />
                {t("folder.hintEditTitle")}
              </span>
              <span>
                <i className="fas fa-arrows-alt me-1" />
                {t("folder.hintReorder")}
              </span>
              <span>
                <i className="fas fa-external-link-alt me-1" />
                {t("folder.hintDragToScreen", { key: "Esc" })}
              </span>
            </>
          )}
        </div>

        <div
          className="folder-modal-pages"
          data-drop-zone={!readOnly ? "folder-interior" : undefined}
          data-folder-id={!readOnly ? folder.id : undefined}
        >
          {Array.from({ length: totalPages }, (_, pageIdx) => {
            const startIdx = pageIdx * pageSize;
            const pageItems = folder.children.slice(startIdx, startIdx + pageSize);

            return (
              <div key={`folder-page-${pageIdx}`} className="folder-page-section">
                {totalPages > 1 && (
                  <div className="folder-page-divider">
                    {t("folder.pageDivider", {
                      page: pageIdx + 1,
                      total: totalPages,
                      cols,
                      rows,
                    })}
                  </div>
                )}
                <div
                  className="folder-modal-grid"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                  data-drop-zone={!readOnly ? "folder-interior" : undefined}
                  data-folder-id={!readOnly ? folder.id : undefined}
                >
                  {pageItems.map((child, localIdx) => {
                    const idx = startIdx + localIdx;
                    const alreadyPlaced = readOnly && isAppItemPlaced(child, placedPrimaryKeys);
                    const isBeingDragged = draggingItemId === child.id;
                    const isDropBefore =
                      !readOnly &&
                      !isHiddenForOutsideDrag &&
                      hoverTarget?.kind === "folder-item" &&
                      hoverTarget.folderId === folder.id &&
                      hoverTarget.folderItemIndex === idx;

                    return (
                      <div
                        key={child.id}
                        className={`folder-modal-item${isDropBefore ? " drop-before" : ""}${
                          alreadyPlaced ? " item-already-placed" : ""
                        }${isBeingDragged ? " item-dragging-source" : ""}`}
                        data-folder-id={!readOnly ? folder.id : undefined}
                        data-folder-child-index={!readOnly ? idx : undefined}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          pendingRef.current = {
                            item: child,
                            startX: e.clientX,
                            startY: e.clientY,
                            pointerId: e.pointerId,
                          };
                          const onMove = (me: PointerEvent) => {
                            const p = pendingRef.current;
                            if (!p || me.pointerId !== p.pointerId) return;
                            if (Math.hypot(me.clientX - p.startX, me.clientY - p.startY) >= 5) {
                              pendingRef.current = null;
                              window.removeEventListener("pointermove", onMove);
                              window.removeEventListener("pointerup", onUp);
                              const rawRect = cardRef.current?.getBoundingClientRect();
                              const bounds: FolderCardBounds = rawRect
                                ? {
                                    left: rawRect.left,
                                    top: rawRect.top,
                                    right: rawRect.right,
                                    bottom: rawRect.bottom,
                                  }
                                : { left: 0, top: 0, right: 0, bottom: 0 };
                              onBeginPointerDrag(
                                p.item,
                                me.clientX,
                                me.clientY,
                                me.shiftKey,
                                bounds,
                              );
                            }
                          };
                          const onUp = () => {
                            pendingRef.current = null;
                            window.removeEventListener("pointermove", onMove);
                            window.removeEventListener("pointerup", onUp);
                          };
                          window.addEventListener("pointermove", onMove);
                          window.addEventListener("pointerup", onUp);
                        }}
                        title={
                          alreadyPlaced
                            ? `${child.title} (${t("folder.alreadyOnPrimary")})`
                            : child.isWorkProfile
                              ? t("folder.workProfileHint", { name: child.title })
                              : child.title
                        }
                      >
                        <div className="position-relative">
                          <IconGraphic item={child} showWorkBadge />
                          {alreadyPlaced && (
                            <span className="placed-check-badge" title={t("folder.alreadyOnPrimary")}>
                              <i className="fas fa-check" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="grid-app-title">{child.title}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FolderModal;
