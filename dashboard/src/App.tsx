import React, { useEffect, useMemo, useState } from "react";
import { animationStyles, additionalHelpers, writingOptions, voiceOptions, hookOptions, buildGenerationPrompt, buildSocialPrompt } from "./generation";
import {
  Clapperboard,
  Plus,
  Search,
  RefreshCw,
  X,
  FileText,
  Music,
  Image as ImageIcon,
  Settings,
  Play,
  Download,
  Subtitles,
  Check,
  Trash2,
  Sparkles,
  Copy,
  Terminal,
  Bot,
} from "lucide-react";

type Status = "Draft" | "Rendering" | "Ready" | "Posted";

type SocialCopy = {
  hook: string;
  caption: string;
  hashtags: string;
};

type Project = {
  slug: string;
  title: string;
  status: Status;
  captions: boolean;
  compositionId: string;
  durationSec: number | null;
  resolution: string;
  notes: string;
  social: SocialCopy;
  links: { youtube: string; tiktok: string; reels: string };
  tags: string[];
  videoUrl: string | null;
  videoSize: number;
  thumbnail: string | null;
  stills: Array<{ name: string; url: string; kind: "qa" | "still" }>;
  script: string;
  voiceUrl: string | null;
  mixUrl: string | null;
  hasCode: boolean;
  progress?: { percent: number; stage: string; message: string } | null;
  updatedAt: string;
};

const fmtSize = (bytes: number) => {
  if (!bytes) return "—";
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
};

