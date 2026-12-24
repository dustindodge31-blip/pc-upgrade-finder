// Headless Chrome/Edge driver for development tests. No dependencies: uses the DevTools
// protocol over Node's built-in WebSocket (Node 22+). Not part of the website.
//
//   const b = await launchBrowser();
//   await b.viewport(1440, 900); await b.open(url); const v = await b.ev("document.title");
//   b.problems → console errors/warnings, exceptions, log errors; b.requests → every URL requested
//   await b.close();

import { spawn } from "node:child_process";
import { writeFile, rm, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isAnalyticsUrl, BEACON_BLOCK_PATTERNS } from "./analytics.js";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  return found;
}

/**
 * options.ignoreLog(entry) → true to ignore an expected Log.entryAdded error (e.g. a deliberate 404).
 */
export async function launchBrowser(options = {}) {
  const profile = await mkdtemp(join(tmpdir(), "puf-chrome-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(findChrome(), ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
    "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

  let targets;
  for (let i = 0; i < 60 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(250); }
  }
  if (!targets) throw new Error("Chrome did not start");
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });

  let msgId = 0;
  const pending = new Map();
  const problems = [];
  const requests = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type))
      problems.push("console." + m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" "));
    // Cloudflare Web Analytics may be unreachable (tracker-blocking DNS or extensions) and its beacon is blocked
    // in tests; neither is a site error. Any other failed request still counts.
    if (m.method === "Log.entryAdded" && ["error", "warning"].includes(m.params.entry.level) && !isAnalyticsUrl(m.params.entry.url || "")
      && !(options.ignoreLog && options.ignoreLog(m.params.entry)))
      problems.push("log: " + m.params.entry.text + (m.params.entry.url ? " (" + m.params.entry.url + ")" : ""));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++msgId; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  async function ev(expr) {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error("evaluate failed: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result.result.value;
  }
  async function viewport(w, h) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }); }
  async function reducedMotion(on) { await send("Emulation.setEmulatedMedia", { features: on ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [] }); }
  async function open(url, wait = 900) {
    await send("Page.navigate", { url });
    await sleep(wait);
    await ev("new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r))");
  }
  /** Wait until expr is truthy (polls every 50 ms). */
  async function until(expr, timeout = 5000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await ev(`!!(${expr})`)) return true; await sleep(50); }
    return false;
  }
  async function screenshot(path, full = true) {
    // Freeze every animation at its start so screenshots are deterministic and comparable.
    await ev("document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; }); 1");
    let clip;
    if (full) {
      const size = await ev("({ w: document.documentElement.clientWidth, h: document.documentElement.scrollHeight })");
      clip = { x: 0, y: 0, width: size.w, height: size.h, scale: 1 };
    }
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip } : {}) });
    await writeFile(path, Buffer.from(r.result.data, "base64"));
  }
  async function key(k, code = k, vk = 0, modifiers = 0) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers });
  }
  async function close() {
    ws.close();
    chrome.kill();
    await sleep(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }

  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: BEACON_BLOCK_PATTERNS }); // tests never send analytics page views
  return { send, ev, viewport, reducedMotion, open, until, screenshot, key, close, problems, requests };
}

/** Pixel-compare two PNG files in the page (deltas <= 2 levels are render noise). → { n, max } or a size message. */
export async function comparePng(b, pathA, pathB, readFile) {
  const a = (await readFile(pathA)).toString("base64");
  const c = (await readFile(pathB)).toString("base64");
  return b.ev(`(async () => {
    const load = (d) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = 'data:image/png;base64,' + d; });
    const [A, B] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(c)})]);
    if (A.width !== B.width || A.height !== B.height) return 'size ' + A.width + 'x' + A.height + ' vs ' + B.width + 'x' + B.height;
    const px = (img) => { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
    // Chrome's gradient dithering varies by 1-2 levels between identical renders, so smaller deltas are noise.
    const p = px(A), q = px(B); let n = 0, max = 0;
    for (let i = 0; i < p.length; i += 4) {
      const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i+1] - q[i+1]), Math.abs(p[i+2] - q[i+2]));
      if (d > max) max = d;
      if (d > 2) n++;
    }
    return { n, max };
  })()`);
}
