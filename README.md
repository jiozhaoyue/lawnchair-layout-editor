# Lawnchair Layout Editor

在浏览器里打开、可视化编辑 Lawnchair 桌面数据库（`launcher_<行>_<列>_<热座>.db`），改完导出可回推的 `.db`。全部本地处理，文件不上传。

**这是面向所有 Lawnchair 用户的通用工具，不含任何特定设备或个人的布局数据。** 仓库不收录 `*.db` 与备份文件（见 `.gitignore`），任何人克隆后导入自己的库即可使用。

---

## 来源与许可状态（必读）

本项目是 **`SamLeatherdale/novalaunchereditor`** 的衍生改造，数据层从 Nova/Samsung 备份扩展为 Lawnchair 数据库。

- 上游仓库：https://github.com/SamLeatherdale/novalaunchereditor
- 上游作者：Sam Leatherdale
- **上游仓库当前未附带 LICENSE 文件。** 本项目不声称任何上游未声明的许可，也不声称本项目自身为 MIT。若上游后续补充许可，以彼时上游为准。
- 上游界面、文案、署名归属上游作者，本项目不修改这些标识。

---

## 目标：明确支持两种 Lawnchair

Lawnchair 长期没有发布稳定版，社区实际在用的是两个分支，二者对大文件夹的支持不同。本项目**同时支持这两种**，导入时自动识别。

| 分支 | 识别依据 | 大文件夹 |
|---|---|---|
| **稳定版**（官方 release） | 库里不存在 `spanX×spanY > 1` 的 `itemType=2`，且文件夹 `options` 不含大文件夹标志位 | **不支持**。3×3 形状无法生成，编辑器会拒绝并提示 |
| **大文件夹 PR 版**（PR #7558，commit `739db18c`） | 库里存在 `spanX×spanY > 1` 的 `itemType=2`，`options` 含 `FLAG_LARGE_FOLDER` | **支持**。可编辑 1×1 / 2×2 / 3×3 三种形状 |

### 大文件夹的真实语义（设备实测，非推测）

`favorites` 表里，一个文件夹是**一行** `itemType=2` 的记录，占 `spanX × spanY` 格；它的成员是 `itemType=0`、`container = 文件夹_id` 的行。

封面预览不是「一格一图标铺满」，而是**大图标 + 末位一个 4 宫格小预览槽**：

| 文件夹形状 | 大图标数 | 末位小预览槽 | 可见图标总数 |
|---|---|---|---|
| **2×2** | **3** | 1 个 4 宫格 | 3 + 4 = 7 |
| **3×3** | **8** | 1 个 4 宫格 | 8 + 4 = 12 |

设备实测印证：Google 文件夹 3×3、23 个成员、`options=1280`（`0x500` = `FLAG_LARGE_FOLDER | FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL`）。

`options` 实测出现两个值：`1280`（`0x500`）与 `1288`（`0x508`）。

---

## 数据库字段真值（写库必须遵守）

| 字段 | 规则 |
|---|---|
| `container` | `-100` 桌面 / `-101` 热座 / `>0` 属于该文件夹 |
| `itemType` | `0` 应用 / `1` 小组件 / `2` 文件夹 |
| 文件夹子项 | `spanX = spanY = 1`、`cellX = cellY = 0`、`rank = 0..n-1` 连续无间隔 |
| `modified` | **必须写 0**。写时间戳会被判库损坏并整库重建 |
| 大文件夹 `options` | 写 `1280` |
| 库名 | `launcher_<行>_<列>_<热座>.db`，例如 4 列 6 行 4 热座 = `launcher_6_4_4.db` |
| 部署路径 | `/data/user/0/<包名>/databases/` —— 不要用 `/data/data/`（软链，SELinux 上下文不同会 `SQLITE_CANTOPEN`） |

### 落库后必须做的事

```bash
adb shell "am force-stop app.lawnchair.nightly"
adb shell "am start -n app.lawnchair.nightly/app.lawnchair.LawnchairLauncher"
```

不重启 launcher 会用内存里的旧数据，库虽然正确但界面不刷新。

---

## 运行

```bash
pnpm install
pnpm run dev --port 8778 --host 127.0.0.1
```

打开 http://127.0.0.1:8778/ ，点「Load Primary Backup」选择 `launcher_*.db`。

```bash
pnpm run typecheck   # 类型检查
pnpm run test        # 测试
pnpm run build       # 生产构建
```

---

## 从设备取库

```bash
adb shell "su -c 'cp /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db /sdcard/lc.db'"
adb pull /sdcard/lc.db ./launcher_6_4_4.db
```

**必须核对 md5 与设备一致**，仓库里的旧副本不是当前桌面状态。

---

## 已实现

- 读 Lawnchair `.db`：解析桌面、文件夹、热座，识别大文件夹 span
- 多页并排画布，全部页面一次看全
- 指针拖拽：拖到图标边缘推挤或交换，拖到中心建/并入文件夹，Shift + 拖拽替换，拖到回收区删除
- 文件夹弹窗：重命名、拆开单元素文件夹、组内排序、预览目标文件夹布局
- 网格行列实时增减，热座槽位数可调
- 深色主题（强制，跟随 Bootstrap 5.3 `data-bs-theme="dark"`）
- IndexedDB 自动保存

---

## 已知缺口（按优先顺序）

1. **文件夹 span 缩放未实现**。上游 `intSpan()` 把非 widget 项强制成 `1×1`，导致读出的 2×2 / 3×3 文件夹在画布上显示成 1×1。这是「支不支持大文件夹」的核心，必须先修。
2. **3+4 / 8+4 封面预览未接到渲染层**。计算函数已在 `src/core/lawnchair/parser.ts` 的 `largeFolderCoverLayout()`，渲染仍用上游 N×N 均分。
3. **导出 `.db` 未接到界面按钮**。序列化器 `src/core/lawnchair/serializer.ts` 已写好（含 `modified=0`、子项 `rank` 连续、`options=1280`），但界面只有 `.novabackup` 导出。
4. **稳定版与大文件夹 PR 版自动识别未实现**。能读出 span 与 options，但没做「该分支不支持大文件夹」的拦截提示。

---

## 目录

```
src/core/lawnchair/parser.ts        Lawnchair .db 解析（读 favorites 表 → LauncherLayout）
src/core/lawnchair/serializer.ts    Lawnchair .db 序列化（LauncherLayout → favorites 表）
src/core/model/types.ts             统一布局模型
src/core/nova/                      Nova 备份解析与序列化（上游）
src/core/samsung/                   Samsung Home Up 解析与序列化（上游）
src/core/editor/layoutOperations.ts 布局操作（拖拽结果、增删页、改网格）
src/components/PagesView.tsx        多页画布
src/components/PointerDragLayer.tsx 指针拖拽层
src/components/FolderModal.tsx      文件夹弹窗
src/styles/dark-theme.css           强制深色覆盖
```

---

## 上游能力（本项目继承）

Nova Launcher（`.novabackup`）与 Samsung One UI Home / Good Lock Home Up（`.exml`）的读取、编辑、双向转换，包括小组件重绑定、工作资料区分、子网格对齐等。详见上游 README。
