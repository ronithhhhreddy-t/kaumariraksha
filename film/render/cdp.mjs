// Minimal Chrome DevTools Protocol client: launch headless Chrome, send commands, evaluate scripts.
// Uses only Node built-ins (Node 22+ has fetch and WebSocket).
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

export const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9350, profile, args = [] } = {}) {
  const dir = resolve(profile || `build/chrome-${port}`);  // recent Chrome needs an absolute profile path for DevTools
  mkdirSync(dir, { recursive: true });
  const proc = spawn(CHROME, ["--headless=new", "--hide-scrollbars", "--mute-audio", `--remote-debugging-port=${port}`,
    `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", ...args, "about:blank"], { stdio: "ignore" });
  let ws;
  for (let i = 0; i < 160 && !ws; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((t) => t.type === "page");
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
    } catch { /* not up yet */ }
    if (!ws) await sleep(250);
  }
  if (!ws) throw new Error("Chrome DevTools did not start");
  if (ws.readyState !== 1) await new Promise((r, j) => { ws.addEventListener("open", r, { once: true }); ws.addEventListener("error", j, { once: true }); });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    for (const fn of listeners) fn(m);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.error) throw new Error(r.error.message);
    if (r.result?.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text).slice(0, 500));
    return r.result?.result?.value;
  };
  const close = () => { try { ws.close(); } catch { /* ignore */ } proc.kill(); };
  return { send, evaluate, close, on: (fn) => listeners.push(fn), sleep };
}
