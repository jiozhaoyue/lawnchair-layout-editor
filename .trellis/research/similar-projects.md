# 同类项目调研

> 日期：2026-12-08
> 全部数据经 `gh api repos/<owner>/<repo>` 实测取得

## 一、直接同类（Android launcher 布局的可视化编辑器）

| 仓库 | star | 最后更新 | 许可 | 能力 |
|---|---|---|---|---|
| `SamLeatherdale/novalaunchereditor` | **11** | 2026-11-14 | **无 LICENSE** | 本项目上游。Nova / Samsung 备份双向转换、多页画布、指针拖拽、文件夹弹窗、sql.js 读写 SQLite、IndexedDB 自动保存 |
| `bennyfactor/groundskeeper` | 0 | 2026-02-05 | 无 | 浏览器查看 Lawnchair 备份，Nova → Lawnchair 转换。只读 |
| `Kenya-West/microsoft-launcher-layout-editor` | 0 | 2026-07-06 | 无 | Angular 21，读写 MS Launcher 备份 zip，未编辑字段逐字节保留 |
| `terrythlu/launcher-layout-studio-editor-en` | 0 | 2026-09-26 | 无 | 纯浏览器零依赖，仅支持自家配套 App 格式 |
| `canxin121/HomeScreenLayoutStudio` | 1 | 2026-05-16 | 无 | LSPosed 模块（设备端，非 web） |
| `12-yuba/LauncherLayoutBackup` | 7 | 2026-10-12 | MIT | LSPosed 模块，小米/HyperOS 排版备份恢复 |

## 二、可复用的栅格拖拽库

| 仓库 | star | 最后更新 | 许可 |
|---|---|---|---|
| `SortableJS/Sortable` | 31,211 | 2026-03-24 | MIT |
| `react-grid-layout/react-grid-layout` | 22,502 | 2026-12-07 | MIT |
| `clauderic/dnd-kit` | 17,930 | 2026-12-01 | MIT |
| `atlassian/pragmatic-drag-and-drop` | 12,811 | 2026-12-03 | MIT |
| `gridstack/gridstack.js` | 9,269 | 2026-12-07 | MIT |
| `jbaysolutions/vue-grid-layout` | 7,388 | 2026-12-04 | MIT |

## 三、结论

**没有现成的 Lawnchair 可视化编辑器。** `novalaunchereditor` 是最接近的通用架构，本项目采用「clone 后小改」而非重写：保留其拖拽、画布、文件夹弹窗、持久化，只替换数据层为 Lawnchair 的 `favorites` 表。

需要注意：上游**没有 LICENSE 文件**。本项目不声称任何上游未声明的许可。
