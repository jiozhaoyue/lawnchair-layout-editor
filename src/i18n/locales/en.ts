/**
 * English dictionary —— 作为类型基准。所有语言的键必须与此完全一致，
 * 由 `Dictionary` 类型在编译期强制。
 */
const en = {
  app: {
    title: "Lawnchair Layout Editor",
    tagline:
      "Open, edit, and convert Lawnchair launcher databases and Nova Launcher / Samsung Home Up backups locally in your browser.",
    loading: "Opening backup file…",
    noScript: "You need to enable JavaScript to run this app.",
    language: "Language",
  },

  icons: {
    workProfile: "Work Profile app",
    pwa: "Installed Web App (PWA)",
  },

  footer: {
    runsOnDevice: "Runs on-device — backups never leave your browser",
    github: "GitHub",
    docs: "Docs",
    license: "License",
    upstreamCredit: "Derived from {name} by {author}",
    upstreamNoLicense: "Upstream ships no license file",
  },

  actions: {
    loadPrimary: "Load Primary Backup",
    loadReference: "Load Reference Backup",
    savedWorkspaces: "Saved Workspaces ({count})",
    browseSaves: "Browse Saves ({count})",
    saveSnapshot: "Save Snapshot",
    closeReference: "Close Reference",
    exportHomeUp: "Export Home Up Bundle (.zip)",
    exportNova: "Export Nova Backup (.novabackup)",
    exportLawnchair: "Export Lawnchair Database (.db)",
    exportLawnchairBackup: "Export Lawnchair Backup (.lawnchairbackup)",
    helpLoadBackups: "Where to find backup files on your phone",
    helpHomeUpRestore: "How to restore this backup in Samsung Home Up",
    helpNovaRestore: "How to restore a Nova Launcher backup",
    helpPlayIcons: "How online app lookup works and what is shared",
    helpLawnchairExport: "How to push this database back to your phone",
    resolveUnknownOnline: "Resolve unknown apps online",
    remove: "Remove",
  },

  tabs: {
    groupLabel: "Export or save",
    nova: "Nova Launcher",
    samsung: "Samsung Home Up",
    lawnchair: "Lawnchair",
    snapshot: "Save Snapshot",
  },

  banners: {
    primaryWorkspace: "Primary Workspace",
    samplePreview: "Sample Preview",
    referenceBackup: "Reference Backup",
    originalBackupDate: "Original backup date",
    storedLocally: "Stored locally in IndexedDB",
    autosaved: "Autosaved {when}",
    launcherBranch: "Launcher branch",
    branchStable: "Lawnchair stable",
    branchLargeFolder: "Lawnchair GridFork (app.lawnchair.gridfork)",
    branchUnknown: "Unrecognized Lawnchair build",
  },

  catalog: {
    searchPlaceholder: "Search apps by name or package...",
    filterAria: "Filter apps by source",
    title: "App drawer",
    empty: "No apps match this filter.",
    summaryAll: "Installed Apps in Backup ({count}) — drag any app onto a screen or dock",
    summaryFiltered:
      "Installed Apps in Backup ({shown} of {total}) — drag any app onto a screen or dock",
  },

  page: {
    add: "Add page",
    remove: "Remove page",
    removeEmpty: "Remove empty page",
    previous: "Previous page",
    next: "Next page",
    previousScreen: "Previous screen",
    nextScreen: "Next screen",
    pageLabel: "Page {number}",
    defaultLabel: "Default",
    defaultHomeScreen: "Default Home Screen",
    collapse: "Collapse",
    expand: "Expand",
    shiftDropHint: "{key} + Drop to replace an item",
    dropToRemove: "Drop here to remove “{name}” from Home",
    dragToEdge: "Drag to icon edges to push or swap",
    dropCenterFolder: "Drop on an icon's center for a folder",
    clickFolderToOpen: "Click any folder to open or edit",
    referenceDragHint: "Drag any app or folder up into your Primary workspace",
    referenceFolderHint: "Click any folder to inspect its contents",
    referencePlacedHint: "Dimmed items are already placed on Primary",
  },

  drag: {
    replace: "Replace",
    folder: "Folder",
    blocked: "Blocked",
    unnamed: "Unnamed",
  },

  gridControls: {
    addRowTop: "Add row at top",
    removeRowTop: "Remove top row",
    addRowBottom: "Add row at bottom",
    removeRowBottom: "Remove bottom row",
    addColumnLeft: "Add column on left",
    removeColumnLeft: "Remove left column",
    addColumnRight: "Add column on right",
    removeColumnRight: "Remove right column",
    addDockLeft: "Add dock slot on left",
    removeDockLeft: "Remove left dock slot",
    addDockRight: "Add dock slot on right",
    removeDockRight: "Remove right dock slot",
  },

  folder: {
    openHint: "{name} ({count} items — click to open)",
    unnamed: "Unnamed Folder",
    nameAria: "Folder name",
    close: "Close folder",
    gridPill: "{cols} × {rows} grid",
    gridPillTitle: "Target folder interior grid",
    unwrapSingle: "Unwrap single icon",
    unwrapSingleTitle: "Replace this 1-item folder with the standalone app icon",
    hintDragOutside: "Drag any icon outside up into Primary",
    hintEscCancel: "Drop on empty space or press {key} to cancel",
    hintEditTitle: "Edit title above",
    hintReorder: "Drag inside to reorder",
    hintDragToScreen: "Drag outside onto screen or dock ({key} to cancel)",
    pageDivider: "Folder Page {page} of {total} ({cols}×{rows})",
    widgetHint: "{name} ({cols}×{rows} widget)",
    workProfileHint: "{name} (Work Profile)",
    alreadyOnPrimary: "Already on Primary",
    allAppsOnPrimary: "All apps already on Primary",
    rename: "Rename",
    unwrap: "Unwrap",
    resizeHandle: "Resize folder",
  },

  folderResize: {
    invalidSpan: "Folder size must be between 1×1 and {max}×{max}.",
    stableBranch:
      "This database comes from the Lawnchair stable build, which does not support spanning large folders. Use a large-folder PR build (PR #7558) database instead.",
    outOfBounds: "Cannot fit {x}×{y}: it would exceed the {cols}×{rows} grid bounds.",
    occupied: "Cannot fit {x}×{y}: that area is already occupied by another item.",
  },

  grid: {
    summary: "Grid: {cols} × {rows} · Dock: {dock} slots · {pages}",
    page: "page",
    pages: "pages",
    rowsLabel: "Rows",
    colsLabel: "Columns",
    dockLabel: "Dock slots",
    dockCaption: "Dock ({count} slots)",
    edgeTopLabel: "Top row ({count} rows)",
    edgeBottomLabel: "Bottom row ({count} rows)",
    edgeColsLabel: "{count} cols",
  },

  saves: {
    title: "Saved Workspaces",
    titleCount: "Saved Workspaces ({count})",
    close: "Close saved workspaces",
    autosave: "Autosave",
    autoBadge: "Auto",
    unnamed: "Unnamed Save",
    unknownDate: "Unknown backup date",
    sourceFile: "Source backup file",
    bundledReference: "Bundled reference backup",
    deleteTitle: "Delete this saved workspace",
    deleteAria: "Delete {name}",
    load: "Load",
    delete: "Delete",
    empty:
      "No saved workspaces yet. Your edits autosave automatically once you load a backup, or you can create named snapshots under the Save Snapshot tab.",
    refPrefix: "Ref: {name}",
    originalBackup: "Original backup:",
    modified: "Modified",
  },

  warnings: {
    summary: "Migrating from one launcher format to another will result in the loss of launcher-specific features ({count})",
    intro: "Migrating from one launcher format to another will result in the loss of launcher-specific features, including:",
    category: {
      "subgrid-snapped":
        "Half-cell (subgrid) widgets snapped to whole grid cells (One UI Home requires integer cells)",
      "nova-gesture-dropped": "Per-icon swipe gestures dropped",
      "work-profile-downgraded":
        "Work Profile apps also in Personal Profile (will restore as Personal shortcuts)",
      "work-only-skipped":
        "Work-only apps not found in Personal Profile (will be dropped on restore unless installed in Personal)",
      "extra-dock-page-dropped": "Extra Nova dock pages dropped (One UI Home has a single dock page)",
      "stacked-widget-flattened":
        "Samsung widget stacks flattened to primary widget (Nova Launcher does not support swipeable widget stacks)",
      "widget-skipped": "Home screen widgets requiring manual tap-to-bind or skipped",
      "unsupported-action": "Launcher-specific shortcut actions skipped",
      collision: "Items nudged to nearby cells to avoid overlap",
      "hotseat-duplicate": "Duplicate dock slot items skipped",
      "out-of-bounds": "Items skipped because all target slots were full",
    },
  },

  samsung: {
    includeWidgets: "Include home screen widgets",
    exportDrawerFolders: "Export app drawer folders",
    convertDrawerTabs: "Convert app drawer tabs into folders",
    openFolderGrid: "Open folder grid (Cols × Rows):",
    openFolderGridAria: "Samsung open folder grid",
  },

  nova: {
    openFolderMode: "Open folder mode:",
    openFolderModeAria: "Nova open folder view mode",
    windowMode: "Window (auto up to 4 × 4)",
    immersiveMode: "Immersive (custom grid)",
    folderCols: "Folder cols:",
    folderColsAria: "Nova immersive folder columns",
    folderRows: "Folder rows:",
    folderRowsAria: "Nova immersive folder rows",
    iconPreview: "Folder icon preview (Cols × Rows):",
    iconPreviewAria: "Nova closed folder icon preview grid",
  },

  lawnchair: {
    targetGrid: "Target database grid:",
    targetGridAria: "Lawnchair target grid",
    branchHint: "Detected branch",
    exportHint:
      "The exported database keeps every table except favorites unchanged. Every row is written with modified = 0.",
    noOriginalDb: "Load a Lawnchair .db first to enable database export.",
    exportNeedsDb: "The original database bytes are required to rebuild the file.",
    exportDone: "Database exported as {filename}",
    exportBackupHint:
      "Rebuilds the .lawnchairbackup archive: only launcher.db is rewritten, all other entries are kept.",
    exportNeedsBackup: "The original .lawnchairbackup bytes are required to rebuild the archive.",
    exportBackupDone: "Backup exported as {filename}",
    exportStats: "{screens} pages · {folders} folders · {apps} apps · {dock} dock slots",
    pushSteps: "Push the database back to your phone",
    restartHint:
      "Lawnchair keeps the layout in memory, so the launcher must be restarted after pushing the file.",
  },

  snapshot: {
    intro:
      "Edits automatically save in the background to an Autosave slot in your browser's IndexedDB. Save a named checkpoint below if you want to branch or compare multiple layouts.",
    namePlaceholder: "Optional snapshot name (e.g. Minimal 5x6 layout)",
    nameAria: "Snapshot name",
    saved: "Saved snapshot \"{name}\".",
    savedUnnamed: "Saved workspace snapshot.",
  },

  play: {
    resolving: "(resolving {done}/{total}…)",
    unknownCount: "({count} unknown)",
    resolved: "Resolved {count} online.",
    resolvedOne: "Resolved {count} app online.",
    unreachable: "Could not reach app stores right now — toggle off and on to retry.",
  },

  dev: {
    fixtures: "Developer Test Fixtures",
    fixtureAria: "Dev local backup fixture",
    loadAsPrimary: "Load as Primary",
    loadAsReference: "Load as Reference",
    saveToDevServer: "Save exports to dev server",
  },

  errors: {
    unsupportedFile:
      "Choose a Nova (.novabackup), Samsung Home Up (.exml / .xml), Lawnchair (launcher_*.db or .lawnchairbackup), Microsoft Launcher (.zip) or Launcher Layout Studio (.json) backup file.",
    devExportFailed: "Dev server export failed ({status})",
    fetchFailed: "Failed to fetch {url} ({status})",
    dropRejected: "Cannot drop item at that position.",
    missingRoot: "Missing #root element",
  },

  dropRejections: {
    "reference-not-on-primary": "Reference items are not on your Primary workspace.",
    "folder-in-itself": "Cannot move a folder inside itself.",
    "item-not-found": "Could not locate dragged item.",
    "widget-in-folder": "Widgets cannot be placed inside folders.",
    "nested-folder": "Folders cannot be nested inside another folder.",
    "folder-missing": "Target folder no longer exists.",
    "widget-in-dock": "Widgets cannot be placed in the dock.",
    "item-not-in-folder": "This item cannot be added to a folder.",
    "folder-on-dock-item": "Cannot create a folder on this dock item.",
    "dock-full":
      "Dock is full ({cols}/{cols} slots) — drop in the center to group into a folder, hold Shift to replace, or expand dock slots.",
    "dock-no-free-slot": "No free dock slot available to push neighbors into.",
    "page-missing": "Target page does not exist.",
    "widget-in-folder-group": "Widgets cannot be grouped into folders.",
    "widget-displace-no-space":
      "No free space on Page {page} to displace widget \"{name}\" (hold Shift to replace it).",
    "page-full":
      "Page {page} is completely full — drop in the center to group into a folder, hold Shift to replace, or move to another page.",
    "widget-overlap":
      "Cannot overlap another widget on Page {page} — drop onto empty cells instead.",
    "widget-not-enough-cells":
      "Not enough free cells on Page {page} to fit this {x}×{y} widget.",
  },

  categories: {
    all: "All",
    allTooltip: "Show all installed apps in this backup",
    user: "User",
    userTooltip: "Third-party apps",
    google: "Google",
    googleTooltip: "Google apps & services (com.google.*, Chrome, Play Store)",
    samsung: "Samsung",
    samsungTooltip: "Samsung system & Galaxy Store apps (com.samsung.*, com.sec.*)",
    system: "System",
    systemTooltip: "Core Android packages (com.android.*)",
  },

  help: {
    close: "Close help",
    savedDirectly: "Saved directly to",
    exportedTitle: "Exported {filename}",
    copy: "Copy",
    copied: "Copied",
    shellPowerShell: "PowerShell (Windows)",
    shellBash: "Bash / zsh (macOS & Linux)",
    needHomeUpBefore: "Need Home Up? Install",
    needHomeUpMiddle: "(or",
    needHomeUpAfter:
      ") from the Samsung Galaxy Store. Home Up does not add its own icon to the app drawer — open it via Good Lock → Home Up or Home screen settings → More customizations (One UI 7+).",

    loadBackups: {
      title: "Where to Find Your Launcher Backup Files",
      novaHeading: "Nova Launcher (.novabackup)",
      novaStep1Before: "Open",
      novaSettingsPath: "Nova Settings → Backup & restore → Backup",
      novaStep1After: ".",
      novaStep2: "Save to device storage or share directly to Google Drive / your computer.",
      samsungHeading: "Samsung Home Up (.exml)",
      samsungIntroBefore:
        "On your phone, open Home Up → Home screen → Backup and Restore and tap Immediate to snapshot your current layout. Because Android restricts Android/data/ from on-phone apps, copy the .exml file from a computer using either USB File Transfer or ADB:",
      usbOption: "Option 1 — USB File Transfer (No ADB required):",
      usbStep1Before: "Plug your phone into your PC and select",
      usbFileMode: "Transferring files / Android Auto",
      usbStep1After: ".",
      usbStep2Before: "Enable Show hidden items in your PC's file browser (both backup folders start with a dot",
      usbStep2After: ") and navigate to:",
      usbStep3Before: "Copy the newest",
      usbStep3Middle: "file (highest number / last when sorted alphabetically) to your PC.",
      adbOption: "Option 2 — Pull Latest Backup via ADB:",
      adbNote:
        "Home Up names backups with 13-digit epoch millisecond timestamps, so the last file in alphabetical order is always the newest:",
    },

    homeupRestore: {
      title: "How to Restore a Samsung Home Up Bundle (.zip)",
      bundleName: "Home Up Bundle (.zip)",
      introBefore: "Each exported",
      introMiddle: "contains two sibling folders with matching timestamps (Home Up requires the",
      introAfter: "preview card to display the backup in its Restore list):",
      layoutFileNote: "(layout file)",
      previewFileNote: "(required restore preview)",
      usbHeading: "Option 1 — USB File Transfer",
      usbStep1: "Extract the downloaded ZIP on your computer (enable Show hidden items).",
      usbStep2Before: "Connect your phone in",
      usbTransferMode: "Transferring files",
      usbStep2Middle: "mode and copy the",
      usbStep2And: "and",
      usbStep2After: "files into their matching folders under",
      usbStep3Before: "Open",
      homeUpPath: "Home Up → Home screen → Backup and Restore",
      usbStep3After: "and tap your new entry to apply.",
      adbHeading: "Option 2 — Push via ADB",
      adbNoteBefore: "When you click",
      adbNoteAfter:
        ", a ready-to-copy adb push command dialog will pop up automatically with your exact exported filename filled in.",
      runFromFolder:
        "Run this from the folder where {filename} was saved to extract and push both the layout and its preview card onto your phone:",
      usbSummary:
        "Extract {filename} (with hidden files visible) and copy .AutoBackup and .AutoBackupPreview into Internal storage/Android/data/com.samsung.android.app.homestar/files/.",
      applyHint:
        "Then open Home Up → Home screen → Backup and Restore on your phone and tap the newest backup entry to apply.",
    },

    novaRestore: {
      title: "How to Restore a Nova Launcher Backup",
      adbPush: "adb push",
      exportPushHint:
        "Push {filename} to your phone's Downloads folder via ADB (or copy via USB / Google Drive):",
      exportRestoreHint:
        "Then open Nova Settings → Backup & restore → Restore or manage backups and select {filename}.",
      step1Before: "Copy the exported",
      step1After: "file onto your Android phone (via USB, Google Drive, or",
      step2Before: "Open",
      novaRestorePath: "Nova Settings → Backup & restore → Restore or manage backups",
      step2After: "and select the",
      step2Tail: "file (or tap it directly in your file manager).",
      step3:
        "If any widgets came from a different device or launcher, tap each widget placeholder once on your home screen to grant Android widget binding permission.",
    },

    playIcons: {
      title: "Resolving Unknown Apps Online",
      introBefore: "Samsung Home Up backups only store internal Android app IDs (such as",
      introAfter:
        ") without app names or icons. Core system apps and any matching apps from a loaded Nova Reference Backup are filled in locally first.",
      sharedHeading: "What is shared when enabled",
      sharedBodyBefore: "This option is",
      offByDefault: "off by default",
      sharedBodyMiddle:
        ". When turned on, app IDs for any remaining unknown apps in your backup (including sideloaded or private work apps, if present) are checked in order against",
      playStore: "Google Play",
      galaxyStore: "Samsung Galaxy Store",
      fdroid: "F-Droid / IzzyOnDroid",
      sharedBodyAfter:
        "to look up their display name and icon. Your backup file, folder names, and home screen layout stay in your browser.",
    },

    lawnchairPush: {
      title: "How to Push This Database Back to Your Phone",
      intro:
        "The exported database keeps every table except favorites unchanged, and every rewritten row is written with modified = 0. Push it over the live file, then restart the launcher.",
      pathNoteBefore: "Use the real app data path",
      pathNoteMiddle: "instead of",
      pathNoteAfter:
        "— the latter is a symlink whose SELinux context makes SQLite fail with SQLITE_CANTOPEN.",
      pullHeading: "Pull the current database first",
      pushHeading: "Push the edited database",
      restartHeading: "Restart the launcher",
      restartNote:
        "Lawnchair keeps the layout in memory, so the library is correct but the home screen will not refresh until the launcher restarts.",
    },
  },
} as const;

export default en;
