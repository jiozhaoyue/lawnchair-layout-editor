# Lawnchair database reference

Covers `launcher_<rows>_<cols>_<hotseat>.db`, the SQLite database Lawnchair
uses for home screen layout. The file lives at
`/data/user/0/<package>/databases/`.

## Table

The editor reads and writes exactly one table. Every other table, index and
the schema itself are preserved untouched on export.

```
favorites(
  _id, title, intent, container, screen,
  cellX, cellY, spanX, spanY,
  itemType, appWidgetId, icon, appWidgetProvider,
  modified, restored, profileId, rank, options, appWidgetSource
)
```

Source: schema inspected directly from a device database
(`launcher_6_4_4.db`, 397,312 bytes).

## Field semantics

| Field | Meaning |
|---|---|
| `container` | `-100` desktop page, `-101` hotseat, `> 0` member of the folder whose `_id` equals this value |
| `screen` | Page index for desktop items; `0` for hotseat and folder members |
| `itemType` | `0` application or shortcut, `1` widget, `2` folder |
| `cellX` / `cellY` | Zero-based grid position of the item's top-left corner |
| `spanX` / `spanY` | Cells occupied horizontally and vertically |
| `profileId` | Non-zero marks a work-profile app |
| `rank` | Explicit order inside a folder or the hotseat |
| `options` | Bit flags; large folders carry `0x100` |
| `modified` | Must be written as `0` on export |

## Write rules

These are the rules that keep Lawnchair from discarding the file.

1. **`modified` must be `0`.** A timestamp makes Lawnchair treat the database
   as corrupt and rebuild the home screen from installed apps. Observed
   directly: writing a timestamp wiped the layout on restore.
2. **Folder members carry no coordinates of their own.** Every member row uses
   `spanX = spanY = 1` and `cellX = cellY = 0`; position inside the folder is
   expressed only by `rank`.
3. **`rank` must be contiguous** from `0` to `n - 1` with no gaps. The serializer
   assigns it from the member array index.
4. **Large folders are one row.** The folder occupies `spanX × spanY` cells on
   the desktop; the members are separate rows pointing back via `container`.
5. **Only `favorites` is rebuilt.** All other tables stay byte-identical.
6. **The launcher must be restarted after pushing the file.** It holds the
   layout in memory, so the database can be correct while the screen still
   shows the old layout.

## Options flags

| Flag | Value | Meaning |
|---|---|---|
| `FLAG_LARGE_FOLDER` | `0x100` | Folder may occupy more than one cell |
| `FLAG_LARGE_FOLDER_SCROLL` | `0x200` | Scrollable large folder |
| `FLAG_LARGE_FOLDER_SCROLL_HORIZONTAL` | `0x400` | Horizontal scroll direction |
| `FLAG_LARGE_FOLDER_HIDE_SCROLL_BAR` | `0x800` | Hide the scrollbar |

Device measurements recorded two observed values: `1280` (`0x500`, large folder
plus horizontal scroll) and `1288` (`0x508`, the same plus hide-scrollbar).
The serializer writes `1280`.

## Branch detection

Two independent signals separate the stable build from the large-folder
PR #7558 build:

1. Any folder row whose `spanX * spanY > 1`.
2. Any folder row whose `options` includes `0x100`.

Either signal present means the large-folder build. A stable database cannot
contain a folder wider than one cell, so a single spanning folder is sufficient
proof. When neither signal appears, the editor treats the database as stable
and refuses to write a shape that build cannot represent, rather than silently
writing `1×1` and reporting success.

## Reading process

1. Open the bytes with the bundled SQLite WASM build.
2. Read `favorites` in full.
3. Derive the grid from the filename when it matches
   `launcher_<rows>_<cols>_<hotseat>.db`; otherwise infer it from the maximum
   `cellX + spanX` and `cellY + spanY` on the desktop.
4. Group rows by `container`: desktop, hotseat, or folder membership.
5. Collapse desktop page indices into a dense rank so gaps in `screen` do not
   produce empty pages.
6. Attach member rows to their folder and sort them by `rank`.

## Icons

Real device icons are bundled under `public/icons/<package_with_underscores>.png`.
The parser derives the path from the package name and the renderer falls back to
the first letter of the label when no icon exists.
