import JSZip from "jszip";
import React, { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  addBlankScreen,
  AUTOSAVE_SLOT_ID,
  buildEffectiveFolderDisplayConfig,
  collectPersonalPackages,
  collectPlacedAppKeys,
  convertLayout,
  convertToNovaLayout,
  decodeSamsungExml,
  deletePrimaryItem,
  deleteSavedWorkspace,
  enrichLayoutIcons,
  evaluateDropOutcome,
  formatBackupDate,
  formatRelativeTimeAgo,
  getSavedWorkspace,
  hydrateExternalIconBytesForExport,
  inferBackupTimestamp,
  listSavedWorkspaces,
  parseLawnchairBackup,
  parseLauncherStudioJson,
  parseMicrosoftLauncherBackup,
  parseNovaBackup,
  parseSamsungFolderGrid,
  parseSamsungXml,
  putSavedWorkspace,
  parseLawnchairDb,
  rebuildLawnchairBackup,
  openSqlite,
  removeScreen,
  renameFolder,
  resizeFolder,
  renderSamsungPreviewPng,
  resizeDesktopGrid,
  resizeDockSlots,
  SAMSUNG_FOLDER_GRIDS,
  serializeLawnchairDb,
  serializeNovaBackup,
  serializeSamsungXml,
  transposeLayoutToOrientation,
  unwrapSingleItemFolder,
  updateFolderOptions,
  validateLayoutFits,
  type ConversionWarning,
  type DockEdge,
  type GridEdge,
  type LauncherLayout,
  type LawnchairBranch,
  type LayoutItem,
  type NovaFolderStyle,
  type SamsungFolderGrid,
  type SavedExportPreferences,
  type SavedWorkspaceRecord,
} from "./core";
import { PROJECT } from "./config/project";
import { useI18n } from "./i18n/I18nProvider";
import FileForm from "./components/FileForm";
import GridforkStudioPanel, {
  DEFAULT_GRIDFORK_CONFIG,
  type GridforkConfig,
} from "./components/GridforkStudioPanel";
import HelpModal, { type ExportCompletedInfo, type HelpTopic } from "./components/HelpModal";
import LoadSaveModal from "./components/LoadSaveModal";
import PagesView from "./components/PagesView";
import {
  hoverToDropTarget,
  PointerDragLayer,
  type FolderModalDragContext,
  type HoverTargetState,
  type PointerDragSession,
} from "./components/PointerDragLayer";

type LoadState = "idle" | "loading" | "loaded";
type LauncherTab = "samsung" | "nova";
type PanelTab = LauncherTab | "lawnchair" | "save";

const SAMSUNG_DEFAULT_PREVIEW_COLS = 3 as const;

/**
 * 启动时自动加载的 Lawnchair 数据库网格标识，对应 public/launcher_<该值>.db。
 * 取值来自 `PROJECT.defaultLawnchairDbGrid`，不在组件里写死。
 */
const DEFAULT_LC_GRID = PROJECT.defaultLawnchairDbGrid;

interface OpenFolderModalState {
  origin: "primary" | "donor";
  folderId: string;
}

interface BottomToastState {
  id: number;
  message: string;
  tone: "warning" | "success";
}

interface DevBackupFixture {
  name: string;
  path: string;
  size: number;
  url: string;
}

interface ExportAuditEntry {
  filename: string;
  size: number;
  mimeType: string;
  savedPath?: string;
}

export interface GroupedWarningSection {
  code: ConversionWarning["code"];
  heading: string;
  totalCount: number;
  entries: string[];
}

/**
 * 把转换告警按 code 分组，标题由调用方传入的翻译函数解析，
 * 这样同一份分组逻辑对任意语言都成立。
 */
export function groupConversionWarnings(
  warnings: ConversionWarning[],
  heading: (code: ConversionWarning["code"]) => string,
): GroupedWarningSection[] {
  const map = new Map<ConversionWarning["code"], string[]>();
  for (const w of warnings) {
    const list = map.get(w.code) ?? [];
    list.push(w.detail || w.message);
    map.set(w.code, list);
  }
  return [...map.entries()].map(([code, rawEntries]) => {
    const counts = new Map<string, number>();
    for (const entry of rawEntries) {
      counts.set(entry, (counts.get(entry) ?? 0) + 1);
    }
    const entries = [...counts.entries()].map(([label, count]) =>
      count > 1 ? `${label} (×${count})` : label,
    );
    return {
      code,
      heading: heading(code),
      totalCount: rawEntries.length,
      entries,
    };
  });
}

async function parseBackupBytes(bytes: Uint8Array, filename: string): Promise<LauncherLayout> {
  const lower = filename.toLowerCase();
  const extension = lower.split(".").pop();

  // Lawnchair 15/16 备份包（ZIP：launcher.db + info.pb + prefs.xml）
  if (extension === "lawnchairbackup") {
    const parsed = await parseLawnchairBackup(bytes, filename);
    return {
      ...parsed.layout,
      lawnchairBackupBytes: bytes,
      lawnchairBackupDbMember: parsed.dbMemberName,
    };
  }

  // Microsoft Launcher 备份 ZIP（<name>/launcher_backup_main.bak 扁平 JSON）
  if (extension === "zip") {
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files);
    if (names.some((n) => /(^|\/)launcher_backup_main\.bak$/i.test(n))) {
      return parseMicrosoftLauncherBackup(bytes);
    }
    return parseNovaBackup(bytes);
  }

  if (extension === "novabackup") {
    return parseNovaBackup(bytes);
  }

  // Launcher Layout Studio JSON
  if (extension === "json") {
    return parseLauncherStudioJson(new TextDecoder().decode(bytes));
  }

  // Lawnchair 桌面数据库（launcher_<行>_<列>_<热座>.db）
  if (extension === "db" || lower.startsWith("launcher_")) {
    const db = await openSqlite(bytes);
    try {
      const layout = parseLawnchairDb(filename, db);
      // 保留原始字节，导出时用它重建完全相同的 schema
      return { ...layout, lawnchairDbBytes: bytes };
    } finally {
      db.close();
    }
  }
  if (extension === "exml") {
    const decoded = await decodeSamsungExml(bytes);
    return parseSamsungXml(decoded.xml);
  }
  if (extension === "xml") {
    return parseSamsungXml(new TextDecoder().decode(bytes));
  }
  throw new Error("UNSUPPORTED_FILE_TYPE");
}

