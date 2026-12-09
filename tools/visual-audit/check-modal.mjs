/**
 * 验证文件夹弹窗真实可用：用真实指针事件序列（pointerdown → pointerup，同一坐标）
 * 打开第一个文件夹，再检查弹窗 DOM 与几何。
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = "http://127.0.0.1:8899/";
const OUT = process.argv[2] || "/tmp/lc-modal";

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

  const results = [];

  for (const vp of [
    { name: "phone", width: 390, height: 844, dsf: 2 },
    { name: "tablet", width: 768, height: 1024, dsf: 2 },
    { name: "desktop", width: 1600, height: 1000, dsf: 1 },
  ]) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: vp.dsf,
      mobile: vp.name === "phone",
    });
    await cdp.send("Page.navigate", { url: BASE });
    await sleep(3200);

    // 等文件夹渲染
    await cdp.send("Runtime.evaluate", {
      expression: `(async () => { for (let i=0;i<60;i++){ if(document.querySelectorAll(".grid-folder").length>0) return true; await new Promise(r=>setTimeout(r,250)); } return false; })()`,
      awaitPromise: true,
      returnByValue: true,
    });

    // 先把目标文件夹滚进视口，再取中心坐标；否则坐标落在视口外，点击无效
    const box = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const f = document.querySelector(".grid-folder");
        if (!f) return null;
        f.scrollIntoView({ block: "center", inline: "center" });
        const r = f.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      })()`,
      returnByValue: true,
    });
    await sleep(600);
    const box2 = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const f = document.querySelector(".grid-folder");
        if (!f) return null;
        const r = f.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      })()`,
      returnByValue: true,
    });
    const pt = box2.result.value || box.result.value;
    if (!pt) {
      results.push({ viewport: vp.name, error: "no-folder" });
      continue;
    }

    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: pt.x,
      y: pt.y,
      button: "left",
      clickCount: 1,
      pointerType: "mouse",
    });
    await sleep(60);
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: pt.x,
      y: pt.y,
      button: "left",
      clickCount: 1,
      pointerType: "mouse",
    });
    await sleep(900);

    const state = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const modal = document.querySelector(".folder-modal-card");
        if (!modal) return { open: false };
        const r = modal.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        const vh = document.documentElement.clientHeight;
        return {
          open: true,
          left: Math.round(r.left), right: Math.round(r.right),
          top: Math.round(r.top), bottom: Math.round(r.bottom),
          width: Math.round(r.width), height: Math.round(r.height),
          vw, vh,
          insideViewport: r.left >= -1 && r.right <= vw + 1,
          title: (modal.querySelector(".folder-title-input, .folder-title-readonly")||{}).value
                 || (modal.querySelector(".folder-title-input, .folder-title-readonly")||{}).textContent || "",
          children: modal.querySelectorAll(".folder-modal-item").length,
          overflow: document.documentElement.scrollWidth > vw + 1,
          hintCount: modal.querySelectorAll(".folder-modal-hints span").length,
        };
      })()`,
      returnByValue: true,
    });

    const shot = join(OUT, `${vp.name}-folder-modal.png`);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(shot, Buffer.from(data, "base64"));

    results.push({ viewport: vp.name, ...state.result.value, shot });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await sleep(500);
  }

  console.log(JSON.stringify(results, null, 2));
  ws.close();
}

main().catch((e) => {
  console.error("MODAL_CHECK_FAILED", e && e.stack ? e.stack : String(e));
  process.exit(1);
});
