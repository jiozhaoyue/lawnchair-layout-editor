import type { Dictionary } from "../types";

/**
 * 简体中文字典 —— 键集合必须与英文基准完全一致。
 * `satisfies` 约束保证漏翻或多余键在编译期报错。
 */
const zhCN = {
  app: {
    title: "Lawnchair 布局编辑器",
    tagline:
      "在浏览器本地打开、编辑与转换 Lawnchair 桌面数据库，以及 Nova Launcher / Samsung Home Up 备份。",
    loading: "正在打开备份文件…",
    noScript: "需要启用 JavaScript 才能运行本应用。",
    language: "语言",
  },

  icons: {
    workProfile: "工作资料应用",
    pwa: "已安装的网页应用（PWA）",
  },

  footer: {
    runsOnDevice: "全部在本机运行——备份不会离开你的浏览器",
    github: "GitHub",
    docs: "文档",
    license: "许可证",
    upstreamCredit: "衍生自 {author} 的 {name}",
    upstreamNoLicense: "上游未附带许可证文件",
  },

  actions: {
    loadPrimary: "载入主备份",
    loadReference: "载入参照备份",
    savedWorkspaces: "已保存工作区（{count}）",
    browseSaves: "浏览存档（{count}）",
    saveSnapshot: "保存快照",
    closeReference: "关闭参照",
    exportHomeUp: "导出 Home Up 整包（.zip）",
    exportNova: "导出 Nova 备份（.novabackup）",
    exportLawnchair: "导出 Lawnchair 数据库（.db）",
    exportLawnchairBackup: "导出 Lawnchair 备份（.lawnchairbackup）",
    helpLoadBackups: "手机上哪里找备份文件",
    helpHomeUpRestore: "如何在 Samsung Home Up 中恢复此备份",
    helpNovaRestore: "如何恢复 Nova Launcher 备份",
    helpPlayIcons: "在线查询应用信息是怎么工作的、会上传什么",
    helpLawnchairExport: "如何把这个数据库推回手机",
    resolveUnknownOnline: "在线解析未知应用",
    remove: "移除",
  },

  tabs: {
    groupLabel: "导出或保存",
    nova: "Nova Launcher",
    samsung: "Samsung Home Up",
    lawnchair: "Lawnchair",
    snapshot: "保存快照",
  },

  banners: {
    primaryWorkspace: "主工作区",
    samplePreview: "示例预览",
    referenceBackup: "参照备份",
    originalBackupDate: "原始备份日期",
    storedLocally: "已存储在本地 IndexedDB",
    autosaved: "已自动保存 {when}",
    launcherBranch: "Launcher 分支",
    branchStable: "Lawnchair 稳定版",
    branchLargeFolder: "Lawnchair GridFork（app.lawnchair.gridfork）",
    branchUnknown: "未识别的 Lawnchair 构建",
  },

  catalog: {
    searchPlaceholder: "按名称或包名搜索应用…",
    filterAria: "按来源筛选应用",
    title: "应用抽屉",
    empty: "没有符合此筛选的应用。",
    summaryAll: "备份中的已安装应用（{count}）——把任意应用拖到主屏或热座",
    summaryFiltered: "备份中的已安装应用（{shown} / {total}）——把任意应用拖到主屏或热座",
  },

  page: {
    add: "添加页面",
    remove: "删除页面",
    removeEmpty: "删除空页面",
    previous: "上一页",
    next: "下一页",
    previousScreen: "上一屏",
    nextScreen: "下一屏",
    pageLabel: "第 {number} 页",
    defaultLabel: "默认",
    defaultHomeScreen: "默认主屏幕",
    collapse: "收起",
    expand: "展开",
    shiftDropHint: "{key} + 拖放可替换项目",
    dropToRemove: "拖到这里把「{name}」从主屏幕移除",
    dragToEdge: "拖到图标边缘可推挤或交换",
    dropCenterFolder: "拖到图标中心可建文件夹",
    clickFolderToOpen: "点击任意文件夹可打开或编辑",
    referenceDragHint: "把任意应用或文件夹拖进主工作区",
    referenceFolderHint: "点击任意文件夹查看其内容",
    referencePlacedHint: "变暗的项目已在主工作区中",
  },

  drag: {
    replace: "替换",
    folder: "文件夹",
    blocked: "不可放置",
    unnamed: "未命名",
  },

  gridControls: {
    addRowTop: "在顶部添加一行",
    removeRowTop: "删除顶部行",
    addRowBottom: "在底部添加一行",
    removeRowBottom: "删除底部行",
    addColumnLeft: "在左侧添加一列",
    removeColumnLeft: "删除左侧列",
    addColumnRight: "在右侧添加一列",
    removeColumnRight: "删除右侧列",
    addDockLeft: "在左侧添加热座槽位",
    removeDockLeft: "删除左侧热座槽位",
    addDockRight: "在右侧添加热座槽位",
    removeDockRight: "删除右侧热座槽位",
  },

  folder: {
    openHint: "{name}（{count} 个项目——点击打开）",
    unnamed: "未命名文件夹",
    nameAria: "文件夹名称",
    close: "关闭文件夹",
    gridPill: "{cols} × {rows} 网格",
    gridPillTitle: "目标文件夹内部网格",
    unwrapSingle: "拆出单个图标",
    unwrapSingleTitle: "把这个只有 1 个项目的文件夹换成独立应用图标",
    hintDragOutside: "把任意图标拖到外面放进主工作区",
    hintEscCancel: "拖到空白处或按 {key} 取消",
    hintEditTitle: "在上方编辑标题",
    hintReorder: "在内部拖动可重排",
    hintDragToScreen: "拖到外面放到主屏幕或热座（按 {key} 取消）",
    pageDivider: "文件夹第 {page} 页 / 共 {total} 页（{cols}×{rows}）",
    widgetHint: "{name}（{cols}×{rows} 小组件）",
    workProfileHint: "{name}（工作资料）",
    alreadyOnPrimary: "已在主工作区",
    allAppsOnPrimary: "所有应用都已在主工作区",
    rename: "重命名",
    unwrap: "拆开",
    resizeHandle: "调整文件夹尺寸",
  },

  folderResize: {
    invalidSpan: "文件夹尺寸必须在 1×1 到 {max}×{max} 之间。",
    stableBranch:
      "当前数据库来自 Lawnchair 稳定版，不支持跨格大文件夹。请改用大文件夹 PR 版（PR #7558）的库。",
    outOfBounds: "放不下 {x}×{y}：会超出 {cols}×{rows} 网格边界。",
    occupied: "放不下 {x}×{y}：该区域已有其他项目占用。",
  },

  grid: {
    summary: "网格：{cols} × {rows} · 热座：{dock} 格 · {pages}",
    page: "页",
    pages: "页",
    rowsLabel: "行数",
    colsLabel: "列数",
    dockLabel: "热座格数",
    dockCaption: "热座（{count} 格）",
    edgeTopLabel: "顶行（{count} 行）",
    edgeBottomLabel: "底行（{count} 行）",
    edgeColsLabel: "{count} 列",
  },

  saves: {
    title: "已保存工作区",
    titleCount: "已保存工作区（{count}）",
    close: "关闭已保存工作区",
    autosave: "自动保存",
    autoBadge: "自动",
    unnamed: "未命名存档",
    unknownDate: "未知备份日期",
    sourceFile: "源备份文件",
    bundledReference: "随附参照备份",
    deleteTitle: "删除此已保存工作区",
    deleteAria: "删除 {name}",
    load: "载入",
    delete: "删除",
    empty:
      "还没有已保存的工作区。载入备份后编辑会自动保存，也可以在「保存快照」标签页创建命名快照。",
    refPrefix: "参照：{name}",
    originalBackup: "原始备份：",
    modified: "修改于",
  },

  warnings: {
    summary: "跨启动器格式迁移会丢失该启动器独有的特性（{count}）",
    intro: "跨启动器格式迁移会丢失该启动器独有的特性，包括：",
    category: {
      "subgrid-snapped": "半格（子网格）小组件被吸附到整格（One UI Home 只支持整数格）",
      "nova-gesture-dropped": "单图标滑动手势已丢弃",
      "work-profile-downgraded": "工作资料应用同时在个人资料中存在（将恢复为个人快捷方式）",
      "work-only-skipped": "仅工作资料存在的应用在个人资料中找不到（除非个人资料也安装，否则恢复时丢弃）",
      "extra-dock-page-dropped": "多余的 Nova 热座页已丢弃（One UI Home 只有单页热座）",
      "stacked-widget-flattened":
        "Samsung 堆叠小组件被压平为主小组件（Nova Launcher 不支持可滑动堆叠小组件）",
      "widget-skipped": "需要手动点选绑定的小组件已跳过",
      "unsupported-action": "启动器专有的快捷方式动作已跳过",
      collision: "项目被挪到邻近格子以避免重叠",
      "hotseat-duplicate": "重复的热座槽位项目已跳过",
      "out-of-bounds": "目标槽位已满，项目被跳过",
    },
  },

  samsung: {
    includeWidgets: "包含桌面小组件",
    exportDrawerFolders: "导出应用抽屉文件夹",
    convertDrawerTabs: "把应用抽屉页签转换为文件夹",
    openFolderGrid: "打开文件夹网格（列 × 行）：",
    openFolderGridAria: "Samsung 打开文件夹网格",
  },

  nova: {
    openFolderMode: "打开文件夹方式：",
    openFolderModeAria: "Nova 打开文件夹视图模式",
    windowMode: "窗口（最多自动到 4 × 4）",
    immersiveMode: "沉浸式（自定义网格）",
    folderCols: "文件夹列数：",
    folderColsAria: "Nova 沉浸式文件夹列数",
    folderRows: "文件夹行数：",
    folderRowsAria: "Nova 沉浸式文件夹行数",
    iconPreview: "文件夹图标预览（列 × 行）：",
    iconPreviewAria: "Nova 关闭态文件夹图标预览网格",
  },

  lawnchair: {
    targetGrid: "目标数据库网格：",
    targetGridAria: "Lawnchair 目标网格",
    branchHint: "识别到的分支",
    exportHint: "导出的数据库除 favorites 外的所有表原样保留，每一行都写 modified = 0。",
    noOriginalDb: "请先载入一个 Lawnchair .db，才能启用数据库导出。",
    exportNeedsDb: "重建文件需要原始数据库字节。",
    exportDone: "数据库已导出为 {filename}",
    exportBackupHint:
      "以原始 .lawnchairbackup 为模板重建：只重写 launcher.db，其余成员原样保留。",
    exportNeedsBackup: "重建备份包需要原始 .lawnchairbackup 字节。",
    exportBackupDone: "备份已导出为 {filename}",
    exportStats: "{screens} 页 · {folders} 个文件夹 · {apps} 个应用 · {dock} 个热座槽位",
    pushSteps: "把数据库推回手机",
    restartHint: "Lawnchair 会把布局缓存在内存里，推文件后必须重启启动器才会生效。",
  },

  snapshot: {
    intro:
      "编辑会自动在后台保存到浏览器 IndexedDB 的「自动保存」槽位。若想分叉或对比多套布局，可在下方保存一个命名检查点：",
    namePlaceholder: "可选的快照名（例如 极简 5x6 布局）",
    nameAria: "快照名称",
    saved: "已保存快照「{name}」。",
    savedUnnamed: "已保存工作区快照。",
  },

  play: {
    resolving: "（正在解析 {done}/{total}…）",
    unknownCount: "（{count} 个未知）",
    resolved: "已在线解析 {count} 个应用。",
    resolvedOne: "已在线解析 {count} 个应用。",
    unreachable: "暂时连不上应用商店——关掉再打开开关即可重试。",
  },

  dev: {
    fixtures: "开发者测试样本",
    fixtureAria: "开发者本地备份样本",
    loadAsPrimary: "载入为主备份",
    loadAsReference: "载入为参照",
    saveToDevServer: "把导出保存到开发服务器",
  },

  errors: {
    unsupportedFile:
      "请选择 Nova（.novabackup）、Samsung Home Up（.exml / .xml）、Lawnchair（launcher_*.db 或 .lawnchairbackup）、Microsoft Launcher（.zip）或 Launcher Layout Studio（.json）备份文件。",
    devExportFailed: "开发服务器导出失败（{status}）",
    fetchFailed: "拉取 {url} 失败（{status}）",
    dropRejected: "该项目不能放到此位置。",
    missingRoot: "缺少 #root 元素",
  },

  dropRejections: {
    "reference-not-on-primary": "参照备份中的项目不在你的主工作区里。",
    "folder-in-itself": "不能把文件夹移进它自己里面。",
    "item-not-found": "找不到被拖动项目。",
    "widget-in-folder": "小组件不能放进文件夹。",
    "nested-folder": "文件夹不能嵌套在另一个文件夹里。",
    "folder-missing": "目标文件夹已不存在。",
    "widget-in-dock": "小组件不能放进热座。",
    "item-not-in-folder": "该项目不能加入文件夹。",
    "folder-on-dock-item": "不能在这个热座项目上创建文件夹。",
    "dock-full":
      "热座已满（{cols}/{cols} 格）——拖到图标中心可建文件夹，按住 Shift 可替换，或扩展热座格数。",
    "dock-no-free-slot": "没有空闲热座格可推挤。",
    "page-missing": "目标页面不存在。",
    "widget-in-folder-group": "小组件不能合并进文件夹。",
    "widget-displace-no-space":
      "第 {page} 页没有空间挪动小组件「{name}」（按住 Shift 可替换它）。",
    "page-full":
      "第 {page} 页已满——拖到图标中心可建文件夹，按住 Shift 可替换，或移到其他页面。",
    "widget-overlap": "第 {page} 页无法与另一小组件重叠——请拖到空格。",
    "widget-not-enough-cells": "第 {page} 页没有足够空格放下这个 {x}×{y} 小组件。",
  },

  categories: {
    all: "全部",
    allTooltip: "显示此备份中所有已安装应用",
    user: "用户",
    userTooltip: "第三方应用",
    google: "Google",
    googleTooltip: "Google 应用与服务（com.google.*、Chrome、Play 商店）",
    samsung: "Samsung",
    samsungTooltip: "Samsung 系统与 Galaxy Store 应用（com.samsung.*、com.sec.*）",
    system: "系统",
    systemTooltip: "Android 核心包（com.android.*）",
  },

  help: {
    close: "关闭帮助",
    savedDirectly: "已直接保存到",
    exportedTitle: "已导出 {filename}",
    copy: "复制",
    copied: "已复制",
    shellPowerShell: "PowerShell（Windows）",
    shellBash: "Bash / zsh（macOS 与 Linux）",
    needHomeUpBefore: "还没装 Home Up？从 Samsung Galaxy Store 安装",
    needHomeUpMiddle: "（或",
    needHomeUpAfter:
      "）。Home Up 不会往应用抽屉里放自己的图标——请通过 Good Lock → Home Up，或主屏幕设置 → 更多自定义（One UI 7+）打开它。",

    loadBackups: {
      title: "在你手机上哪里找启动器备份文件",
      novaHeading: "Nova Launcher（.novabackup）",
      novaStep1Before: "打开",
      novaSettingsPath: "Nova 设置 → 备份与恢复 → 备份",
      novaStep1After: "。",
      novaStep2: "保存到设备存储，或直接分享到 Google Drive／电脑。",
      samsungHeading: "Samsung Home Up（.exml）",
      samsungIntroBefore:
        "在手机上打开 Home Up → 主屏幕 → 备份与恢复，点「立即」为当前布局做快照。由于 Android 限制手机内应用访问 Android/data/，需要用电脑通过 USB 文件传输或 ADB 拷出 .exml 文件：",
      usbOption: "方式一 —— USB 文件传输（不需要 ADB）：",
      usbStep1Before: "把手机插到电脑并选择",
      usbFileMode: "传输文件 / Android Auto",
      usbStep1After: "。",
      usbStep2Before: "在电脑文件浏览器里开启「显示隐藏项目」（两个备份文件夹都以点开头",
      usbStep2After: "）并进入：",
      usbStep3Before: "把最新的",
      usbStep3Middle: "文件（编号最大／按字母排序最后那个）拷到电脑。",
      adbOption: "方式二 —— 用 ADB 拉取最新备份：",
      adbNote:
        "Home Up 用 13 位 epoch 毫秒时间戳命名备份，所以按字母排序的最后一个文件就是最新的：",
    },

    homeupRestore: {
      title: "如何恢复 Samsung Home Up 整包（.zip）",
      bundleName: "Home Up 整包（.zip）",
      introBefore: "每个导出的",
      introMiddle: "都包含两个时间戳一致的平级文件夹（Home Up 要求有",
      introAfter: "预览卡才会在恢复列表里显示该备份）：",
      layoutFileNote: "（布局文件）",
      previewFileNote: "（恢复所必需的预览）",
      usbHeading: "方式一 —— USB 文件传输",
      usbStep1: "在电脑上解压下载的 ZIP（开启「显示隐藏项目」）。",
      usbStep2Before: "以",
      usbTransferMode: "传输文件",
      usbStep2Middle: "模式连接手机，把",
      usbStep2And: "与",
      usbStep2After: "文件拷进对应的文件夹，位于",
      usbStep3Before: "打开",
      homeUpPath: "Home Up → 主屏幕 → 备份与恢复",
      usbStep3After: "，点新出现的条目应用。",
      adbHeading: "方式二 —— 用 ADB 推送",
      adbNoteBefore: "点击",
      adbNoteAfter:
        "时，会自动弹出已填好你实际导出文件名的 adb push 命令对话框，直接复制即可。",
      runFromFolder:
        "在保存 {filename} 的文件夹下执行以下命令，即可解压并把布局与预览卡一起推送到手机：",
      usbSummary:
        "解压 {filename}（开启显示隐藏文件），把 .AutoBackup 与 .AutoBackupPreview 拷进 Internal storage/Android/data/com.samsung.android.app.homestar/files/。",
      applyHint:
        "随后在手机上打开 Home Up → 主屏幕 → 备份与恢复，点最新条目应用。",
    },

    novaRestore: {
      title: "如何恢复 Nova Launcher 备份",
      adbPush: "adb push",
      exportPushHint: "用 ADB 把 {filename} 推到手机的 Downloads 文件夹（或通过 USB／Google Drive 拷贝）：",
      exportRestoreHint:
        "随后打开 Nova 设置 → 备份与恢复 → 恢复或管理备份，选择 {filename}。",
      step1Before: "把导出的",
      step1After: "文件传到 Android 手机（USB、Google Drive 或",
      step2Before: "打开",
      novaRestorePath: "Nova 设置 → 备份与恢复 → 恢复或管理备份",
      step2After: "，选择该",
      step2Tail: "文件（或在文件管理器里直接点它）。",
      step3:
        "如果有小组件来自其他设备或启动器，在主屏幕上逐个点一次小组件占位，授予 Android 小组件绑定权限。",
    },

    playIcons: {
      title: "在线解析未知应用",
      introBefore: "Samsung Home Up 备份只存 Android 内部应用 ID（例如",
      introAfter:
        "），不带应用名与图标。核心系统应用，以及已载入的 Nova 参照备份里能匹配到的应用，会先在本地补齐。",
      sharedHeading: "开启后会共享什么",
      sharedBodyBefore: "此选项",
      offByDefault: "默认关闭",
      sharedBodyMiddle:
        "。开启后，备份里剩余未知应用的包名会依次拿去查询",
      playStore: "Google Play",
      galaxyStore: "Samsung Galaxy Store",
      fdroid: "F-Droid / IzzyOnDroid",
      sharedBodyAfter:
        "，以获取显示名与图标。你的备份文件、文件夹名与主屏幕布局始终留在浏览器里。",
    },

    lawnchairPush: {
      title: "如何把这个数据库推回手机",
      intro:
        "导出的数据库除 favorites 外所有表原样保留，每条被重写的行都写 modified = 0。覆盖线上文件后必须重启启动器。",
      pathNoteBefore: "必须用真实应用数据路径",
      pathNoteMiddle: "而不是",
      pathNoteAfter:
        "——后者是软链接，SELinux 上下文不同会让 SQLite 报 SQLITE_CANTOPEN。",
      pullHeading: "先拉取当前数据库",
      pushHeading: "推送改好的数据库",
      restartHeading: "重启启动器",
      restartNote:
        "Lawnchair 会把布局缓存在内存里，所以库已经正确，但在启动器重启前主屏幕不会刷新。",
    },
  },
} satisfies Dictionary;

export default zhCN;
