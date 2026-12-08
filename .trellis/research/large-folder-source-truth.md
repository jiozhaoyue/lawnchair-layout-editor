# 大文件夹源码真源

> 来源：Lawnchair PR #7558，commit `739db18c`
> 文件：`src/com/android/launcher3/folder/FolderIcon.java`
> 全部为源码原文摘录，非推断

## 常量定义（第 154-160 行）

```java
private static final float LARGE_TILE_PADDING_FACTOR = 0.06f;
private static final float LARGE_ICON_SLOT_FACTOR = 0.80f;
private static final float LARGE_OVERFLOW_ICON_FACTOR = 0.80f;
private static final float LARGE_PRESSED_SCALE = 0.88f;
private static final float LARGE_CORNER_FACTOR = 0.3f;
private static final int LARGE_OVERFLOW_PREVIEW_COUNT = 4;
```

## 内容分配（第 1090-1104 行 `rebuildLargeFolderItems`）

```java
ArrayList<ItemInfo> contents = new ArrayList<>(mInfo.getContents());
contents.sort(Comparator.comparingInt(item -> item.rank));
if (isLargeFolderScrollMode()) {
    for (ItemInfo item : contents) {
        mLargeItems.add(newLargeFolderParams(item));
    }
    clampLargeScroll();
    return;
}
int slots = Math.max(1, mInfo.spanX * mInfo.spanY);
mLargeHasOverflow = contents.size() > slots;
int direct = mLargeHasOverflow ? slots - 1 : contents.size();
for (int i = 0; i < direct; i++) {
    mLargeItems.add(newLargeFolderParams(contents.get(i)));
}
if (mLargeHasOverflow) {
    int end = Math.min(contents.size(), direct + LARGE_OVERFLOW_PREVIEW_COUNT);
    for (int i = direct; i < end; i++) {
        mLargeOverflowItems.add(newLargeFolderParams(contents.get(i)));
    }
}
```

## 布局计算（第 1124-1162 行 `computeLargeFolderLayout`）

```java
int spanX = Math.max(1, mInfo.spanX);
int spanY = Math.max(1, mInfo.spanY);
float cellWidth = (width - (spanX - 1f) * dp.cellLayoutBorderSpacePx.x) / spanX;
float cellHeight = (height - (spanY - 1f) * dp.cellLayoutBorderSpacePx.y) / spanY;

int iconSize = dp.iconSizePx;
Paint.FontMetrics fm = mFolderName.getPaint().getFontMetrics();
int textHeight = (int) Math.ceil(fm.bottom - fm.top);
int contentHeight = iconSize + dp.iconDrawablePaddingPx + textHeight;
int iconTop = dp.cellYPaddingPx >= 0
        ? dp.cellYPaddingPx
        : (int) Math.max(0, (cellHeight - contentHeight) / 2f);
int iconLeft = (int) Math.max(0, (cellWidth - iconSize) / 2f);
int tileBottom = Math.round(height - cellHeight + iconTop + iconSize);

mLargeTileRect.set(iconLeft, iconTop, width - iconLeft,
        Math.max(iconTop + iconSize, Math.min(height, tileBottom)));

int pad = Math.round(Math.min(mLargeTileRect.width(), mLargeTileRect.height())
        * LARGE_TILE_PADDING_FACTOR);
mLargeViewport.set(mLargeTileRect.left + pad, mLargeTileRect.top + pad,
        mLargeTileRect.right - pad, mLargeTileRect.bottom - pad);
mLargeSlotWidth = mLargeViewport.width() / (float) spanX;
mLargeSlotHeight = mLargeViewport.height() / (float) spanY;
mLargeSlotIconSize = Math.round(Math.min(
        Math.min(mLargeSlotWidth, mLargeSlotHeight) * LARGE_ICON_SLOT_FACTOR, iconSize));
```

## 槽位矩形（第 1174-1208 行 `getLargeSlotRect`）

```java
if (isLargeFolderScrollMode() && isLargeScrollHorizontal()) {
    int perPage = spanX * spanY;
    int page = slot / perPage;
    int inPage = slot % perPage;
    x = (page * spanX + inPage % spanX) * mLargeSlotWidth - mLargeScrollOffset;
    y = (inPage / spanX) * mLargeSlotHeight;
} else {
    x = (slot % spanX) * mLargeSlotWidth;
    y = (slot / spanX) * mLargeSlotHeight;
    if (isLargeFolderScrollMode()) {
        y -= mLargeScrollOffset;
    }
}
```

**结论**：非滚动模式下，槽位按行优先铺满 `spanX × spanY` 全部格子，每格等大。

## 绘制（第 1397-1465 行 `drawLargeFolder`）

```java
// 大图标
int count = Math.min(mLargeItems.size(), getLargeSlotCount());
for (int i = 0; i < count; i++) {
    if (i == mLargeHiddenSlot) continue;
    getLargeSlotIconRect(i, mTmpRect);
    drawLargeFolderItem(canvas, mLargeItems.get(i).drawable, mTmpRect);
    ...
}

// 溢出槽：末位一格切成 2×2 四宫格
if (mLargeHasOverflow && !scroll && mLargeItems.size() < getLargeSlotCount()) {
    int slot = mLargeItems.size();
    getLargeSlotIconRect(slot, slotRect);
    float cell = slotRect.width() / 2f;
    int mini = Math.round(cell * LARGE_OVERFLOW_ICON_FACTOR);
    boolean rtl = Utilities.isRtl(getResources());
    for (int k = 0; k < mLargeOverflowItems.size(); k++) {
        int col = rtl ? 1 - (k % 2) : k % 2;
        int row = k / 2;
        int cx = Math.round(slotRect.left + cell * (col + 0.5f));
        int cy = Math.round(slotRect.top + cell * (row + 0.5f));
        mTmpRect.set(cx - mini / 2, cy - mini / 2, cx - mini / 2 + mini, cy - mini / 2 + mini);
        drawLargeFolderItem(canvas, mLargeOverflowItems.get(k).drawable, mTmpRect);
    }
}
```

## 由此得出的可见图标规格

| 形状 | slots | 大图标 direct | 末位四宫格 | 可见总数 |
|---|---|---|---|---|
| 2×2 | 4 | 3 | 4 | 7 |
| 3×3 | 9 | 8 | 4 | 12 |

对应 `slots - 1` 个大图标 + 最多 4 个溢出。

## 滚动模式

`isLargeFolderScrollMode()` 为真时（`options` 含 `FLAG_LARGE_FOLDER_SCROLL = 0x200`）**没有溢出槽**，所有成员按页滚动显示，每页 `spanX × spanY` 个。

设备实测 `options` 两个值：`1280`（0x500，不滚动）与 `1288`（0x508，含额外 0x8 位）。
