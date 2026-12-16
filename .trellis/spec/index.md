# Lawnchair Layout Editor 项目规范

> 本文件是项目持久契约。只记已确认的规则，推断与未验证项明确标注。

## 索引

- [一、上游来源与许可](#一上游来源与许可)
- [二、支持的两种 Lawnchair](#二支持的两种-lawnchair)
- [三、数据库字段铁律](#三数据库字段铁律)
- [四、大文件夹渲染规格](#四大文件夹渲染规格)
- [五、像素对齐公式](#五像素对齐公式)
- [六、开发约束](#六开发约束)
- [七、未完成项](#七未完成项)

---

## 一、上游来源与许可

- 上游仓库：`SamLeatherdale/novalaunchereditor`（11 star，2026-11-14 更新）
- **上游未附带 LICENSE 文件。** 本项目不声称上游未声明的许可，也不声称自身为 MIT。
- 上游界面文案、标题、页脚署名归属上游作者，**禁止修改**。

## 二、支持的两种 Lawnchair

Lawnchair 无稳定发布版，社区在用的两个分支对大文件夹支持不同，本项目同时支持并在导入时识别。

| 分支 | 识别依据 | 大文件夹 |
|---|---|---|
| 稳定版（官方 release） | 无 `spanX×spanY > 1` 的 `itemType=2` | 不支持 |
| 大文件夹 PR 版（PR #7558，commit `739db18c`） | 存在 `spanX×spanY > 1` 的 `itemType=2`，`options` 含 `0x100` | 支持，可 1×1 / 2×2 / 3×3 |

当前实现状态：能读出 span 与 options，**识别与拦截提示尚未实现**。

## 三、数据库字段铁律

| 字段 | 规则 | 来源 |
|---|---|---|
| `container` | `-100` 桌面 / `-101` 热座 / `>0` 属于该文件夹 | AOSP Launcher3 |
| `itemType` | `0` 应用 / `1` 小组件 / `2` 文件夹 | 同上 |
| 文件夹子项 | `spanX = spanY = 1`、`cellX = cellY = 0`、`rank = 0..n-1` 连续无间隔 | `WorkspaceItemProcessor.kt:434-435` |
| **`modified`** | **必须写 0**。写时间戳会被判库损坏并整库重建 | 项目实测 |
| 大文件夹 `options` | 写 `1280`（`0x500` = `FLAG_LARGE_FOLDER \| FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL`） | 设备实测 |
| 库名 | `launcher_<行>_<列>_<热座>.db` | `DeviceProfileOverrides.kt:75-87` |
| 部署路径 | `/data/user/0/<包名>/databases/`，不要用 `/data/data/`（软链导致 `SQLITE_CANTOPEN`） | 项目实测 |

### 落库后必须

```bash
adb shell "am force-stop app.lawnchair.nightly"
adb shell "am start -n app.lawnchair.nightly/app.lawnchair.LawnchairLauncher"
```

不重启 launcher 会用内存旧数据。

## 四、大文件夹渲染规格

**源码真源：`FolderIcon.java`（PR #7558 commit `739db18c`）**

### 4.1 内容分配（`rebuildLargeFolderItems`，第 1090-1104 行）

```java
int slots = mInfo.spanX * mInfo.spanY;
mLargeHasOverflow = contents.size() > slots;
int direct = mLargeHasOverflow ? slots - 1 : contents.size();
if (mLargeHasOverflow) {
    int end = Math.min(contents.size(), direct + LARGE_OVERFLOW_PREVIEW_COUNT);
    // LARGE_OVERFLOW_PREVIEW_COUNT = 4
}
```

### 4.2 实际可见图标

| 形状 | slots | 大图标 | 末位四宫格 | 可见总数 |
|---|---|---|---|---|
| **2×2** | 4 | **3** | 4 | **3+4 = 7** |
| **3×3** | 9 | **8** | 4 | **8+4 = 12** |

用户表述：3+4 与 8+4。与源码一致。

### 4.3 溢出宫格绘制（`drawLargeFolder`，第 1429-1460 行）

```java
float cell = slotRect.width() / 2f;              // 末位格切 2×2
int mini = Math.round(cell * LARGE_OVERFLOW_ICON_FACTOR);  // 0.80
int col = rtl ? 1 - (k % 2) : k % 2;
int row = k / 2;                                  // 最多 4 个
```

### 4.4 常量

| 常量 | 值 | 行号 |
|---|---|---|
| `LARGE_TILE_PADDING_FACTOR` | `0.06` | 155 |
| `LARGE_ICON_SLOT_FACTOR` | `0.80` | 156 |
| `LARGE_OVERFLOW_ICON_FACTOR` | `0.80` | 157 |
| `LARGE_PRESSED_SCALE` | `0.88` | 158 |
| `LARGE_CORNER_FACTOR` | `0.3` | 159 |
| `LARGE_OVERFLOW_PREVIEW_COUNT` | `4` | 160 |
| `FolderInfo.LARGE_FOLDER_MAX_SPAN` | `5` | FolderInfo.java |

## 五、像素对齐公式

**源码真源：`DeviceProfile.java` 第 1197-1203 行**

```java
workspaceWidth  = cellWidthPx  * numColumns + cellLayoutBorderSpacePx.x * (numColumns - 1)
workspaceHeight = cellHeightPx * numRows    + cellLayoutBorderSpacePx.y * (numRows - 1)
```

**设备实测基准（256 / M2007J17C / 1080×2400 / 440dpi）**

| 项 | 物理 px | CSS px |
|---|---|---|
| 工作区宽 | 992（= 1080 − 44） | 360.7 |
| 单格宽 | 248 | **90.18** |
| 单格高 | 260.33 | **94.67** |
| 2×2 底板 | 496 × 520.7 | **180.36 × 189.33** |
| 3×3 底板 | 744 × 781 | **270.55 × 284.00** |

实现：`gridMetrics()`（`src/components/PagesView.tsx`），按 `DeviceProfile` 公式推导，**禁止写死**。

**已实测验证**：2×2 渲染 188×189、3×3 渲染 283×284，与公式一致。

## 六、开发约束

1. **禁止修改上游界面文案、标题、页脚署名、GitHub 链接。**
2. **禁止编造许可。** 上游无 LICENSE，不许写 MIT。
3. **禁止 `*.db` / `*.novabackup` / `*.exml` 入库**（`.gitignore` 已挡）。
4. **深色模式验证必须用 `getComputedStyle` 扫描 `background` 亮度 > 200 的元素，清到 0 才算完成**，禁止看截图宣布完成。
5. **验证渲染必须看真实截图**，代码与数字正确不等于画面正确。
6. **分析设备现状必须现拉数据库并核对 md5**，仓库副本是旧快照：

```bash
adb shell "su -c 'md5sum /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db'"
adb shell "su -c 'cp /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db /sdcard/NOW.db'"
adb pull /sdcard/NOW.db ./NOW.db && md5sum ./NOW.db
```

## 七、已实现能力（2026-12-16 更新）

| 项 | 状态 |
|---|---|
| 拖拽改文件夹尺寸 1×1 → 2×2 → 3×3 | 已实现：`resizeFolder` + 右下角把手（`pointer-events: auto`），边界/重叠/分支校验并对错误码 i18n 化 |
| 导出 `.db` 接到界面按钮 | 已实现：Lawnchair 页签导出 `.db`，保留 `icon` BLOB、只重写 `favorites`；1×1 普通文件夹不再误写大文件夹 options |
| 导出 `.lawnchairbackup` | 已实现：以原 zip 为模板只替换 `launcher.db` |
| 稳定版 / 大文件夹 PR 版自动识别与拦截提示 | 已实现：`detectLawnchairBranch` + 分支徽章 + 稳定版拒绝跨格修改 |
| 源格式识别 | Lawnchair 库标为 `sourceFormat: "lawnchair"`（恢复为 "nova" 会导致错误 Nova 徽章与页签） |
| icons / 图标来源 | `public/icons/` 真机 PNG；intent 用 `componentParts(parsed.component, parsed.package)` 解析包名，图标覆盖率 248/248 |
| 同类项目格式 | 只读导入 Microsoft Launcher `.zip`、Launcher Layout Studio `.json`；读写 `.lawnchairbackup` |

## 八、样式约束

- 所有颜色令牌集中在 `src/styles/variables.css`；`page.css` / `editor.css` / `header-footer.css` / `responsive.css` 只引用令牌。
- 不再有 `dark-theme.css` 补丁层与 `!important` 颜色覆盖；Bootstrap 变量在 `variables.css` 映射到 token。
- 深色验证：`getComputedStyle` 扫描 background 亮度 > 200 的元素必须为 0。
