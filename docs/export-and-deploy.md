# Export and deploy

How an edited Lawnchair database gets back onto a phone, and what fails if a
step is skipped.

## What export produces

The editor reopens the original database bytes and rebuilds only the `favorites`
table. Consequences:

- The schema, column order, indices, `user_version` and every other table are
  byte-identical to the input.
- The output is a normal SQLite file, readable by any SQLite tool.
- Export is unavailable when the layout did not originate from a `.db`, because
  there is no schema to preserve. The UI states this instead of generating a
  partial file.

Rows written by the serializer:

| Item | `container` | `spanX` / `spanY` | `rank` |
|---|---|---|---|
| Desktop app | `-100` | `1` / `1` | — |
| Desktop widget | `-100` | original span, minimum 1 | — |
| Folder | `-100` | requested shape, clamped to `1..5` | — |
| Folder member | folder `_id` | `1` / `1` | `0..n-1`, contiguous |
| Hotseat item | `-101` | `1` / `1` | slot index |

Every row is written with `modified = 0`.

## Push procedure

The database lives at the real app-data path. `/data/data/` is a symlink whose
SELinux context differs, and SQLite fails there with `SQLITE_CANTOPEN`; use
`/data/user/0/` instead.

```bash
# Pull the current database
adb shell "su -c 'cp /data/user/0/<package>/databases/launcher_<r>_<c>_<h>.db /sdcard/CURRENT.db'"
adb pull /sdcard/CURRENT.db ./launcher_<r>_<c>_<h>.db

# Push the edited database over it
adb push ./launcher_<r>_<c>_<h>.db /sdcard/EDITED.db
adb shell "su -c 'cp /sdcard/EDITED.db /data/user/0/<package>/databases/launcher_<r>_<c>_<h>.db'"

# Restart the launcher
adb shell "am force-stop <package>"
adb shell "am start -n <package>/<launcher-activity>"
```

The help dialog built into the app fills these commands with the exported
filename.

## Verify the pull

The bundled sample database is a snapshot. Before drawing conclusions about a
device, pull the live file and compare checksums:

```bash
adb shell "su -c 'md5sum /data/user/0/<package>/databases/launcher_<r>_<c>_<h>.db'"
md5sum ./launcher_<r>_<c>_<h>.db
```

A stale local copy once led to miscounting how many 3×3 folders a device had;
the checksum comparison is what catches that.

## Why the restart is mandatory

Lawnchair reads the layout into memory at startup and serves the home screen
from that in-memory model. Replacing the file on disk does not invalidate it, so
the database can be perfectly correct while the screen still shows the previous
layout. Force-stopping and relaunching is the only way to make it re-read.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| Home screen resets to a default arrangement | `modified` was written non-zero | Always write `0`; this editor does |
| Folder contents shuffled | `rank` values have gaps | Rank must be contiguous from 0 |
| Large folder renders as a plain folder | Database is from the stable build, or the row lacks `options = 1280` | Use the large-folder build and the correct options value |
| `SQLITE_CANTOPEN` on push | Wrote to `/data/data/` instead of `/data/user/0/` | Use the real path |
| Layout unchanged after push | Launcher not restarted | Force-stop and relaunch |
| Export button unavailable | Loaded format was not a Lawnchair `.db` | Load the database to enable database export |
