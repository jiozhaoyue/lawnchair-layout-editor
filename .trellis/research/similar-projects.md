# 同类项目调研

> 日期：2026-12-16（更新）
> 全部数据经 `gh api repos/<owner>/<repo>` 实测取得

## 一、直接同类（Android launcher 布局的可视化编辑器 / 转换器）

| 仓库 | star | 最后更新 | 许可 | 语言 | 能力 |
|---|---|---|---|---|---|
| `SamLeatherdale/novalaunchereditor` | **11** | 2026-11-14 | **无 LICENSE** | TypeScript | 本项目上游。Nova / Samsung 备份双向转换、多页画布、指针拖拽、文件夹弹窗、sql.js 读写 SQLite、IndexedDB 自动保存 |
| `bennyfactor/groundskeeper` | 0 | 2026-02-05 | 无 | HTML | 浏览器查看 Lawnchair 备份（`.lawnchairbackup`），Nova → Lawnchair 转换。只读，含 `proto/lawnchair.proto`（BackupInfo / GridState 的 protobuf 定义） |
| `gsteinLTU/lawnchair-legacy-migrate` | 0 | 2026-12-10 | MIT | Python | Lawnchair 2 `.shed` 到 Lawnchair 15/16 `.lawnchairbackup` 的布局迁移；读模板备份的 `launcher.db` / `info.pb` / `com.android.launcher3.prefs.xml`，清理 intent 临时字段，widget 重置 `appWidgetId=-1`、`restored=7` |
| `Kenya-West/microsoft-launcher-layout-editor` | 0 | 2026-07-06 | 无 | TypeScript (Angular) | 读写 Microsoft Launcher 备份 zip（`<name>/launcher_backup_main.bak`，扁平 `Record<string,string>` JSON，含 Base64 图标/壁纸），保留未编辑键 |
| `terrythlu/launcher-layout-studio-editor-en` | 0 | 2026-09-26 | 无 | JavaScript | 纯浏览器零依赖，编辑自家 Android 配套 App 导出的 `apps.json` + `launcher-backup.json` |
| `canxin121/HomeScreenLayoutStudio` | 1 | 2026-05-16 | 无 | — | LSPosed 模块（设备端，非 web） |
| `12-yuba/LauncherLayoutBackup` | 7 | 2026-10-12 | MIT | Java | LSPosed 模块，小米/HyperOS 排版备份恢复（`launcher5x8.db` 的 favorites/screens） |
| `chuoling/lawnchair-layout-manager` | 0 | 2026-08-30 | 无 | Python | Lawnchair 15 备份生成工具（`.lawnchairbackup` 打包、分类抽屉文件夹），非编辑器 |

## 二、从同类项目吸收/可整合的能力

| 来源 | 能力 | 是否引入 |
|---|---|---|
| `gsteinLTU/lawnchair-legacy-migrate`（MIT 参照其公开格式说明） | `.lawnchairbackup` zip 读写（`launcher.db` + `info.pb` 的最小 protobuf 修补 + SharedPreferences XML 网格元数据）与 Lawnchair 2 `.shed` 旧库迁移 | **是**，在 `src/core/lawnchair/backup.ts` 独立实现，不复制代码 |
| `bennyfactor/groundskeeper` | `.lawnchairbackup` 的 `info.pb` 元数据读取（网格/主屏页数/时间戳） | **是**，同一模块读取并展示上传备份元数据 |
| `Kenya-West/microsoft-launcher-layout-editor` | Microsoft Launcher 备份 zip 只读解析（`.bak` 扁平 JSON） | **是**，只读导入后支持转换导出 Nova / Samsung / Lawnchair（不写回 MS 格式，保留其原始 zip 字节） |
| `terrythlu/launcher-layout-studio-editor-en` | `launcher-backup.json` 通用 JSON 布局导入 | **是**，只读导入 |
| 栅格拖拽库（dnd-kit 等） | 替换自研拖拽 | **否**，现有指针拖拽已实现推挤/交换/合并/文件夹内重排，引入会引入 React 16 兼容风险 |

> 注意：`groundskeeper` / `microsoft-launcher-layout-editor` 等为 0 star 且无 LICENSE 的项目，**不得复制其代码**，仅依据其公开的格式说明文档独立实现。

## 三、可复用的栅格拖拽库

| 仓库 | star | 最后更新 | 许可 |
|---|---|---|---|
| `SortableJS/Sortable` | 31,211 | 2026-03-24 | MIT |
| `react-grid-layout/react-grid-layout` | 22,502 | 2026-12-07 | MIT |
| `clauderic/dnd-kit` | 17,930 | 2026-12-01 | MIT |
| `atlassian/pragmatic-drag-and-drop` | 12,811 | 2026-12-03 | MIT |
| `gridstack/gridstack.js` | 9,269 | 2026-12-07 | MIT |
| `jbaysolutions/vue-grid-layout` | 7,388 | 2026-12-04 | MIT |

## 四、结论

**没有现成的 Lawnchair 可视化编辑器。** `novalaunchereditor` 是最接近的通用架构，本项目采用「clone 后小改」而非重写：保留其拖拽、画布、文件夹弹窗、持久化，只替换数据层为 Lawnchair 的 `favorites` 表。在此基础上，吸收同类项目的格式知识，补齐 `.lawnchairbackup`（Lawnchair 15/16 备份包）、Microsoft Launcher `.bak`、Launcher Layout Studio JSON 的导入，并支持将 Lawnchair 2 `.shed` 旧库迁移进本编辑器。

需要注意：上游**没有 LICENSE 文件**。本项目不声称任何上游未声明的许可。
