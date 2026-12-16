/**
 * 多视口实机几何审计（铁律 114）。
 *
 * 后台无头 Chromium + 原生 CDP，覆盖三视口 × 两语言 × 四导出标签 + 文件夹弹窗。
 * 用法：node audit.mjs <输出目录>
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.LC_AUDIT_BASE || "http://127.0.0.1:8899/";
const CDP_HTTP = process.env.LC_AUDIT_CDP || "http://127.0.0.1:9222";
const OUT = process.argv[2] || "/tmp/lc-audit";

const ALL_VIEWPORTS = [
  { name: "phone", width: 390, height: 844, dsf: 2 },
  { name: "tablet", width: 768, height: 1024, dsf: 2 },
  { name: "desktop", width: 1600, height: 1000, dsf: 1 },
];

const ALL_LOCALES = ["zh-CN", "en"];

// 可按环境变量分片运行（无头 Chromium 长跑可能中途退出，分片更稳）：
//   LC_VP=phone,tablet LC_LOC=zh-CN node audit.mjs out
const VIEWPORTS = process.env.LC_VP
  ? ALL_VIEWPORTS.filter((v) => process.env.LC_VP.split(",").includes(v.name))
  : ALL_VIEWPORTS;

const LOCALES = process.env.LC_LOC
  ? ALL_LOCALES.filter((l) => process.env.LC_LOC.split(",").includes(l))
  : ALL_LOCALES;

const SCAN = `(() => {
  const problems = [];
  const vw = document.documentElement.clientWidth;

  if (document.documentElement.scrollWidth > vw + 1) {
    problems.push({
      type: "horizontal-overflow",
      detail: "scrollWidth=" + document.documentElement.scrollWidth + " clientWidth=" + vw,
    });
  }

  const all = [...document.querySelectorAll("body *")];
  const isVisible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  // 真越界：右边界超出视口，且祖先不是横向滚动容器（排除多页平铺画布）
  const inScrollable = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === "auto" || s.overflowX === "scroll") return true;
    }
    return false;
  };
  for (const el of all) {
    if (!isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= vw + 1) continue;
    if (inScrollable(el)) continue;
    problems.push({
      type: "beyond-viewport",
      tag: el.tagName.toLowerCase(),
      cls: (el.className || "").toString().slice(0, 60),
      text: (el.textContent || "").trim().slice(0, 40),
      right: Math.round(r.right),
    });
  }

  // 文本裁切，排除无障碍隐藏类
  for (const el of all) {
    if (!isVisible(el)) continue;
    if (el.childElementCount) continue;
    const cls = (el.className || "").toString();
    if (cls.includes("visually-hidden")) continue;
    const s = getComputedStyle(el);
    if (s.overflow === "hidden" || s.overflowX === "hidden") {
      if (el.scrollWidth > el.clientWidth + 1 && (el.textContent || "").trim()) {
        problems.push({
          type: "text-clipped",
          tag: el.tagName.toLowerCase(),
          cls: cls.slice(0, 60),
          text: (el.textContent || "").trim().slice(0, 40),
        });
      }
    }
  }

  // 未翻译键残留
  const keyLike = /^[a-z][A-Za-z0-9]*(\\.[a-z][A-Za-z0-9]*){1,4}$/;
  for (const el of all) {
    if (el.childElementCount) continue;
    const txt = (el.textContent || "").trim();
    if (txt && keyLike.test(txt)) problems.push({ type: "untranslated-key", text: txt });
  }

  return {
    problems,
    counts: {
      overflow: problems.filter((p) => p.type === "horizontal-overflow").length,
      beyond: problems.filter((p) => p.type === "beyond-viewport").length,
      clipped: problems.filter((p) => p.type === "text-clipped").length,
      untranslated: problems.filter((p) => p.type === "untranslated-key").length,
    },
    lang: document.documentElement.lang,
    tabCount: document.querySelectorAll(".export-tab-btn").length,
    folderCount: document.querySelectorAll(".grid-folder").length,
    handleCount: document.querySelectorAll(".folder-resize-handle").length,
    docScrollWidth: document.documentElement.scrollWidth,
    clientWidth: vw,
  };
})()`;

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

async function connect() {
  let res;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      res = await fetch(`${CDP_HTTP}/json/version`);
      if (res.ok) break;
    } catch {
      res = undefined;
    }
    await sleep(500);
  }
  if (!res) throw new Error("CDP not reachable");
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
  const rawSend = (method, params = {}) => {
    nextId += 1;
    const id = nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  const { targetId } = await rawSend("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await rawSend("Target.attachToTarget", { targetId, flatten: true });
  return { ws, sessionId };
}

async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}

async function screenshot(cdp, path) {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  writeFileSync(path, Buffer.from(data, "base64"));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const { ws, sessionId } = await connect();
  const cdp = new Cdp(ws, sessionId);

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");

  const report = { runs: [] };

  for (const vp of VIEWPORTS) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: vp.dsf,
      mobile: vp.name === "phone",
    });

    for (const locale of LOCALES) {
      await cdp.send("Page.navigate", { url: BASE });
      await sleep(1200);
      await evaluate(
        cdp,
        `localStorage.setItem("lawnchair-layout-editor.locale", ${JSON.stringify(locale)})`,
      );
      await cdp.send("Page.reload", { ignoreCache: false });
      await sleep(3200);

      const ready = await evaluate(
        cdp,
        `(async () => {
           for (let i = 0; i < 60; i += 1) {
             if (document.querySelectorAll(".grid-folder").length > 0) return true;
             await new Promise((r) => setTimeout(r, 250));
           }
           return false;
         })()`,
      );

      for (const tab of ["nova", "samsung", "lawnchair", "save"]) {
        const clicked = await evaluate(
          cdp,
          `(() => {
             const order = ["nova","samsung","lawnchair","save"];
             const btns = [...document.querySelectorAll(".export-tab-btn")];
             const target = btns[order.indexOf(${JSON.stringify(tab)})];
             if (!target) return false;
             target.click();
             return true;
           })()`,
        );
        await sleep(400);
        const scan = await evaluate(cdp, SCAN);
        const shot = join(OUT, `${vp.name}-${locale}-${tab}.png`);
        await screenshot(cdp, shot);
        report.runs.push({ viewport: vp.name, locale, tab, clicked, ready, scan, shot });
      }

      const opened = await evaluate(
        cdp,
        `(() => {
           const f = document.querySelector(".grid-folder");
           if (!f) return false;
           f.click();
           return true;
         })()`,
      );
      await sleep(900);
      const modalScan = await evaluate(cdp, SCAN);
      const modalShot = join(OUT, `${vp.name}-${locale}-folder-modal.png`);
      await screenshot(cdp, modalShot);
      report.runs.push({
        viewport: vp.name,
        locale,
        tab: "folder-modal",
        clicked: opened,
        ready,
        scan: modalScan,
        shot: modalShot,
      });
    }
  }

  writeFileSync(join(OUT, process.env.LC_REPORT || "report.json"), JSON.stringify(report, null, 2));

  const total = { overflow: 0, beyond: 0, clipped: 0, untranslated: 0 };
  for (const run of report.runs) {
    for (const k of Object.keys(total)) total[k] += run.scan.counts[k] ?? 0;
  }
  console.log(JSON.stringify({ runs: report.runs.length, totals: total, out: OUT }, null, 2));
  ws.close();
}

main().catch((err) => {
  console.error("AUDIT_FAILED", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
