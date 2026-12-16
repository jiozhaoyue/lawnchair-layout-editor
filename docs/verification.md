# Verification record (2026-12-09)

Evidence collected while completing this project. Every number below comes from a
command run in this repository or from a browser measurement, not from reading
source and assuming behaviour.

## Build toolchain

The earlier workaround (`/opt/portable/node22`) has been removed. Node.js is
now installed from the system package manager as `nodejs-lts-jod 22.24.0`
(`/usr/bin/node`). Verified:

| Check | Result |
|---|---|
| `node -v` | `v22.24.0` |
| `ldd /usr/bin/node` | all dependencies resolve |
| `pnpm run typecheck` | no output, exit 0 |
| `pnpm run build` | success |

## Type check, tests, build

| Command | Result |
|---|---|
| `pnpm run typecheck` | exit 0, no diagnostics |
| `pnpm run test` | 17 passed, 2 skipped (19 total) |
| `pnpm run build` | success, `dist/` produced |

The three added Lawnchair tests assert, against the bundled
`public/launcher_6_4_4.db`:

1. The parser decodes the grid from the filename (`rows 6, cols 4, hotseat 4`),
   detects the `large-folder` branch, keeps both `2x2` and `3x3` folder spans,
   and attaches all 23 members to the `3x3` folder.
2. Re-serializing produces a database whose only table is `favorites`, with zero
   rows where `modified <> 0`, zero folder members with non-1 spans or non-zero
   cells, zero folder rank gaps, and `options = 1280` on every large folder.
3. `resizeFolder` grows a folder to 2×2 while keeping its children and without
   mutating the source layout, and rejects both a stable-branch resize and an
   out-of-bounds resize while returning the original layout reference.

## Export round-trip (browser)

The export was exercised through the real UI in headless Chromium, with the
download intercepted and the produced file reopened with sql.js.

| Measurement | Original | Exported |
|---|---|---|
| File size | 397,312 bytes | 397,312 bytes |
| Tables in `sqlite_master` | `favorites` | `favorites` |
| `favorites` row count | 293 | 293 |
| Rows with `modified <> 0` | — | 0 |
| Folder members with non-1 span or non-zero cell | — | 0 |
| Folders with rank gaps | — | 0 |
| Folder spans | — | 44 × `2x2`, 1 × `3x3` |
| Export button state | — | enabled, labelled `Export Lawnchair Database (.db)` |

The exported file is byte-for-byte the same size as the input, which is expected:
the serializer rewrites only `favorites`, and the row count and ids are
preserved.

## Multi-viewport geometry audit

Headless Chromium driven over raw CDP. Three viewports (390×844 phone, 768×1024
tablet, 1600×1000 desktop), two locales (`zh-CN`, `en`), four export tabs plus a
folder-modal state, 30 scenarios in total. Each scenario scanned:

- document horizontal overflow
- elements whose right edge passes the viewport, excluding those inside a
  horizontally scrollable ancestor
- leaf text clipped by an `overflow: hidden` parent, excluding `visually-hidden`
- leaf text that looks like an untranslated dictionary key

Final result across all 30 scenarios:

```
totals: {"overflow":0,"beyond":0,"clipped":0,"untranslated":0}
```

Each run also asserted `documentElement.lang` matched the selected locale, that
four export tabs rendered, and that the number of folder resize handles equalled
the number of folders.

### Defects found and fixed during the audit

| Defect | Evidence | Fix |
|---|---|---|
| Phone horizontal overflow, `scrollWidth 521` vs `clientWidth 390` | First audit run, all 10 phone scenarios | `screens-strip` on mobile had `overflow-x: hidden` and `justify-content: center`, so the wider-than-viewport canvas spilled to both sides of `body`; restored `overflow-x: auto` with left alignment |
| Page nav bar 15 buttons wide, `652px` at `left: -131` | Second audit run after the first fix | `.screen-nav-bar` had no width constraint and no wrapping; added `flex-wrap`, `max-width: 100%` and wrapping on its button group |
| Language selector stretched to full row width on phone | Full-page screenshot review | Header stacking left `width: auto` with no shrink limit; constrained it to `max-width: 100%` with `flex: 0 1 auto` |
| Help `?` button rendered as a wide ellipse | Full-page screenshot review | The mobile rule applied `width: 100%` to every child of `.file-actions-row`; scoped it to buttons/labels and kept the round icon button at `34×34` |

