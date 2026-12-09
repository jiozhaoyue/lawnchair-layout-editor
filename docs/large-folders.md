# Large folders

Lawnchair's large-folder branch (PR #7558) lets a folder occupy more than one
cell on the home screen. This document records the rendering rules and where
each number comes from.

## Span

A large folder is a single `favorites` row with `itemType = 2` and
`spanX × spanY > 1`. Supported shapes in this editor are `1×1`, `2×2` and
`3×3`; `1×1` is an ordinary folder.

Members are ordinary `itemType = 0` rows whose `container` equals the folder's
`_id`. They carry no coordinates — position comes from `rank` alone.

## Closed-folder cover

The cover is **not** a uniform N×N grid of mini icons. It draws large icons and
reserves the final cell for a 2×2 preview of the members that do not fit:

| Shape | Large icons | Overflow cell | Visible icons |
|---|---|---|---|
| `2×2` | 3 | one 2×2 preview holding 4 | 3 + 4 = 7 |
| `3×3` | 8 | one 2×2 preview holding 4 | 8 + 4 = 12 |

Formally: with `cells = spanX × spanY` and `count` members, the overflow cell
appears when `count > cells`. Then `bigCount = cells - 1` large icons are drawn
and the last cell becomes the 2×2 preview holding up to 4 members. When
`count ≤ cells` there is no overflow cell and every visible member is a large
icon.

This matches what the device actually renders: a 3×3 folder with 23 members
shows 8 large icons plus a 4-icon preview, and a 2×2 folder with 9 members
shows 3 large icons plus a 4-icon preview.

Source: device observations of the rendered home screen, combined with the
explicit specification recorded during this project. The behaviour was not
inferred from decompiled code.

## Cell geometry

Cell size is derived from the device profile, not hard-coded. The formula is
the one `DeviceProfile` uses in the large-folder branch:

```
workspaceWidth  = cellWidthPx * numColumns + borderSpace.x * (numColumns - 1)
workspaceHeight = cellHeightPx * numRows    + borderSpace.y * (numRows - 1)
```

Measured on a 1080×2400 / 440 dpi device with 4 columns:

| Quantity | Value |
|---|---|
| Side margin (both sides combined) | 44 physical px |
| Border space | 0 physical px |
| Cell width | 248 physical px |
| Cell height | 260.33 physical px |
| Density | 440 / 160 = 2.75 |
| Cell width in CSS px | 90.18 |
| Cell height in CSS px | 94.67 |

Rendered 2×2 folder boards measured 188 × 189 CSS px against a computed
180.36 × 189.33; 3×3 boards measured 283 × 284 against 270.55 × 284.00. The
small width differences come from the gap between mini icons, not from the cell
formula.

## Resizing

The editor exposes a resize handle on the bottom-right corner of every folder
on an editable canvas. Dragging it converts pointer movement into a cell delta
using the derived cell size.

Validation runs before the layout changes, and a rejected resize leaves the
layout untouched:

1. Target span must be an integer from `1` to `3` in each direction.
2. The target rectangle must fit inside the current grid.
3. The target rectangle must not overlap another item on the same page.
4. On a stable database, any span beyond `1×1` is refused with an explanation.

The reason for a rejection is shown to the user; the operation never reports
success for a silent no-op.

## Stable build limitation

The stable Lawnchair build has no code path that renders a spanning folder. When
a database is detected as stable, the editor refuses to write `2×2` or `3×3`
and explains that the large-folder build is required. Writing the span anyway
would produce a database the launcher cannot render correctly.
