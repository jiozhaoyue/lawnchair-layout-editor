# Architecture

## Boundaries

```
src/
  config/        project metadata: repository URLs, upstream credit, formats, locales
  i18n/          dictionary index, provider, one file per locale
  core/          format parsing, serialization, layout operations (no React)
  components/    React views
  styles/        CSS, layered by concern
  cli/           command-line entry
api/             serverless handlers for optional online metadata lookup
```

`src/core` has no React dependency. It can be exercised from tests and from the
CLI without a DOM, which is why the format rules are testable in isolation.

## Data flow

```
bytes ──▶ format parser ──▶ LauncherLayout ──▶ React canvas
                                    │
                                    ├──▶ layout operations (pure)
                                    │
                                    └──▶ format serializer ──▶ bytes
```

`LauncherLayout` is the single model every format maps onto. Adding a format
means writing a parser and a serializer against that model; no view changes are
needed.

For Lawnchair specifically, the parsed layout also retains the original
database bytes. Export reopens those exact bytes and rewrites only `favorites`,
so the schema, indices and every other table survive untouched.

## Immutability

Layout operations return a new `LauncherLayout` or the original object
unchanged. A rejected operation returns the original reference, and the caller
compares identity to decide whether to mark the workspace dirty. This keeps
no-op interactions from triggering autosave.

## Internationalization

```
locales/en.ts        type baseline (as const)
i18n/types.ts        Dictionary = key shape of en with string values
locales/zh-CN.ts     satisfies Dictionary
i18n/index.ts        registry + lookup + interpolation
i18n/I18nProvider.tsx  context, persistence, <html lang>
```

The key shape is derived mechanically from the English dictionary, so a locale
that misses a key or invents one fails `pnpm run typecheck`. Components call
`t("path.to.key", { placeholder: value })`; the key argument is type-checked
because the flattened key union is generated from the same source.

Locale choice persists in `localStorage`. On first visit the provider matches
`navigator.languages` against registered dictionaries, falling back to the
project default.

## Configuration

`src/config/project.ts` holds every value that would otherwise be duplicated:
repository and issue URLs, documentation URL, upstream name and author, license
identifier, supported import extensions, the default bundled database grid, the
fallback sample path, the locale list, and the storage key. Components import
that object instead of embedding literals.

## Responsive tiers

`src/styles/responsive.css` defines three tiers:

| Tier | Width | Main adjustments |
|---|---|---|
| Phone | ≤ 575px | Header stacks, actions become full-width columns, footer drops separators, folder handles always visible (no hover) |
| Tablet | 576–991px | Banners, tab rows and option rows wrap; long filenames break instead of overflowing |
| Desktop | ≥ 992px | Default layout |

A `(hover: none)` query keeps the resize handle visible on touch devices, where
there is no hover state to reveal it.

Verification is done in a real browser at each tier, covering the loaded state,
each export tab, an open folder modal and both locales — not by reading the CSS.

## Extension points

- **New launcher format**: add `src/core/<format>/{parser,serializer}.ts`, map
  onto `LauncherLayout`, register in `src/core/index.ts`.
- **New export target**: add a panel tab in `App.tsx`, a serializer, and the
  help topic describing how the output is restored.
- **New language**: add a locale file, register it in `DICTIONARIES`, add the
  entry to `PROJECT.locales`.