Each fix was re-verified by rebuilding and re-running the audit; the numbers
above are from the final passing run.

### Folder modal

Opened with real `Input.dispatchMouseEvent` presses after scrolling the target
into view, then measured:

| Viewport | Inside viewport | Size | Children | Hints |
|---|---|---|---|---|
| 390×844 | yes | 336×331 | 4 | 3 |
| 768×1024 | yes | 336×331 | 4 | 3 |
| 1600×1000 | yes | 336×331 | 4 | 3 |

No document overflow was reported in any of the three.

## Sources of the format rules

| Rule | Source |
|---|---|
| `modified` must be `0` | Observed on device: writing a timestamp caused Lawnchair to rebuild the home screen |
| Folder members carry `span = 1`, `cell = 0`, contiguous `rank` | Schema and row inspection of the device database |
| `options = 1280` for large folders | Device rows measured `1280` (`0x500`) and `1288` (`0x508`) |
| Deploy path is `/data/user/0/`, not `/data/data/` | `/data/data/` is a symlink; writing there produced `SQLITE_CANTOPEN` |
| Large-folder cover is 3+4 / 8+4, not a uniform grid | Rendered device screen: a 23-member 3×3 folder shows 8 large icons plus a 4-icon preview |
| Cell geometry formula | `DeviceProfile` workspace formula; measured 44 px side margin, 0 border space, 260.33 px cell height on a 1080×2400 / 440 dpi device |

## Upstream license status

`GET https://api.github.com/repos/SamLeatherdale/novalaunchereditor` returned
`"license": null` on 2026-12-09. No license has been granted by the upstream
author, so this repository states that plainly in `LICENSE` and does not claim an
open-source license for the upstream code it builds on.

## Round 2 optimization (2026-12-16)

### Core fixes

- **Lawnchair source format**: `LayoutSourceFormat` now includes `lawnchair`;
  `parseLawnchairDb` returns `sourceFormat: "lawnchair"` instead of masquerading
  as `nova`. The workspace banner shows a green `Lawnchair` badge and the
  Lawnchair panel tab opens by default.
- **Intent parsing**: `toAppItem` now uses
  `componentParts(parsed.component, parsed.package)` (`parseNovaIntent` returns
  `component`/`package`, not `packageName`). All 248 apps in the bundled database
  resolve a package name and `iconUrl`; icon coverage is 248/248.
- **Cached icon BLOB**: `readFavorites` selects `icon` and `toAppItem` exposes
  it as `iconBytes`; serializer writes `icon` back and keeps `modified = 0`.
- **Folder options**: only spanning folders get `options = 1280`; 1×1 folders
  keep their original options.
- **Resize handle**: `.folder-resize-handle` has `pointer-events: auto`, so it
  receives pointer events despite `.grid-app * { pointer-events: none }`. Real
  pointer-drag measured 2×2 (188×189) → 1×1 (94×95).
- **Large-folder occupancy**: `cellMetaMap` uses the real `spanX/spanY` for every
  item, not only widgets.

### Style system

- `src/styles/variables.css` holds the design tokens (background layers, borders,
  text levels, accent/semantic colors, radii, shadows, fonts, motion) and maps
  Bootstrap 5.3 variables onto them.
- `page.css`, `editor.css`, `header-footer.css`, `responsive.css` were rewritten
  to use tokens only. `dark-theme.css` (the `!important` patch layer) was removed.
- `getComputedStyle` scan at 1600×1000: **0** elements with background luminance
  > 200.

### Similar-project format support

- `core/lawnchair/backup.ts`: reads and rebuilds `.lawnchairbackup`
  (`launcher.db` + minimal protobuf `info.pb` + prefs XML).
- `core/microsoft/parser.ts`: read-only Microsoft Launcher backup `.zip`.
- `core/launcherstudio/parser.ts`: read-only Launcher Layout Studio `.json`.

### Tests and audit

| Check | Result |
|---|---|
| `pnpm run typecheck` | exit 0 |
| `pnpm run test` | 20 passed, 2 skipped (22 total) |
| `pnpm run build` | success |
| Geometry audit (3 viewports × 2 locales × 4 tabs + folder modal = 30 scenarios) | overflow 0, beyond 0, clipped 0, untranslated 0 |
| Handle count vs folder count | equal in all scenarios |
| `documentElement.lang` | matches selected locale in all scenarios |
| Folder modal opened via real pointer events | open, 336×334, 4 items |
