import React, { useRef, useState } from "react";
import {
  AudioWaveform,
  ChevronDown,
  Download,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
  Hand,
  Keyboard,
  Loader2,
  MousePointer2,
  Play,
  Redo2,
  RotateCcw,
  Scissors,
  Sparkles,
  Undo2,
  Upload,
  Volume2,
} from "lucide-react";
import type {
  Capabilities,
  ExportResult,
  Project,
  ProjectSummary,
  SubtitlePosition,
  SubtitleStyle,
} from "../types/studio";
import { buildSrtContent, formatTimecode } from "../utils/time";

interface TopBarProps {
  project: Project;
  projects: ProjectSummary[];
  capabilities: Capabilities | null;
  backendOnline: boolean;
  isBusy: string | null;
  exportProgress: number | null;
  lastExport: ExportResult | null;
  toolMode: "select" | "hand";
  canUndo: boolean;
  canRedo: boolean;
  onToolModeChange: (mode: "select" | "hand") => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenShortcuts: () => void;
  onChangeStyle: (style: SubtitleStyle) => void;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onUploadFile: (file: File) => void;
  onCreateDemo: () => void;
  onRenameProject: (name: string) => void;
  onRemoveSilence: (threshold: number, marginSeconds: number) => Promise<void>;
  onRevertSource: () => Promise<void>;
  onExportMp4: (opts: {
    burn_subtitles: boolean;
    normalize_audio: boolean;
    include_srt: boolean;
  }) => Promise<ExportResult | null>;
}

