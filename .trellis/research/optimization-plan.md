# 优化与缺陷清单（2026-12-16）

> 来源：源码审计 + 已有审计截图 + 同类项目调研。

## 一、核心缺陷（已确认）

| # | 问题 | 证据 | 修法 |
|---|---|---|---|
| 1 | `LayoutSourceFormat` 缺 `"lawnchair"`，`parseLawnchairDb` 返回 `sourceFormat: "nova"` | `src/core/model/types.ts:1`、`src/core/lawnchair/parser.ts:316`；审计截图 `docs/audit/screenshots/desktop-zh-CN-lawnchair.png` 中 Lawnchair 库显示红色 "Nova" 徽章；打开 db 时 `setPanelTab(parsed.sourceFormat)` 会错误落到 Nova 页签 | 增加 `"lawnchair"` 源格式；`App.tsx` / `LoadSaveModal` 三端徽章与页签映射；`convertToNovaLayout` 等仍可输出 nova |
| 2 | Lawnchair 应用的 intent 解析字段错位 | `parseNovaIntent` 返回 `package`/`component` 字段，`toAppItem` 读 `parsed.packageName/activityName`（恒空），导致 248 个应用全部无包名、无真机图标、无标题回填 | 用 `componentParts(parsed.component ?? "", parsed.package ?? "")` 解析 package/activity |
| 3 | 大文件夹拖拽改尺寸把手收不到指针事件 | `editor.css` `.grid-app * { pointer-events: none; }` 覆盖后代；`.folder-resize-handle` 无 `pointer-events: auto` | 给把手加 `pointer-events: auto`，并用真实指针事件验证 |
| 4 | `cellMetaMap` 把所有非 widget 项按 1×1 占格 | `PagesView.tsx` 中 `item.kind === "widget" ? item.placement.spanX : 1`，2×2/3×3 大文件夹其余格被当成空格 | 按 `item.placement.spanX/spanY` 计算占格 |
| 5 | 序列化器对 1×1 普通文件夹也写 `options=1280`，且丢弃 `icon` BLOB、`restored` | `serializer.ts` 中 `options: LARGE_FOLDER_OPTIONS` 无条件写入；INSERT 未写 `icon` 列 | 仅跨格文件夹写 1280；1×1 文件夹保留原 options 或写 0；读取并回写 `icon` BLOB 与 `restored=0` |
| 6 | 多处界面英文硬编码 | `PagesView.tsx`：`Page {n}`、`Home`、`Remove`、`Top Row`、`Bottom Row`、`Cols`、`Dock`、`Add Page`、`Installed Apps in Backup…`、只读手势提示、`Replace`、`Folder`；`PointerDragLayer.tsx`：`Replace`、`Folder`、`Blocked`、`Unnamed`；`IconGraphic.tsx`：`Work Profile app`、`Installed Web App (PWA)`；`HelpModal.tsx` 导出完成弹窗多段英文 | 全部走 i18n 字典（en 基准 + zh-CN 同步） |
| 7 | 样式层大量遗留浅色 + `!important` 补丁 | `dark-theme.css` 覆盖列表遗漏 `.app-catalog-drawer`、`.app-filter-chip`、`.app-catalog-chip`、`.play-resolve-pill`、`.conversion-notes`、`.format-samsung`、`.pill-donor`、`.trash-drop-zone`、`.dev-fixtures-drawer` 等；且多处 `!important` | 重建设计 token（`variables.css`），重写 `page.css`/`editor.css`/`header-footer.css`/`responsive.css` 为统一深色主题，删除 `dark-theme.css` 补丁或改为语义 token |
| 8 | `resizeFolder` / `assertLargeFolderSupported` / `validateLayoutFits` 返回中文硬编码 reason；英文界面会出中文 toast | `layoutOperations.ts:429`、`parser.ts:86`、`serializer.ts:214` | 返回错误码 + 参数，由界面层用 i18n 渲染；保留旧字段兼容测试 |
| 9 | `manifest.json` 仍是上游 `Nova Edit` / `Nova Launcher Editor` | `public/manifest.json` | 改为 Lawnchair Layout Editor 品牌 |
| 10 | 文档过时：`docs/verification.md` 引用已删除的 `/opt/portable/node22`；`HANDOVER.md`、`.trellis/spec/index.md` 未完成项表格过时 | 本次核查 | 按现状更新 |

## 二、功能增强（同类项目整合）

| # | 能力 | 来源项目 | 实现位置 |
|---|---|---|---|
| A | 读取 Lawnchair 15/16 `.lawnchairbackup`（zip：`launcher.db` + `info.pb` + `com.android.launcher3.prefs.xml`） | `groundskeeper` / `lawnchair-legacy-migrate` 的公开格式说明 | `src/core/lawnchair/backup.ts`（最小 protobuf 读取 + zip 解析） |
| B | 导出 `.lawnchairbackup`（以载入的模板备份为基础，重写 `launcher.db` 的 favorites，保留其余成员） | 同上 | `src/core/lawnchair/backup.ts` |
| C | 旧 Lawnchair 2 `.shed` 数据库导入（`launcher.db` favorites 布局，旧版 schema 兼容读取） | `lawnchair-legacy-migrate` 的公开格式说明 | `src/core/lawnchair/legacy.ts` |
| D | Microsoft Launcher 备份 zip 只读解析（`<name>/launcher_backup_main.bak` 扁平 JSON，含 Base64 图标） | `microsoft-launcher-layout-editor` 的 `docs/BACKUP_FORMAT.md` | `src/core/microsoft/parser.ts` |
| E | Launcher Layout Studio JSON 只读解析（`apps.json` + `launcher-backup.json`） | `launcher-layout-studio-editor-en` 的示例 schema | `src/core/launcherstudio/parser.ts` |

## 三、样式与体验优化

1. 设计 token：背景 3 层（页面 / 卡片 / 抬高）、边框、文字 3 级、主色、语义色（成功/警告/危险/信息），圆角与阴影统一；全部组件引用 token，不再散落硬编码色值。
2. 头部与工具栏：标题、tagline、语言切换、按钮层次；CTA 主按钮突出。
3. 导出面板：页签选中态、网格摘要、提示文字、分支徽章、禁用态清晰。
4. 工作区：banner 层次、Lawnchair 专属徽章（新增 `.format-lawnchair`）、参照工作区虚线边框弱化。
5. 桌面画布：文件夹封面（真机图标）、把手显隐与可交互、拖放反馈、分隔线。
6. 应用抽屉：深色卡片 + 搜索框 + 分类 chip 选中态。
7. 弹窗（文件夹 / 帮助 / 存档）：统一深色卡片、滚动条、按钮。
8. Toast 与告警：语义色 + 图标。
9. 响应式：手机 390×844 单屏画布、工具栏纵向、无横向溢出；平板 768×1024；桌面 1600×1000。

## 四、验证计划

- `pnpm run typecheck`、`pnpm run test`、`pnpm run build`。
- 新增单测：sourceFormat=lawnchair、intent 解析恢复 package/iconUrl、1×1 folder options、serializer 保留 icon BLOB、`.lawnchairbackup` 读写、MS Launcher / Studio JSON 解析、legacy shed 解析。
- 无头 Chromium CDP 三视口 × 两语言 × 五导出页签 + 文件夹弹窗 + 新导入状态 + 拖拽把手交互；深色扫描 `getComputedStyle` background 亮度 > 200 归零；截图与 JSON 落盘 `docs/audit/`。
