// Screenshots of the real MOTHER:001 app at phone size, for the film. Serves the app folder read-only on a local port.
//   node capture/capture.mjs      (run from film/)  -> assets/ui/<page>.png
import http from "node:http";
import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { launch } from "../render/cdp.mjs";

const APP = resolve("..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const file = normalize(join(APP, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!file.startsWith(APP) || file.includes("node_modules") || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8782, "127.0.0.1", r));
const chrome = await launch({ port: 9372, profile: "build/chrome-capture" });
await chrome.send("Page.enable"); await chrome.send("Runtime.enable");
await chrome.send("Emulation.setDeviceMetricsOverride", { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
await chrome.send("Page.navigate", { url: "http://127.0.0.1:8782/index.html" });
await chrome.sleep(4000);
for (const p of ["home", "microjournal", "heatmap", "assistant", "sos"]) {
  await chrome.evaluate(`(typeof showPage === "function" && showPage(${JSON.stringify(p)}), window.scrollTo(0, 0), true)`).catch((e) => console.log(p, e.message));
  await chrome.sleep(p === "heatmap" ? 4500 : 1200);
  const r = await chrome.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`assets/ui/${p}.png`, Buffer.from(r.result.data, "base64")); console.log("saved", p);
}
chrome.close(); server.close(); process.exit(0);