export const TopBar: React.FC<TopBarProps> = ({
  project,
  projects,
  capabilities,
  backendOnline,
  isBusy,
  exportProgress,
  lastExport,
  toolMode,
  canUndo,
  canRedo,
  onToolModeChange,
  onUndo,
  onRedo,
  onOpenShortcuts,
  onChangeStyle,
  onSelectProject,
  onOpenNewProject,
  onUploadFile,
  onCreateDemo,
  onRenameProject,
  onRemoveSilence,
  onRevertSource,
  onExportMp4,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [showProjectsMenu, setShowProjectsMenu] = useState(false);
  const [showSilenceModal, setShowSilenceModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const [threshold, setThreshold] = useState(0.04);
  const [marginSeconds, setMarginSeconds] = useState(0.2);

  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [normalizeAudio, setNormalizeAudio] = useState(project.normalize_audio);
  const [includeSrt, setIncludeSrt] = useState(true);

  const style = project.subtitle_style;

  const commitName = () => {
    setEditingName(false);
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== project.name) {
      onRenameProject(trimmed);
    } else {
      setNameDraft(project.name);
    }
  };

  const handleDownloadLocalSrt = () => {
    if (backendOnline && !project.is_demo && project.id !== "local_demo") {
      window.open(
        `/api/projects/${encodeURIComponent(project.id)}/subtitles.srt`,
        "_blank"
      );
      return;
    }
    const srt = buildSrtContent(
      project.captions,
      project.trim_start,
      project.trim_end
    );
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, "_")}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <header className="h-12 shrink-0 border-b border-white/[0.07] bg-[#14161b] px-3 flex items-center justify-between gap-2 relative z-30">
      {/* Left: Prism Logo + Project Title & Switcher */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-600 flex items-center justify-center shadow-md shadow-sky-950/50 shrink-0"
          title="Devil Video (DV)"
        >
          <Play className="w-4 h-4 text-white fill-white ml-0.5" />
        </div>

        <div className="flex items-center gap-1 min-w-0 relative">
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") {
                  setNameDraft(project.name);
                  setEditingName(false);
                }
              }}
              className="bg-[#1c1f26] border border-[#0075ff] rounded-md px-2 py-1 text-xs font-medium text-white outline-none w-44"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(project.name);
                setEditingName(true);
              }}
              title="Click to rename project"
              className="text-xs font-medium text-zinc-200 hover:text-white truncate max-w-[140px] px-1.5 py-1 rounded-md hover:bg-white/5 transition"
            >
              {project.name}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowProjectsMenu((v) => !v)}
            className="p-1 rounded-md hover:bg-white/5 text-zinc-400 hover:text-white transition"
            title="Switch local project"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="new-project-btn"
            onClick={onOpenNewProject}
            title="Start a new blank project & choose canvas size"
            className="ml-1 px-2 py-1 rounded-md bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.08] text-[11px] font-medium text-zinc-200 flex items-center gap-1 transition shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">New</span>
          </button>

          {showProjectsMenu && (
            <div className="absolute left-0 top-9 w-72 rounded-xl border border-white/10 bg-[#1a1d24] shadow-2xl p-2 z-50">
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Projects ({projects.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectsMenu(false);
                    onCreateDemo();
                  }}
                  className="text-sky-400 hover:text-sky-300 flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> New Demo
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto mt-1 space-y-1">
                {projects.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-zinc-500 text-center">
                    No saved projects yet.
                  </div>
                ) : (
                  projects.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowProjectsMenu(false);
                        onSelectProject(item.id);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                        item.id === project.id
                          ? "bg-[#0075ff]/20 text-sky-200 border border-[#0075ff]/40"
                          : "hover:bg-white/5 text-zinc-300"
                      }`}
                    >
                      <span className="truncate font-medium pr-2">{item.name}</span>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {formatTimecode(item.duration, false)} • {item.caption_count}c
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Tool Toggle, Undo/Redo, Shortcuts & Quick Color / Transparency / Position Bar (#4) */}
      <div className="flex items-center gap-1.5">
        <div className="hidden sm:flex items-center bg-[#1c1f26] border border-white/[0.06] rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => onToolModeChange("select")}
            className={`p-1.5 rounded-md transition ${
              toolMode === "select"
                ? "bg-[#2a2f3a] text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
            title="Select / Resize / Move Tool"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToolModeChange("hand")}
            className={`p-1.5 rounded-md transition ${
              toolMode === "hand"
                ? "bg-[#2a2f3a] text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
            title="Pan Zoomed Video Tool"
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Top Bar Quick Color, Transparency & Position Controls (#4) */}
        <div
          data-testid="topbar-color-controls"
          className="hidden lg:flex items-center gap-1.5 bg-[#1c1f26] border border-white/[0.08] rounded-lg px-2 py-1 text-[10px]"
        >
          <label className="flex items-center gap-1 cursor-pointer" title="Text Color">
            <span className="text-zinc-400">Text</span>
            <input
              type="color"
              aria-label="Topbar Text Color"
              value={style.text_color}
              onChange={(e) =>
                onChangeStyle({ ...style, text_color: e.target.value })
              }
              className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>

          <div className="h-3.5 w-px bg-white/10" />

          <label className="flex items-center gap-1 cursor-pointer" title="Background Box Color">
            <span className="text-zinc-400">BG</span>
            <input
              type="color"
              aria-label="Topbar Box Color"
              value={style.bg_color}
              onChange={(e) =>
                onChangeStyle({ ...style, bg_color: e.target.value })
              }
              className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() =>
              onChangeStyle({
                ...style,
                bg_opacity: style.bg_opacity <= 0.05 ? 0.72 : 0,
              })
            }
            title="Toggle transparent background"
            className={`px-1.5 py-0.5 rounded font-mono transition ${
              style.bg_opacity <= 0.05
                ? "bg-sky-500/25 text-sky-300 border border-sky-400/40"
                : "bg-[#111317] text-zinc-300 hover:text-white"
            }`}
          >
            {style.bg_opacity <= 0.05
              ? "Transparent"
              : `${Math.round(style.bg_opacity * 100)}%`}
          </button>

          <input
            type="range"
            aria-label="Topbar Transparency"
            min={0}
            max={1}
            step={0.05}
            value={style.bg_opacity}
            onChange={(e) =>
              onChangeStyle({
                ...style,
                bg_opacity: parseFloat(e.target.value),
              })
            }
            className="w-12 accent-[#0075ff]"
          />

          <div className="h-3.5 w-px bg-white/10" />

          <select
            aria-label="Topbar Position"
            value={style.position}
            onChange={(e) => {
              const pos = e.target.value as SubtitlePosition;
              onChangeStyle({
                ...style,
                position: pos,
                pos_x: pos === "custom" ? style.pos_x : 50,
                pos_y:
                  pos === "top"
                    ? 14
                    : pos === "center"
                    ? 50
                    : pos === "bottom"
                    ? 86
                    : style.pos_y,
              });
            }}
            className="bg-[#111317] border border-white/10 rounded px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
          >
            <option value="top">Top</option>
            <option value="center">Center</option>
            <option value="bottom">Bottom</option>
            <option value="custom">Free Pos</option>
          </select>
        </div>

        {/* Auto-Remove Silence */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowExportModal(false);
              setShowSilenceModal((v) => !v);
            }}
            disabled={!!isBusy}
            className="px-2.5 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.08] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {isBusy === "silence" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
            ) : (
              <Scissors className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="hidden xl:inline">Auto-Remove Silence</span>
            <span className="xl:hidden">Silence</span>
          </button>

          {showSilenceModal && (
            <div className="absolute left-0 top-10 w-80 rounded-xl border border-white/10 bg-[#1a1d24] shadow-2xl p-4 z-50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <AudioWaveform className="w-4 h-4 text-emerald-400" />
                  auto-editor Silence Cut
                </div>
                <button
                  type="button"
                  onClick={() => setShowSilenceModal(false)}
                  className="text-xs text-zinc-500 hover:text-zinc-300"
                >
                  ✕
                </button>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Removes dead air and silent pauses locally via{" "}
                <code className="text-zinc-200">auto-editor</code>.
              </p>

              <div className="space-y-2">
                <label className="block text-[11px] text-zinc-300">
                  Audio Threshold ({Math.round(threshold * 100)}%)
                  <input
                    type="range"
                    min={0.01}
                    max={0.2}
                    step={0.01}
                    value={threshold}
                    onChange={(e) => setThreshold(parseFloat(e.target.value))}
                    className="w-full accent-[#0075ff] mt-1"
                  />
                </label>
                <label className="block text-[11px] text-zinc-300">
                  Padding Margin ({marginSeconds.toFixed(2)}s)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={marginSeconds}
                    onChange={(e) => setMarginSeconds(parseFloat(e.target.value))}
                    className="w-full accent-[#0075ff] mt-1"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={async () => {
                  setShowSilenceModal(false);
                  await onRemoveSilence(threshold, marginSeconds);
                }}
                disabled={!backendOnline || !project.source_filename}
                className="w-full py-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] disabled:bg-[#232732] disabled:text-zinc-500 text-xs font-semibold text-white transition"
              >
                {project.source_filename
                  ? "Cut Silent Segments"
                  : "Upload a Video First"}
              </button>
            </div>
          )}
        </div>

        {project.silence_removed && (
          <button
            type="button"
            onClick={() => onRevertSource()}
            disabled={!!isBusy}
            title="Revert to original video"
            className="px-2 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.08] text-xs text-amber-300 flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Right: Upload + Always-Working Export Button (#2) */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden 2xl:flex items-center gap-1.5 text-[11px]">
          <span
            className={`px-2 py-0.5 rounded-full border flex items-center gap-1.5 ${
              backendOnline
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                backendOnline ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {backendOnline ? "Local AI Ready" : "Browser Studio"}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadFile(file);
              e.target.value = "";
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!!isBusy}
          className="px-2.5 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.08] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
        >
          <Upload className="w-3.5 h-3.5 text-zinc-400" />
          <span className="hidden sm:inline">Upload</span>
        </button>

        {/* Primary Blue Export Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowSilenceModal(false);
              setNormalizeAudio(project.normalize_audio);
              setShowExportModal((v) => !v);
            }}
            disabled={!!isBusy}
            className="px-4 py-1.5 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-xs font-semibold text-white shadow-md shadow-blue-950/60 flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {isBusy === "export" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export</span>
          </button>

          {showExportModal && (
            <div className="absolute right-0 top-10 w-80 rounded-xl border border-white/10 bg-[#1a1d24] shadow-2xl p-4 z-50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Film className="w-4 h-4 text-[#0075ff]" />
                  Export Video & .SRT
                </div>
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="text-xs text-zinc-500 hover:text-zinc-300"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-lg bg-[#111317] border border-white/[0.06] p-2.5 text-[11px] font-mono text-zinc-300 flex items-center justify-between">
                <span>Trim Range</span>
                <span>
                  {formatTimecode(project.trim_start)} →{" "}
                  {formatTimecode(project.trim_end)}
                </span>
              </div>

              <div className="text-[10px] text-zinc-400">
                Engine:{" "}
                <span className="text-sky-300 font-medium">
                  {backendOnline && project.active_filename && capabilities?.ffmpeg
                    ? "FFmpeg H.264 MP4 + libass"
                    : "Browser Canvas Video Exporter"}
                </span>
              </div>

              <div className="space-y-2 text-xs text-zinc-200">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Burn styled subtitles</span>
                  <input
                    type="checkbox"
                    checked={burnSubtitles}
                    onChange={(e) => setBurnSubtitles(e.target.checked)}
                    className="accent-[#0075ff]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                    Normalize audio (loudnorm)
                  </span>
                  <input
                    type="checkbox"
                    checked={normalizeAudio}
                    onChange={(e) => setNormalizeAudio(e.target.checked)}
                    className="accent-[#0075ff]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Include .SRT subtitle file</span>
                  <input
                    type="checkbox"
                    checked={includeSrt}
                    onChange={(e) => setIncludeSrt(e.target.checked)}
                    className="accent-[#0075ff]"
                  />
                </label>
              </div>

              {exportProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-sky-300">
                    <span>Rendering frames...</span>
                    <span>{exportProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      style={{ width: `${exportProgress}%` }}
                      className="h-full bg-[#0075ff] transition-all"
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadLocalSrt}
                  className="px-3 py-2 rounded-lg bg-[#232732] hover:bg-[#2c313f] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
                >
                  <FileText className="w-3.5 h-3.5" />
                  .SRT
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onExportMp4({
                      burn_subtitles: burnSubtitles,
                      normalize_audio: normalizeAudio,
                      include_srt: includeSrt,
                    });
                  }}
                  disabled={isBusy === "export"}
                  className="flex-1 py-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] disabled:bg-[#232732] disabled:text-zinc-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                >
                  {isBusy === "export" ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <FolderOpen className="w-3.5 h-3.5" />
                      Export Video
                    </>
                  )}
                </button>
              </div>

              {lastExport && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-[11px] space-y-1">
                  <div className="text-emerald-300 font-semibold">
                    Export complete!
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href={lastExport.mp4_url}
                      download={lastExport.mp4_filename}
                      className="text-white underline hover:text-emerald-200"
                    >
                      Download Video
                    </a>
                    {lastExport.srt_url && (
                      <a
                        href={lastExport.srt_url}
                        download={lastExport.srt_filename ?? "subtitles.srt"}
                        className="text-emerald-300 underline hover:text-emerald-200"
                      >
                        Download .SRT
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
