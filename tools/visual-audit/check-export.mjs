/**
 * 功能实证：验证 Lawnchair `.db` 导出真实产出可用数据库。
 *
 * 步骤：
 *   1. 加载页面（真实库自动载入）
 *   2. 切到 Lawnchair 标签
 *   3. 拦截浏览器的下载（Page.setDownloadBehavior）
 *   4. 点击导出按钮
 *   5. 用 sql.js 打开导出的文件，核对 favorites 表与 modified=0 规则
 */

import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const BASE = "http://127.0.0.1:8899/";
const OUT = process.argv[2] || "/tmp/lc-export";
const PROJECT = "/home/jiozhaoyue/Repo/Github-repo/jiozhaoyue-own/lawnchair-layout-editor";

class Cdp {
  constructor(ws, sessionId) {
    this.ws = ws;
    this.sessionId = sessionId;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, sessionId: this.sessionId }));
    });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  mkdirSync(OUT, { recursive: true });

  const res = await fetch("http://127.0.0.1:9222/json/version");
  const { webSocketDebuggerUrl } = await res.json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  const rawSend = (method, params = {}) =>
    new Promise((resolve, reject) => {
      nextId += 1;
      pending.set(nextId, { resolve, reject });
      ws.send(JSON.stringify({ id: nextId, method, params }));
    });

  const { targetId } = await rawSend("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await rawSend("Target.attachToTarget", { targetId, flatten: true });
  const cdp = new Cdp(ws, sessionId);

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: OUT });
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1600,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await cdp.send("Page.navigate", { url: BASE });
  await sleep(3600);

  // 切到 Lawnchair 标签
  await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const order=["nova","samsung","lawnchair","save"];
      const btns=[...document.querySelectorAll(".export-tab-btn")];
      btns[2] && btns[2].click();
      return btns.length;
    })()`,
    returnByValue: true,
  });
  await sleep(600);

  // 确认导出按钮可用
  const btnState = await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const btn=[...document.querySelectorAll(".export-tab-body .btn-primary")]
        .find(b=>b.textContent.includes("Lawnchair") || b.textContent.includes(".db"));
      if(!btn) return {found:false, body:document.querySelector(".export-tab-body")?.textContent?.slice(0,200)};
      return {found:true, disabled:btn.disabled, text:btn.textContent.trim()};
    })()`,
    returnByValue: true,
  });
  console.log("EXPORT_BUTTON", JSON.stringify(btnState.result.value));

  // 点击导出
  await cdp.send("Runtime.evaluate", {
    expression: `(() => {
      const btn=[...document.querySelectorAll(".export-tab-body .btn-primary")]
        .find(b=>b.textContent.includes("Lawnchair") || b.textContent.includes(".db"));
      if(!btn) return false; btn.click(); return true;
    })()`,
    returnByValue: true,
  });
  await sleep(3000);

  const files = readdirSync(OUT).filter((f) => f.endsWith(".db"));
  if (!files.length) {
    console.log("NO_DB_FILE", JSON.stringify(readdirSync(OUT)));
    ws.close();
    process.exit(2);
  }

  const target = join(OUT, files[0]);
  const size = statSync(target).size;
  console.log("EXPORTED", target, "bytes=" + size);

  // 用项目自带 sql.js 校验导出内容
  const require = createRequire(join(PROJECT, "noop.cjs"));
  const initSqlJs = require("sql.js");
  const wasmPath = join(PROJECT, "node_modules/sql.js/dist/sql-wasm.wasm");
  const SQL = await initSqlJs({ locateFile: () => wasmPath });
  const { readFileSync } = await import("node:fs");
  const db = new SQL.Database(new Uint8Array(readFileSync(target)));

  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  const favorites = db.exec(
    "SELECT container,itemType,spanX,spanY,modified,COUNT(*) AS n FROM favorites GROUP BY container,itemType,spanX,spanY,modified",
  );
  const modifiedNonZero = db.exec("SELECT COUNT(*) AS bad FROM favorites WHERE modified<>0");
  const folderSpans = db.exec(
    "SELECT spanX,spanY,COUNT(*) AS n FROM favorites WHERE itemType=2 GROUP BY spanX,spanY",
  );
  const rankGaps = db.exec(
    `SELECT f._id AS folder, COUNT(c._id) AS members, MAX(c.rank) AS maxRank, MIN(c.rank) AS minRank
       FROM favorites f JOIN favorites c ON c.container=f._id
       WHERE f.itemType=2 GROUP BY f._id
       HAVING MAX(c.rank) <> COUNT(c._id)-1 OR MIN(c.rank) <> 0
       LIMIT 5`,
  );
  const badMembers = db.exec(
    "SELECT COUNT(*) AS bad FROM favorites WHERE container>0 AND (spanX<>1 OR spanY<>1 OR cellX<>0 OR cellY<>0)",
  );

  const summary = {
    tables: tables[0]?.values?.map((r) => r[0]) ?? [],
    totalRows: db.exec("SELECT COUNT(*) FROM favorites")[0].values[0][0],
    distinctRows: favorites[0]?.values ?? [],
    modifiedNonZero: modifiedNonZero[0].values[0][0],
    folderSpans: folderSpans[0]?.values ?? [],
    rankGapsCount: rankGaps[0]?.values?.length ?? 0,
    badFolderMembers: badMembers[0].values[0][0],
    exportedFile: target,
    exportedBytes: size,
  };

  const { writeFileSync: wf } = await import("node:fs");
  wf(join(OUT, "export-verify.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));

  db.close();
  ws.close();
}

main().catch((e) => {
  console.error("EXPORT_TEST_FAILED", e && e.stack ? e.stack : String(e));
  process.exit(1);
});