const fmtDur = (sec: number | null) => {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "social" | "script" | "audio" | "stills">("overview");
  const [showNew, setShowNew] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null);
  const [showCodexInfo, setShowCodexInfo] = useState(false);
  const [style, setStyle] = useState("cartoon-3d-short");
  const [insert, setInsert] = useState("");
  const [writing, setWriting] = useState("both");
  const [helper, setHelper] = useState("");
  const [voice, setVoice] = useState("kokoro");
  const [hookStructure, setHookStructure] = useState("integrated");
  const [resolution, setResolution] = useState("1080 × 1920");
  const [agentPrompt, setAgentPrompt] = useState("");
  const [agentLog, setAgentLog] = useState<string[]>([]);
  const [socialSuggestion, setSocialSuggestion] = useState<{ slug: string; caption: string; hashtags: string } | null>(null);

  // Codex CLI detection
  const [codexStatus, setCodexStatus] = useState<{ available: boolean; path: string | null }>({
    available: false,
    path: null,
  });

  // Editable detail fields
  const [draftTitle, setDraftTitle] = useState("");
  const [draftStatus, setDraftStatus] = useState<Status>("Draft");
  const [draftCaptions, setDraftCaptions] = useState(true);
  const [draftNotes, setDraftNotes] = useState("");
  const [draftLinks, setDraftLinks] = useState({ youtube: "", tiktok: "", reels: "" });
  const [draftSocial, setDraftSocial] = useState<SocialCopy>({ hook: "", caption: "", hashtags: "" });
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // New project form
  const [newTitle, setNewTitle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newCaptions, setNewCaptions] = useState(true);

  // Live SSE render / Codex agent state
  const [renderState, setRenderState] = useState<{
    active: boolean;
    label: string;
    current: number;
    total: number;
    message: string;
  } | null>(null);

  const loadProjects = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const checkCodex = async () => {
    try {
      const res = await fetch("/api/agent/status");
      const data = await res.json();
      if (data?.codex) setCodexStatus(data.codex);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadProjects(false);
    checkCodex();
    const id = setInterval(() => loadProjects(true), 4000);
    return () => clearInterval(id);
  }, []);

  const selected = useMemo(
    () => projects.find((p) => p.slug === selectedSlug) || null,
    [projects, selectedSlug]
  );

  useEffect(() => {
    if (selected) {
      setDraftTitle(selected.title);
      setDraftStatus(selected.status);
      setDraftCaptions(selected.captions);
      setDraftNotes(selected.notes);
      setDraftLinks({
        youtube: selected.links?.youtube || "",
        tiktok: selected.links?.tiktok || "",
        reels: selected.links?.reels || "",
      });
      setDraftSocial({
        hook: selected.social?.hook || "",
        caption: selected.social?.caption || "",
        hashtags: selected.social?.hashtags || "",
      });
      setTab("overview");
    }
  }, [selected?.slug]);

  useEffect(() => {
    if (selected) setAgentPrompt(buildGenerationPrompt(
      { slug: selected.slug, title: draftTitle || selected.title, notes: draftNotes },
      { style, insert, writing, helper, voice, hook: hookStructure, captions: draftCaptions, resolution },
    ));
  }, [selected?.slug, draftTitle, draftNotes, draftCaptions, style, insert, writing, helper, voice, hookStructure, resolution]);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (filter !== "All" && p.status !== filter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q) ||
          (p.social?.hashtags || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, filter, query]);

  const totalBytes = useMemo(() => projects.reduce((acc, p) => acc + (p.videoSize || 0), 0), [projects]);
  const readyCount = useMemo(() => projects.filter((p) => p.status === "Ready" || p.status === "Posted").length, [projects]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const saveMeta = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await fetch(`/api/projects/${encodeURIComponent(selected.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle,
          status: draftStatus,
          captions: draftCaptions,
          notes: draftNotes,
          links: draftLinks,
          social: draftSocial,
        }),
      });
      await loadProjects(true);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const saveSocial = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(selected.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ social: draftSocial }),
      });
      if (!res.ok) throw new Error(`Could not save social copy (HTTP ${res.status}).`);
      await loadProjects(true);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } catch (err) {
      setRenderState({ active: false, label: "Social Copy Generation", current: 0, total: 100, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        notes: newNotes.trim(),
        captions: newCaptions,
        status: "Draft",
      }),
    });
    setNewTitle("");
    setNewNotes("");
    setNewCaptions(true);
    setShowNew(false);
    await loadProjects(true);
  };

  const deleteProject = async (p: Project, deleteFiles: boolean) => {
    await fetch(`/api/projects/${encodeURIComponent(p.slug)}${deleteFiles ? "?files=1" : ""}`, {
      method: "DELETE",
    });
    setConfirmDelete(null);
    if (selectedSlug === p.slug) setSelectedSlug(null);
    await loadProjects(true);
  };

  const startLiveRender = (p: Project) => {
    setRenderState({ active: true, label: "Live Render Progress", current: 0, total: 100, message: `Starting ${p.compositionId}...` });
    const es = new EventSource(`/api/render/${encodeURIComponent(p.compositionId)}?slug=${encodeURIComponent(p.slug)}`);
    es.onmessage = (ev) => {
      const d = JSON.parse(ev.data);
      if (d.phase === "rendering") {
        setRenderState({ active: true, label: "Live Render Progress", current: d.current, total: d.total, message: d.message });
      } else if (d.phase === "done") {
        setRenderState({ active: false, label: "Live Render Progress", current: 100, total: 100, message: "Render complete!" });
        es.close();
        loadProjects(true);
      } else if (d.phase === "error") {
        setRenderState({ active: false, label: "Live Render Progress", current: 0, total: 100, message: `Render failed (code ${d.code})` });
        es.close();
      } else if (d.message) {
        setRenderState((prev) => ({
          active: true,
          label: "Live Render Progress",
          current: prev?.current || 0,
          total: prev?.total || 100,
          message: d.message,
        }));
      }
    };
    es.onerror = () => {
      es.close();
      setRenderState((prev) => (prev ? { ...prev, active: false, message: "Connection closed" } : null));
    };
  };

  const startCodexGenerate = async (p: Project, prompt = agentPrompt, mode?: "social") => {
    if (!codexStatus.available) {
      setShowCodexInfo(true);
      return;
    }
    if (!prompt.trim()) return;
    const label = mode === "social" ? "Social Copy Generation" : "Codex Live Generation";
    if (mode === "social") setSocialSuggestion(null);
    setAgentLog([]);
    setRenderState({ active: true, label, current: 0, total: 0, message: `Launching Codex CLI for "${p.title}"...` });
    let receivedTerminalEvent = false;
    const onMessage = (d: { phase: string; message?: string; caption?: string; hashtags?: string }) => {
      if (d.message) setAgentLog((lines) => [...lines, d.message!].slice(-80));
      if (d.phase === "social" && typeof d.caption === "string" && typeof d.hashtags === "string") {
        setSocialSuggestion({ slug: p.slug, caption: d.caption, hashtags: d.hashtags });
      } else if (d.phase === "done") {
        receivedTerminalEvent = true;
        setRenderState({ active: false, label, current: 100, total: 100, message: mode === "social" ? "Social suggestions are ready to review below." : d.message || "Codex finished!" });
        loadProjects(true);
      } else if (d.phase === "error") {
        receivedTerminalEvent = true;
        setRenderState({ active: false, label, current: 0, total: 100, message: d.message || "Codex error" });
      } else if (d.message) {
        setRenderState({
          active: true,
          label,
          current: 0,
          total: 0,
          message: d.message,
        });
      }
    };
    try {
      const res = await fetch(`/api/agent/generate/${encodeURIComponent(p.slug)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, mode }),
      });
      if (!res.ok || !res.body) throw new Error(`Could not start generation (HTTP ${res.status}). Restart the dashboard and try again.`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      while (true) {
        const { value, done } = await reader.read();
        pending += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
        const blocks = pending.split("\n\n");
        pending = blocks.pop() || "";
        for (const block of blocks) {
          const data = block.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
          if (data) onMessage(JSON.parse(data));
        }
        if (done) break;
      }
      if (!receivedTerminalEvent) throw new Error("Codex connection closed before completion. Check the API terminal for details.");
    } catch (err) {
      setRenderState({ active: false, label, current: 0, total: 100, message: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">
            <Clapperboard size={22} />
          </div>
          <div>
            <h1>Cartoon Shorts Studio</h1>
            <p>Track renders, scripts, social copy, audio mixes, and Codex runs</p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            className={`btn ${codexStatus.available ? "btn-codex-on" : ""}`}
            onClick={() => {
              checkCodex();
              setShowCodexInfo(true);
            }}
            title="Check OpenAI Codex CLI connection"
          >
            <Bot size={15} />
            {codexStatus.available ? "Codex Connected" : "Connect Codex"}
          </button>
          <button className="btn" onClick={() => loadProjects(false)}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>
            <Plus size={16} /> Track New Short
          </button>
        </div>
      </header>

      <section className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Total Shorts</div>
          <div className="stat-val">{projects.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Ready / Posted</div>
          <div className="stat-val" style={{ color: "var(--green)" }}>{readyCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Default Captions</div>
          <div className="stat-val" style={{ color: "var(--accent-2)", fontSize: 20 }}>Stickman Word-Sync ON</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Rendered Storage</div>
          <div className="stat-val">{fmtSize(totalBytes)}</div>
        </div>
      </section>

      <div className="toolbar">
        <div className="filter-pills">
          {["All", "Ready", "Draft", "Rendering", "Posted"].map((st) => (
            <button key={st} className={`pill ${filter === st ? "active" : ""}`} onClick={() => setFilter(st)}>
              {st}
            </button>
          ))}
        </div>
        <div className="search-box">
          <Search size={15} color="#93a0b8" />
          <input placeholder="Search shorts, notes, hashtags..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--muted)" }}>Scanning workspace projects...</p>
      ) : (
        <section className="grid">
          {filtered.map((p) => (
            <article key={p.slug} className="card" onClick={() => setSelectedSlug(p.slug)}>
              <div className="thumb-wrap">
                {p.thumbnail ? (
                  <img src={p.thumbnail} alt={p.title} />
                ) : (
                  <div className="thumb-placeholder">No preview yet</div>
                )}
                <span className={`badge badge-${p.status}`}>{p.status}</span>
                <span className="cc-chip">{p.captions ? "CC ON" : "CC OFF"}</span>
              </div>
              <div className="card-body">
                <h3 className="card-title">{p.title}</h3>
                <div className="card-meta">
                  <span>{fmtDur(p.durationSec)} • {p.resolution}</span>
                  <span>{fmtSize(p.videoSize)}</span>
                </div>
                {p.status === "Rendering" && p.progress && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--accent-2)" }}>
                      <span>{p.progress.stage}</span>
                      <span>{p.progress.percent}%</span>
                    </div>
                    <div className="progress-bar-bg">
                      <div className="progress-bar-fill" style={{ width: `${p.progress.percent}%` }} />
                    </div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>{p.progress.message}</div>
                  </div>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="overlay" onClick={() => setSelectedSlug(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-left">
              {selected.videoUrl ? (
                <video key={selected.videoUrl} className="video-player" src={selected.videoUrl} controls playsInline />
              ) : (
                <div className="video-player" style={{ height: 120, aspectRatio: "auto", display: "grid", placeItems: "center", color: "var(--muted)", textAlign: "center", padding: 20 }}>
                  <div>
                    <div style={{ marginBottom: 10 }}>Not rendered yet</div>
                    <span style={{ fontSize: 12 }}>Choose your skills and review the prompt below.</span>
                  </div>
                </div>
              )}

              <div style={{ display: "flex", gap: 8, width: "100%", flexWrap: "wrap" }}>
                {selected.videoUrl && (
                  <a className="btn" style={{ flex: 1, justifyContent: "center", textDecoration: "none" }} href={selected.videoUrl} download>
                    <Download size={14} /> Download
                  </a>
                )}
                {selected.hasCode && (
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, justifyContent: "center" }}
                    disabled={renderState?.active}
                    onClick={() => startLiveRender(selected)}
                  >
                    <Play size={14} /> {renderState?.active ? "Working..." : "Re-Render"}
                  </button>
                )}
              </div>

              <div className="generation-controls" style={{ width: "100%", display: "grid", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Build your prompt</strong>
                <span style={{ fontSize: 11, color: "var(--muted)" }}>Scroll down in this panel to review the prompt and generate.</span>
                <label style={{ fontSize: 12 }}>Animation style
                  <select value={style} onChange={(e) => { setStyle(e.target.value); if (insert === e.target.value) setInsert(""); }} style={{ width: "100%" }}>
                    {animationStyles.map(([id, label]) => <option key={id} value={id}>{id === "cartoon-3d-short" ? "cartoon-3d-short — Cartoon 3D story" : `${label} (${id})`}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Optional visual insert
                  <select value={insert} onChange={(e) => setInsert(e.target.value)} style={{ width: "100%" }}>
                    <option value="">None</option>
                    {animationStyles.filter(([id]) => id !== style).map(([id, label]) => <option key={id} value={id}>{label} ({id})</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Writing helpers
                  <select value={writing} onChange={(e) => setWriting(e.target.value)} style={{ width: "100%" }}>
                    {writingOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Additional Instagram helper
                  <select value={helper} onChange={(e) => setHelper(e.target.value)} style={{ width: "100%" }}>
                    <option value="">None</option>
                    {additionalHelpers.map(([id, label]) => <option key={id} value={id}>{label} ({id})</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Voice
                  <select value={voice} onChange={(e) => setVoice(e.target.value)} style={{ width: "100%" }}>
                    {voiceOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Hook structure
                  <select value={hookStructure} onChange={(e) => setHookStructure(e.target.value)} style={{ width: "100%" }}>
                    {hookOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Output size
                  <select value={resolution} onChange={(e) => setResolution(e.target.value)} style={{ width: "100%" }}>
                    <option>1080 × 1920</option><option>1440 × 2560 (2K)</option>
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>Prompt (editable; changing options rebuilds it)
                  <textarea value={agentPrompt} onChange={(e) => setAgentPrompt(e.target.value)} rows={8} style={{ width: "100%", resize: "vertical", fontSize: 12 }} />
                </label>
                <button className="btn btn-primary" disabled={renderState?.active || !agentPrompt.trim()} onClick={() => startCodexGenerate(selected)}>
                  <Bot size={14} /> {renderState?.active ? "Working..." : codexStatus.available ? "Generate with Codex" : "Connect Codex"}
                </button>
                <button className="btn" onClick={() => copyText("prompt", agentPrompt)}>
                  {copiedKey === "prompt" ? <><Check size={14} /> Copied Prompt!</> : <><Terminal size={14} /> Copy Prompt</>}
                </button>
              </div>
            </div>

            <div className="modal-right">
              <div className="modal-head">
                <div>
                  <h2 style={{ margin: 0, fontSize: 20 }}>{selected.title}</h2>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                    slug: <code>{selected.slug}</code> • comp: <code>{selected.compositionId}</code> • {fmtSize(selected.videoSize)}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="btn btn-danger-ghost"
                    onClick={() => setConfirmDelete(selected)}
                    title="Delete short"
                    style={{ padding: 8 }}
                  >
                    <Trash2 size={16} />
                  </button>
                  <button className="btn" onClick={() => setSelectedSlug(null)} style={{ padding: 8 }}>
                    <X size={16} />
                  </button>
                </div>
              </div>

              {renderState && (
                <div className="progress-box">
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <strong>{renderState.label}</strong>
                    <span>{renderState.total ? `${Math.round((renderState.current / renderState.total) * 100)}%` : "In progress"}</span>
                  </div>
                  <div className="progress-bar-bg">
                    <div
                      className="progress-bar-fill"
                      style={{ width: `${renderState.total ? (renderState.current / renderState.total) * 100 : 0}%` }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: "var(--muted)" }}>{renderState.message}</div>
                  {renderState.label !== "Live Render Progress" && agentLog.length > 0 && (
                    <pre style={{ whiteSpace: "pre-wrap", maxHeight: 180, overflow: "auto", fontSize: 11 }}>{agentLog.join("\n")}</pre>
                  )}
                </div>
              )}

              <div className="tabs">
                <button className={`tab ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
                  <Settings size={13} style={{ marginRight: 5 }} /> Tracker
                </button>
                <button className={`tab ${tab === "social" ? "active" : ""}`} onClick={() => setTab("social")}>
                  <Sparkles size={13} style={{ marginRight: 5 }} /> Post / Social
                </button>
                <button className={`tab ${tab === "script" ? "active" : ""}`} onClick={() => setTab("script")}>
                  <FileText size={13} style={{ marginRight: 5 }} /> Script
                </button>
                <button className={`tab ${tab === "audio" ? "active" : ""}`} onClick={() => setTab("audio")}>
                  <Music size={13} style={{ marginRight: 5 }} /> Audio
                </button>
                <button className={`tab ${tab === "stills" ? "active" : ""}`} onClick={() => setTab("stills")}>
                  <ImageIcon size={13} style={{ marginRight: 5 }} /> Stills ({selected.stills.length})
                </button>
              </div>

              {tab === "overview" && (
                <div>
                  <div className="field">
                    <label>Title</label>
                    <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="field">
                      <label>Status</label>
                      <select value={draftStatus} onChange={(e) => setDraftStatus(e.target.value as Status)}>
                        <option value="Draft">Draft</option>
                        <option value="Rendering">Rendering</option>
                        <option value="Ready">Ready</option>
                        <option value="Posted">Posted</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Stickman Captions</label>
                      <button
                        type="button"
                        className="btn"
                        style={{ justifyContent: "space-between" }}
                        onClick={() => setDraftCaptions(!draftCaptions)}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Subtitles size={15} /> {draftCaptions ? "Captions ON" : "Captions OFF"}
                        </span>
                        <span style={{ color: draftCaptions ? "var(--green)" : "var(--muted)" }}>
                          {draftCaptions ? "Enabled" : "Disabled"}
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="field">
                    <label>YouTube Shorts URL</label>
                    <input
                      placeholder="https://youtube.com/shorts/..."
                      value={draftLinks.youtube}
                      onChange={(e) => setDraftLinks({ ...draftLinks, youtube: e.target.value })}
                    />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div className="field">
                      <label>TikTok URL</label>
                      <input
                        placeholder="https://tiktok.com/..."
                        value={draftLinks.tiktok}
                        onChange={(e) => setDraftLinks({ ...draftLinks, tiktok: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Instagram Reels URL</label>
                      <input
                        placeholder="https://instagram.com/reel/..."
                        value={draftLinks.reels}
                        onChange={(e) => setDraftLinks({ ...draftLinks, reels: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Production Notes</label>
                    <textarea rows={3} value={draftNotes} onChange={(e) => setDraftNotes(e.target.value)} placeholder="Hook ideas, visual tweaks, upload schedule..." />
                  </div>
                  <button className="btn btn-primary" onClick={saveMeta} disabled={saving}>
                    {savedToast ? <><Check size={15} /> Saved!</> : saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              )}

              {tab === "social" && (
                <div>
                  <div style={{ marginBottom: 16 }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={renderState?.active || saving}
                      onClick={() => startCodexGenerate(selected, buildSocialPrompt({
                        slug: selected.slug, title: draftTitle || selected.title, notes: draftNotes,
                        script: selected.script, hook: draftSocial.hook, caption: draftSocial.caption, hashtags: draftSocial.hashtags,
                      }), "social")}
                    >
                      <Sparkles size={14} /> Regenerate Caption &amp; Hashtags
                    </button>
                    <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 0 }}>Creates a suggestion to review; your hook, title and video stay unchanged. Apply and save it when ready.</p>
                  </div>
                  {socialSuggestion?.slug === selected.slug && (
                    <div className="stat-card" style={{ marginBottom: 16 }}>
                      <div className="stat-label">Generated suggestion</div>
                      <p style={{ whiteSpace: "pre-wrap" }}>{socialSuggestion.caption}</p>
                      <p style={{ whiteSpace: "pre-wrap" }}>{socialSuggestion.hashtags}</p>
                      <button type="button" className="btn" onClick={() => {
                        setDraftSocial((current) => ({ ...current, caption: socialSuggestion.caption, hashtags: socialSuggestion.hashtags }));
                        setSocialSuggestion(null);
                      }}>Use Suggestion</button>
                    </div>
                  )}
                  <div className="field">
                    <div className="field-row">
                      <label>Hook (First 3 Seconds)</label>
                      <button type="button" className="copy-mini" onClick={() => copyText("hook", draftSocial.hook)}>
                        {copiedKey === "hook" ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={draftSocial.hook}
                      onChange={(e) => setDraftSocial({ ...draftSocial, hook: e.target.value })}
                      placeholder="Opening paradox hook..."
                    />
                  </div>

                  <div className="field">
                    <div className="field-row">
                      <label>Post Caption / Description</label>
                      <button type="button" className="copy-mini" onClick={() => copyText("caption", draftSocial.caption)}>
                        {copiedKey === "caption" ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={draftSocial.caption}
                      onChange={(e) => setDraftSocial({ ...draftSocial, caption: e.target.value })}
                      placeholder="Ready-to-paste YouTube Shorts / TikTok / Reels caption..."
                    />
                  </div>

                  <div className="field">
                    <div className="field-row">
                      <label>Hashtags</label>
                      <button type="button" className="copy-mini" onClick={() => copyText("hashtags", draftSocial.hashtags)}>
                        {copiedKey === "hashtags" ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                      </button>
                    </div>
                    <input
                      value={draftSocial.hashtags}
                      onChange={(e) => setDraftSocial({ ...draftSocial, hashtags: e.target.value })}
                      placeholder="#shorts #animatedshorts #science..."
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                    <button className="btn btn-primary" onClick={saveSocial} disabled={saving}>
                      {savedToast ? <><Check size={15} /> Saved!</> : saving ? "Saving..." : "Save Social Copy"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => copyText("all", `${draftSocial.caption}\n\n${draftSocial.hashtags}`.trim())}
                    >
                      {copiedKey === "all" ? <><Check size={14} /> Copied Post!</> : <><Copy size={14} /> Copy Caption + Hashtags</>}
                    </button>
                  </div>
                </div>
              )}

              {tab === "script" && (
                <div className="script-box">{selected.script || "No SCRIPT.md found for this short yet."}</div>
              )}

              {tab === "audio" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="stat-card">
                    <div className="stat-label" style={{ marginBottom: 8 }}>Final Audio Mix</div>
                    {selected.mixUrl ? <audio controls src={selected.mixUrl} style={{ width: "100%" }} /> : <span style={{ color: "var(--muted)", fontSize: 13 }}>Not mixed yet</span>}
                  </div>
                  <div className="stat-card">
                    <div className="stat-label" style={{ marginBottom: 8 }}>Dry Voice Narration</div>
                    {selected.voiceUrl ? <audio controls src={selected.voiceUrl} style={{ width: "100%" }} /> : <span style={{ color: "var(--muted)", fontSize: 13 }}>No narration file found</span>}
                  </div>
                </div>
              )}

              {tab === "stills" && (
                <div className="stills-grid">
                  {selected.stills.map((s) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="still-item" style={{ textDecoration: "none" }}>
                      <img src={s.url} alt={s.name} />
                      <div className="still-cap">{s.name}</div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clean Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={() => setConfirmDelete(null)}>
          <div className="small-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, color: "var(--danger)" }}>Delete "{confirmDelete.title}"?</h2>
              <button className="btn" onClick={() => setConfirmDelete(null)} style={{ padding: 6 }}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55, marginTop: 0 }}>
              Choose whether to hide this short from the dashboard only, or permanently delete its rendered MP4, stills, script, and audio files from disk.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
              <button className="btn" style={{ justifyContent: "center" }} onClick={() => deleteProject(confirmDelete, false)}>
                Remove from Dashboard Only (Keep Files)
              </button>
              <button className="btn btn-danger" style={{ justifyContent: "center" }} onClick={() => deleteProject(confirmDelete, true)}>
                <Trash2 size={15} /> Delete Project & Rendered Files
              </button>
              <button className="btn" style={{ justifyContent: "center", background: "transparent" }} onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Codex Connection Info Modal */}
      {showCodexInfo && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={() => setShowCodexInfo(false)}>
          <div className="small-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, display: "flex", alignItems: "center", gap: 8 }}>
                <Bot size={18} color="var(--accent-2)" /> OpenAI Codex Connection
              </h2>
              <button className="btn" onClick={() => setShowCodexInfo(false)} style={{ padding: 6 }}>
                <X size={16} />
              </button>
            </div>
            {codexStatus.available ? (
              <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                <p style={{ color: "var(--green)", fontWeight: 600, marginTop: 0 }}>
                  Codex CLI detected and ready!
                </p>
                <p style={{ color: "var(--muted)" }}>
                  Path: <code>{codexStatus.path}</code>
                </p>
                <p style={{ color: "var(--muted)" }}>
                  Create any Draft card with <strong>+ Track New Short</strong>, open it, and click <strong>Generate with Codex</strong> to build & render directly inside the app.
                </p>
              </div>
            ) : (
              <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--muted)" }}>
                <p style={{ marginTop: 0 }}>
                  <code>codex</code> CLI was not found on your PATH yet. To enable 1-click in-app generation with Codex:
                </p>
                <div className="script-box" style={{ padding: 12, marginBottom: 12 }}>
                  npm install -g @openai/codex{"\n"}codex login
                </div>
                <p>
                  Because this repo already stores the skill at <code>.agents/skills/cartoon-3d-short/SKILL.md</code>, Codex will automatically follow the exact same pipeline as Antigravity!
                </p>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <button className="btn" onClick={checkCodex}>Re-check</button>
              <button className="btn btn-primary" onClick={() => setShowCodexInfo(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* New Short Modal */}
      {showNew && (
        <div className="overlay" onClick={() => setShowNew(false)}>
          <form className="small-modal" onClick={(e) => e.stopPropagation()} onSubmit={createProject}>
            <div className="modal-head" style={{ marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Track New Short Idea</h2>
              <button type="button" className="btn" onClick={() => setShowNew(false)} style={{ padding: 6 }}>
                <X size={16} />
              </button>
            </div>
            <div className="field">
              <label>Video Title</label>
              <input required placeholder="e.g. Why Elevators Have Mirrors" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            </div>
            <div className="field">
              <label>Topic / Hook Notes (optional)</label>
              <textarea rows={3} placeholder="Optional script ideas, twist, or leave blank for AGY / Codex to research..." value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
            </div>
            <div className="field">
              <label>On-Screen Captions</label>
              <button type="button" className="btn" onClick={() => setNewCaptions(!newCaptions)}>
                <Subtitles size={15} /> {newCaptions ? "Stickman Captions ON (default)" : "Captions OFF"}
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
              <button type="button" className="btn" onClick={() => setShowNew(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Add to Library</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
