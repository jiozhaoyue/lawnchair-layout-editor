import React, { useRef, useState } from "react";
import type { LauncherLayout } from "../core/model/types";
import { auditLayout } from "../core/transform/transposeLayout";

export interface GridforkConfig {
  schemaVersion: 1;
  wallpaper: {
    scrolling: boolean;
    parallaxMode: "STANDARD" | "FIXED_STEP" | "EDGE_TO_EDGE" | "CENTER_LOCKED";
    widthMultiplier: number;
    stepPerPage: number;
    minParallaxSpan: number;
    initialXOffset: number;
    verticalOffset: number;
    reverseScroll: boolean;
    liveForceScroll: boolean;
    smoothAnimation: boolean;
    dimOpacity: number;
    zoomAmount: number;
    scaleMode: "PANORAMA" | "CROP" | "FIT" | "STRETCH";
    playbackSpeed: number;
    mute: boolean;
    pauseOnHidden: boolean;
  };
  adaptive: {
    orientationPolicy: "AUTO_ROTATE" | "SYSTEM" | "PORTRAIT" | "LANDSCAPE";
    layoutMode: "AUTO_TRANSPOSE" | "DUAL_PROFILE" | "SAME";
    transitionStyle: "FADE_SCALE" | "FADE" | "SLIDE" | "NONE";
    transitionDurationMs: number;
    landscapeCols: number;
    landscapeRows: number;
    landscapeHotseat: number;
    landscapeIconSizeFactor: number;
    landscapeLabelSizeFactor: number;
  };
  folders: {
    defaultInnerCols: number;
    defaultInnerRows: number;
    cornerRadiusFactor: number;
    openSinglePage: boolean;
    hidePageIndicator: boolean;
  };
}

export const DEFAULT_GRIDFORK_CONFIG: GridforkConfig = {
  schemaVersion: 1,
  wallpaper: {
    scrolling: true,
    parallaxMode: "STANDARD",
    widthMultiplier: 2.0,
    stepPerPage: 1.0,
    minParallaxSpan: 4,
    initialXOffset: 0.0,
    verticalOffset: 0.5,
    reverseScroll: false,
    liveForceScroll: true,
    smoothAnimation: true,
    dimOpacity: 0.0,
    zoomAmount: 0.125,
    scaleMode: "PANORAMA",
    playbackSpeed: 1.0,
    mute: true,
    pauseOnHidden: true,
  },
  adaptive: {
    orientationPolicy: "AUTO_ROTATE",
    layoutMode: "AUTO_TRANSPOSE",
    transitionStyle: "FADE_SCALE",
    transitionDurationMs: 260,
    landscapeCols: 10,
    landscapeRows: 6,
    landscapeHotseat: 10,
    landscapeIconSizeFactor: 1.0,
    landscapeLabelSizeFactor: 1.0,
  },
  folders: {
    defaultInnerCols: 3,
    defaultInnerRows: 3,
    cornerRadiusFactor: 0.3,
    openSinglePage: true,
    hidePageIndicator: false,
  },
};

interface GridforkStudioPanelProps {
  layout: LauncherLayout;
  config: GridforkConfig;
  onChangeConfig: (next: GridforkConfig) => void;
  onTranspose: (rows: number, cols: number, hotseat: number) => void;
  isZh: boolean;
}

