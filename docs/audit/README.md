# Visual audit

Reproducible multi-viewport audit for the editor UI. Screenshots and machine
readings in this directory were produced by these scripts against the built
`dist/` output.

## Contents

| Path | Purpose |
|---|---|
| `../../tools/visual-audit/audit.mjs` | Three viewports × two locales × four export tabs plus a folder-modal state; scans geometry and untranslated keys, captures one screenshot per scenario |
| `../../tools/visual-audit/check-modal.mjs` | Opens a folder with real input events at each viewport and measures the modal bounds |
| `../../tools/visual-audit/check-export.mjs` | Drives the Lawnchair `.db` export through the UI, then reopens the produced file with sql.js and verifies the write rules |
| `screenshots/` | 30 audit screenshots plus 3 folder-modal screenshots |
| `reports/geometry-report.json` | Per-scenario scan output from the passing run |
| `reports/export-verify.json` | Measured export round-trip result |

## Prerequisites

Both long-running processes must be independent system units, not children of a
shell that exits:

```bash
PROJECT=$(pwd)

# Static file server for the built output
systemd-run --user --unit=lc-layout-preview \
  --working-directory="$PROJECT" \
  --setenv=PATH=/usr/bin:/bin \
  /usr/bin/node "$PROJECT/node_modules/vite-plus/dist/bin.js" \
  preview --host 127.0.0.1 --port 8899

# Headless Chromium exposing CDP
systemd-run --user --unit=lc-audit-chrome \
  /usr/bin/chromium --headless=new \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 \
  --user-data-dir=/tmp/lc-chrome-audit --no-first-run \
  --no-default-browser-check --disable-gpu --hide-scrollbars \
  --window-size=1600,1000 about:blank
```

Verify before running:

```bash
systemctl --user is-active lc-layout-preview.service   # active
systemctl --user is-active lc-audit-chrome.service     # active
curl -sS -m 10 -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8899/   # 200
curl -sS -m 10 http://127.0.0.1:9222/json/version | head -c 200        # webSocketDebuggerUrl
```

Node.js is installed as `nodejs-lts-jod` (`/usr/bin/node`); the old
`/opt/portable/node22` path is gone. On long runs split the audit per viewport
and locale (`LC_VP` / `LC_LOC`) because the headless browser process can exit
between shards; see [../verification.md](../verification.md).

## Running

```bash
node tools/visual-audit/audit.mjs        "$(pwd)/docs/audit"
node tools/visual-audit/check-modal.mjs  "$(pwd)/docs/audit"
node tools/visual-audit/check-export.mjs "$(pwd)/docs/audit-export"
```

Headless Chromium can exit after roughly a minute on long runs. The shard
wrapper launches one browser per viewport × locale and merges the reports:

```bash
tools/visual-audit/run-shards.sh /tmp/lc-audit-shards
# output: 30 runs, totals {"overflow":0,"beyond":0,"clipped":0,"untranslated":0}
```

`audit.mjs` also honours `LC_AUDIT_BASE`, `LC_AUDIT_CDP`, `LC_VP`, `LC_LOC` and
`LC_REPORT` for manual sharding.

Each script takes an output directory as its only argument and writes its
screenshots and a JSON report there. The audit script prints a total block; the
passing run reported:

```
totals: {"overflow":0,"beyond":0,"clipped":0,"untranslated":0}
```

## What the geometry scan measures

| Check | Definition | Exclusions |
|---|---|---|
| Horizontal overflow | `documentElement.scrollWidth > clientWidth` | none |
| Beyond viewport | element right edge past `clientWidth` | elements inside a horizontally scrollable ancestor, because the multi-page canvas scrolls by design |
| Text clipped | leaf element whose `scrollWidth > clientWidth` under `overflow: hidden` | `.visually-hidden` accessibility text |
| Untranslated key | leaf text matching `word.word` | none |

Each scenario also records `documentElement.lang`, the export tab count, the
folder count and the resize-handle count. A passing run requires the handle
count to equal the folder count, since every folder on an editable canvas
carries one.

## Scenarios covered

| Dimension | Values |
|---|---|
| Viewport | 390×844 (phone, DPR 2), 768×1024 (tablet, DPR 2), 1600×1000 (desktop, DPR 1) |
| Locale | `zh-CN`, `en` |
| State | Nova tab, Samsung tab, Lawnchair tab, Save-Snapshot tab, folder modal open |

Thirty audit scenarios plus three modal measurements.

## Stopping the services

```bash
systemctl --user stop lc-layout-preview.service lc-audit-chrome.service
systemctl --user reset-failed lc-layout-preview.service lc-audit-chrome.service
```
