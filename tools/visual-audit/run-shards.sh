#!/usr/bin/env bash
# 分片几何审计包装：逐视口×语言启动无头 Chromium 并运行 audit.mjs，
# 每个分片间隔清理浏览器进程，最后合并 report 为单份报告。
#
# 用法：
#   tools/visual-audit/run-shards.sh <输出目录>
# 环境变量：
#   LC_AUDIT_BASE  预览服务地址（默认 http://127.0.0.1:8899/）
#   LC_AUDIT_CDP   CDP HTTP 地址（默认 http://127.0.0.1:9222）
#   LC_CHROME      无头 Chromium 路径（默认 /usr/bin/chromium）
set -uo pipefail

OUT="${1:-/tmp/lc-audit-shards}"
HERE="$(cd "$(dirname "$0")" && pwd)"
CHROME="${LC_CHROME:-/usr/bin/chromium}"
BASE="${LC_AUDIT_BASE:-http://127.0.0.1:8899/}"
CDP="${LC_AUDIT_CDP:-http://127.0.0.1:9222}"
mkdir -p "$OUT"

# 清理可能残留的旧 chromium 进程（只清本次使用的调试端口进程）
pkill -f "remote-debugging-port=9222" 2>/dev/null || true

merge_reports() {
  node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const out = process.argv[1];
    const files = fs.readdirSync(out).filter((f) => /^shard-.*\\.json$/.test(f));
    const runs = [];
    for (const f of files) runs.push(...JSON.parse(fs.readFileSync(path.join(out, f), "utf8")).runs);
    fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ runs }, null, 2));
    const total = { overflow: 0, beyond: 0, clipped: 0, untranslated: 0 };
    for (const r of runs) for (const k of Object.keys(total)) total[k] += r.scan.counts[k] ?? 0;
    console.log(JSON.stringify({ runs: runs.length, totals: total, out }, null, 2));
  ' "$OUT"
}

for vp in phone tablet desktop; do
  for loc in zh-CN en; do
    echo "[shard] $vp $loc"
    "$CHROME" --headless=new --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 \
      --user-data-dir="/tmp/lc-chrome-shard-${vp}-${loc}" --no-first-run --no-default-browser-check \
      --disable-gpu --hide-scrollbars --window-size=1600,1000 about:blank \
      >"/tmp/lc-chrome-shard-${vp}-${loc}.log" 2>&1 &
    CHROME_PID=$!
    LC_AUDIT_BASE="$BASE" LC_AUDIT_CDP="$CDP" LC_VP="$vp" LC_LOC="$loc" \
      LC_REPORT="shard-${vp}-${loc}.json" \
      node "$HERE/audit.mjs" "$OUT"
    kill "$CHROME_PID" 2>/dev/null || true
  done
done

merge_reports