const GridforkStudioPanel: React.FC<GridforkStudioPanelProps> = ({
  layout,
  config,
  onChangeConfig,
  onTranspose,
  isZh,
}) => {
  const [wpPreviewUrl, setWpPreviewUrl] = useState<string>("");
  const [deviceWidthPx, setDeviceWidthPx] = useState<number>(1240);
  const [showAudit, setShowAudit] = useState<boolean>(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const wp = config.wallpaper;
  const ad = config.adaptive;
  const fd = config.folders;
  const audit = auditLayout(layout);

  const computedWidthPx = Math.min(16384, Math.round(deviceWidthPx * wp.widthMultiplier));
  const safeMaxMult = Math.max(1, Math.min(8, 16384 / Math.max(1, deviceWidthPx)));
  const pageCount = Math.max(2, Math.min(20, Math.max(layout.screens.length, wp.minParallaxSpan)));
  const viewportPct = Math.max(12.5, Math.min(100, 100 / Math.max(1, wp.widthMultiplier)));
  const travelPct = Math.max(0, 100 - viewportPct);

  const updateWp = (patch: Partial<GridforkConfig["wallpaper"]>): void =>
    onChangeConfig({ ...config, wallpaper: { ...wp, ...patch } });
  const updateAd = (patch: Partial<GridforkConfig["adaptive"]>): void =>
    onChangeConfig({ ...config, adaptive: { ...ad, ...patch } });
  const updateFd = (patch: Partial<GridforkConfig["folders"]>): void =>
    onChangeConfig({ ...config, folders: { ...fd, ...patch } });

  const handleExportJson = (): void => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gridfork-config.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Partial<GridforkConfig>;
      onChangeConfig({
        schemaVersion: 1,
        wallpaper: { ...DEFAULT_GRIDFORK_CONFIG.wallpaper, ...(parsed.wallpaper ?? {}) },
        adaptive: { ...DEFAULT_GRIDFORK_CONFIG.adaptive, ...(parsed.adaptive ?? {}) },
        folders: { ...DEFAULT_GRIDFORK_CONFIG.folders, ...(parsed.folders ?? {}) },
      });
    } catch {
      // ignore invalid JSON
    }
    e.target.value = "";
  };

  const handlePickWallpaper = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (wpPreviewUrl) URL.revokeObjectURL(wpPreviewUrl);
    setWpPreviewUrl(URL.createObjectURL(file));
    e.target.value = "";
  };

  return (
    <details className="mt-3 border rounded p-2" style={{ borderColor: "rgba(255,255,255,0.12)" }}>
      <summary className="fw-semibold" style={{ cursor: "pointer" }}>
        <i className="fas fa-sliders-h me-2" aria-hidden="true" />
        {isZh
          ? "Gridfork 工作台（壁纸视差 · 横竖屏转置 · 自检审计）"
          : "Gridfork Studio (Wallpaper Parallax · Orientation Transpose · Audit)"}
        <span
          className={`badge ms-2 ${audit.ok ? "bg-success" : "bg-danger"}`}
          style={{ fontSize: "0.7rem" }}
        >
          {audit.issues.length === 0
            ? isZh
              ? "全绿"
              : "Clean"
            : isZh
              ? `${audit.issues.length} 项提示`
              : `${audit.issues.length} notices`}
        </span>
      </summary>

      <div className="mt-3 d-flex flex-column gap-3">
        {/* Wallpaper Parallax Visual Simulator */}
        <section>
          <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
            <strong className="small">
              {isZh ? "壁纸宽度与每页位移模拟" : "Wallpaper Width & Per-Page Parallax Simulator"}
            </strong>
            <span className="small text-muted">
              {computedWidthPx} px ({wp.widthMultiplier.toFixed(2)}× ·{" "}
              {isZh ? `安全上限 ${safeMaxMult.toFixed(1)}×` : `safe max ${safeMaxMult.toFixed(1)}×`})
            </span>
          </div>

          <div
            className="position-relative rounded overflow-hidden mb-2"
            style={{
              height: 68,
              background: wpPreviewUrl
                ? `rgba(0,0,0,${wp.dimOpacity}) url("${wpPreviewUrl}") center ${wp.verticalOffset * 100}% / cover`
                : "linear-gradient(90deg, #1b2436 0%, #263a5c 50%, #1c2c3f 100%)",
              backgroundBlendMode: wpPreviewUrl ? "darken" : undefined,
              border: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            {Array.from({ length: pageCount }, (_, i) => {
              const p = pageCount <= 1 ? 0 : i / (pageCount - 1);
              let off =
                wp.parallaxMode === "CENTER_LOCKED"
                  ? 0.5
                  : Math.max(0, Math.min(1, wp.initialXOffset + p * wp.stepPerPage));
              if (wp.reverseScroll) off = 1 - off;
              const leftPct = off * travelPct;
              const edge = i === 0 || i === pageCount - 1;
              return (
                <div
                  key={i}
                  title={`Page ${i + 1}: x=${(off * 100).toFixed(0)}%`}
                  style={{
                    position: "absolute",
                    top: 6,
                    bottom: 6,
                    left: `${leftPct}%`,
                    width: `${viewportPct}%`,
                    borderRadius: 6,
                    border: edge
                      ? "2px solid rgba(99, 179, 237, 0.95)"
                      : "1px solid rgba(160, 196, 255, 0.45)",
                    background: edge ? "rgba(99, 179, 237, 0.16)" : "rgba(160, 196, 255, 0.08)",
                    pointerEvents: "none",
                  }}
                />
              );
            })}
          </div>

          <div className="row g-2 small">
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh ? "模式" : "Mode"}
              </label>
              <select
                className="form-select form-select-sm"
                value={wp.parallaxMode}
                onChange={(e) =>
                  updateWp({
                    parallaxMode: e.target.value as GridforkConfig["wallpaper"]["parallaxMode"],
                  })
                }
              >
                <option value="STANDARD">{isZh ? "标准自适应" : "Standard"}</option>
                <option value="FIXED_STEP">{isZh ? "固定每页步长" : "Fixed step"}</option>
                <option value="EDGE_TO_EDGE">{isZh ? "满幅贴边" : "Edge to edge"}</option>
                <option value="CENTER_LOCKED">{isZh ? "居中锁定" : "Center locked"}</option>
              </select>
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh ? `宽度倍率 ${wp.widthMultiplier.toFixed(2)}×` : `Width ${wp.widthMultiplier.toFixed(2)}×`}
              </label>
              <input
                type="range"
                className="form-range"
                min={1}
                max={8}
                step={0.25}
                value={wp.widthMultiplier}
                onChange={(e) => updateWp({ widthMultiplier: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh
                  ? `每页步长 ${(wp.stepPerPage * 100).toFixed(0)}%`
                  : `Step/page ${(wp.stepPerPage * 100).toFixed(0)}%`}
              </label>
              <input
                type="range"
                className="form-range"
                min={0}
                max={2}
                step={0.05}
                value={wp.stepPerPage}
                onChange={(e) => updateWp({ stepPerPage: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh ? `最小跨页 ${wp.minParallaxSpan}` : `Min span ${wp.minParallaxSpan}`}
              </label>
              <input
                type="range"
                className="form-range"
                min={2}
                max={20}
                step={1}
                value={wp.minParallaxSpan}
                onChange={(e) => updateWp({ minParallaxSpan: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh
                  ? `初始 X ${(wp.initialXOffset * 100).toFixed(0)}%`
                  : `Anchor X ${(wp.initialXOffset * 100).toFixed(0)}%`}
              </label>
              <input
                type="range"
                className="form-range"
                min={0}
                max={1}
                step={0.05}
                value={wp.initialXOffset}
                onChange={(e) => updateWp({ initialXOffset: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh
                  ? `垂直 Y ${(wp.verticalOffset * 100).toFixed(0)}%`
                  : `Offset Y ${(wp.verticalOffset * 100).toFixed(0)}%`}
              </label>
              <input
                type="range"
                className="form-range"
                min={0}
                max={1}
                step={0.05}
                value={wp.verticalOffset}
                onChange={(e) => updateWp({ verticalOffset: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh
                  ? `暗化 ${(wp.dimOpacity * 100).toFixed(0)}%`
                  : `Dim ${(wp.dimOpacity * 100).toFixed(0)}%`}
              </label>
              <input
                type="range"
                className="form-range"
                min={0}
                max={0.85}
                step={0.05}
                value={wp.dimOpacity}
                onChange={(e) => updateWp({ dimOpacity: Number(e.target.value) })}
              />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label mb-1">
                {isZh ? "测试屏宽(px)" : "Screen W(px)"}
              </label>
              <input
                type="number"
                className="form-control form-control-sm"
                min={480}
                max={4096}
                value={deviceWidthPx}
                onChange={(e) => setDeviceWidthPx(Math.max(480, Number(e.target.value) || 1240))}
              />
            </div>
          </div>

          <div className="d-flex flex-wrap gap-3 mt-2 small">
            <label className="export-checkbox">
              <input
                type="checkbox"
                checked={wp.reverseScroll}
                onChange={(e) => updateWp({ reverseScroll: e.target.checked })}
              />
              {isZh ? "反向滚动" : "Reverse scroll"}
            </label>
            <label className="export-checkbox">
              <input
                type="checkbox"
                checked={wp.liveForceScroll}
                onChange={(e) => updateWp({ liveForceScroll: e.target.checked })}
              />
              {isZh ? "动态壁纸强制位移" : "Force live scroll"}
            </label>
            <label className="btn btn-sm btn-outline-secondary mb-0">
              <i className="fas fa-image me-1" aria-hidden="true" />
              {isZh ? "预览本地壁纸图" : "Test local image"}
              <input type="file" accept="image/*" hidden onChange={handlePickWallpaper} />
            </label>
          </div>
        </section>

        {/* Adaptive Orientation Transpose */}
        <section>
          <strong className="small d-block mb-2">
            {isZh ? "横竖屏自适应与一键转置" : "Adaptive Orientation & One-Tap Transpose"}
          </strong>
          <div className="d-flex flex-wrap gap-2 align-items-center small">
            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              value={ad.layoutMode}
              onChange={(e) =>
                updateAd({ layoutMode: e.target.value as GridforkConfig["adaptive"]["layoutMode"] })
              }
            >
              <option value="AUTO_TRANSPOSE">{isZh ? "智能转置兜底" : "Auto-transpose"}</option>
              <option value="DUAL_PROFILE">{isZh ? "独立双库" : "Dual DB"}</option>
              <option value="SAME">{isZh ? "单套共享" : "Shared"}</option>
            </select>
            <select
              className="form-select form-select-sm"
              style={{ width: "auto" }}
              value={ad.transitionStyle}
              onChange={(e) =>
                updateAd({
                  transitionStyle: e.target.value as GridforkConfig["adaptive"]["transitionStyle"],
                })
              }
            >
              <option value="FADE_SCALE">{isZh ? "淡入缩放" : "Fade & scale"}</option>
              <option value="FADE">{isZh ? "交叉淡入" : "Cross fade"}</option>
              <option value="SLIDE">{isZh ? "轻柔滑动" : "Slide"}</option>
              <option value="NONE">{isZh ? "无动画" : "None"}</option>
            </select>
            <button
              type="button"
              className="btn btn-sm btn-outline-info"
              onClick={() => onTranspose(layout.grid.cols, layout.grid.rows, layout.grid.dockCols)}
            >
              <i className="fas fa-sync-alt me-1" aria-hidden="true" />
              {isZh
                ? `一键转置 ${layout.grid.rows}×${layout.grid.cols} → ${layout.grid.cols}×${layout.grid.rows}`
                : `Transpose ${layout.grid.rows}×${layout.grid.cols} → ${layout.grid.cols}×${layout.grid.rows}`}
            </button>
            <label className="export-checkbox ms-1">
              <input
                type="checkbox"
                checked={fd.openSinglePage}
                onChange={(e) => updateFd({ openSinglePage: e.target.checked })}
              />
              {isZh ? "单页展开" : "Single-page folder"}
            </label>
            <label className="export-checkbox">
              <input
                type="checkbox"
                checked={fd.hidePageIndicator}
                onChange={(e) => updateFd({ hidePageIndicator: e.target.checked })}
              />
              {isZh ? "隐藏页码点" : "Hide dots"}
            </label>
          </div>
        </section>

        {/* Config JSON & Audit */}
        <section className="d-flex flex-wrap gap-2 align-items-center">
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleExportJson}>
            <i className="fas fa-file-export me-1" aria-hidden="true" />
            {isZh ? "导出 gridfork-config.json" : "Export gridfork-config.json"}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => fileRef.current?.click()}
          >
            <i className="fas fa-file-import me-1" aria-hidden="true" />
            {isZh ? "导入配置 JSON" : "Import config JSON"}
          </button>
          <input ref={fileRef} type="file" accept=".json" hidden onChange={handleImportJson} />
          <button
            type="button"
            className="btn btn-sm btn-outline-warning"
            onClick={() => setShowAudit((v) => !v)}
          >
            <i className="fas fa-shield-alt me-1" aria-hidden="true" />
            {isZh
              ? `布局自检（${audit.largeFolders} 大文件夹 / ${audit.issues.length} 提示）`
              : `Audit (${audit.largeFolders} large / ${audit.issues.length} notices)`}
          </button>
        </section>

        {showAudit && (
          <div
            className="small rounded p-2"
            style={{ background: "rgba(0,0,0,0.35)", maxHeight: 180, overflowY: "auto" }}
          >
            {audit.issues.length === 0 ? (
              <span className="text-success">
                {isZh ? "零重叠、零越界、零重复、零异常文件夹。" : "No overlaps, OOB, duplicates, or folder warnings."}
              </span>
            ) : (
              <ul className="mb-0 ps-3">
                {audit.issues.slice(0, 60).map((issue, idx) => (
                  <li
                    key={idx}
                    className={issue.severity === "error" ? "text-danger" : "text-warning"}
                  >
                    [{issue.code}] {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </details>
  );
};

export default GridforkStudioPanel;
