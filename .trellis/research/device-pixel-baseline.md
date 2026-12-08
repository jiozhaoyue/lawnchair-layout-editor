# 设备像素基准

> 设备：256（adb 序列号 `2ced4ccc`），Redmi Note 9 Pro 5G，M2007J17C / gauguin
> 系统：LineageOS 24.0 / Android 17 / SDK 37
> Launcher：`app.lawnchair.nightly`，`16.Dev.(#5656)`
> 全部数值为实测，非估算

## 屏幕

```
Physical size: 1080x2400
Physical density: 440
density = 440 / 160 = 2.75
```

## 网格

```
idp_grid_name = 4_by_6
数据库文件名 = launcher_6_4_4.db   → 4 列 / 6 行 / 4 热座
搜索栏已由用户关闭，全 6 行可用
```

## 单格尺寸推导

**公式来源**：`DeviceProfile.java` 第 1197-1203 行

```java
workspaceWidth  = cellWidthPx  * numColumns + cellLayoutBorderSpacePx.x * (numColumns - 1)
workspaceHeight = cellHeightPx * numRows    + cellLayoutBorderSpacePx.y * (numRows - 1)
```

**实测锚点**（`uiautomator dump` 得到首页 4 个 2×2 文件夹 bounds）：

- 左边界起点 x = 44，右边界终点 x = 1036
- 工作区宽 = 1036 − 44 = 992 物理 px
- `borderSpace = 0`（4 × 248 = 992 恰好等于工作区宽）
- 单格宽 = 992 / 4 = **248 物理 px**
- 单格高 = **260.33 物理 px**（6 × 260.33 = 1562）

| 项 | 物理 px | CSS px（÷2.75） |
|---|---|---|
| 工作区宽 | 992 | 360.73 |
| 工作区高 | 1562 | 568.00 |
| 单格宽 | 248 | **90.18** |
| 单格高 | 260.33 | **94.67** |

## 文件夹底板尺寸

| 形状 | 物理 px | CSS px |
|---|---|---|
| 1×1 | 248 × 260.33 | 90.18 × 94.67 |
| 2×2 | 496 × 520.67 | **180.36 × 189.33** |
| 3×3 | 744 × 781.00 | **270.55 × 284.00** |

## 编辑器实测对照（8779 端口）

浏览器实测 `.grid-folder` 元素尺寸：

| 形状 | 实测 | 公式值 | 差异 |
|---|---|---|---|
| 2×2 | 188 × 189 | 180.36 × 189.33 | 宽差 8px（容器 border + gap） |
| 3×3 | 283 × 284 | 270.55 × 284.00 | 同上 |

高度完全一致，宽度差来自 `.desktop-grid` 的列间距，不影响比例判断。

## 当前桌面构成（md5 `849152a5c59adbf5373d59e6cbdaa857`）

| 项 | 值 |
|---|---|
| 库文件大小 | 397,312 字节 |
| `favorites` 总行数 | 293 |
| 桌面项（`container=-100`） | 47 |
| 文件夹 | 45（**3×3 = 1 个，2×2 = 44 个**） |
| 页数 | 15 |
| `options` 分布 | 1280 × 44，1288 × 1（Google） |
| 唯一的 3×3 | Google，页 2，cell(0,3)，23 个成员 |

## 取证命令

```bash
# 屏幕
adb -s 2ced4ccc shell "wm size; wm density"

# 网格
adb -s 2ced4ccc shell "su -c 'cat /data/user/0/app.lawnchair.nightly/shared_prefs/com.android.launcher3.prefs.xml'" | grep idp_grid

# 现拉数据库 + 核对
adb -s 2ced4ccc shell "su -c 'md5sum /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db'"
adb -s 2ced4ccc shell "su -c 'cp /data/user/0/app.lawnchair.nightly/databases/launcher_6_4_4.db /sdcard/NOW.db'"
adb -s 2ced4ccc pull /sdcard/NOW.db ./NOW.db
md5sum ./NOW.db
```

## 教训

**必须现拉并核对 md5。** 仓库里存过多份过期副本（md5 `afa92e67`、`f794af23`、`335872` 字节那份），内容各不相同，曾在排查中导致把「17 页」与「15 页」、「20 个 3×3」与「1 个 3×3」搞混。
