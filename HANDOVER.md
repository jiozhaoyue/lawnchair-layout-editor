# 交接文档

> 日期：2026-12-08
> 项目：`jiozhaoyue/lawnchair-layout-editor`
> 状态：**可运行，能读真实库、能正确渲染大文件夹；导出 `.db` 与拖拽改尺寸未完成**

---

## 一、项目定位

在浏览器里打开、编辑 Lawnchair 桌面数据库（`launcher_<行>_<列>_<热座>.db`）。

- **公开通用项目**，不含任何特定设备数据
- 底座是 `SamLeatherdale/novalaunchereditor`（clone 后小改，非重写）
- **上游无 LICENSE 文件，本项目不声称任何未声明的许可，也不声称自身为 MIT**
- 上游界面文案与署名**禁止修改**

## 二、仓库与运行

| 项 | 值 |
|---|---|
| GitHub | https://github.com/jiozhaoyue/lawnchair-layout-editor |
| 本地 | `~/Repo/Github-repo/jiozhaoyue-own/lawnchair-layout-editor/` |
| 私有数据备份 | `~/Repo/Github-repo/jiozhaoyue-own/lawnchair-layout-editor-private-backup/`（仓库外） |
| 最新提交 | `e96e21d` |

```bash
cd ~/Repo/Github-repo/jiozhaoyue-own/lawnchair-layout-editor
pnpm install
pnpm run dev --port 8779 --host 127.0.0.1
# 打开 http://127.0.0.1:8779/
```

**打开即自动加载 `public/launcher_6_4_4.db`**（若无则回退上游 Nova 示例）。

## 三、已完成

| 项 | 证据 |
|---|---|
| 读 Lawnchair `.db` | `Grid: 4 × 6 · Dock: 4 slots · 15 pages`，与设备 md5 `849152a5` 一致 |
| 文件夹 span 保留 | `itemBounds`/`intSpan` 已按文件夹自身 span 计算，不再强制 1×1 |
| 像素级格值 | `gridMetrics()` 按 `DeviceProfile` 公式推导，非写死 |
| 2×2 底板尺寸 | 实测渲染 **188 × 189**，公式值 180.36 × 189.33 |
| 3×3 底板尺寸 | 实测渲染 **283 × 284**，公式值 270.55 × 284.00 |
| 3+4 封面 | Microsoft（9 成员）实测 3 个大 + 4 宫格 |
| 8+4 封面 | Google（23 成员）实测 8 个大 + 4 宫格 |
| 真机图标 | `public/icons/` 256 个 PNG，解析时自动附 `iconUrl` |
| 强制深色 | `getComputedStyle` 扫描亮度 > 200 的元素，实测 **0 个** |
| 多页平铺 | 15 页并排，指针拖拽、文件夹弹窗、IndexedDB 自动保存（上游能力） |

## 四、未完成（按优先顺序）

### 4.1 拖拽改文件夹尺寸 1×1 → 2×2 → 3×3

**这是「手拖拽改尺寸」的核心需求，尚未实现。**

当前只能保留数据库里已有的 span，不能主动改。需要：
- 在 `layoutOperations.ts` 加 `resizeFolder(folderId, newSpanX, newSpanY)` 操作
- 校验目标区域放得下、不重叠
- 在 `PagesView.tsx` 加拖拽把手（拖右下角改尺寸）
- 落库时更新 `favorites.spanX/spanY`

### 4.2 导出 `.db` 接到界面按钮

序列化器 `src/core/lawnchair/serializer.ts` 已写好，含：
- `modified` 写 0（铁律）
- 文件夹子项 `spanX=spanY=1`、`cellX=cellY=0`、`rank` 连续
- 大文件夹 `options=1280`

**但界面只有 `.novabackup` 导出按钮，没有 `.db` 导出。**

接法参考 `App.tsx` 的 `exportNovaArchive()`（约第 892 行）：
```typescript
const db = await openSqlite(originalBytes);
const { bytes, stats } = serializeLawnchairDb(db, layout);
// 下载 bytes
```