async function saveOrDownloadBlob(
  blob: Blob,
  filename: string,
  saveToDevServer: boolean,
): Promise<string | undefined> {
  let savedPath: string | undefined;
  if (import.meta.env.DEV && saveToDevServer) {
    const response = await fetch(`/__dev/exports/${encodeURIComponent(filename)}`, {
      method: "POST",
      headers: { "Content-Type": blob.type || "application/octet-stream" },
      body: blob,
    });
    if (!response.ok) {
      throw new Error(`Dev server export failed (${response.status})`);
    }
    const payload = (await response.json()) as { savedPath: string };
    savedPath = payload.savedPath;
  } else {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (import.meta.env.DEV) {
    const win = window as unknown as { __devExports?: ExportAuditEntry[] };
    win.__devExports = win.__devExports ?? [];
    win.__devExports.push({
      filename,
      size: blob.size,
      mimeType: blob.type,
      savedPath,
    });
  }
  return savedPath;
}

const CompatibilityNotesBox: React.FC<{ warnings: ConversionWarning[] }> = ({ warnings }) => {
  const { t } = useI18n();
  const groups = useMemo(
    () => groupConversionWarnings(warnings, (code) => t(`warnings.category.${code}`)),
    [warnings, t],
  );
  if (groups.length === 0) return null;

  return (
    <details className="conversion-notes mt-3">
      <summary>{t("warnings.summary", { count: warnings.length })}</summary>
      <p className="mt-2 mb-2">{t("warnings.intro")}</p>
      <div className="conversion-groups">
        {groups.map((group) => (
          <div key={group.code} className="conversion-group-block">
            <div className="conversion-group-heading">
              {group.heading} <span className="conversion-group-count">({group.totalCount})</span>
            </div>
            <ul className="conversion-group-list">
              {group.entries.map((entry, idx) => (
                <li key={`${group.code}-${idx}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
};

const App: React.FC = () => {
  const { t, locale } = useI18n();
  const isZh = locale === "zh-CN";
  const [lawnchairTargetBranch, setLawnchairTargetBranch] =
    useState<LawnchairBranch>("large-folder");
  const [gridforkConfig, setGridforkConfig] = useState<GridforkConfig>(DEFAULT_GRIDFORK_CONFIG);
  const [undoStack, setUndoStack] = useState<LauncherLayout[]>([]);
  const [redoStack, setRedoStack] = useState<LauncherLayout[]>([]);
  const [rawPrimaryLayout, setRawPrimaryLayout] = useState<LauncherLayout>();
  const [primaryFilename, setPrimaryFilename] = useState<string>("");
  const [primaryBackupTimestamp, setPrimaryBackupTimestamp] = useState<number | undefined>();
  const [hasUserLoadedPrimary, setHasUserLoadedPrimary] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const [rawDonorLayout, setRawDonorLayout] = useState<LauncherLayout>();
  const [donorFilename, setDonorFilename] = useState<string>("");
  const [donorBackupTimestamp, setDonorBackupTimestamp] = useState<number | undefined>();

  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [error, setError] = useState<string>();
  const [helpTopic, setHelpTopic] = useState<HelpTopic | null>(null);
  const [exportModalInfo, setExportModalInfo] = useState<ExportCompletedInfo | null>(null);

  const [openFolderModal, setOpenFolderModal] = useState<OpenFolderModalState | null>(null);
  const [dragSession, setDragSession] = useState<PointerDragSession | null>(null);
  const [hoverTarget, setHoverTarget] = useState<HoverTargetState | null>(null);
  const [toast, setToast] = useState<BottomToastState | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  // Panel tabs: Nova Export, Samsung Export, Lawnchair Database, or Save Snapshot
  const [panelTab, setPanelTab] = useState<PanelTab>("lawnchair");
  const [lastLauncherTab, setLastLauncherTab] = useState<LauncherTab>("nova");

  // Samsung target settings (note: closed folder icon preview is fixed at 3×3 in One UI Home; `.exml` does not store Home Up's preview override)
  const [keepWidgets, setKeepWidgets] = useState(true);
  const [includeDrawerFolders, setIncludeDrawerFolders] = useState(true);
  const [includeDrawerTabs, setIncludeDrawerTabs] = useState(true);
  const [samsungFolderGrid, setSamsungFolderGrid] = useState<SamsungFolderGrid>("3X4");

  // Nova target settings
  const [novaFolderStyle, setNovaFolderStyle] = useState<NovaFolderStyle>("WINDOW");
  const [novaFolderRows, setNovaFolderRows] = useState<number>(4);
  const [novaFolderCols, setNovaFolderCols] = useState<number>(4);
  const [novaPreviewCols, setNovaPreviewCols] = useState<2 | 3>(2);
  const [novaFolderConfigModified, setNovaFolderConfigModified] = useState<boolean>(false);
  const [novaFolderPreviewModified, setNovaFolderPreviewModified] = useState<boolean>(false);

  // Persistence state (IndexedDB autosave + manual saves)
  const [savedWorkspaces, setSavedWorkspaces] = useState<SavedWorkspaceRecord[]>([]);
  const [isLoadSaveModalOpen, setIsLoadSaveModalOpen] = useState(false);
  const [manualSaveName, setManualSaveName] = useState("");
  const [lastAutosavedAt, setLastAutosavedAt] = useState<number | undefined>();
  const skipNextAutosaveRef = useRef(false);

  // Dev-only state
  const [devFixtures, setDevFixtures] = useState<DevBackupFixture[]>([]);
  const [selectedDevFixture, setSelectedDevFixture] = useState<string>("");
  const [saveToDevServer, setSaveToDevServer] = useState<boolean>(() =>
    import.meta.env.DEV
      ? new URLSearchParams(window.location.search).get("devSave") === "1"
      : false,
  );

  const showToast = (message: string, tone: "warning" | "success" = "warning"): void => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3800);
  };

  const refreshSavedWorkspaces = async (): Promise<SavedWorkspaceRecord[]> => {
    try {
      const list = await listSavedWorkspaces();
      setSavedWorkspaces(list);
      return list;
    } catch {
      return [];
    }
  };

  const syncFolderSettingsFromParsedLayout = (parsed: LauncherLayout): void => {
    const snappedSamsung = parseSamsungFolderGrid(parsed.grid.folderGrid ?? "3X4").normalized;
    setSamsungFolderGrid(snappedSamsung);
    setNovaFolderConfigModified(false);
    setNovaFolderPreviewModified(false);
    if (parsed.sourceFormat === "samsung") {
      const { cols, rows } = parseSamsungFolderGrid(snappedSamsung);
      setNovaFolderStyle("IMMERSIVE");
      setNovaFolderCols(cols);
      setNovaFolderRows(rows);
      setNovaPreviewCols(3);
    } else {
      const preview = (parsed.grid.folderPreviewCols ?? 2) >= 3 ? 3 : 2;
      setNovaFolderStyle(parsed.grid.novaFolderStyle ?? "WINDOW");
      setNovaFolderRows(parsed.grid.novaFolderRows ?? 4);
      setNovaFolderCols(parsed.grid.novaFolderCols ?? 4);
      setNovaPreviewCols(preview);
    }
  };

  // Cross-enrich icons AND human-readable app titles across both loaded backups.
  const crossEnrichedPrimary = useMemo(
    () => (rawPrimaryLayout ? enrichLayoutIcons(rawPrimaryLayout, rawDonorLayout) : undefined),
    [rawPrimaryLayout, rawDonorLayout],
  );
  const crossEnrichedDonor = useMemo(
    () => (rawDonorLayout ? enrichLayoutIcons(rawDonorLayout, rawPrimaryLayout) : undefined),
    [rawDonorLayout, rawPrimaryLayout],
  );

  const primaryLayout = crossEnrichedPrimary;
  const donorLayout = crossEnrichedDonor;

  const placedPrimaryKeys = useMemo(() => collectPlacedAppKeys(primaryLayout), [primaryLayout]);

  const activeTargetLauncher: LauncherTab =
    panelTab === "save" || panelTab === "lawnchair" ? lastLauncherTab : panelTab;

  const primaryFolderDisplay = useMemo(
    () =>
      buildEffectiveFolderDisplayConfig({
        targetFormat: activeTargetLauncher,
        samsungFolderGrid,
        samsungPreviewCols: SAMSUNG_DEFAULT_PREVIEW_COLS,
        novaStyle: novaFolderStyle,
        novaRows: novaFolderRows,
        novaCols: novaFolderCols,
        novaPreviewCols,
      }),
    [
      activeTargetLauncher,
      samsungFolderGrid,
      novaFolderStyle,
      novaFolderRows,
      novaFolderCols,
      novaPreviewCols,
    ],
  );

  const donorFolderDisplay = useMemo(() => {
    if (!donorLayout) return primaryFolderDisplay;
    const dGrid = parseSamsungFolderGrid(donorLayout.grid.folderGrid ?? "3X4").normalized;
    return buildEffectiveFolderDisplayConfig({
      targetFormat:
        donorLayout.sourceFormat === "samsung" || donorLayout.sourceFormat === "nova"
          ? donorLayout.sourceFormat
          : "lawnchair",
      samsungFolderGrid: dGrid,
      samsungPreviewCols: SAMSUNG_DEFAULT_PREVIEW_COLS,
      novaStyle: donorLayout.grid.novaFolderStyle ?? "WINDOW",
      novaRows: donorLayout.grid.novaFolderRows ?? 4,
      novaCols: donorLayout.grid.novaFolderCols ?? 4,
      novaPreviewCols: (donorLayout.grid.folderPreviewCols ?? 2) >= 3 ? 3 : 2,
    });
  }, [donorLayout, primaryFolderDisplay]);

  const openBackupIntoSlot = async (
    bytes: Uint8Array,
    filename: string,
    slot: "primary" | "donor",
    isUserInitiated: boolean,
    fileLastModified?: number,
  ): Promise<void> => {
    setLoadState("loading");
    setError(undefined);
    try {
      const parsed = await parseBackupBytes(bytes, filename);
      const parsedTimestamp = inferBackupTimestamp(
        filename,
        fileLastModified,
        parsed.backupTimestamp,
      );
      if (slot === "primary") {
        setRawPrimaryLayout(parsed);
        setPrimaryFilename(filename);
        setPrimaryBackupTimestamp(parsedTimestamp);
        setHasUserLoadedPrimary(isUserInitiated);
        setIsDirty(false);
        setLastAutosavedAt(undefined);
        setPanelTab(parsed.sourceFormat);
        if (parsed.sourceFormat === "samsung" || parsed.sourceFormat === "nova") {
          setLastLauncherTab(parsed.sourceFormat);
        }
        syncFolderSettingsFromParsedLayout(parsed);
        if (openFolderModal?.origin === "primary") setOpenFolderModal(null);
      } else {
        setRawDonorLayout(parsed);
        setDonorFilename(filename);
        setDonorBackupTimestamp(parsedTimestamp);
        setIsDirty(false);
        if (openFolderModal?.origin === "donor") setOpenFolderModal(null);
      }
      setLoadState("loaded");
    } catch (caught) {
      const raw = caught instanceof Error ? caught.message : String(caught);
      setError(raw === "UNSUPPORTED_FILE_TYPE" ? t("errors.unsupportedFile") : raw);
      setLoadState("idle");
    }
  };

  const fetchBackupIntoSlot = async (
    url: string,
    label: string,
    slot: "primary" | "donor",
    isUserInitiated: boolean,
  ): Promise<void> => {
    setLoadState("loading");
    setError(undefined);
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch ${url} (${response.status})`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      await openBackupIntoSlot(bytes, label, slot, isUserInitiated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setLoadState("idle");
    }
  };

  const restoreSavedRecord = (record: SavedWorkspaceRecord): void => {
    skipNextAutosaveRef.current = true;
    setIsDirty(false);
    setRawPrimaryLayout(record.layout);
    setPrimaryFilename(record.sourceFilename);
    setPrimaryBackupTimestamp(
      record.originalBackupTimestamp ??
        inferBackupTimestamp(record.sourceFilename, undefined, record.layout.backupTimestamp),
    );
    setHasUserLoadedPrimary(true);
    setRawDonorLayout(record.donorLayout);
    setDonorFilename(record.donorFilename ?? "");
    setDonorBackupTimestamp(
      record.donorBackupTimestamp ??
        (record.donorFilename
          ? inferBackupTimestamp(
              record.donorFilename,
              undefined,
              record.donorLayout?.backupTimestamp,
            )
          : undefined),
    );
    setOpenFolderModal(null);

    if (record.exportPrefs) {
      const p = record.exportPrefs;
      setPanelTab(p.exportTab);
      if (p.exportTab === "samsung" || p.exportTab === "nova") {
        setLastLauncherTab(p.exportTab);
      }
      setKeepWidgets(p.keepWidgets);
      setIncludeDrawerFolders(p.includeDrawerFolders);
      setIncludeDrawerTabs(p.includeDrawerTabs);
      setSamsungFolderGrid(p.samsungFolderGrid);
      setNovaFolderStyle(p.novaFolderStyle);
      setNovaFolderRows(p.novaFolderRows);
      setNovaFolderCols(p.novaFolderCols);
      setNovaPreviewCols(p.novaPreviewCols);
      setNovaFolderConfigModified(Boolean(p.novaFolderConfigModified));
      setNovaFolderPreviewModified(Boolean(p.novaFolderPreviewModified));
    } else {
      setPanelTab(record.layout.sourceFormat);
      if (record.layout.sourceFormat === "samsung" || record.layout.sourceFormat === "nova") {
        setLastLauncherTab(record.layout.sourceFormat);
      }
      syncFolderSettingsFromParsedLayout(record.layout);
    }
    setLastAutosavedAt(record.updatedAt);
    setLoadState("loaded");
  };

  const onChangePrimaryFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (file) {
      await openBackupIntoSlot(
        new Uint8Array(await file.arrayBuffer()),
        file.name,
        "primary",
        true,
        file.lastModified,
      );
      event.target.value = "";
    }
  };

  const onChangeDonorFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (file) {
      await openBackupIntoSlot(
        new Uint8Array(await file.arrayBuffer()),
        file.name,
        "donor",
        true,
        file.lastModified,
      );
      event.target.value = "";
    }
  };

  useEffect(() => {
    let cancelled = false;

    const init = async (): Promise<void> => {
      if (import.meta.env.DEV) {
        fetch("/__dev/backups")
          .then((res) =>
            res.ok ? (res.json() as Promise<{ fixtures: DevBackupFixture[] }>) : Promise.reject(),
          )
          .then((data) => {
            if (cancelled) return;
            setDevFixtures(data.fixtures);
            if (data.fixtures.length > 0) {
              setSelectedDevFixture(data.fixtures[0].path);
            }
          })
          .catch(() => undefined);

        const params = new URLSearchParams(window.location.search);
        const donorParam = params.get("donor");
        if (donorParam) {
          const donorLabel = donorParam.split("/").pop() || donorParam;
          void fetchBackupIntoSlot(
            `/__dev/backups/${encodeURI(donorParam)}`,
            donorLabel,
            "donor",
            true,
          );
        }

        const devFixtureParam = params.get("fixture");
        if (devFixtureParam) {
          void refreshSavedWorkspaces();
          const label = devFixtureParam.split("/").pop() || devFixtureParam;
          await fetchBackupIntoSlot(
            `/__dev/backups/${encodeURI(devFixtureParam)}`,
            label,
            "primary",
            true,
          );
          return;
        }
      }

      // Check IndexedDB for an existing Autosave slot first!
      await refreshSavedWorkspaces();
      try {
        const autosave = await getSavedWorkspace(AUTOSAVE_SLOT_ID);
        if (!cancelled && autosave) {
          restoreSavedRecord(autosave);
          return;
        }
      } catch {
        // Ignore IndexedDB unavailability and fall back to sample preview
      }

      if (cancelled) return;
      // 优先自动加载 Lawnchair 桌面数据库，便于直接看到真实大文件夹布局。
      // 只有 launcher_*.db 不存在时才退回上游的 Nova 示例预览。
      fetch(`/launcher_${DEFAULT_LC_GRID}.db`)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject()))
        .then((bytes) => {
          if (!cancelled) {
            void openBackupIntoSlot(
              new Uint8Array(bytes),
              `launcher_${DEFAULT_LC_GRID}.db`,
              "primary",
              false,
            );
          }
        })
        .catch(() => {
          // 没有 Lawnchair 库时，退回上游示例
          fetch("/sample/sample.novabackup")
            .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject()))
            .then((bytes) => {
              if (!cancelled) {
                void openBackupIntoSlot(new Uint8Array(bytes), "sample.novabackup", "primary", false);
              }
            })
            .catch(() => undefined);
        });
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentExportPrefs: SavedExportPreferences = useMemo(
    () => ({
      exportTab: lastLauncherTab,
      keepWidgets,
      includeDrawerFolders,
      includeDrawerTabs,
      samsungFolderGrid,
      samsungPreviewCols: SAMSUNG_DEFAULT_PREVIEW_COLS,
      novaFolderStyle,
      novaFolderRows,
      novaFolderCols,
      novaPreviewCols,
      novaFolderConfigModified,
      novaFolderPreviewModified,
    }),
    [
      lastLauncherTab,
      keepWidgets,
      includeDrawerFolders,
      includeDrawerTabs,
      samsungFolderGrid,
      novaFolderStyle,
      novaFolderRows,
      novaFolderCols,
      novaPreviewCols,
      novaFolderConfigModified,
      novaFolderPreviewModified,
    ],
  );

  // Debounced background autosave to IndexedDB ONLY after actual user edits (`isDirty`)
  useEffect(() => {
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    if (!hasUserLoadedPrimary || !isDirty || !rawPrimaryLayout || !primaryLayout) return;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const previewLayout: LauncherLayout = {
            ...primaryLayout,
            grid: {
              ...primaryLayout.grid,
              folderPreviewCols: primaryFolderDisplay.previewGridCols,
            },
          };
          const previewPngBytes = await renderSamsungPreviewPng(previewLayout, 180, 390);
          const now = Date.now();
          const record: SavedWorkspaceRecord = {
            id: AUTOSAVE_SLOT_ID,
            isAutosave: true,
            name: "Autosave",
            sourceFilename: primaryFilename || rawPrimaryLayout.sourceFormat,
            sourceFormat: rawPrimaryLayout.sourceFormat,
            originalBackupTimestamp: primaryBackupTimestamp,
            createdAt: now,
            updatedAt: now,
            previewPngBytes,
            layout: rawPrimaryLayout,
            ...(rawDonorLayout
              ? {
                  donorLayout: rawDonorLayout,
                  donorFilename,
                  donorBackupTimestamp,
                }
              : {}),
            exportPrefs: currentExportPrefs,
          };
          await putSavedWorkspace(record);
          setLastAutosavedAt(now);
          await refreshSavedWorkspaces();
        } catch {
          // Non-fatal if browser blocks storage in private mode
        }
      })();
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    hasUserLoadedPrimary,
    isDirty,
    rawPrimaryLayout,
    primaryLayout,
    rawDonorLayout,
    donorFilename,
    donorBackupTimestamp,
    primaryFilename,
    primaryBackupTimestamp,
    currentExportPrefs,
    primaryFolderDisplay.previewGridCols,
  ]);

  const handleCreateManualSave = async (): Promise<void> => {
    if (!rawPrimaryLayout || !primaryLayout) return;
    try {
      const previewLayout: LauncherLayout = {
        ...primaryLayout,
        grid: {
          ...primaryLayout.grid,
          folderPreviewCols: primaryFolderDisplay.previewGridCols,
        },
      };
      const previewPngBytes = await renderSamsungPreviewPng(previewLayout, 180, 390);
      const now = Date.now();
      const id = `save:${crypto.randomUUID()}`;
      const trimmedName = manualSaveName.trim();
      const record: SavedWorkspaceRecord = {
        id,
        isAutosave: false,
        name: trimmedName,
        sourceFilename: primaryFilename || rawPrimaryLayout.sourceFormat,
        sourceFormat: rawPrimaryLayout.sourceFormat,
        originalBackupTimestamp: primaryBackupTimestamp,
        createdAt: now,
        updatedAt: now,
        previewPngBytes,
        layout: rawPrimaryLayout,
        ...(rawDonorLayout
          ? {
              donorLayout: rawDonorLayout,
              donorFilename,
              donorBackupTimestamp,
            }
          : {}),
        exportPrefs: currentExportPrefs,
      };
      setHasUserLoadedPrimary(true);
      await putSavedWorkspace(record);
      await refreshSavedWorkspaces();
      setManualSaveName("");
      showToast(
        trimmedName
          ? t("snapshot.saved", { name: trimmedName })
          : t("snapshot.savedUnnamed"),
        "success",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const knownPersonalPackages = useMemo(
    () => collectPersonalPackages(primaryLayout, donorLayout),
    [primaryLayout, donorLayout],
  );

  const samsungConversion = useMemo(() => {
    if (!primaryLayout) return undefined;
    return convertLayout(primaryLayout, {
      targetRows: primaryLayout.grid.rows,
      targetCols: primaryLayout.grid.cols,
      targetDockCols: primaryLayout.grid.dockCols,
      targetFolderGrid: samsungFolderGrid,
      targetFolderPreviewCols: SAMSUNG_DEFAULT_PREVIEW_COLS,
      scaleMode: "clamp",
      includeDrawerFolders,
      includeDrawerTabs,
      keepWidgets,
      knownPersonalPackages,
    });
  }, [
    primaryLayout,
    samsungFolderGrid,
    includeDrawerFolders,
    includeDrawerTabs,
    keepWidgets,
    knownPersonalPackages,
  ]);

  const novaConversion = useMemo(
    () =>
      primaryLayout
        ? convertToNovaLayout(primaryLayout, {
            novaFolderStyle,
            novaFolderRows,
            novaFolderCols,
            folderPreviewCols: novaPreviewCols,
            novaFolderConfigModified,
            novaFolderPreviewModified,
          })
        : undefined,
    [
      primaryLayout,
      novaFolderStyle,
      novaFolderRows,
      novaFolderCols,
      novaPreviewCols,
      novaFolderConfigModified,
      novaFolderPreviewModified,
    ],
  );

  const showSamsungMigrationNotes =
    primaryLayout?.sourceFormat !== "samsung" &&
    Boolean(samsungConversion && samsungConversion.warnings.length > 0);
  const showNovaMigrationNotes =
    primaryLayout?.sourceFormat !== "nova" &&
    Boolean(novaConversion && novaConversion.warnings.length > 0);

  const exportHomeUpBundle = async (): Promise<void> => {
    if (!samsungConversion) return;
    try {
      const stamp = String(Date.now());
      const xml = serializeSamsungXml(samsungConversion.layout, {
        includeAppOrder: includeDrawerFolders,
      });
      const png = await renderSamsungPreviewPng(samsungConversion.layout);
      const zip = new JSZip();
      zip.file(`.AutoBackup/${stamp}.exml`, xml);
      zip.file(`.AutoBackupPreview/${stamp}.png`, png);
      const blob = await zip.generateAsync({ type: "blob" });
      const filename = `homeup-backup-${stamp}.zip`;
      const savedDevPath = await saveOrDownloadBlob(blob, filename, saveToDevServer);
      setExportModalInfo({
        target: "samsung",
        filename,
        stamp,
        savedDevPath,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const exportNovaArchive = async (): Promise<void> => {
    if (!novaConversion) return;
    try {
      const hydratedLayout = await hydrateExternalIconBytesForExport(novaConversion.layout);
      const zipBytes = await serializeNovaBackup(hydratedLayout);
      const base = primaryFilename
        ? primaryFilename.replace(/\.(novabackup|exml|xml|zip)$/i, "")
        : "nova-layout";
      const filename = `${base}.novabackup`;
      const savedDevPath = await saveOrDownloadBlob(
        new Blob([zipBytes as unknown as BlobPart], {
          type: "application/vnd.novalauncher.backup",
        }),
        filename,
        saveToDevServer,
      );
      setExportModalInfo({
        target: "nova",
        filename,
        savedDevPath,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  /**
   * 导出 Lawnchair 数据库。
   *
   * 必须用原始库字节重建：Lawnchair 的 schema、索引与其他表都必须原样保留，
   * 只重写 favorites 表。因此没有原始字节时直接拒绝并提示，而不是造一个残缺的库。
   */
  const exportLawnchairDb = async (): Promise<void> => {
    const original = rawPrimaryLayout?.lawnchairDbBytes;
    if (!rawPrimaryLayout || !original) {
      showToast(t("lawnchair.exportNeedsDb"), "warning");
      return;
    }
    try {
      const db = await openSqlite(original);
      let result: { bytes: Uint8Array; stats: ReturnType<typeof serializeLawnchairDb>["stats"] };
      try {
        result = serializeLawnchairDb(db, rawPrimaryLayout, {
          targetBranch: lawnchairTargetBranch,
        });
      } finally {
        db.close();
      }

      const fits = validateLayoutFits(rawPrimaryLayout);
      const baseName = rawPrimaryLayout.lawnchairDbFilename ?? primaryFilename ?? "launcher.db";
      const filename =
        lawnchairTargetBranch === "stable"
          ? baseName.replace(/\.db$/i, ".stable.db")
          : baseName;
      const savedDevPath = await saveOrDownloadBlob(
        new Blob([result.bytes as unknown as BlobPart], { type: "application/octet-stream" }),
        filename,
        saveToDevServer,
      );
      setExportModalInfo({
        target: "lawnchair",
        filename,
        savedDevPath,
      });
      showToast(
        fits.ok
          ? t("lawnchair.exportDone", { filename })
          : `${t("lawnchair.exportDone", { filename })} — ${fits.problems.length}`,
        "success",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  /**
   * 导出 Lawnchair 15/16 `.lawnchairbackup` 备份包：
   * 以原备份 ZIP 为模板，只替换 `launcher.db`（重写 favorites），其余成员原样保留。
   */
  const exportLawnchairBackup = async (): Promise<void> => {
    const originalBackup = rawPrimaryLayout?.lawnchairBackupBytes;
    if (!rawPrimaryLayout || !originalBackup) {
      showToast(t("lawnchair.exportNeedsBackup"), "warning");
      return;
    }
    try {
      const zip = await JSZip.loadAsync(originalBackup);
      const member = rawPrimaryLayout.lawnchairBackupDbMember ?? "launcher.db";
      const dbBytes = await zip.file(member)!.async("uint8array");
      const db = await openSqlite(dbBytes);
      let result: { bytes: Uint8Array; stats: ReturnType<typeof serializeLawnchairDb>["stats"] };
      try {
        result = serializeLawnchairDb(db, rawPrimaryLayout, {
          targetBranch: lawnchairTargetBranch,
        });
      } finally {
        db.close();
      }
      const outBytes = await rebuildLawnchairBackup(originalBackup, result.bytes, member);
      const base = (primaryFilename || "backup").replace(/\.lawnchairbackup$/i, "");
      const filename = `${base}.lawnchairbackup`;
      const savedDevPath = await saveOrDownloadBlob(
        new Blob([outBytes as unknown as BlobPart], {
          type: "application/zip",
        }),
        filename,
        saveToDevServer,
      );
      setExportModalInfo({ target: "lawnchair", filename, savedDevPath });
      showToast(t("lawnchair.exportBackupDone", { filename }), "success");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const clearDragState = (): void => {
    setDragSession(null);
    setHoverTarget(null);
  };

  const markUserEditedPrimary = (updater: (prev: LauncherLayout) => LauncherLayout): void => {
    setRawPrimaryLayout((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      if (next !== prev) {
        setUndoStack((s) => [...s.slice(-24), prev]);
        setRedoStack([]);
        setHasUserLoadedPrimary(true);
        setIsDirty(true);
      }
      return next;
    });
  };

  const handleUndo = (): void => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0 || !rawPrimaryLayout) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      setRedoStack((r) => [...r.slice(-24), rawPrimaryLayout]);
      setRawPrimaryLayout(previous);
      setIsDirty(true);
      return prevUndo.slice(0, -1);
    });
  };

  const handleRedo = (): void => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0 || !rawPrimaryLayout) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      setUndoStack((u) => [...u.slice(-24), rawPrimaryLayout]);
      setRawPrimaryLayout(next);
      setIsDirty(true);
      return prevRedo.slice(0, -1);
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      if (e.shiftKey) {
        handleRedo();
      } else {
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleBeginDrag = (
    origin: "primary" | "donor",
    item: LayoutItem,
    clientX: number,
    clientY: number,
    shiftKey: boolean,
    folderModal?: FolderModalDragContext,
  ): void => {
    setDragSession({ origin, item, clientX, clientY, shiftKey, folderModal });
    setHoverTarget(null);
  };

  const resolveDropRejectionMessage = (
    code: string | undefined,
    params: Record<string, string | number> | undefined,
    fallbackReason: string | undefined,
  ): string => {
    if (code) {
      const key = `dropRejections.${code}` as Parameters<typeof t>[0];
      const translated = t(key, params);
      if (translated && translated !== key) return translated;
    }
    return fallbackReason || t("errors.dropRejected");
  };

  const handleCommitDrag = (
    finalSession: PointerDragSession,
    finalHover: HoverTargetState | null,
  ): void => {
    clearDragState();
    if (!primaryLayout || !rawPrimaryLayout) return;

    if (finalHover && !finalHover.allowed) {
      showToast(
        resolveDropRejectionMessage(
          finalHover.rejectionCode,
          finalHover.rejectionParams,
          finalHover.rejectionReason,
        ),
        "warning",
      );
      return;
    }

    const resolved = hoverToDropTarget(finalHover);
    if (!resolved) {
      return;
    }

    if (resolved === "trash") {
      if (finalSession.origin === "primary") {
        markUserEditedPrimary((prev) => deletePrimaryItem(prev, finalSession.item.id));
        if (finalSession.folderModal?.exitedBounds) {
          setOpenFolderModal(null);
        }
      }
      return;
    }

    const dragSource =
      finalSession.origin === "primary"
        ? ({ origin: "primary", itemId: finalSession.item.id } as const)
        : ({ origin: "donor", item: finalSession.item } as const);
    const outcome = evaluateDropOutcome(rawPrimaryLayout, dragSource, resolved);

    if (!outcome.accepted) {
      showToast(
        resolveDropRejectionMessage(
          outcome.rejectionCode,
          outcome.rejectionParams,
          outcome.rejectionReason,
        ),
        "warning",
      );
      return;
    }

    setRawPrimaryLayout(outcome.layout);
    setHasUserLoadedPrimary(true);
    setIsDirty(true);
    if (finalSession.folderModal?.exitedBounds && resolved.kind !== "folder-interior") {
      setOpenFolderModal(null);
    }
  };

  const handleResizeGrid = (edge: GridEdge, delta: 1 | -1): void => {
    markUserEditedPrimary((prev) => resizeDesktopGrid(prev, edge, delta));
  };

  const handleResizeDock = (edge: DockEdge, delta: 1 | -1): void => {
    markUserEditedPrimary((prev) => resizeDockSlots(prev, edge, delta));
  };

  const handleAddScreen = (): void => {
    markUserEditedPrimary((prev) => addBlankScreen(prev));
  };

  const handleRemoveScreen = (screenRank: number): void => {
    markUserEditedPrimary((prev) => removeScreen(prev, screenRank));
  };

  const handleRenameFolder = (folderId: string, newTitle: string): void => {
    markUserEditedPrimary((prev) => renameFolder(prev, folderId, newTitle));
  };

  /**
   * 拖拽把手改文件夹尺寸。
   * 校验失败时弹出提示且不改布局，让用户看到为什么没生效。
   */
  const handleResizeFolder = (folderId: string, spanX: number, spanY: number): void => {
    setRawPrimaryLayout((prev) => {
      if (!prev) return prev;
      const result = resizeFolder(prev, folderId, spanX, spanY, prev.lawnchairBranch);
      if (!result.ok) {
        const p = result.params ?? {};
        const message =
          result.code === "invalid-span"
            ? t("folderResize.invalidSpan", { max: p.max ?? 3 })
            : result.code === "stable-branch"
              ? t("folderResize.stableBranch")
              : result.code === "out-of-bounds"
                ? t("folderResize.outOfBounds", {
                    x: p.x ?? spanX,
                    y: p.y ?? spanY,
                    cols: p.cols ?? prev.grid.cols,
                    rows: p.rows ?? prev.grid.rows,
                  })
                : result.code === "occupied"
                  ? t("folderResize.occupied", { x: p.x ?? spanX, y: p.y ?? spanY })
                  : (result.reason ?? t("errors.dropRejected"));
        showToast(message, "warning");
        return prev;
      }
      setHasUserLoadedPrimary(true);
      setIsDirty(true);
      return result.layout;
    });
  };

  const handleUnwrapFolder = (folderId: string): void => {
    markUserEditedPrimary((prev) => unwrapSingleItemFolder(prev, folderId));
  };

  const handleUpdateFolderOptions = (folderId: string, options: number): void => {
    markUserEditedPrimary((prev) => updateFolderOptions(prev, folderId, options));
  };

  const handleTransposeLayout = (rows: number, cols: number, hotseat: number): void => {
    markUserEditedPrimary((prev) =>
      transposeLayoutToOrientation(prev, {
        targetRows: rows,
        targetCols: cols,
        targetHotseat: hotseat,
      }),
    );
    showToast(
      isZh ? `已智能转置为 ${cols}×${rows}（可 Ctrl+Z 撤销）` : `Transposed to ${cols}×${rows} (Ctrl+Z to undo)`,
      "success",
    );
  };

  const selectLauncherTab = (tab: "samsung" | "nova"): void => {
    setPanelTab(tab);
    setLastLauncherTab(tab);
  };

  return (
    <div id="page-home">
      {/* Top Toolbar: Primary, Progressive Reference, & Saved Workspaces */}
      <div className="top-control-bar">
        <p className="mb-2">{t("app.tagline")}</p>
        <div className="file-actions-row">
          <FileForm
            id="primaryInputFile"
            label={t("actions.loadPrimary")}
            variant="primary"
            onChange={onChangePrimaryFile}
          />
          {hasUserLoadedPrimary && (
            <FileForm
              id="donorInputFile"
              label={t("actions.loadReference")}
              variant="secondary"
              onChange={onChangeDonorFile}
            />
          )}
          {savedWorkspaces.length > 0 && (
            <button
              type="button"
              className="btn btn-outline-info"
              onClick={() => {
                void refreshSavedWorkspaces();
                setIsLoadSaveModalOpen(true);
              }}
            >
              <i className="fas fa-history me-1" aria-hidden="true" />
              {t("actions.savedWorkspaces", { count: savedWorkspaces.length })}
            </button>
          )}
          <button
            type="button"
            className="help-icon-btn"
            onClick={() => setHelpTopic("load-backups")}
            title={t("actions.helpLoadBackups")}
            aria-label={t("actions.helpLoadBackups")}
          >
            <i className="fas fa-question" aria-hidden="true" />
          </button>
        </div>

        {import.meta.env.DEV && (
          <details className="dev-fixtures-drawer mt-3">
            <summary>{t("dev.fixtures")}</summary>
            <div className="dev-fixtures-controls">
              <select
                className="form-select form-select-sm me-2"
                aria-label={t("dev.fixtureAria")}
                value={selectedDevFixture}
                onChange={(e) => setSelectedDevFixture(e.target.value)}
              >
                {devFixtures.map((fixture) => (
                  <option key={fixture.path} value={fixture.path}>
                    {fixture.path} ({(fixture.size / 1024).toFixed(0)} KB)
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary me-2"
                onClick={() => {
                  const chosen = devFixtures.find((f) => f.path === selectedDevFixture);
                  if (chosen) void fetchBackupIntoSlot(chosen.url, chosen.name, "primary", true);
                }}
              >
                {t("dev.loadAsPrimary")}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary me-3"
                onClick={() => {
                  const chosen = devFixtures.find((f) => f.path === selectedDevFixture);
                  if (chosen) void fetchBackupIntoSlot(chosen.url, chosen.name, "donor", true);
                }}
              >
                {t("dev.loadAsReference")}
              </button>
              <label className="mb-0">
                <input
                  type="checkbox"
                  className="me-1"
                  checked={saveToDevServer}
                  onChange={(e) => setSaveToDevServer(e.target.checked)}
                />
                <small className="text-muted">{t("dev.saveToDevServer")}</small>
              </label>
            </div>
          </details>
        )}
      </div>

      {loadState === "loading" && <div className="alert alert-primary">{t("app.loading")}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {primaryLayout && (
        <>
          {/* Export & Save Panel with Brand Icons & Launcher-Specific Folder Controls */}
          <div className="export-panel card mb-4">
            <div className="export-tabs-header">
              <div className="btn-group flex-wrap" role="tablist" aria-label={t("tabs.groupLabel")}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "nova"}
                  className={`btn export-tab-btn ${
                    panelTab === "nova" ? "btn-primary" : "btn-outline-primary"
                  }`}
                  onClick={() => selectLauncherTab("nova")}
                >
                  <img src="/nova-icon.png" alt="" className="tab-brand-icon" />
                  {t("tabs.nova")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "samsung"}
                  className={`btn export-tab-btn ${
                    panelTab === "samsung" ? "btn-primary" : "btn-outline-primary"
                  }`}
                  onClick={() => selectLauncherTab("samsung")}
                >
                  <img src="/homeup-icon.png" alt="" className="tab-brand-icon" />
                  {t("tabs.samsung")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "lawnchair"}
                  className={`btn export-tab-btn ${
                    panelTab === "lawnchair" ? "btn-primary" : "btn-outline-primary"
                  }`}
                  onClick={() => setPanelTab("lawnchair")}
                >
                  <i className="fas fa-mobile-screen" aria-hidden="true" />
                  {t("tabs.lawnchair")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "save"}
                  className={`btn export-tab-btn ${
                    panelTab === "save" ? "btn-primary" : "btn-outline-primary"
                  }`}
                  onClick={() => setPanelTab("save")}
                >
                  <i className="fas fa-bookmark" aria-hidden="true" />
                  {t("tabs.snapshot")}
                </button>
              </div>
              <span className="export-grid-summary">
                {t("grid.summary", {
                  cols: primaryLayout.grid.cols,
                  rows: primaryLayout.grid.rows,
                  dock: primaryLayout.grid.dockCols,
                  pages: `${primaryLayout.screens.length} ${
                    primaryLayout.screens.length === 1 ? t("grid.page") : t("grid.pages")
                  }`,
                })}
              </span>
            </div>

            {panelTab === "samsung" && (
              <div className="export-tab-body">
                <div className="export-options-row">
                  <label className="export-checkbox">
                    <input
                      type="checkbox"
                      checked={keepWidgets}
                      onChange={(e) => {
                        setKeepWidgets(e.target.checked);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    />
                    {t("samsung.includeWidgets")}
                  </label>
                  <label className="export-checkbox">
                    <input
                      type="checkbox"
                      checked={includeDrawerFolders}
                      onChange={(e) => {
                        setIncludeDrawerFolders(e.target.checked);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    />
                    {t("samsung.exportDrawerFolders")}
                  </label>
                  <label className="export-checkbox">
                    <input
                      type="checkbox"
                      checked={includeDrawerTabs}
                      disabled={!includeDrawerFolders}
                      onChange={(e) => {
                        setIncludeDrawerTabs(e.target.checked);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    />
                    {t("samsung.convertDrawerTabs")}
                  </label>
                </div>

                <div className="folder-settings-row mb-3">
                  <label className="folder-select-group">
                    <span>{t("samsung.openFolderGrid")}</span>
                    <select
                      className="form-select form-select-sm"
                      aria-label={t("samsung.openFolderGridAria")}
                      value={samsungFolderGrid}
                      onChange={(e) => {
                        setSamsungFolderGrid(e.target.value as SamsungFolderGrid);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    >
                      {SAMSUNG_FOLDER_GRIDS.map((g) => (
                        <option key={g} value={g}>
                          {g.replace("X", " × ")}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="export-buttons-row">
                  <button className="btn btn-primary" type="button" onClick={exportHomeUpBundle}>
                    <i className="fas fa-download me-2" aria-hidden="true" />
                    {t("actions.exportHomeUp")}
                  </button>
                  <button
                    type="button"
                    className="help-icon-btn"
                    onClick={() => setHelpTopic("homeup-restore")}
                    title={t("actions.helpHomeUpRestore")}
                    aria-label={t("actions.helpHomeUpRestore")}
                  >
                    <i className="fas fa-question" aria-hidden="true" />
                  </button>
                </div>

                {showSamsungMigrationNotes && samsungConversion && (
                  <CompatibilityNotesBox warnings={samsungConversion.warnings} />
                )}
              </div>
            )}

            {panelTab === "nova" && (
              <div className="export-tab-body">
                <div className="folder-settings-row mb-3">
                  <label className="folder-select-group">
                    <span>{t("nova.openFolderMode")}</span>
                    <select
                      className="form-select form-select-sm"
                      aria-label={t("nova.openFolderModeAria")}
                      value={novaFolderStyle}
                      onChange={(e) => {
                        setNovaFolderStyle(e.target.value as NovaFolderStyle);
                        setNovaFolderConfigModified(true);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    >
                      <option value="WINDOW">{t("nova.windowMode")}</option>
                      <option value="IMMERSIVE">{t("nova.immersiveMode")}</option>
                    </select>
                  </label>

                  {novaFolderStyle === "IMMERSIVE" && (
                    <>
                      <label className="folder-select-group">
                        <span>{t("nova.folderCols")}</span>
                        <select
                          className="form-select form-select-sm"
                          aria-label={t("nova.folderColsAria")}
                          value={novaFolderCols}
                          onChange={(e) => {
                            setNovaFolderCols(Number(e.target.value));
                            setNovaFolderConfigModified(true);
                            if (hasUserLoadedPrimary) setIsDirty(true);
                          }}
                        >
                          {[2, 3, 4, 5, 6, 7].map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="folder-select-group">
                        <span>{t("nova.folderRows")}</span>
                        <select
                          className="form-select form-select-sm"
                          aria-label={t("nova.folderRowsAria")}
                          value={novaFolderRows}
                          onChange={(e) => {
                            setNovaFolderRows(Number(e.target.value));
                            setNovaFolderConfigModified(true);
                            if (hasUserLoadedPrimary) setIsDirty(true);
                          }}
                        >
                          {[2, 3, 4, 5, 6, 7].map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}

                  <label className="folder-select-group">
                    <span>{t("nova.iconPreview")}</span>
                    <select
                      className="form-select form-select-sm"
                      aria-label={t("nova.iconPreviewAria")}
                      value={novaPreviewCols}
                      onChange={(e) => {
                        setNovaPreviewCols(Number(e.target.value) as 2 | 3);
                        setNovaFolderPreviewModified(true);
                        if (hasUserLoadedPrimary) setIsDirty(true);
                      }}
                    >
                      <option value={2}>2 × 2</option>
                      <option value={3}>3 × 3</option>
                    </select>
                  </label>
                </div>

                <div className="export-buttons-row">
                  <button className="btn btn-primary" type="button" onClick={exportNovaArchive}>
                    <i className="fas fa-download me-2" aria-hidden="true" />
                    {t("actions.exportNova")}
                  </button>
                  <button
                    type="button"
                    className="help-icon-btn"
                    onClick={() => setHelpTopic("nova-restore")}
                    title={t("actions.helpNovaRestore")}
                    aria-label={t("actions.helpNovaRestore")}
                  >
                    <i className="fas fa-question" aria-hidden="true" />
                  </button>
                </div>

                {showNovaMigrationNotes && novaConversion && (
                  <CompatibilityNotesBox warnings={novaConversion.warnings} />
                )}
              </div>
            )}

            {panelTab === "lawnchair" && (
              <div className="export-tab-body">
                {primaryLayout.lawnchairBackupBytes ? (
                  <>
                    <p className="mb-2 text-muted small">{t("lawnchair.exportBackupHint")}</p>
                    <div className="export-buttons-row">
                      <button
                        className="btn btn-primary"
                        type="button"
                        onClick={exportLawnchairBackup}
                      >
                        <i className="fas fa-download me-2" aria-hidden="true" />
                        {t("actions.exportLawnchairBackup")}
                      </button>
                      <button
                        type="button"
                        className="help-icon-btn"
                        onClick={() => setHelpTopic("lawnchair-push")}
                        title={t("actions.helpLawnchairExport")}
                        aria-label={t("actions.helpLawnchairExport")}
                      >
                        <i className="fas fa-question" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                ) : primaryLayout.lawnchairDbBytes ? (
                  <>
                    <p className="mb-2 text-muted small">{t("lawnchair.exportHint")}</p>
                    <div className="folder-settings-row mb-3">
                      <span className="lawnchair-branch-badge">
                        <i className="fas fa-code-branch me-1" aria-hidden="true" />
                        {t("lawnchair.branchHint")}:{" "}
                        {primaryLayout.lawnchairBranch === "large-folder"
                          ? t("banners.branchLargeFolder")
                          : t("banners.branchStable")}
                      </span>
                      <label className="folder-select-group ms-2">
                        <span>{isZh ? "导出目标:" : "Export target:"}</span>
                        <select
                          className="form-select form-select-sm"
                          value={lawnchairTargetBranch}
                          onChange={(e) =>
                            setLawnchairTargetBranch(e.target.value as LawnchairBranch)
                          }
                        >
                          <option value="large-folder">
                            {isZh ? "Gridfork（保留大文件夹与独立内网）" : "Gridfork (preserve large folders & inner grid)"}
                          </option>
                          <option value="stable">
                            {isZh ? "上游主线稳定版（安全降级 1×1）" : "Upstream main (safe 1×1 downgrade)"}
                          </option>
                        </select>
                      </label>
                      {undoStack.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleUndo}
                        >
                          <i className="fas fa-undo me-1" aria-hidden="true" />
                          {isZh ? `撤销 (${undoStack.length})` : `Undo (${undoStack.length})`}
                        </button>
                      )}
                      {redoStack.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleRedo}
                        >
                          <i className="fas fa-redo me-1" aria-hidden="true" />
                          {isZh ? "重做" : "Redo"}
                        </button>
                      )}
                    </div>
                    <div className="export-buttons-row">
                      <button className="btn btn-primary" type="button" onClick={exportLawnchairDb}>
                        <i className="fas fa-download me-2" aria-hidden="true" />
                        {t("actions.exportLawnchair")}
                      </button>
                      <button
                        type="button"
                        className="help-icon-btn"
                        onClick={() => setHelpTopic("lawnchair-push")}
                        title={t("actions.helpLawnchairExport")}
                        aria-label={t("actions.helpLawnchairExport")}
                      >
                        <i className="fas fa-question" aria-hidden="true" />
                      </button>
                    </div>
                    <GridforkStudioPanel
                      layout={primaryLayout}
                      config={gridforkConfig}
                      onChangeConfig={setGridforkConfig}
                      onTranspose={handleTransposeLayout}
                      isZh={isZh}
                    />
                  </>
                ) : (
                  <p className="mb-0 text-muted small">{t("lawnchair.noOriginalDb")}</p>
                )}
              </div>
            )}

            {panelTab === "save" && (
              <div className="export-tab-body">
                <p className="mb-2 text-muted small">{t("snapshot.intro")}</p>
                <div className="manual-save-row">
                  <input
                    type="text"
                    className="form-control"
                    placeholder={t("snapshot.namePlaceholder")}
                    aria-label={t("snapshot.nameAria")}
                    value={manualSaveName}
                    onChange={(e) => setManualSaveName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void handleCreateManualSave();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleCreateManualSave()}
                  >
                    <i className="fas fa-save me-1" aria-hidden="true" />
                    {t("actions.saveSnapshot")}
                  </button>
                  {savedWorkspaces.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => {
                        void refreshSavedWorkspaces();
                        setIsLoadSaveModalOpen(true);
                      }}
                    >
                      {t("actions.browseSaves", { count: savedWorkspaces.length })}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Row 1: Primary Editable Workspace */}
          <section className="workspace-section workspace-primary">
            <div className="workspace-banner">
              <div className="workspace-banner-left">
                <span className="workspace-role-pill pill-primary">
                  {hasUserLoadedPrimary ? t("banners.primaryWorkspace") : t("banners.samplePreview")}
                </span>
                <span className={`format-badge format-${primaryLayout.sourceFormat}`}>
                  {primaryLayout.sourceFormat === "nova"
                    ? "Nova"
                    : primaryLayout.sourceFormat === "samsung"
                      ? "Samsung"
                      : "Lawnchair"}
                </span>
                {primaryLayout.lawnchairBranch && (
                  <span
                    className={`format-badge branch-${primaryLayout.lawnchairBranch}`}
                    title={t("banners.launcherBranch")}
                  >
                    <i className="fas fa-code-branch me-1" aria-hidden="true" />
                    {primaryLayout.lawnchairBranch === "large-folder"
                      ? t("banners.branchLargeFolder")
                      : t("banners.branchStable")}
                  </span>
                )}
                <strong className="workspace-filename">
                  {primaryFilename || primaryLayout.sourceFormat}
                </strong>
                {primaryBackupTimestamp && (
                  <span className="workspace-backup-date" title={t("banners.originalBackupDate")}>
                    <i className="far fa-clock me-1" aria-hidden="true" />
                    {formatBackupDate(primaryBackupTimestamp)}
                  </span>
                )}
              </div>
              {hasUserLoadedPrimary && lastAutosavedAt && (
                <span className="autosave-status-pill" title={t("banners.storedLocally")}>
                  <i className="fas fa-check-circle text-success me-1" aria-hidden="true" />
                  {t("banners.autosaved", { when: formatRelativeTimeAgo(lastAutosavedAt) })}
                </span>
              )}
            </div>

            <PagesView
              layout={primaryLayout}
              folderDisplay={primaryFolderDisplay}
              editable
              placedPrimaryKeys={placedPrimaryKeys}
              openFolderId={openFolderModal?.origin === "primary" ? openFolderModal.folderId : null}
              onOpenFolderChange={(folderId) =>
                setOpenFolderModal(folderId ? { origin: "primary", folderId } : null)
              }
              dragSession={dragSession}
              hoverTarget={hoverTarget}
              onBeginDrag={handleBeginDrag}
              onUnwrapFolder={handleUnwrapFolder}
              onResizeGrid={handleResizeGrid}
              onResizeDock={handleResizeDock}
              onAddScreen={handleAddScreen}
              onRemoveScreen={handleRemoveScreen}
              onRenameFolder={handleRenameFolder}
              onResizeFolder={handleResizeFolder}
              onUpdateFolderOptions={handleUpdateFolderOptions}
            />
          </section>

          {/* Row 2: Secondary Reference / Donor Workspace */}
          {donorLayout && (
            <section className="workspace-section workspace-donor mt-4">
              <div className="workspace-banner">
                <div className="workspace-banner-left">
                  <span className="workspace-role-pill pill-donor">
                    {t("banners.referenceBackup")}
                  </span>
                  <span className={`format-badge format-${donorLayout.sourceFormat}`}>
                    {donorLayout.sourceFormat === "nova"
                      ? "Nova"
                      : donorLayout.sourceFormat === "samsung"
                        ? "Samsung"
                        : "Lawnchair"}
                  </span>
                  <strong className="workspace-filename">
                    {donorFilename || donorLayout.sourceFormat}
                  </strong>
                  {donorBackupTimestamp && (
                    <span className="workspace-backup-date" title={t("banners.originalBackupDate")}>
                      <i className="far fa-clock me-1" aria-hidden="true" />
                      {formatBackupDate(donorBackupTimestamp)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary ms-auto"
                  onClick={() => {
                    setRawDonorLayout(undefined);
                    setDonorFilename("");
                    setDonorBackupTimestamp(undefined);
                    if (openFolderModal?.origin === "donor") setOpenFolderModal(null);
                  }}
                >
                  <i className="fas fa-times me-1" aria-hidden="true" />
                  {t("actions.closeReference")}
                </button>
              </div>

              <PagesView
                layout={donorLayout}
                folderDisplay={donorFolderDisplay}
                editable={false}
                placedPrimaryKeys={placedPrimaryKeys}
                openFolderId={openFolderModal?.origin === "donor" ? openFolderModal.folderId : null}
                onOpenFolderChange={(folderId) =>
                  setOpenFolderModal(folderId ? { origin: "donor", folderId } : null)
                }
                dragSession={dragSession}
                hoverTarget={hoverTarget}
                onBeginDrag={handleBeginDrag}
              />
            </section>
          )}
        </>
      )}

      {dragSession && (
        <PointerDragLayer
          session={dragSession}
          hoverTarget={hoverTarget}
          primaryLayout={primaryLayout}
          folderPreviewCols={primaryFolderDisplay.previewGridCols}
          onUpdate={(next, hover) => {
            setDragSession(next);
            setHoverTarget(hover);
          }}
          onCommit={handleCommitDrag}
          onCancel={clearDragState}
        />
      )}

      {helpTopic && <HelpModal topic={helpTopic} onClose={() => setHelpTopic(null)} />}
      {exportModalInfo && (
        <HelpModal exportInfo={exportModalInfo} onClose={() => setExportModalInfo(null)} />
      )}

      {isLoadSaveModalOpen && (
        <LoadSaveModal
          saves={savedWorkspaces}
          onLoadSave={(record) => {
            restoreSavedRecord(record);
            setIsLoadSaveModalOpen(false);
          }}
          onDeleteSave={(id) => {
            void (async () => {
              await deleteSavedWorkspace(id);
              await refreshSavedWorkspaces();
            })();
          }}
          onClose={() => setIsLoadSaveModalOpen(false)}
        />
      )}

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`editor-bottom-toast toast-${toast.tone}`}
        >
          <i
            className={`fas ${
              toast.tone === "success" ? "fa-check-circle" : "fa-exclamation-circle"
            } me-2`}
            aria-hidden="true"
          />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default App;
