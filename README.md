# Lawnchair Layout Editor

Browser-based editor for launcher home-screen layouts. It opens, edits and
re-exports **Lawnchair** databases (`launcher_<rows>_<cols>_<hotseat>.db`) plus
**Nova Launcher** (`.novabackup`) and **Samsung Home Up** (`.exml`) backups.
Every byte is processed in the browser; no file is uploaded anywhere.

This is a general-purpose tool for all Lawnchair users and contains no device
or personal layout data. Databases and backups are excluded from version
control (see `.gitignore`) — clone the repository and load your own file.

## Layout

| Path | Purpose |
|---|---|
| `src/App.tsx` | Application shell: import, export, autosave, drag routing |
| `src/config/project.ts` | Single source for repository URLs, upstream credit, supported formats, locale list |
| `src/i18n/` | Dictionary index, `I18nProvider`, and one file per locale under `locales/` |
| `src/core/lawnchair/` | Lawnchair database parser and serializer, branch detection |
| `src/core/nova/` | Nova Launcher backup parser and serializer |
| `src/core/samsung/` | Samsung Home Up XML, preview PNG and crypto |
| `src/core/editor/` | Layout operations: grid resize, drag outcomes, folder resize |
| `src/core/model/` | Shared layout model, folder grid math, app label heuristics |
| `src/components/` | Multi-page canvas, pointer drag layer, folder modal, help modal, header and footer |
| `src/styles/` | Bootstrap dark theme overrides plus `responsive.css` for the three viewport tiers |
| `src/cli/` | Command-line conversion entry point |
| `api/` | Serverless handlers used for optional online app-metadata lookup |
| `public/` | Bundled sample backup, real device icons, PWA manifest |
| `docs/` | Format reference, database field rules, design notes |

## Supported formats

| Format | Extension | Read | Write |
|---|---|---|---|
| Lawnchair database | `.db` | Yes | Yes |
| Nova Launcher backup | `.novabackup` | Yes | Yes |
| Samsung Home Up | `.exml` / `.xml` | Yes | Yes |

Lawnchair ships in two community branches that differ in large-folder
support. The editor detects which one a database came from and refuses to
write a shape the branch cannot represent:

| Branch | Detection | Large folders |
|---|---|---|
| Stable | Every folder occupies exactly 1×1 | Not supported |
| Large-folder (PR #7558) | At least one folder spans more than one cell | 1×1, 2×2 and 3×3 |

Large folders are one `favorites` row with `spanX × spanY` cells; their members
are separate rows with `container = folderId`. The closed-folder cover is not a
uniform grid — it draws large icons and reserves the final cell for a 2×2
preview of the overflow:

| Shape | Large icons | Overflow cell | Visible icons |
|---|---|---|---|
| 2×2 | 3 | one 2×2 preview | 3 + 4 = 7 |
| 3×3 | 8 | one 2×2 preview | 8 + 4 = 12 |

## Database field rules

Writing these fields incorrectly makes Lawnchair reject the database and
rebuild the home screen from scratch.

| Field | Rule |
|---|---|
| `container` | `-100` desktop, `-101` hotseat, `> 0` member of that folder |
| `itemType` | `0` app, `1` widget, `2` folder |
| Folder members | `spanX = spanY = 1`, `cellX = cellY = 0`, `rank = 0..n-1` with no gaps |
| `modified` | **Always 0.** A timestamp makes Lawnchair treat the database as corrupt |
| Large folder `options` | `1280` (`0x500` = large folder + horizontal scroll) |
| Database name | `launcher_<rows>_<cols>_<hotseat>.db`, e.g. 4 columns × 6 rows × 4 dock slots = `launcher_6_4_4.db` |
| Deploy path | `/data/user/0/<package>/databases/` — never `/data/data/`, which is a symlink whose SELinux context makes SQLite fail with `SQLITE_CANTOPEN` |

Restart the launcher after pushing a database; it keeps the layout in memory
and will otherwise show the old home screen.

## Running

```bash
pnpm install
pnpm run dev
```

```bash
pnpm run typecheck   # TypeScript, no emit
pnpm run test        # Unit tests
pnpm run build       # Production build
pnpm run cli --help  # Command-line conversion
```

Node.js 22 or newer is required. `.nvmrc` pins the major version.

If the development server runs on another machine, bind it explicitly:

```bash
pnpm run dev --host 0.0.0.0 --port 8778
```

On load the editor restores the most recent autosave from IndexedDB, then tries
`public/launcher_<PROJECT.defaultLawnchairDbGrid>.db`, then falls back to the
bundled Nova sample.

## Internationalization

Every user-visible string lives in `src/i18n/locales/`. English is the type
baseline: `src/i18n/types.ts` derives the key shape from it and every other
locale is checked against that shape with `satisfies`, so a missing or
mistyped key fails the type check rather than silently rendering a raw key.

Adding a language takes three steps:

1. Add `src/i18n/locales/<code>.ts` that satisfies `Dictionary`.
2. Register it in `DICTIONARIES` in `src/i18n/index.ts`.
3. Add `{ code, label }` to `PROJECT.locales` in `src/config/project.ts`.

The active locale persists in `localStorage` under `PROJECT.localeStorageKey`
and `<html lang>` is kept in sync for screen readers.

## Conventions

- No hardcoded repository URLs, product names or author credits in components.
  They come from `src/config/project.ts`.
- No user-visible English or Chinese literals in components. They come from the
  dictionaries.
- Large-folder geometry follows the device rules above; do not substitute a
  uniform N×N preview.
- Layout writes always rebuild only the `favorites` table and keep every other
  table byte-identical.
- Responsive work is verified at three tiers (≤575px, 576–991px, ≥992px) in a
  real browser, not by reading CSS.

## License status

The upstream project `SamLeatherdale/novalaunchereditor` ships no LICENSE file.
The GitHub REST API reports `license: null` for it, meaning no license has been
granted. This repository therefore does not claim any open-source license for
the upstream code it builds on, and `LICENSE` states that plainly instead of
asserting a license the upstream author never granted.

If the upstream project publishes a license later, those portions fall under it
from that point on. See `LICENSE` for the full statement.

## Upstream capabilities inherited

Reading, editing and two-way conversion of Nova Launcher backups and Samsung
One UI Home / Good Lock Home Up backups, including widget rebinding, work
profile separation, subgrid alignment and folder-grid configuration.