### 4.3 稳定版 / 大文件夹 PR 版自动识别

能读出 `spanX/spanY` 与 `options`，但没有：
- 判断当前库是哪个分支
- 稳定版库里尝试创建大文件夹时拒绝并提示

判断逻辑：
```
有任意 itemType=2 且 spanX*spanY > 1  → 大文件夹 PR 版
全部 itemType=2 且 spanX=spanY=1      → 稳定版
```

## 五、关键源码位置

| 文件 | 作用 |
|---|---|
| `src/core/lawnchair/parser.ts` | 读 `favorites` 表 → `LauncherLayout`；`largeFolderCoverLayout()` 算封面分配 |
| `src/core/lawnchair/serializer.ts` | 写回 `favorites` 表；`validateLayoutFits()` 校验重叠与越界 |
| `src/components/PagesView.tsx` | `gridMetrics()` 算像素；`FolderCover` 组件实现 3+4 / 8+4 |
| `src/components/PointerDragLayer.tsx` | 指针拖拽（上游） |
| `src/components/FolderModal.tsx` | 文件夹弹窗（上游） |
| `src/core/editor/layoutOperations.ts` | 布局操作；`itemBounds`/`intSpan` 已改为保留文件夹 span |
| `src/styles/dark-theme.css` | 强制深色覆盖 |
| `src/styles/editor.css` | `.grid-folder > .grid-app-icon` 与 `.grid-folder-overflow` |

## 六、必须遵守的约束

1. **禁止改上游文案、标题、页脚署名**（改过被用户纠正，已回滚）
2. **禁止编造许可**（上游无 LICENSE，曾误写 MIT）
3. **`*.db` 禁止入库**（`.gitignore` 已挡）
4. **验证渲染必须看真实截图**（曾只看代码与数字就宣布完成，被纠正三次）
5. **分析设备必须现拉库并核对 md5**（曾用过期快照，把 1 个 3×3 说成 20 个）
6. **深色验证用 `getComputedStyle` 扫描，不看截图**（曾 9 处浅色残留未发现）

## 七、设备信息

| 项 | 值 |
|---|---|
| 序列号 | `2ced4ccc` |
| 型号 | M2007J17C / gauguin（Redmi Note 9 Pro 5G） |
| 系统 | LineageOS 24.0 / Android 17 / SDK 37 |
| 屏幕 | 1080 × 2400 / 440dpi |
| 网格 | 4 列 × 6 行，搜索栏已关闭 |
| Launcher | `app.lawnchair.nightly`，`16.Dev.(#5656)` |
| 当前库 md5 | `849152a5c59adbf5373d59e6cbdaa857`，397,312 字节 |
| 当前桌面 | 15 页 / 45 文件夹（**1 个 3×3 = Google，44 个 2×2**）/ 293 行 |

## 八、取库与回推

```bash
# 取
adb -s 2ced4ccc shell "su -c 'cp /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db /sdcard/NOW.db'"
adb -s 2ced4ccc pull /sdcard/NOW.db ./launcher_6_4_4.db
adb -s 2ced4ccc shell "su -c 'md5sum /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db'"
md5sum ./launcher_6_4_4.db   # 必须一致

# 回推
adb -s 2ced4ccc push ./launcher_6_4_4.db /sdcard/NEW.db
adb -s 2ced4ccc shell "su -c 'cp /sdcard/NEW.db /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db'"
adb -s 2ced4ccc shell "am force-stop app.lawnchair.nightly"
adb -s 2ced4ccc shell "am start -n app.lawnchair.nightly/app.lawnchair.LawnchairLauncher"
```

**`/data/data/` 不能用**，必须 `/data/user/0/`（软链导致 `SQLITE_CANTOPEN`）。

## 九、mini-trellis

已初始化：`.trellis/`（config.yaml、scripts、spec、research、workspace/jiozhaoyue）

- spec 契约：`.trellis/spec/index.md`
- 调研：`.trellis/research/`（3 个主题）
- 记会话：`python3 .trellis/scripts/add_session.py --title "..." --summary "..." --topic <path>`
