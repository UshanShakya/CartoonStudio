// Renders 1 still per shot for any Remotion composition so every shot can be inspected before full rendering.
// Usage: node scripts/qa-stills.mjs <CompositionId> <outPrefix> <f1,f2,f3,...> [scale]
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const [compId, prefix, framesArg, scale = "0.5"] = process.argv.slice(2);
if (!compId || !prefix || !framesArg) {
  console.error("Usage: node scripts/qa-stills.mjs <CompositionId> <outPrefix> <f1,f2,...> [scale]");
  process.exit(1);
}

fs.mkdirSync(path.dirname(path.resolve(prefix + "0.jpg")), { recursive: true });

const chromeCandidates = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  path.join(process.env.HOME || "", ".cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"),
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || chromeCandidates.find((p) => p && fs.existsSync(p));
const chromiumOptions = { gl: "angle" };

const serveUrl = await bundle({
  entryPoint: path.resolve("src/index.ts"),
  publicDir: path.resolve("public"),
});

const composition = await selectComposition({
  serveUrl,
  id: compId,
  browserExecutable,
  chromiumOptions,
});

const onBrowserLog = (l) => {
  if (l.type === "error") console.log(`[${l.type}]`, l.text.slice(0, 300));
};

const frames = framesArg.split(",").map(Number);
for (const f of frames) {
  const t0 = Date.now();
  const out = `${prefix}${f}.jpg`;
  await renderStill({
    composition,
    serveUrl,
    frame: f,
    output: out,
    imageFormat: "jpeg",
    jpegQuality: 88,
    scale: Number(scale),
    browserExecutable,
    chromiumOptions,
    timeoutInMilliseconds: 180000,
    onBrowserLog,
  });
  console.log(`qa-still ${compId} f=${f} -> ${out} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
process.exit(0);
