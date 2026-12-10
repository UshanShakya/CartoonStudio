// Local API server for the React + Vite Cartoon Shorts Creator App (port 3031).
// - Auto-discovers shorts in out/<slug>/ + <slug>-short/, persists metadata & social copy in projects.json
// - Streams MP4/WAV/JPG with HTTP byte-range support
// - Supports clean project deletion (tracker-only or full files)
// - Auto-detects OpenAI Codex CLI and streams live `codex exec` generation via SSE
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";

const ROOT = path.resolve(process.cwd());
const OUT_DIR = path.join(ROOT, "out");
const PROJECTS_FILE = path.join(ROOT, "projects.json");
const PORT = 3031;

const MIME = {
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".json": "application/json",
  ".md": "text/markdown; charset=utf-8",
};

function readManifest() {
  if (!fs.existsSync(PROJECTS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(PROJECTS_FILE, "utf8"));
  } catch {
    return {};
  }
}

function writeManifest(data) {
  fs.writeFileSync(PROJECTS_FILE, JSON.stringify(data, null, 2), "utf8");
}

function checkCodex() {
  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const r = spawnSync(cmd, ["codex"], { encoding: "utf8", timeout: 3000 });
    if (r.status === 0 && r.stdout.trim()) {
      return { available: true, path: r.stdout.trim().split(/\r?\n/)[0] };
    }
  } catch {
    // ignore
  }
  return { available: false, path: null };
}

export function scanProjects() {
  const saved = readManifest();
  const slugs = new Set(Object.keys(saved));

  if (fs.existsSync(OUT_DIR)) {
    for (const d of fs.readdirSync(OUT_DIR, { withFileTypes: true })) {
      if (d.isDirectory()) slugs.add(d.name);
    }
  }
  for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (d.isDirectory() && d.name.endsWith("-short")) {
      slugs.add(d.name.replace(/-short$/, ""));
    }
  }

  const projects = [];
  for (const slug of slugs) {
    const meta = saved[slug] || {};
    if (meta.hidden) continue;

    const outPath = path.join(OUT_DIR, slug);
    const shortPath = path.join(ROOT, `${slug}-short`);
    const srcPath = path.join(ROOT, "src", "videos", slug);

    let videoFile = null;
    let videoSize = 0;
    let updatedAt = meta.updatedAt || null;
    const stills = [];

    if (fs.existsSync(outPath)) {
      const entries = fs.readdirSync(outPath);
      const mp4s = entries
        .filter((f) => /\.mp4$/i.test(f) && !/^(?:silent|part\d+|chunk\d+)(?:[._-].*)?\.mp4$/i.test(f))
        .map((f) => ({ f, st: fs.statSync(path.join(outPath, f)) }))
        .sort((a, b) => (b.f.includes("2k") ? 1 : 0) - (a.f.includes("2k") ? 1 : 0) || b.st.size - a.st.size);
      if (mp4s.length) {
        videoFile = `/media/out/${slug}/${mp4s[0].f}`;
        videoSize = mp4s[0].st.size;
        updatedAt = mp4s[0].st.mtime.toISOString();
      }
      for (const f of entries) {
        if (/\.(jpg|jpeg|png)$/i.test(f) && (f.startsWith("qa_") || f.startsWith("check_m4"))) {
          stills.push({ name: f, url: `/media/out/${slug}/${f}`, kind: "qa" });
        }
      }
      const stillsDir = path.join(outPath, "stills");
      if (fs.existsSync(stillsDir)) {
        for (const f of fs.readdirSync(stillsDir)) {
          if (/\.(jpg|jpeg|png)$/i.test(f)) {
            stills.push({ name: f, url: `/media/out/${slug}/stills/${f}`, kind: "still" });
          }
        }
      }
    }

    let scriptText = "";
    const scriptFile = path.join(shortPath, "SCRIPT.md");
    if (fs.existsSync(scriptFile)) {
      scriptText = fs.readFileSync(scriptFile, "utf8");
    } else if (fs.existsSync(path.join(outPath, "SCRIPT.md"))) {
      scriptText = fs.readFileSync(path.join(outPath, "SCRIPT.md"), "utf8");
    } else if (fs.existsSync(path.join(outPath, "script.json"))) {
      try {
        const lines = JSON.parse(fs.readFileSync(path.join(outPath, "script.json"), "utf8"));
        if (Array.isArray(lines) && lines.every((line) => typeof line === "string")) scriptText = lines.join("\n\n");
      } catch { /* A malformed script should not prevent other projects loading. */ }
    }
    // Both the Remotion and standalone animation skills keep audio beside their
    // output, but use different names for the dry voice. Prefer the established
    // short-folder convention when both layouts exist.
    const findAudio = (candidates) => {
      for (const parts of candidates) {
        if (fs.existsSync(path.join(ROOT, ...parts))) {
          return `/media/${parts.map(encodeURIComponent).join("/")}`;
        }
      }
      return null;
    };
    const voiceFile = findAudio([
      [`${slug}-short`, "voice", "voice.wav"],
      [`${slug}-short`, "audio", "vo.wav"],
      ["out", slug, "voice", "voice.wav"],
      ["out", slug, "audio", "voice.wav"],
      ["out", slug, "audio", "vo.wav"],
      ["out", slug, "narration-only.mp3"],
    ]);
    const mixFile = findAudio([
      [`${slug}-short`, "audio", "mix.wav"],
      ["out", slug, "audio", "mix.wav"],
      ["out", slug, "mix.wav"],
      ["out", slug, "audio", "mix.mp3"],
      ["out", slug, "mix.mp3"],
    ]);

    let defaultTitle = slug.charAt(0).toUpperCase() + slug.slice(1);
    const m = scriptText.match(/^#\s+"?([^"\n—]+)"?/m);
    if (m) defaultTitle = m[1].trim();

    const thumbnail = stills.find((s) => s.kind === "qa")?.url || stills[0]?.url || null;

    projects.push({
      slug,
      title: meta.title || defaultTitle,
      status: meta.status || (videoFile ? "Ready" : "Draft"),
      captions: meta.captions ?? (slug !== "sim"),
      compositionId: meta.compositionId || (slug === "sim" ? "SimShort" : `${slug[0].toUpperCase()}${slug.slice(1)}Short`),
      durationSec: meta.durationSec || (slug === "sim" ? 66.37 : null),
      resolution: meta.resolution || (videoFile ? "1440×2560 (2K)" : "1440×2560"),
      notes: meta.notes || "",
      social: meta.social || { hook: "", caption: "", hashtags: "" },
      links: meta.links || { youtube: "", tiktok: "", reels: "" },
      tags: meta.tags || [],
      videoUrl: videoFile,
      videoSize,
      thumbnail,
      stills,
      script: scriptText,
      voiceUrl: voiceFile,
      mixUrl: mixFile,
      hasCode: fs.existsSync(srcPath),
      progress: meta.progress || null,
      updatedAt: updatedAt || new Date().toISOString(),
    });
  }

  return projects.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

function serveMedia(req, res, relUrl) {
  const safeRel = path.normalize(decodeURIComponent(relUrl)).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(ROOT, safeRel);
  if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const stat = fs.statSync(fullPath);
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME[ext] || "application/octet-stream";
  const range = req.headers.range;

  if (range) {
    const [sStr, eStr] = range.replace(/bytes=/, "").split("-");
    const start = parseInt(sStr, 10);
    const end = eStr ? parseInt(eStr, 10) : stat.size - 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": mime,
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": stat.size,
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(fullPath).pipe(res);
  }
}

export const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname.startsWith("/media/")) {
    serveMedia(req, res, url.pathname.slice("/media/".length));
    return;
  }

  if (url.pathname === "/api/agent/status" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ codex: checkCodex() }));
    return;
  }

  if (url.pathname === "/api/projects" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(scanProjects()));
    return;
  }

  if (url.pathname === "/api/projects" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const slug = String(payload.slug || payload.title || "new-short")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const saved = readManifest();
        saved[slug] = {
          title: payload.title || slug,
          status: payload.status || "Draft",
          captions: payload.captions ?? true,
          notes: payload.notes || "",
          social: payload.social || { hook: "", caption: "", hashtags: "" },
          tags: payload.tags || [],
          links: payload.links || { youtube: "", tiktok: "", reels: "" },
          updatedAt: new Date().toISOString(),
        };
        writeManifest(saved);
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, slug }));
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }

  if (url.pathname.startsWith("/api/projects/") && req.method === "PATCH") {
    const slug = decodeURIComponent(url.pathname.slice("/api/projects/".length));
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const patch = JSON.parse(body);
        const saved = readManifest();
        saved[slug] = { ...(saved[slug] || {}), ...patch, updatedAt: new Date().toISOString() };
        writeManifest(saved);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }

  // Clean DELETE endpoint: ?files=1 also deletes out/<slug>/ and <slug>-short/
  if (url.pathname.startsWith("/api/projects/") && req.method === "DELETE") {
    const slug = decodeURIComponent(url.pathname.slice("/api/projects/".length)).replace(/[^a-zA-Z0-9_-]/g, "");
    const deleteFiles = url.searchParams.get("files") === "1";
    const saved = readManifest();

    if (deleteFiles && slug) {
      const outPath = path.join(OUT_DIR, slug);
      const shortPath = path.join(ROOT, `${slug}-short`);
      if (fs.existsSync(outPath)) fs.rmSync(outPath, { recursive: true, force: true });
      if (fs.existsSync(shortPath)) fs.rmSync(shortPath, { recursive: true, force: true });
      delete saved[slug];
    } else if (slug) {
      // If folders still exist on disk, mark hidden so auto-discovery doesn't resurrect it
      const hasDisk = fs.existsSync(path.join(OUT_DIR, slug)) || fs.existsSync(path.join(ROOT, `${slug}-short`));
      if (hasDisk) saved[slug] = { ...(saved[slug] || {}), hidden: true };
      else delete saved[slug];
    }

    writeManifest(saved);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, slug, deletedFiles: deleteFiles }));
    return;
  }

  // Send the exact prompt from the editor over stdin, never through a shell.
  if (url.pathname.startsWith("/api/agent/generate/") && req.method === "POST") {
    const slug = decodeURIComponent(url.pathname.slice("/api/agent/generate/".length));
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 65536) req.destroy();
    });
    req.on("end", () => {
    let prompt, mode;
    try {
      ({ prompt, mode } = JSON.parse(body));
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 60000) throw new Error("A prompt is required (maximum 60,000 characters).");
      if (mode !== undefined && mode !== "social") throw new Error("Unknown generation mode.");
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: String(err.message || err) }));
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    const codex = checkCodex();
    if (!codex.available) {
      send({ phase: "error", message: "Codex CLI not found on PATH. Install with: npm i -g @openai/codex" });
      res.end();
      return;
    }

    send({ phase: "starting", message: `Launching Codex CLI for "${slug}"...` });
    // Windows command shims require a shell; the only shell arguments are fixed.
    const outputFile = mode === "social" ? path.join(os.tmpdir(), `cartoon-social-${randomUUID()}.json`) : null;
    const args = ["exec", "--sandbox", mode === "social" ? "read-only" : "workspace-write"];
    if (outputFile) args.push("--output-schema", path.join(ROOT, "scripts", "social-output-schema.json"), "--output-last-message", outputFile);
    args.push("-");
    const child = spawn(codex.path, args, { cwd: ROOT, shell: process.platform === "win32" });
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
    const onChunk = (buf) => {
      for (const line of buf.toString().split(/\r?\n/)) {
        if (line.trim()) send({ phase: "log", message: line.trim() });
      }
    };
    child.stdout.on("data", onChunk);
    child.stderr.on("data", onChunk);
    let spawnError = null;
    child.on("error", (err) => { spawnError = err.message; });
    child.on("close", (code, signal) => {
      if ((code !== 0 || spawnError) && outputFile && fs.existsSync(outputFile)) fs.unlinkSync(outputFile);
      if (code === 0 && !spawnError && outputFile) {
        try {
          const social = JSON.parse(fs.readFileSync(outputFile, "utf8"));
          if (typeof social.caption !== "string" || !social.caption.trim() || typeof social.hashtags !== "string") throw new Error("Missing caption or hashtags.");
          send({ phase: "social", caption: social.caption, hashtags: social.hashtags });
        } catch (err) {
          send({ phase: "error", message: `Could not read the generated social copy: ${err.message}` });
          res.end();
          return;
        } finally {
          if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);
        }
      }
      send({ phase: code === 0 && !spawnError ? "done" : "error", code, message: spawnError ? `Could not start Codex: ${spawnError}` : code === 0 ? "Codex generation complete!" : `Codex exited ${signal ? `on signal ${signal}` : `with code ${code}`}. Check the output above for details.` });
      res.end();
    });
    res.on("close", () => { if (!res.writableEnded) child.kill(); });
    });
    return;
  }

  // Live SSE Remotion re-render stream
  if (url.pathname.startsWith("/api/render/") && req.method === "GET") {
    const compId = decodeURIComponent(url.pathname.slice("/api/render/".length));
    const slug = url.searchParams.get("slug") || "sim";
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    send({ phase: "starting", message: `Starting Remotion render for ${compId}...` });

    const outPath = `out/${slug}/${slug}_rendered.mp4`;
    const child = spawn(
      "npx.cmd",
      [
        "remotion", "render", "src/index.ts", compId, outPath,
        "--codec", "h264", "--crf", "16", "--gl", "angle", "--concurrency", "2",
        "--browser-executable", "C:/Program Files/Google/Chrome/Application/chrome.exe",
      ],
      { cwd: ROOT, shell: true }
    );

    const onLine = (buf) => {
      const txt = buf.toString();
      for (const line of txt.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const m = line.match(/Rendered\s+(\d+)\/(\d+)/);
        if (m) send({ phase: "rendering", current: Number(m[1]), total: Number(m[2]), message: line.trim() });
        else send({ phase: "log", message: line.trim() });
      }
    };
    child.stdout.on("data", onLine);
    child.stderr.on("data", onLine);
    child.on("close", (code) => {
      send({ phase: code === 0 ? "done" : "error", code, outPath });
      res.end();
    });
    req.on("close", () => child.kill());
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => {
    console.log(`Shorts Studio API listening on http://localhost:${PORT}`);
  });
}
