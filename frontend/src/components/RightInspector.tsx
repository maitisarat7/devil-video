import React, { useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  AudioWaveform,
  Bold,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eye,
  FileText,
  Film,
  Group,
  Italic,
  Loader2,
  Mic,
  Music,
  Play,
  Rocket,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Type,
  Underline,
  Ungroup,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import {
  colorizeBwImageDataUrl,
  cutoutImageBackgroundDataUrl,
  upscaleImageDataUrl,
  type ColorizePreset,
} from "../utils/imageProcessing";
import { detectAudioBeats, syncClipsToBeats } from "../utils/audioBeats";
import {
  CANVAS_SIZE_PRESETS,
  CAPTION_ANIMATIONS,
  FONT_CATALOG,
  FONT_WEIGHT_VARIANTS,
  VIDEO_EFFECT_PRESETS,
  VIDEO_TRANSITIONS,
  VOICE_CATALOG,
  type FontWeightId,
  type VideoEffectPreset,
} from "../data/catalog";
import type {
  BengaliFontInfo,
  Capabilities,
  CanvasTransform,
  CaptionSegment,
  ExportResult,
  MusicTrackItem,
  OverlayItem,
  OverlayKeyframe,
  Project,
  ShapeElementItem,
  SubtitlePosition,
  SubtitleStyle,
  TransitionConfig,
  VideoClipItem,
  VideoEffectConfig,
  SpeedCurvePoint,
  VoiceoverTrackItem,
} from "../types/studio";
import { buildSrtContent, formatTimecode } from "../utils/time";
import { getClipSpeedAt } from "../utils/timelineAnimation";
import { previewVoiceWithVariety, stopVoicePreview } from "../utils/voicePreview";
import type { SelectedTimelineItem } from "./BottomTimeline";
import { ExportPreviewModal } from "./ExportPreviewModal";

export type RightInspectorTab =
  | "video"
  | "audio"
  | "speed"
  | "animation"
  | "transition"
  | "effect"
  | "export";

interface RightInspectorProps {
  project: Project;
  currentTime: number;
  activeTab: RightInspectorTab;
  selectedItem: SelectedTimelineItem | null;
  selectedCount: number;
  selectedCutIndex: number | null;
  availableFonts: BengaliFontInfo[];
  backendOnline: boolean;
  capabilities: Capabilities | null;
  isBusy: string | null;
  exportProgress: number | null;
  lastExport: ExportResult | null;
  onSelectTab: (tab: RightInspectorTab) => void;
  onClosePanel?: () => void;
  onClearSelection: () => void;
  onSeek: (time: number) => void;
  onChangeClips: (clips: VideoClipItem[]) => void;
  onChangeCaptions: (captions: CaptionSegment[]) => void;
  onChangeVoiceovers: (voiceovers: VoiceoverTrackItem[]) => void;
  onChangeMusicTracks: (tracks: MusicTrackItem[]) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onAddOverlayAsNextSlide?: (overlayId: string) => void;
  onChangeCanvasTransform: (transform: CanvasTransform) => void;
  onChangeCanvasSize: (width: number, height: number) => void;
  onChangeStyle: (style: SubtitleStyle) => void;
  onChangeTransition: (transition: TransitionConfig) => void;
  onResizeClip: (clipId: string, newDuration: number, nextSourceOffset?: number) => void;
  onTrimChange: (trimStart: number, trimEnd: number) => void;
  onToggleNormalizeAudio: (normalize: boolean) => void;
  onChangeAudioDenoise?: (enabled: boolean, strength: number) => void;
  onReplayAnimation: () => void;
  onPreviewTransition: (xfade: string) => void;
  onOpenLeftTransitions?: () => void;
  onRemoveSilence: (threshold: number, marginSeconds: number) => Promise<void>;
  onRevertSource: () => Promise<void>;
  onSplitCaptionAtPlayhead: (atTime?: number) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  selectedEffectPreset?: VideoEffectPreset | null;
  onChangeVideoEffect?: (effect: VideoEffectConfig | null) => void;
  localVideoUrl?: string | null;
  onExportMp4: (opts: {
    burn_subtitles: boolean;
    normalize_audio: boolean;
    include_srt: boolean;
    format?: "MP4" | "WebM";
    fps?: number;
    quality?: string;
  }) => Promise<ExportResult | null>;
  onDownloadExport?: (url: string, filename: string) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  project,
  currentTime,
  activeTab,
  selectedItem,
  selectedCount,
  selectedCutIndex,
  availableFonts,
  backendOnline,
  capabilities,
  isBusy,
  exportProgress,
  lastExport,
  onSelectTab,
  onClosePanel,
  onClearSelection,
  onSeek,
  onChangeClips,
  onChangeCaptions,
  onChangeVoiceovers,
  onChangeMusicTracks,
  onChangeElements,
  onChangeOverlays,
  onAddOverlayAsNextSlide,
  onChangeCanvasTransform,
  onChangeCanvasSize,
  onChangeStyle,
  onChangeTransition,
  onResizeClip,
  onTrimChange,
  onToggleNormalizeAudio,
  onChangeAudioDenoise,
  onReplayAnimation,
  onPreviewTransition,
  onOpenLeftTransitions,
  onRemoveSilence,
  onRevertSource,
  onSplitCaptionAtPlayhead,
  onDuplicateSelected,
  onDeleteSelected,
  onGroupSelected,
  onUngroupSelected,
  selectedEffectPreset = null,
  onChangeVideoEffect,
  localVideoUrl = null,
  onExportMp4,
  onDownloadExport,
}) => {
  const [exportFormat, setExportFormat] = useState<"MP4" | "WebM">("MP4");
  const [fps, setFps] = useState("30 fps");
  const [quality, setQuality] = useState("High");
  const [showAdvancedExport, setShowAdvancedExport] = useState(false);
  const [showPreExportPreview, setShowPreExportPreview] = useState(false);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [includeSrt, setIncludeSrt] = useState(true);

  const [openAdjust, setOpenAdjust] = useState(false);
  const [openColor, setOpenColor] = useState(false);
  const [openBackground, setOpenBackground] = useState(false);
  const [silenceThresh, setSilenceThresh] = useState(0.04);
  const [silenceMargin, setSilenceMargin] = useState(0.2);
  const [elementSubTab, setElementSubTab] = useState<"settings" | "animation">("settings");
  const [effectSubTab, setEffectSubTab] = useState<"settings" | "animation">("settings");
  const activeEffectPreset =
    selectedEffectPreset ??
    VIDEO_EFFECT_PRESETS.find((e) => e.id === project.video_effect?.effect_id) ??
    VIDEO_EFFECT_PRESETS[0];
  const [effectDuration, setEffectDuration] = useState<number>(
    project.video_effect?.duration ?? 1.0
  );
  const [effectEase, setEffectEase] = useState<VideoEffectConfig["ease"]>(
    project.video_effect?.ease ?? "Ease In Out"
  );
  const [effectOpacity, setEffectOpacity] = useState<number>(
    project.video_effect?.opacity ?? 1.0
  );
  const [effectApplyTo, setEffectApplyTo] = useState<VideoEffectConfig["apply_to"]>(
    project.video_effect?.apply_to ?? "in"
  );

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [aiImageBusy, setAiImageBusy] = useState<string | null>(null);
  const [colorizePreset, setColorizePreset] = useState<ColorizePreset>("natural");
  const [beatsStatus, setBeatsStatus] = useState<string>("");
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  const handleRunBeatsSync = async () => {
    const music = project.music_tracks[0];
    const audioSrc =
      music?.audioUrl ||
      (music?.filename ? `/api/media/uploads/${encodeURIComponent(music.filename)}` : undefined);
    setBeatsStatus("Detecting BPM & beat markers...");
    try {
      const detected = await detectAudioBeats(
        audioSrc,
        Math.max(4, project.metadata.duration || 10),
        122
      );
      const nextClips = syncClipsToBeats(project.clips, detected.beats, 2);
      onChangeClips(nextClips);
      if (music) {
        onChangeMusicTracks(
          project.music_tracks.map((tr, i) =>
            i === 0
              ? { ...tr, bpm: detected.bpm, beat_markers: detected.beats }
              : tr
          )
        );
      }
      setBeatsStatus(
        `Synced ${nextClips.length} clips cleanly to ${detected.bpm} BPM (${detected.beats.length} beats).`
      );
    } catch {
      setBeatsStatus("Could not analyze audio beats.");
    }
  };

  const style = project.subtitle_style;
  const maxDur = Math.max(1, project.metadata.duration || 5);
  const zoomPct = Math.round((project.canvas_transform.zoom || 1) * 100);

  const mergedFonts = useMemo(() => {
    const map = new Map<string, { family: string; script: string }>();
    for (const f of FONT_CATALOG) {
      map.set(f.family, {
        family: f.family,
        script: f.bengali ? "Bengali" : "English",
      });
    }
    for (const bf of availableFonts) {
      if (!map.has(bf.family)) {
        map.set(bf.family, { family: bf.family, script: "Bengali" });
      }
    }
    return Array.from(map.values());
  }, [availableFonts]);

  const selectedCaption =
    selectedItem?.kind === "caption"
      ? project.captions.find((c) => c.id === selectedItem.id) ?? null
      : null;
  const selectedVideo =
    selectedItem?.kind === "video"
      ? project.clips.find((c) => c.id === selectedItem.id) ?? null
      : null;
  const selectedMusic =
    selectedItem?.kind === "music"
      ? project.music_tracks.find((m) => m.id === selectedItem.id) ?? null
      : null;
  const selectedVoiceover =
    selectedItem?.kind === "voiceover"
      ? project.voiceovers.find((v) => v.id === selectedItem.id) ?? null
      : null;
  const selectedElement =
    selectedItem?.kind === "element"
      ? project.elements.find((e) => e.id === selectedItem.id) ?? null
      : null;
  const selectedOverlay =
    selectedItem?.kind === "overlay"
      ? project.overlays.find((o) => o.id === selectedItem.id) ?? null
      : null;

  const stopPreview = () => {
    stopVoicePreview();
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
    }
    setPlayingId(null);
  };

  const toggleAudioPreview = (id: string, url?: string, vo?: VoiceoverTrackItem) => {
    if (playingId === id) {
      stopPreview();
      return;
    }
    stopPreview();
    if (vo) {
      const voicePreset =
        VOICE_CATALOG.find((p) => p.id === vo.voice_id) ?? VOICE_CATALOG[0];
      previewVoiceWithVariety(
        voicePreset,
        vo.text,
        vo.speed,
        vo.pitch_st,
        "hybrid",
        {
          onStart: () => setPlayingId(id),
          onEnd: () => setPlayingId(null),
        }
      );
      return;
    }
    if (url) {
      const a = new Audio(url);
      audioPreviewRef.current = a;
      setPlayingId(id);
      a.onended = () => setPlayingId(null);
      a.onerror = () => setPlayingId(null);
      a.play().catch(() => setPlayingId(null));
    }
  };

  const handleDownloadLocalSrt = () => {
    const content = buildSrtContent(
      project.captions,
      project.trim_start,
      project.trim_end
    );
    const blob = new Blob(
      [content || "1\n00:00:00,000 --> 00:00:02,000\n\n"],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, "_")}.srt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Effect Settings view (triggered from Effects library or ★ Effect timeline badge)
  if (activeTab === "effect") {
    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div
          data-testid="right-effect-panel"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-4 text-xs font-medium">
            <button
              type="button"
              data-testid="right-effect-tab-settings"
              onClick={() => setEffectSubTab("settings")}
              className={`relative py-2.5 transition ${
                effectSubTab === "settings"
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Effect Settings
              {effectSubTab === "settings" && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
              )}
            </button>
            <button
              type="button"
              data-testid="right-effect-tab-animation"
              onClick={() => setEffectSubTab("animation")}
              className={`relative py-2.5 transition ${
                effectSubTab === "animation"
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Animation
              {effectSubTab === "animation" && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
              )}
            </button>
          </div>
          <button
            type="button"
            data-testid="right-inspector-close-btn"
            onClick={() => {
              onSelectTab("video");
              onClosePanel?.();
            }}
            title="Close Effect Settings"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-xs">
          {effectSubTab === "settings" ? (
            <>
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#2c2c48] shrink-0 relative">
                  <div
                    style={{ filter: activeEffectPreset.cssFilter }}
                    className="w-full h-full bg-gradient-to-b from-indigo-500 via-fuchsia-500 to-amber-400 relative flex items-end justify-center"
                  >
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-slate-950/90 to-transparent" />
                    <div className="relative z-10 w-4 h-6 rounded-t-full bg-slate-950/95 mb-1" />
                  </div>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div
                    data-testid="effect-settings-title"
                    className="text-sm font-semibold text-white truncate"
                  >
                    {activeEffectPreset.name}
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    {activeEffectPreset.description}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-300">
                    Duration
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1b1b2e] border border-[#2c2c48] font-mono text-[10px] text-zinc-100">
                    {effectDuration.toFixed(1)}s
                  </span>
                </div>
                <input
                  data-testid="effect-duration-slider"
                  type="range"
                  min={0.2}
                  max={5.0}
                  step={0.1}
                  value={effectDuration}
                  onChange={(e) => setEffectDuration(parseFloat(e.target.value))}
                  className="w-full accent-[#6c5ce7] h-1"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-medium text-zinc-300 shrink-0">
                  Ease
                </span>
                <select
                  data-testid="effect-ease-select"
                  value={effectEase}
                  onChange={(e) =>
                    setEffectEase(e.target.value as VideoEffectConfig["ease"])
                  }
                  className="w-40 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none"
                >
                  <option value="Ease In Out">Ease In Out</option>
                  <option value="Linear">Linear</option>
                  <option value="Ease In">Ease In</option>
                  <option value="Ease Out">Ease Out</option>
                  <option value="Bounce">Bounce</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-300">
                    Opacity
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1b1b2e] border border-[#2c2c48] font-mono text-[10px] text-zinc-100">
                    {Math.round(effectOpacity * 100)}%
                  </span>
                </div>
                <input
                  data-testid="effect-opacity-slider"
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={effectOpacity}
                  onChange={(e) => setEffectOpacity(parseFloat(e.target.value))}
                  className="w-full accent-[#6c5ce7] h-1"
                />
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-zinc-300">
                  Apply To
                </div>
                <div className="flex items-center gap-3 text-[11px] text-zinc-200">
                  {(
                    [
                      { id: "in", label: "In Point" },
                      { id: "out", label: "Out Point" },
                      { id: "both", label: "Both" },
                    ] as const
                  ).map((opt) => {
                    const checked = effectApplyTo === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`effect-apply-to-${opt.id}`}
                        onClick={() => setEffectApplyTo(opt.id)}
                        className="flex items-center gap-1.5 cursor-pointer"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            checked
                              ? "border-[#6c5ce7] bg-[#6c5ce7]/20"
                              : "border-zinc-500"
                          }`}
                        >
                          {checked && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#a29bfe]" />
                          )}
                        </span>
                        <span className={checked ? "text-white font-medium" : "text-zinc-400"}>
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                data-testid="apply-effect-btn"
                onClick={() =>
                  onChangeVideoEffect?.({
                    effect_id: activeEffectPreset.id,
                    name: activeEffectPreset.name,
                    duration: effectDuration,
                    ease: effectEase,
                    opacity: effectOpacity,
                    apply_to: effectApplyTo,
                  })
                }
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#5b4ce0] to-[#6c5ce7] hover:from-[#6c5ce7] hover:to-[#7c6cf0] text-xs font-semibold text-white flex items-center justify-center gap-1.5 shadow-lg transition"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>

              {project.video_effect && (
                <button
                  type="button"
                  data-testid="clear-effect-btn"
                  onClick={() => onChangeVideoEffect?.(null)}
                  className="w-full py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-rose-500/15 border border-[#2c2c48] text-[11px] text-zinc-400 hover:text-rose-300 transition"
                >
                  Clear Active Effect ({project.video_effect.name})
                </button>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] text-zinc-400">
                Adjust timing and preview video layer animations cleanly.
              </div>
              <button
                type="button"
                onClick={onReplayAnimation}
                className="w-full py-2 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Replay Effect Preview
              </button>
            </div>
          )}
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Export Settings view (triggered from TopBar Export button)
  if (activeTab === "export") {
    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div className="h-11 shrink-0 px-4 border-b border-[#25253d] flex items-center justify-between">
          <span className="text-[13px] font-semibold text-zinc-100">
            Export Settings
          </span>
          <button
            type="button"
            data-testid="right-inspector-close-btn"
            onClick={() => {
              onSelectTab("video");
              onClosePanel?.();
            }}
            title="Close Export Settings"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 text-xs">
          <div className="space-y-2.5">
            <label className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Format</span>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as "MP4" | "WebM")}
                className="w-36 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              >
                <option value="MP4">MP4</option>
                <option value="WebM">WebM</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Resolution</span>
              <select
                value={`${project.metadata.width}x${project.metadata.height}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split("x").map(Number);
                  if (w && h) onChangeCanvasSize(w, h);
                }}
                className="w-36 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              >
                {CANVAS_SIZE_PRESETS.map((p) => (
                  <option key={p.id} value={`${p.width}x${p.height}`}>
                    {p.width} × {p.height}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Frame Rate</span>
              <select
                value={fps}
                onChange={(e) => setFps(e.target.value)}
                className="w-36 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              >
                <option value="24 fps">24 fps</option>
                <option value="30 fps">30 fps</option>
                <option value="60 fps">60 fps</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Quality</span>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-36 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Ultra">Ultra</option>
              </select>
            </label>
          </div>

          <div className="border-t border-[#25253d] pt-2.5">
            <button
              type="button"
              onClick={() => setShowAdvancedExport((v) => !v)}
              className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-zinc-200 hover:text-white"
            >
              <span>Advanced Settings</span>
              {showAdvancedExport ? (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
              )}
            </button>

            {showAdvancedExport && (
              <div className="mt-2 space-y-2 rounded-xl bg-[#1a1a2c] border border-[#292942] p-2.5 text-[11px] text-zinc-300">
                <div className="flex justify-between font-mono text-[10px] text-zinc-400 pb-1 border-b border-white/[0.06]">
                  <span>Trim Range</span>
                  <span>
                    {formatTimecode(project.trim_start)} →{" "}
                    {formatTimecode(project.trim_end)}
                  </span>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Burn styled subtitles</span>
                  <input
                    type="checkbox"
                    checked={burnSubtitles}
                    onChange={(e) => setBurnSubtitles(e.target.checked)}
                    className="accent-[#6c5ce7]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Normalize audio</span>
                  <input
                    type="checkbox"
                    checked={project.normalize_audio}
                    onChange={(e) => onToggleNormalizeAudio(e.target.checked)}
                    className="accent-[#6c5ce7]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Include .SRT file</span>
                  <input
                    type="checkbox"
                    checked={includeSrt}
                    onChange={(e) => setIncludeSrt(e.target.checked)}
                    className="accent-[#6c5ce7]"
                  />
                </label>
              </div>
            )}
          </div>

          {exportProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-[#a29bfe]">
                <span>Rendering video...</span>
                <span>{exportProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#24243b] overflow-hidden">
                <div
                  style={{ width: `${exportProgress}%` }}
                  className="h-full bg-gradient-to-r from-[#6c5ce7] to-[#8b5cf6] transition-all"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="preview-before-export-btn"
            disabled={!!isBusy}
            onClick={() => setShowPreExportPreview(true)}
            className="w-full py-2 rounded-xl bg-[#1b1b2e] hover:bg-[#252542] border border-[#2c2c48] hover:border-[#6c5ce7] disabled:opacity-50 text-xs font-semibold text-zinc-100 flex items-center justify-center gap-2 transition"
          >
            <Eye className="w-3.5 h-3.5 text-[#a29bfe]" />
            <span>Preview Before Export</span>
          </button>

          <button
            type="button"
            data-testid="right-export-video-btn"
            disabled={!!isBusy}
            onClick={() =>
              onExportMp4({
                burn_subtitles: burnSubtitles,
                normalize_audio: project.normalize_audio,
                include_srt: includeSrt,
                format: exportFormat,
                fps: parseInt(fps, 10) || 30,
                quality,
              })
            }
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#6c5ce7] to-[#7c3aed] hover:from-[#7c6cf0] hover:to-[#8b5cf6] disabled:opacity-50 text-xs font-semibold text-white shadow-lg shadow-indigo-950/60 flex items-center justify-center gap-2 transition"
          >
            {isBusy === "export" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            <span>Export Video</span>
          </button>

          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-zinc-500">
              {backendOnline &&
              project.active_filename &&
              capabilities?.ffmpeg &&
              capabilities?.feature_flags?.free_user_server_export_enabled !== false
                ? "FFmpeg H.264 MP4"
                : "Browser Canvas Export"}
            </span>
            <button
              type="button"
              onClick={handleDownloadLocalSrt}
              className="text-[#a29bfe] hover:text-white flex items-center gap-1"
            >
              <FileText className="w-3 h-3" /> .SRT
            </button>
          </div>

          {lastExport && (
            <div
              data-testid="export-download-card"
              className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 space-y-2 text-[11px] text-emerald-100"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-emerald-300 truncate">
                  Export Complete
                </span>
                <span className="font-mono text-[9px] text-emerald-200/80 truncate max-w-[140px]">
                  {lastExport.mp4_filename}
                </span>
              </div>
              <video
                data-testid="exported-video-player"
                src={lastExport.mp4_url}
                controls
                playsInline
                className="w-full rounded-lg bg-black max-h-40 object-contain border border-white/10"
              />
              <button
                type="button"
                data-testid="download-exported-video-btn"
                onClick={() => {
                  if (onDownloadExport) {
                    onDownloadExport(
                      lastExport.mp4_url,
                      lastExport.mp4_filename || "video.webm"
                    );
                  }
                }}
                className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition shadow"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Video</span>
              </button>
              {lastExport.srt_url && lastExport.srt_filename && (
                <button
                  type="button"
                  data-testid="download-exported-srt-btn"
                  onClick={() => {
                    if (onDownloadExport && lastExport.srt_url && lastExport.srt_filename) {
                      onDownloadExport(lastExport.srt_url, lastExport.srt_filename);
                    }
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#252542] border border-[#2c2c48] text-zinc-200 text-[10px] font-medium flex items-center justify-center gap-1.5 transition"
                >
                  <FileText className="w-3 h-3 text-[#a29bfe]" />
                  <span>Download Subtitles (.SRT)</span>
                </button>
              )}
            </div>
          )}
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Contextual Inspector: Caption clicked on Timeline or Canvas
  if (selectedCaption) {
    const updateCap = (patch: Partial<CaptionSegment>) =>
      onChangeCaptions(
        project.captions.map((c) =>
          c.id === selectedCaption.id ? { ...c, ...patch } : c
        )
      );
    const capPos = selectedCaption.position ?? style.position;
    const capX = selectedCaption.pos_x ?? style.pos_x;
    const capY = selectedCaption.pos_y ?? style.pos_y;
    const capRot = selectedCaption.rotation ?? style.rotation ?? 0;

    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div
          data-testid="right-context-caption"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-1.5"
        >
          <span className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
            <Type className="w-3.5 h-3.5 text-[#a29bfe] shrink-0" />
            Caption Inspector
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSplitCaptionAtPlayhead(selectedCaption.start + (selectedCaption.end - selectedCaption.start) / 2)}
              title="Split Caption"
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5"
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDuplicateSelected}
              title="Duplicate Caption"
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete Caption"
              className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-white/5"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              title="Back to general tabs"
              className="p-1 rounded text-zinc-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {/* Text Content */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-400">
              Caption Text
            </label>
            <textarea
              data-testid="right-caption-textarea"
              rows={2}
              value={selectedCaption.text}
              onChange={(e) => updateCap({ text: e.target.value })}
              style={{
                fontFamily: `"${style.font_family}", "Nirmala UI", "Noto Sans Bengali", sans-serif`,
              }}
              className="w-full bg-[#1b1b2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none resize-none"
            />
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                <span className="text-zinc-500">In (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={selectedCaption.start}
                  onChange={(e) =>
                    updateCap({
                      start: Math.max(
                        0,
                        Math.min(selectedCaption.end - 0.1, Number(e.target.value) || 0)
                      ),
                    })
                  }
                  className="w-12 bg-transparent text-right text-zinc-100 outline-none"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                <span className="text-zinc-500">Out (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  value={selectedCaption.end}
                  onChange={(e) =>
                    updateCap({
                      end: Math.min(
                        maxDur,
                        Math.max(selectedCaption.start + 0.1, Number(e.target.value) || 0.5)
                      ),
                    })
                  }
                  className="w-12 bg-transparent text-right text-zinc-100 outline-none"
                />
              </label>
            </div>
          </div>

          {/* Font, Size, Color & Transparency */}
          <div className="border-t border-[#25253d] pt-3 space-y-2">
            <div className="text-[11px] font-semibold text-zinc-200">
              Font, Color &amp; Transparency
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={style.font_family}
                onChange={(e) =>
                  onChangeStyle({ ...style, font_family: e.target.value })
                }
                className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1 text-[11px] text-zinc-100 outline-none"
              >
                {mergedFonts.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.family}
                  </option>
                ))}
              </select>
              <select
                value={style.font_weight}
                onChange={(e) =>
                  onChangeStyle({
                    ...style,
                    font_weight: e.target.value as FontWeightId,
                  })
                }
                className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1 text-[11px] text-zinc-100 outline-none"
              >
                {FONT_WEIGHT_VARIANTS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-zinc-400">Size</span>
              <input
                type="range"
                min={14}
                max={72}
                value={style.font_size}
                onChange={(e) =>
                  onChangeStyle({ ...style, font_size: Number(e.target.value) })
                }
                className="flex-1 accent-[#6c5ce7] h-1"
              />
              <span className="font-mono text-[10px] w-8 text-right">
                {style.font_size}
              </span>
              <button
                type="button"
                onClick={() => onChangeStyle({ ...style, bold: !style.bold })}
                className={`p-1 rounded border ${
                  style.bold
                    ? "bg-[#6c5ce7] border-[#6c5ce7] text-white"
                    : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-400"
                }`}
              >
                <Bold className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onChangeStyle({ ...style, italic: !style.italic })}
                className={`p-1 rounded border ${
                  style.italic
                    ? "bg-[#6c5ce7] border-[#6c5ce7] text-white"
                    : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-400"
                }`}
              >
                <Italic className="w-3 h-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                <span className="text-zinc-400">Text Color</span>
                <input
                  type="color"
                  value={style.text_color}
                  onChange={(e) =>
                    onChangeStyle({ ...style, text_color: e.target.value })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                <span className="text-zinc-400">BG Color</span>
                <input
                  type="color"
                  value={style.bg_color}
                  onChange={(e) =>
                    onChangeStyle({ ...style, bg_color: e.target.value })
                  }
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 text-[10px]">
              <span className="text-zinc-400">BG Opacity</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(style.bg_opacity * 100)}
                onChange={(e) =>
                  onChangeStyle({
                    ...style,
                    bg_opacity: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 accent-[#6c5ce7] h-1"
              />
              <button
                type="button"
                onClick={() =>
                  onChangeStyle({
                    ...style,
                    bg_opacity: style.bg_opacity <= 0.05 ? 0.72 : 0,
                  })
                }
                className="px-1.5 py-0.5 rounded bg-[#1b1b2e] border border-[#2c2c48] font-mono text-zinc-200"
              >
                {style.bg_opacity <= 0.05
                  ? "Transparent"
                  : `${Math.round(style.bg_opacity * 100)}%`}
              </button>
            </div>
          </div>

          {/* Independent Position & Angle */}
          <div className="border-t border-[#25253d] pt-3 space-y-2">
            <div className="text-[11px] font-semibold text-zinc-200">
              Caption Position &amp; Angle
            </div>
            <div className="grid grid-cols-3 gap-1 text-[10px]">
              {(
                [
                  { pos: "top", icon: ArrowUpToLine, label: "Top" },
                  { pos: "center", icon: AlignCenter, label: "Center" },
                  { pos: "bottom", icon: ArrowDownToLine, label: "Bottom" },
                ] as Array<{
                  pos: SubtitlePosition;
                  icon: React.ComponentType<{ className?: string }>;
                  label: string;
                }>
              ).map(({ pos, icon: Icon, label }) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() =>
                    updateCap({
                      position: pos,
                      pos_x: 50,
                      pos_y: pos === "top" ? 14 : pos === "center" ? 50 : 86,
                    })
                  }
                  className={`py-1 rounded border flex items-center justify-center gap-1 ${
                    capPos === pos
                      ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                      : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                  }`}
                >
                  <Icon className="w-3 h-3" /> {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 flex justify-between">
                <span className="text-zinc-500">X</span>
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={Math.round(capX)}
                  onChange={(e) =>
                    updateCap({
                      position: "custom",
                      pos_x: Math.max(5, Math.min(95, Number(e.target.value) || 50)),
                      pos_y: capY,
                    })
                  }
                  className="w-8 bg-transparent text-right text-white outline-none"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 flex justify-between">
                <span className="text-zinc-500">Y</span>
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={Math.round(capY)}
                  onChange={(e) =>
                    updateCap({
                      position: "custom",
                      pos_x: capX,
                      pos_y: Math.max(5, Math.min(95, Number(e.target.value) || 86)),
                    })
                  }
                  className="w-8 bg-transparent text-right text-white outline-none"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 flex justify-between">
                <span className="text-zinc-500">°</span>
                <input
                  type="number"
                  min={-180}
                  max={180}
                  value={Math.round(capRot)}
                  onChange={(e) =>
                    updateCap({
                      rotation: Math.max(-180, Math.min(180, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-8 bg-transparent text-right text-white outline-none"
                />
              </label>
            </div>
          </div>

          {/* 20 Caption Animations + Duration */}
          <div className="border-t border-[#25253d] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#a29bfe]" />
                Caption Animation (20)
              </span>
              <button
                type="button"
                onClick={onReplayAnimation}
                className="text-[10px] text-[#a29bfe] hover:text-white"
              >
                Replay
              </button>
            </div>

            <div className="flex items-center gap-2 text-[10px] text-zinc-400">
              <span>Speed</span>
              <input
                type="range"
                min={0.1}
                max={2.5}
                step={0.05}
                value={style.animation_duration || 0.35}
                onChange={(e) =>
                  onChangeStyle({
                    ...style,
                    animation_duration: parseFloat(e.target.value),
                  })
                }
                className="flex-1 accent-[#6c5ce7] h-1"
              />
              <span className="font-mono text-zinc-200 w-9 text-right">
                {(style.animation_duration || 0.35).toFixed(2)}s
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5" data-testid="right-caption-animations">
              {CAPTION_ANIMATIONS.map((anim) => (
                <button
                  key={anim.id}
                  type="button"
                  data-testid={`right-anim-${anim.id}`}
                  onClick={() => {
                    onChangeStyle({ ...style, animation: anim.id });
                    onReplayAnimation();
                  }}
                  className={`py-1 px-2 rounded-md text-[10px] text-left truncate border transition ${
                    style.animation === anim.id
                      ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white font-medium"
                      : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300 hover:border-white/20"
                  }`}
                >
                  {anim.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Contextual Inspector: Music or Voiceover clicked on Timeline
  if (selectedMusic || selectedVoiceover) {
    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div
          data-testid="right-context-audio"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-1.5"
        >
          <span className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
            {selectedMusic ? (
              <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            {selectedMusic ? "Audio / Music" : "Voiceover Audio"}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onDuplicateSelected}
              title="Duplicate Audio"
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete Audio"
              className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-white/5"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              className="p-1 rounded text-zinc-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {selectedMusic && (
            <>
              <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {selectedMusic.title}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {formatTimecode(selectedMusic.start)} •{" "}
                    {selectedMusic.duration.toFixed(1)}s
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toggleAudioPreview(selectedMusic.id, selectedMusic.audioUrl)
                  }
                  className={`p-2 rounded-lg transition ${
                    playingId === selectedMusic.id
                      ? "bg-emerald-500/25 text-emerald-300"
                      : "bg-[#6c5ce7] text-white"
                  }`}
                >
                  {playingId === selectedMusic.id ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
              </div>

              <label className="block space-y-1 text-[11px] text-zinc-300">
                <div className="flex justify-between">
                  <span>Volume</span>
                  <span className="font-mono text-[#a29bfe]">
                    {Math.round(selectedMusic.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={selectedMusic.volume}
                  onChange={(e) =>
                    onChangeMusicTracks(
                      project.music_tracks.map((m) =>
                        m.id === selectedMusic.id
                          ? { ...m, volume: Number(e.target.value) }
                          : m
                      )
                    )
                  }
                  className="w-full accent-[#6c5ce7]"
                />
              </label>

              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 flex items-center justify-between font-mono text-[11px]">
                <span className="text-zinc-400">Start Time (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={maxDur}
                  value={selectedMusic.start}
                  onChange={(e) =>
                    onChangeMusicTracks(
                      project.music_tracks.map((m) =>
                        m.id === selectedMusic.id
                          ? { ...m, start: Math.max(0, Number(e.target.value) || 0) }
                          : m
                      )
                    )
                  }
                  className="w-16 bg-transparent text-right text-white outline-none"
                />
              </label>
            </>
          )}

          {selectedVoiceover && (
            <>
              <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {selectedVoiceover.voice_name}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      Start {formatTimecode(selectedVoiceover.start)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      toggleAudioPreview(
                        selectedVoiceover.id,
                        undefined,
                        selectedVoiceover
                      )
                    }
                    className={`p-2 rounded-lg transition ${
                      playingId === selectedVoiceover.id
                        ? "bg-emerald-500/25 text-emerald-300"
                        : "bg-[#6c5ce7] text-white"
                    }`}
                  >
                    {playingId === selectedVoiceover.id ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-300 line-clamp-3">
                  {selectedVoiceover.text}
                </p>
              </div>

              <label className="block space-y-1 text-[11px] text-zinc-300">
                <div className="flex justify-between">
                  <span>Volume</span>
                  <span className="font-mono text-[#a29bfe]">
                    {Math.round(selectedVoiceover.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={selectedVoiceover.volume}
                  onChange={(e) =>
                    onChangeVoiceovers(
                      project.voiceovers.map((v) =>
                        v.id === selectedVoiceover.id
                          ? { ...v, volume: Number(e.target.value) }
                          : v
                      )
                    )
                  }
                  className="w-full accent-[#6c5ce7]"
                />
              </label>

              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 flex items-center justify-between font-mono text-[11px]">
                <span className="text-zinc-400">Start Time (s)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={maxDur}
                  value={selectedVoiceover.start}
                  onChange={(e) =>
                    onChangeVoiceovers(
                      project.voiceovers.map((v) =>
                        v.id === selectedVoiceover.id
                          ? { ...v, start: Math.max(0, Number(e.target.value) || 0) }
                          : v
                      )
                    )
                  }
                  className="w-16 bg-transparent text-right text-white outline-none"
                />
              </label>
            </>
          )}

          <div className="border-t border-[#25253d] pt-3 space-y-2">
            <label className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-1.5 text-zinc-200">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                Normalize Audio (loudnorm)
              </span>
              <input
                type="checkbox"
                checked={project.normalize_audio}
                onChange={(e) => onToggleNormalizeAudio(e.target.checked)}
                className="accent-[#6c5ce7]"
              />
            </label>

            {/* Audio Denoise */}
            <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-1.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-1.5 text-zinc-200 text-[11px] font-medium">
                  <AudioWaveform className="w-3.5 h-3.5 text-sky-400" />
                  Denoise Audio (Hiss / Hum Filter)
                </span>
                <input
                  data-testid="audio-denoise-checkbox"
                  type="checkbox"
                  checked={Boolean(project.audio_denoise)}
                  onChange={(e) =>
                    onChangeAudioDenoise?.(
                      e.target.checked,
                      project.audio_denoise_strength ?? 0.65
                    )
                  }
                  className="accent-[#6c5ce7]"
                />
              </label>
              {project.audio_denoise && (
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Noise Reduction Strength</span>
                    <span className="font-mono text-sky-300">
                      {Math.round((project.audio_denoise_strength ?? 0.65) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    value={project.audio_denoise_strength ?? 0.65}
                    onChange={(e) =>
                      onChangeAudioDenoise?.(true, Number(e.target.value))
                    }
                    className="w-full accent-sky-400 h-1"
                  />
                </label>
              )}
            </div>

            {/* BeatsClips Auto Sync */}
            <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-1.5">
              <button
                type="button"
                data-testid="audio-beats-sync-btn"
                onClick={handleRunBeatsSync}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#6c5ce7]/25 hover:bg-[#6c5ce7]/40 border border-[#6c5ce7]/50 text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#a29bfe]" />
                BeatsClips: Sync Slides to Beats
              </button>
              {beatsStatus && (
                <div className="text-[10px] text-emerald-300 font-mono">
                  {beatsStatus}
                </div>
              )}
            </div>
          </div>
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Contextual Inspector: Video Clip clicked on Timeline
  if (selectedVideo) {
    const speedCurve = selectedVideo.speed_curve ?? [];
    const playheadPosition = Math.max(
      0,
      Math.min(1, (currentTime - selectedVideo.start) / Math.max(0.5, selectedVideo.duration))
    );
    const updateSpeedCurve = (points: SpeedCurvePoint[]) =>
      onChangeClips(
        project.clips.map((clip) =>
          clip.id === selectedVideo.id ? { ...clip, speed_curve: points } : clip
        )
      );
    const addSpeedPoint = () => {
      const position = Number(playheadPosition.toFixed(3));
      const points =
        speedCurve.length > 0
          ? [...speedCurve]
          : [
              { position: 0, speed: 1 },
              { position: 1, speed: 1 },
            ];
      const match = points.findIndex(
        (point) => Math.abs(point.position - position) < 0.015
      );
      if (match >= 0) {
        points[match] = { ...points[match], position };
      } else {
        points.push({ position, speed: getClipSpeedAt(selectedVideo, currentTime - selectedVideo.start) });
      }
      updateSpeedCurve(points.sort((a, b) => a.position - b.position));
    };

    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div
          data-testid="right-context-video"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-1.5"
        >
          <span className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
            <Film className="w-3.5 h-3.5 text-[#a29bfe] shrink-0" />
            Video Clip: {selectedVideo.label}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete Video Clip"
              className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-white/5"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              className="p-1 rounded text-zinc-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {/* Transform */}
          <div className="space-y-2 pb-3 border-b border-[#25253d]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">Transform</span>
              <button
                type="button"
                onClick={() =>
                  onChangeCanvasTransform({ zoom: 1, pan_x: 0, pan_y: 0 })
                }
                className="p-1 rounded text-zinc-400 hover:text-white"
                title="Reset Transform"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-zinc-400 w-12">Scale</span>
              <input
                type="range"
                min={50}
                max={300}
                value={zoomPct}
                onChange={(e) =>
                  onChangeCanvasTransform({
                    ...project.canvas_transform,
                    zoom: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 accent-[#6c5ce7] h-1"
              />
              <span className="w-11 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1 py-0.5 text-center font-mono text-[10px]">
                {zoomPct}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                <span className="text-zinc-500">Pan X</span>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  value={Math.round(project.canvas_transform.pan_x)}
                  onChange={(e) =>
                    onChangeCanvasTransform({
                      ...project.canvas_transform,
                      pan_x: Math.max(-50, Math.min(50, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-8 bg-transparent text-right text-white outline-none"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                <span className="text-zinc-500">Pan Y</span>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  value={Math.round(project.canvas_transform.pan_y)}
                  onChange={(e) =>
                    onChangeCanvasTransform({
                      ...project.canvas_transform,
                      pan_y: Math.max(-50, Math.min(50, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-8 bg-transparent text-right text-white outline-none"
                />
              </label>
            </div>
          </div>

          <div className="space-y-2 pb-3 border-b border-[#25253d]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">Speed Curve</span>
              <button
                type="button"
                onClick={addSpeedPoint}
                className="rounded bg-[#6c5ce7]/20 px-2 py-1 text-[10px] font-medium text-[#c4bfff] hover:bg-[#6c5ce7]/35"
              >
                + Point at playhead
              </button>
            </div>
            <p className="text-[10px] text-zinc-500">
              Playback speed varies between points across this clip.
            </p>
            {(speedCurve.length ? speedCurve : [{ position: 0, speed: 1 }]).map(
              (point, index) => (
                <div
                  key={`${point.position}-${index}`}
                  className="grid grid-cols-[48px_1fr_34px_18px] items-center gap-1.5 text-[10px]"
                >
                  <label className="text-zinc-400">
                    {Math.round(point.position * 100)}%
                  </label>
                  <input
                    aria-label={`Speed curve point ${index + 1}`}
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={point.speed}
                    disabled={speedCurve.length === 0}
                    onChange={(e) => {
                      const next = [...speedCurve];
                      next[index] = { ...next[index], speed: Number(e.target.value) };
                      updateSpeedCurve(next);
                    }}
                    className="w-full accent-[#6c5ce7]"
                  />
                  <span className="text-right font-mono text-zinc-200">
                    {point.speed.toFixed(2)}x
                  </span>
                  {speedCurve.length > 0 ? (
                    <button
                      type="button"
                      aria-label={`Remove speed point ${index + 1}`}
                      onClick={() =>
                        updateSpeedCurve(speedCurve.filter((_, i) => i !== index))
                      }
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      ×
                    </button>
                  ) : (
                    <span />
                  )}
                  {speedCurve.length > 0 && (
                    <label className="col-span-3 flex items-center gap-2 text-zinc-500">
                      Position
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={point.position}
                        onChange={(e) => {
                          const next = [...speedCurve];
                          next[index] = {
                            ...next[index],
                            position: Number(e.target.value),
                          };
                          updateSpeedCurve(next.sort((a, b) => a.position - b.position));
                        }}
                        className="flex-1 accent-[#6c5ce7]"
                      />
                    </label>
                  )}
                </div>
              )
            )}
            {speedCurve.length > 0 && (
              <button
                type="button"
                onClick={() => updateSpeedCurve([])}
                className="text-[10px] text-zinc-500 hover:text-zinc-200"
              >
                Reset to 1x
              </button>
            )}
          </div>

          {/* Manual Clip Duration & Trim Time In / Out */}
          <div className="space-y-2 pb-3 border-b border-[#25253d]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-[#a29bfe]" />
                Manual Trim &amp; Clip Time
              </span>
              {(project.trim_start > 0.02 || (project.trim_end || maxDur) < maxDur - 0.02) && (
                <button
                  type="button"
                  onClick={() => onTrimChange(0, maxDur)}
                  className="text-[10px] text-[#a29bfe] hover:text-white"
                >
                  Reset
                </button>
              )}
            </div>

            <label className="block space-y-1 text-[10px] text-zinc-400">
              <div className="flex justify-between">
                <span>Clip Length ({selectedVideo.label})</span>
                <span className="font-mono text-white">
                  {selectedVideo.duration.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={30}
                step={0.5}
                value={selectedVideo.duration}
                onChange={(e) =>
                  onResizeClip(selectedVideo.id, parseFloat(e.target.value))
                }
                className="w-full accent-[#6c5ce7] h-1"
              />
            </label>

            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                <span className="text-zinc-500">Time In</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={project.trim_start}
                  onChange={(e) =>
                    onTrimChange(
                      Math.max(0, Math.min((project.trim_end || maxDur) - 0.3, Number(e.target.value) || 0)),
                      project.trim_end || maxDur
                    )
                  }
                  className="w-10 bg-transparent text-right text-white outline-none"
                />
              </label>
              <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                <span className="text-zinc-500">Time Out</span>
                <input
                  type="number"
                  step={0.1}
                  min={0.3}
                  value={project.trim_end || maxDur}
                  onChange={(e) =>
                    onTrimChange(
                      project.trim_start,
                      Math.min(maxDur, Math.max(project.trim_start + 0.3, Number(e.target.value) || maxDur))
                    )
                  }
                  className="w-10 bg-transparent text-right text-white outline-none"
                />
              </label>
            </div>
          </div>

          {/* Frame Crop & Aspect Reframe */}
          <div className="space-y-2 pb-3 border-b border-[#25253d]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Crop className="w-3.5 h-3.5 text-[#a29bfe]" />
                Crop &amp; Reframe
              </span>
              <button
                type="button"
                data-testid="video-crop-reset-btn"
                onClick={() =>
                  onChangeClips(
                    project.clips.map((c) =>
                      c.id === selectedVideo.id
                        ? { ...c, crop: { top: 0, right: 0, bottom: 0, left: 0 } }
                        : c
                    )
                  )
                }
                className="text-[10px] text-[#a29bfe] hover:text-white"
              >
                Reset
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { label: "Full", crop: { top: 0, right: 0, bottom: 0, left: 0 } },
                { label: "16:9", crop: { top: 10, right: 0, bottom: 10, left: 0 } },
                { label: "9:16", crop: { top: 0, right: 24, bottom: 0, left: 24 } },
                { label: "1:1", crop: { top: 0, right: 16, bottom: 0, left: 16 } },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChangeClips(
                      project.clips.map((c) =>
                        c.id === selectedVideo.id ? { ...c, crop: preset.crop } : c
                      )
                    )
                  }
                  className="py-1 rounded bg-[#1b1b2e] hover:bg-[#272742] border border-[#2c2c48] text-[10px] text-zinc-200"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              {(["top", "right", "bottom", "left"] as const).map((edge) => {
                const val = selectedVideo.crop?.[edge] ?? 0;
                return (
                  <label
                    key={edge}
                    className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between"
                  >
                    <span className="text-zinc-500 capitalize">{edge} %</span>
                    <input
                      data-testid={`video-crop-${edge}`}
                      type="number"
                      min={0}
                      max={45}
                      value={val}
                      onChange={(e) => {
                        const nextVal = Math.max(0, Math.min(45, Number(e.target.value) || 0));
                        onChangeClips(
                          project.clips.map((c) =>
                            c.id === selectedVideo.id
                              ? {
                                  ...c,
                                  crop: {
                                    top: c.crop?.top ?? 0,
                                    right: c.crop?.right ?? 0,
                                    bottom: c.crop?.bottom ?? 0,
                                    left: c.crop?.left ?? 0,
                                    [edge]: nextVal,
                                  },
                                }
                              : c
                          )
                        );
                      }}
                      className="w-10 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Video Intro/Outro Transitions */}
          <div className="space-y-2 pb-3 border-b border-[#25253d]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">
                Transitions (18)
              </span>
              <span className="font-mono text-[10px] text-[#a29bfe]">
                {(project.transition.duration || 0.6).toFixed(1)}s
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {VIDEO_TRANSITIONS.slice(0, 10).map((tx) => (
                <button
                  key={tx.xfade}
                  type="button"
                  onClick={() => {
                    onChangeTransition({
                      ...project.transition,
                      intro_transition: tx.xfade,
                    });
                    onPreviewTransition(tx.xfade === "none" ? "" : tx.xfade);
                  }}
                  className={`py-1 px-2 rounded text-[10px] truncate border ${
                    project.transition.intro_transition === tx.xfade
                      ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                      : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                  }`}
                >
                  {tx.label}
                </button>
              ))}
            </div>
          </div>

          {/* Silence Cut */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
              <AudioWaveform className="w-3.5 h-3.5 text-zinc-400" />
              Silence Cut (auto-editor)
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-zinc-400">
              <label>
                Threshold {Math.round(silenceThresh * 100)}%
                <input
                  type="range"
                  min={0.01}
                  max={0.2}
                  step={0.01}
                  value={silenceThresh}
                  onChange={(e) => setSilenceThresh(parseFloat(e.target.value))}
                  className="w-full accent-[#6c5ce7] h-1"
                />
              </label>
              <label>
                Margin {silenceMargin.toFixed(1)}s
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={silenceMargin}
                  onChange={(e) => setSilenceMargin(parseFloat(e.target.value))}
                  className="w-full accent-[#6c5ce7] h-1"
                />
              </label>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!backendOnline || !project.source_filename || !!isBusy}
                onClick={() => void onRemoveSilence(silenceThresh, silenceMargin)}
                className="flex-1 py-1.5 rounded bg-[#1b1b2e] hover:bg-[#262644] border border-[#2c2c48] disabled:opacity-40 text-[10px] text-zinc-200"
              >
                {backendOnline && project.source_filename
                  ? "Cut Silent Segments"
                  : "Backend Required"}
              </button>
              {project.silence_removed && (
                <button
                  type="button"
                  onClick={() => void onRevertSource()}
                  className="px-2 py-1.5 rounded bg-amber-500/20 text-amber-200 text-[10px]"
                >
                  Revert
                </button>
              )}
            </div>
          </div>
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Contextual Inspector: Element / Overlay Settings + Animation (matching Element mockup)
  if (selectedElement || selectedOverlay) {
    const updateOverlay = (patch: Partial<OverlayItem>) => {
      if (!selectedOverlay) return;
      onChangeOverlays(
        project.overlays.map((ov) =>
          ov.id === selectedOverlay.id ? { ...ov, ...patch } : ov
        )
      );
    };
    const recordOverlayKeyframe = () => {
      if (!selectedOverlay) return;
      const time = Number(
        Math.max(0, Math.min(selectedOverlay.end - selectedOverlay.start, currentTime - selectedOverlay.start)).toFixed(3)
      );
      const snapshot: OverlayKeyframe = {
        time,
        x: selectedOverlay.x,
        y: selectedOverlay.y,
        width: selectedOverlay.width,
        opacity: selectedOverlay.opacity,
        rotation: selectedOverlay.rotation ?? 0,
      };
      const frames = [...(selectedOverlay.keyframes ?? [])];
      if (frames.length === 0 && time > 0.01) {
        frames.push({ ...snapshot, time: 0 });
      }
      const existing = frames.findIndex((frame) => Math.abs(frame.time - time) < 0.03);
      if (existing >= 0) frames[existing] = snapshot;
      else frames.push(snapshot);
      updateOverlay({ keyframes: frames.sort((a, b) => a.time - b.time) });
    };

    const updateElement = (patch: Partial<ShapeElementItem>) => {
      if (!selectedElement) return;
      onChangeElements(
        project.elements.map((el) =>
          el.id === selectedElement.id ? { ...el, ...patch } : el
        )
      );
    };

    const activeAnimId = selectedOverlay
      ? selectedOverlay.animation || "none"
      : selectedElement?.animation || "none";

    return (
      <aside
        data-testid="right-inspector"
        className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
      >
        <div
          data-testid="right-element-panel"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-1.5"
        >
          <div className="flex items-center gap-4 text-xs font-medium">
            <button
              type="button"
              data-testid="right-element-tab-settings"
              onClick={() => setElementSubTab("settings")}
              className={`relative py-2.5 transition ${
                elementSubTab === "settings"
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {selectedOverlay?.preset_id?.startsWith("text_")
                ? "Text Settings"
                : "Element Settings"}
              {elementSubTab === "settings" && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
              )}
            </button>
            <button
              type="button"
              data-testid="right-element-tab-animation"
              onClick={() => setElementSubTab("animation")}
              className={`relative py-2.5 transition ${
                elementSubTab === "animation"
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Animation
              {elementSubTab === "animation" && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {selectedCount >= 2 && (
              <button
                type="button"
                onClick={onGroupSelected}
                title="Group Selected (Ctrl+G)"
                className="p-1 rounded text-[#a29bfe] hover:bg-white/5"
              >
                <Group className="w-3.5 h-3.5" />
              </button>
            )}
            {(selectedElement?.group_id || selectedOverlay?.group_id) && (
              <button
                type="button"
                onClick={onUngroupSelected}
                title="Ungroup"
                className="p-1 rounded text-violet-300 hover:bg-white/5"
              >
                <Ungroup className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onDuplicateSelected}
              title="Duplicate"
              className="p-1 rounded text-zinc-400 hover:text-white"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete"
              className="p-1 rounded text-zinc-400 hover:text-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              title="Close"
              className="p-1 rounded text-zinc-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {elementSubTab === "settings" && selectedOverlay && (
            <>
              {selectedOverlay.kind === "image" || selectedOverlay.kind === "video" ? (
                <>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-zinc-300">Media Label</div>
                    <input
                      data-testid="element-text-input"
                      value={selectedOverlay.label}
                      onChange={(e) => updateOverlay({ label: e.target.value })}
                      placeholder="Image overlay label..."
                      className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg px-2.5 py-2 text-xs text-white outline-none transition"
                    />
                  </div>

                  <div className="space-y-2 rounded-lg bg-[#1a1a2e] border border-[#2c2c48] p-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-zinc-300">Overlay Size</span>
                      <span className="font-mono text-sky-300">
                        {Math.round(selectedOverlay.width)}%
                      </span>
                    </div>
                    <input
                      data-testid="overlay-width-slider"
                      type="range"
                      min={6}
                      max={100}
                      step={1}
                      value={selectedOverlay.width}
                      onChange={(e) =>
                        updateOverlay({
                          is_background: false,
                          fit_mode: "contain",
                          width: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#6c5ce7] h-1"
                    />
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        data-testid="inspector-fit-full-btn"
                        onClick={() =>
                          updateOverlay({
                            is_background: false,
                            fit_mode: "contain",
                            x: 50,
                            y: 50,
                            width: 100,
                            rotation: 0,
                          })
                        }
                        className="px-2 py-1.5 rounded bg-[#23233d] hover:bg-[#2f2f52] text-[10px] font-medium text-emerald-300 border border-emerald-500/30"
                      >
                        Fit 100% Width
                      </button>
                      <button
                        type="button"
                        data-testid="inspector-set-bg-btn"
                        onClick={() => {
                          const nextBg = !selectedOverlay.is_background;
                          onChangeOverlays(
                            project.overlays.map((ov) => {
                              if (ov.id === selectedOverlay.id) {
                                return {
                                  ...ov,
                                  is_background: nextBg,
                                  fit_mode: nextBg ? "cover" : "contain",
                                  x: 50,
                                  y: 50,
                                  rotation: 0,
                                  width: nextBg ? 100 : Math.min(80, Math.max(30, ov.width || 45)),
                                };
                              }
                              if (nextBg && (ov.kind === "image" || ov.kind === "video") && ov.is_background) {
                                return { ...ov, is_background: false, fit_mode: "contain" };
                              }
                              return ov;
                            })
                          );
                        }}
                        className={`px-2 py-1.5 rounded text-[10px] font-medium border ${
                          selectedOverlay.is_background
                            ? "bg-amber-500/20 text-amber-200 border-amber-400/50 hover:bg-amber-500/30"
                            : "bg-[#6c5ce7]/25 text-white border-[#6c5ce7]/50 hover:bg-[#6c5ce7]/40"
                        }`}
                      >
                        {selectedOverlay.is_background ? "Detach BG" : "Cover Canvas BG"}
                      </button>
                    </div>
                    {onAddOverlayAsNextSlide && (
                      <button
                        type="button"
                        data-testid="inspector-image-to-slide-btn"
                        onClick={() => onAddOverlayAsNextSlide(selectedOverlay.id)}
                        className="w-full px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-[10px] font-semibold text-sky-200 border border-sky-400/40 transition"
                      >
                        + Add as Next Slide on Timeline
                      </button>
                    )}
                    <p className="text-[10px] text-zinc-500 leading-snug">
                      Aspect ratio is always preserved — images never stretch.
                    </p>
                  </div>

                  {/* Image Editing (Adjustments + Flip + Radius + Crop) */}
                  <div className="space-y-2 border-t border-[#25253d] pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-200">
                        Image Editing &amp; Adjustments
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateOverlay({
                            brightness: 100,
                            contrast: 100,
                            saturation: 100,
                            blur: 0,
                            grayscale: false,
                            flip_h: false,
                            flip_v: false,
                            border_radius: 0,
                            crop: { top: 0, right: 0, bottom: 0, left: 0 },
                          })
                        }
                        className="text-[10px] text-[#a29bfe] hover:text-white"
                      >
                        Reset
                      </button>
                    </div>
                    {(
                      [
                        { key: "brightness", label: "Brightness", min: 40, max: 180, def: 100, unit: "%" },
                        { key: "contrast", label: "Contrast", min: 40, max: 180, def: 100, unit: "%" },
                        { key: "saturation", label: "Saturation", min: 0, max: 200, def: 100, unit: "%" },
                        { key: "blur", label: "Blur", min: 0, max: 12, def: 0, unit: "px" },
                        { key: "border_radius", label: "Corners", min: 0, max: 48, def: 0, unit: "px" },
                      ] as const
                    ).map((ctl) => {
                      const v = Number((selectedOverlay as unknown as Record<string, unknown>)[ctl.key] ?? ctl.def);
                      return (
                        <label key={ctl.key} className="block space-y-0.5">
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>{ctl.label}</span>
                            <span className="font-mono text-zinc-200">
                              {v}
                              {ctl.unit}
                            </span>
                          </div>
                          <input
                            data-testid={`image-edit-${ctl.key}`}
                            type="range"
                            min={ctl.min}
                            max={ctl.max}
                            value={v}
                            onChange={(e) =>
                              updateOverlay({ [ctl.key]: Number(e.target.value) } as Partial<OverlayItem>)
                            }
                            className="w-full accent-[#6c5ce7] h-1"
                          />
                        </label>
                      );
                    })}

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        data-testid="image-flip-h-btn"
                        onClick={() => updateOverlay({ flip_h: !selectedOverlay.flip_h })}
                        className={`py-1 rounded text-[10px] border ${
                          selectedOverlay.flip_h
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                        }`}
                      >
                        Flip H
                      </button>
                      <button
                        type="button"
                        data-testid="image-flip-v-btn"
                        onClick={() => updateOverlay({ flip_v: !selectedOverlay.flip_v })}
                        className={`py-1 rounded text-[10px] border ${
                          selectedOverlay.flip_v
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                        }`}
                      >
                        Flip V
                      </button>
                      <button
                        type="button"
                        data-testid="image-grayscale-btn"
                        onClick={() => updateOverlay({ grayscale: !selectedOverlay.grayscale })}
                        className={`py-1 rounded text-[10px] border ${
                          selectedOverlay.grayscale
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                        }`}
                      >
                        B&amp;W
                      </button>
                    </div>

                    {/* Image Crop edges */}
                    <div className="grid grid-cols-4 gap-1 font-mono text-[9px] pt-1">
                      {(["top", "right", "bottom", "left"] as const).map((edge) => (
                        <label
                          key={edge}
                          className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-1 py-0.5 flex flex-col items-center"
                        >
                          <span className="text-zinc-500 uppercase">{edge[0]}%</span>
                          <input
                            type="number"
                            min={0}
                            max={45}
                            value={selectedOverlay.crop?.[edge] ?? 0}
                            onChange={(e) =>
                              updateOverlay({
                                crop: {
                                  top: selectedOverlay.crop?.top ?? 0,
                                  right: selectedOverlay.crop?.right ?? 0,
                                  bottom: selectedOverlay.crop?.bottom ?? 0,
                                  left: selectedOverlay.crop?.left ?? 0,
                                  [edge]: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                                },
                              })
                            }
                            className="w-full bg-transparent text-center text-white outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* AI Image Studio: Upscale, Cutout, Colorize */}
                  <div className="space-y-2 border-t border-[#25253d] pt-2.5">
                    <div className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-[#a29bfe]" />
                      AI Image Studio
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="image-ai-upscale-btn"
                        disabled={!selectedOverlay.localUrl || Boolean(aiImageBusy)}
                        onClick={async () => {
                          if (!selectedOverlay.localUrl) return;
                          setAiImageBusy("upscale");
                          try {
                            const out = await upscaleImageDataUrl(selectedOverlay.localUrl, 2);
                            updateOverlay({ localUrl: out });
                          } finally {
                            setAiImageBusy(null);
                          }
                        }}
                        className="px-2 py-1.5 rounded bg-[#23233d] hover:bg-[#313157] disabled:opacity-50 text-[10px] font-medium text-emerald-300 border border-emerald-500/30"
                      >
                        {aiImageBusy === "upscale" ? "Upscaling..." : "2× Upscale"}
                      </button>
                      <button
                        type="button"
                        data-testid="image-ai-cutout-btn"
                        disabled={!selectedOverlay.localUrl || Boolean(aiImageBusy)}
                        onClick={async () => {
                          if (!selectedOverlay.localUrl) return;
                          setAiImageBusy("cutout");
                          try {
                            const out = await cutoutImageBackgroundDataUrl(
                              selectedOverlay.localUrl,
                              46
                            );
                            updateOverlay({ localUrl: out });
                          } finally {
                            setAiImageBusy(null);
                          }
                        }}
                        className="px-2 py-1.5 rounded bg-[#23233d] hover:bg-[#313157] disabled:opacity-50 text-[10px] font-medium text-sky-300 border border-sky-500/30"
                      >
                        {aiImageBusy === "cutout" ? "Cutting..." : "AI Cutout BG"}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={colorizePreset}
                        onChange={(e) => setColorizePreset(e.target.value as ColorizePreset)}
                        className="w-24 bg-[#1a1a2e] border border-[#2c2c48] rounded px-1.5 py-1 text-[10px] text-white outline-none"
                      >
                        <option value="natural">Natural</option>
                        <option value="oceanic">Oceanic</option>
                        <option value="cinema">Cinema</option>
                        <option value="vibrant">Vibrant</option>
                      </select>
                      <button
                        type="button"
                        data-testid="image-ai-colorize-btn"
                        disabled={!selectedOverlay.localUrl || Boolean(aiImageBusy)}
                        onClick={async () => {
                          if (!selectedOverlay.localUrl) return;
                          setAiImageBusy("colorize");
                          try {
                            const out = await colorizeBwImageDataUrl(
                              selectedOverlay.localUrl,
                              colorizePreset
                            );
                            updateOverlay({ localUrl: out, grayscale: false });
                          } finally {
                            setAiImageBusy(null);
                          }
                        }}
                        className="flex-1 px-2 py-1.5 rounded bg-[#6c5ce7]/25 hover:bg-[#6c5ce7]/40 disabled:opacity-50 text-[10px] font-semibold text-white border border-[#6c5ce7]/50"
                      >
                        {aiImageBusy === "colorize" ? "Colorizing..." : "Colorize B&W"}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Text */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-zinc-300">Text</div>
                    <input
                      data-testid="element-text-input"
                      value={selectedOverlay.label}
                      onChange={(e) => updateOverlay({ label: e.target.value })}
                      placeholder="Enter element text..."
                      className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg px-2.5 py-2 text-xs text-white outline-none transition"
                    />
                  </div>

              {/* Font Family */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-300 shrink-0">
                  Font Family
                </span>
                <select
                  data-testid="element-font-select"
                  value={selectedOverlay.font_family || "Pacifico"}
                  onChange={(e) => updateOverlay({ font_family: e.target.value })}
                  className="w-[140px] bg-[#1a1a2e] border border-[#2c2c48] rounded-lg px-2 py-1.5 text-[11px] text-white outline-none"
                >
                  {mergedFonts.map((f) => (
                    <option key={f.family} value={f.family}>
                      {f.family}
                    </option>
                  ))}
                </select>
              </div>

              {/* Font Size */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-300 shrink-0">
                  Font Size
                </span>
                <input
                  data-testid="element-font-size-input"
                  type="number"
                  min={10}
                  max={140}
                  value={selectedOverlay.font_size ?? 46}
                  onChange={(e) =>
                    updateOverlay({
                      font_size: Math.max(10, Math.min(140, Number(e.target.value) || 24)),
                    })
                  }
                  className="w-[140px] bg-[#1a1a2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 text-[11px] text-white font-mono outline-none"
                />
              </div>

              {/* Color Swatch */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Color</span>
                <label className="relative cursor-pointer flex items-center gap-2">
                  <span
                    style={{ backgroundColor: selectedOverlay.text_color }}
                    className="w-6 h-6 rounded-full border-2 border-white/25 shadow block"
                  />
                  <input
                    data-testid="element-color-input"
                    type="color"
                    value={selectedOverlay.text_color}
                    onChange={(e) => updateOverlay({ text_color: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* B / I / U + Alignment Row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-[#1a1a2e] border border-[#2c2c48] rounded-lg p-0.5">
                  <button
                    type="button"
                    data-testid="element-bold-btn"
                    onClick={() => updateOverlay({ bold: !selectedOverlay.bold })}
                    className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
                      selectedOverlay.bold
                        ? "bg-[#6c5ce7] text-white"
                        : "text-zinc-300 hover:bg-white/5"
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="element-italic-btn"
                    onClick={() => updateOverlay({ italic: !selectedOverlay.italic })}
                    className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
                      selectedOverlay.italic
                        ? "bg-[#6c5ce7] text-white"
                        : "text-zinc-300 hover:bg-white/5"
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="element-underline-btn"
                    onClick={() => updateOverlay({ underline: !selectedOverlay.underline })}
                    className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
                      selectedOverlay.underline
                        ? "bg-[#6c5ce7] text-white"
                        : "text-zinc-300 hover:bg-white/5"
                    }`}
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-[#1a1a2e] border border-[#2c2c48] rounded-lg p-0.5">
                  {(
                    [
                      { id: "left", icon: AlignLeft },
                      { id: "center", icon: AlignCenter },
                      { id: "right", icon: AlignRight },
                    ] as const
                  ).map(({ id, icon: Icon }) => {
                    const activeAlign = (selectedOverlay.align ?? "center") === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateOverlay({ align: id })}
                        className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
                          activeAlign
                            ? "bg-[#6c5ce7] text-white"
                            : "text-zinc-400 hover:text-zinc-200 hover:bg-white/5"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Background Toggle Switch */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-medium text-zinc-300">Background</span>
                <div className="flex items-center gap-2">
                  {selectedOverlay.bg_enabled && (
                    <label className="cursor-pointer">
                      <span
                        style={{ backgroundColor: selectedOverlay.bg_color }}
                        className="w-5 h-5 rounded-full border border-white/25 block"
                      />
                      <input
                        type="color"
                        value={
                          selectedOverlay.bg_color === "transparent"
                            ? "#181826"
                            : selectedOverlay.bg_color
                        }
                        onChange={(e) => updateOverlay({ bg_color: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    data-testid="element-bg-toggle"
                    onClick={() =>
                      updateOverlay({ bg_enabled: !(selectedOverlay.bg_enabled === true) })
                    }
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      selectedOverlay.bg_enabled ? "bg-[#6c5ce7]" : "bg-[#2b2b45]"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        selectedOverlay.bg_enabled ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Shadow Toggle + Color Swatch */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Shadow</span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-400">Color</span>
                  <button
                    type="button"
                    data-testid="element-shadow-toggle"
                    onClick={() =>
                      updateOverlay({
                        shadow_enabled: selectedOverlay.shadow_enabled === false,
                      })
                    }
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      selectedOverlay.shadow_enabled !== false
                        ? "bg-[#6c5ce7]"
                        : "bg-[#2b2b45]"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        selectedOverlay.shadow_enabled !== false
                          ? "translate-x-4"
                          : "translate-x-0"
                      }`}
                    />
                  </button>
                  <label className="cursor-pointer">
                    <span
                      style={{ backgroundColor: selectedOverlay.shadow_color || "#000000" }}
                      className="w-5 h-5 rounded-full border border-white/25 block"
                    />
                    <input
                      type="color"
                      value={selectedOverlay.shadow_color || "#000000"}
                      onChange={(e) => updateOverlay({ shadow_color: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

                  <div className="space-y-2 rounded-lg border border-[#2c2c48] bg-[#1a1a2e] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold text-zinc-200">
                          Transform Keyframes
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          Position, size, opacity and rotation
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="overlay-add-keyframe"
                        onClick={recordOverlayKeyframe}
                        className="shrink-0 rounded bg-[#6c5ce7] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#7c6ef7]"
                      >
                        + Keyframe
                      </button>
                    </div>
                    {(selectedOverlay.keyframes ?? []).length > 0 ? (
                      <div className="space-y-1">
                        {(selectedOverlay.keyframes ?? []).map((frame, index) => (
                          <div
                            key={`${frame.time}-${index}`}
                            className="flex items-center justify-between rounded bg-black/20 px-2 py-1 text-[10px]"
                          >
                            <button
                              type="button"
                              onClick={() => onSeek(selectedOverlay.start + frame.time)}
                              className="font-mono text-zinc-200 hover:text-white"
                            >
                              {formatTimecode(frame.time)}
                              <span className="ml-1.5 text-zinc-500">
                                X {Math.round(frame.x)} · Y {Math.round(frame.y)} · {Math.round(frame.width)}%
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove keyframe ${index + 1}`}
                              onClick={() =>
                                updateOverlay({
                                  keyframes: (selectedOverlay.keyframes ?? []).filter(
                                    (_, frameIndex) => frameIndex !== index
                                  ),
                                })
                              }
                              className="ml-2 text-zinc-500 hover:text-rose-400"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-500">
                        Move the playhead and set a keyframe to animate this overlay.
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Opacity Slider */}
              <div className="flex items-center gap-2.5 pt-0.5">
                <span className="text-[11px] font-medium text-zinc-300 w-12 shrink-0">
                  Opacity
                </span>
                <input
                  data-testid="element-opacity-slider"
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={selectedOverlay.opacity}
                  onChange={(e) =>
                    updateOverlay({ opacity: Number(e.target.value) })
                  }
                  className="flex-1 accent-[#6c5ce7] h-1"
                />
                <span className="font-mono text-[11px] w-9 text-right text-zinc-200">
                  {Math.round(selectedOverlay.opacity * 100)}%
                </span>
              </div>

              {/* Compact Position / Rotation / Timing */}
              <div className="pt-2.5 border-t border-[#25253d] space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Position & Timing
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">X</span>
                    <input
                      type="number"
                      value={Math.round(selectedOverlay.x)}
                      onChange={(e) =>
                        updateOverlay({
                          x: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-9 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">Y</span>
                    <input
                      type="number"
                      value={Math.round(selectedOverlay.y)}
                      onChange={(e) =>
                        updateOverlay({
                          y: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-9 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">Rot°</span>
                    <input
                      type="number"
                      value={Math.round(selectedOverlay.rotation ?? 0)}
                      onChange={(e) =>
                        updateOverlay({ rotation: Number(e.target.value) || 0 })
                      }
                      className="w-9 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">In (s)</span>
                    <input
                      data-testid="element-start-input"
                      type="number"
                      step={0.1}
                      min={0}
                      max={Math.max(0, selectedOverlay.end - 0.3)}
                      value={selectedOverlay.start}
                      onChange={(e) =>
                        updateOverlay({
                          start: Math.max(
                            0,
                            Math.min(selectedOverlay.end - 0.3, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="w-11 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">Out (s)</span>
                    <input
                      data-testid="element-end-input"
                      type="number"
                      step={0.1}
                      min={selectedOverlay.start + 0.3}
                      max={maxDur}
                      value={selectedOverlay.end}
                      onChange={(e) =>
                        updateOverlay({
                          end: Math.min(
                            maxDur,
                            Math.max(selectedOverlay.start + 0.3, Number(e.target.value) || maxDur)
                          ),
                        })
                      }
                      className="w-11 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {elementSubTab === "settings" && selectedElement && (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-300">Element Label</div>
                <input
                  value={selectedElement.label || `${selectedElement.shape} (${selectedElement.pattern})`}
                  onChange={(e) => updateElement({ label: e.target.value })}
                  className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Fill Color</span>
                <label className="cursor-pointer">
                  <span
                    style={{ backgroundColor: selectedElement.fill_color }}
                    className="w-6 h-6 rounded-full border-2 border-white/25 block"
                  />
                  <input
                    type="color"
                    value={selectedElement.fill_color}
                    onChange={(e) => updateElement({ fill_color: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Stroke Color</span>
                <label className="cursor-pointer">
                  <span
                    style={{ backgroundColor: selectedElement.stroke_color }}
                    className="w-6 h-6 rounded-full border-2 border-white/25 block"
                  />
                  <input
                    type="color"
                    value={selectedElement.stroke_color}
                    onChange={(e) => updateElement({ stroke_color: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Shadow</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateElement({ shadow_enabled: !selectedElement.shadow_enabled })
                    }
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      selectedElement.shadow_enabled ? "bg-[#6c5ce7]" : "bg-[#2b2b45]"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        selectedElement.shadow_enabled ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                  <label className="cursor-pointer">
                    <span
                      style={{ backgroundColor: selectedElement.shadow_color || "#000000" }}
                      className="w-5 h-5 rounded-full border border-white/25 block"
                    />
                    <input
                      type="color"
                      value={selectedElement.shadow_color || "#000000"}
                      onChange={(e) => updateElement({ shadow_color: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px]">
                <span className="text-zinc-300 w-12 shrink-0">Opacity</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={selectedElement.opacity}
                  onChange={(e) => updateElement({ opacity: Number(e.target.value) })}
                  className="flex-1 accent-[#6c5ce7] h-1"
                />
                <span className="font-mono w-9 text-right text-zinc-200">
                  {Math.round(selectedElement.opacity * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] pt-1 border-t border-[#25253d]">
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">X%</span>
                  <input
                    type="number"
                    value={Math.round(selectedElement.x)}
                    onChange={(e) =>
                      updateElement({
                        x: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">Y%</span>
                  <input
                    type="number"
                    value={Math.round(selectedElement.y)}
                    onChange={(e) =>
                      updateElement({
                        y: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">W%</span>
                  <input
                    type="number"
                    value={Math.round(selectedElement.width)}
                    onChange={(e) =>
                      updateElement({
                        width: Math.max(4, Math.min(100, Number(e.target.value) || 20)),
                      })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">Rot°</span>
                  <input
                    type="number"
                    value={Math.round(selectedElement.rotation)}
                    onChange={(e) =>
                      updateElement({ rotation: Number(e.target.value) || 0 })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">In (s)</span>
                  <input
                    data-testid="shape-start-input"
                    type="number"
                    step={0.1}
                    min={0}
                    max={Math.max(0, selectedElement.end - 0.3)}
                    value={selectedElement.start}
                    onChange={(e) =>
                      updateElement({
                        start: Math.max(
                          0,
                          Math.min(selectedElement.end - 0.3, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">Out (s)</span>
                  <input
                    data-testid="shape-end-input"
                    type="number"
                    step={0.1}
                    min={selectedElement.start + 0.3}
                    max={maxDur}
                    value={selectedElement.end}
                    onChange={(e) =>
                      updateElement({
                        end: Math.min(
                          maxDur,
                          Math.max(selectedElement.start + 0.3, Number(e.target.value) || maxDur)
                        ),
                      })
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
              </div>
            </>
          )}

          {elementSubTab === "animation" && (
            <div data-testid="right-element-animation-panel" className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-200">
                  Element Animation
                </span>
                <button
                  type="button"
                  onClick={onReplayAnimation}
                  className="px-2.5 py-1 rounded-md bg-[#6c5ce7] hover:bg-[#5f4de0] text-[10px] font-semibold text-white flex items-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  Replay
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CAPTION_ANIMATIONS.map((anim) => {
                  const act = activeAnimId === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      data-testid={`element-anim-${anim.id}`}
                      onClick={() => {
                        if (selectedOverlay) {
                          updateOverlay({ animation: anim.id });
                        } else if (selectedElement) {
                          updateElement({ animation: anim.id });
                        }
                        onReplayAnimation();
                      }}
                      className={`py-2 px-2 rounded-lg text-[10px] border text-left truncate transition ${
                        act
                          ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white font-semibold"
                          : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300 hover:border-white/20"
                      }`}
                    >
                      {anim.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <ExportPreviewModal
          isOpen={showPreExportPreview}
          project={project}
          localVideoUrl={localVideoUrl}
          burnSubtitles={burnSubtitles}
          format={exportFormat}
          fps={fps}
          quality={quality}
          onClose={() => setShowPreExportPreview(false)}
          onConfirmExport={() =>
            onExportMp4({
              burn_subtitles: burnSubtitles,
              normalize_audio: project.normalize_audio,
              include_srt: includeSrt,
              format: exportFormat,
              fps: parseInt(fps, 10) || 30,
              quality,
            })
          }
        />
      </aside>
    );
  }

  // Default 4-Tab General Inspector matching Screenshot 2
  return (
    <aside
      data-testid="right-inspector"
      className="absolute lg:static top-0 bottom-0 right-0 z-40 w-[min(292px,88vw)] sm:w-[280px] lg:w-[292px] shrink-0 border-l border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl lg:shadow-none"
    >
      <div className="h-10 shrink-0 px-1.5 border-b border-[#25253d] grid grid-cols-[repeat(5,minmax(0,1fr))_26px] text-[10px] font-medium">
        {(
          [
            { id: "video", label: "Video" },
            { id: "audio", label: "Audio" },
            { id: "speed", label: "Speed" },
            { id: "animation", label: "Animate" },
            { id: "transition", label: "Transition" },
          ] as Array<{ id: RightInspectorTab; label: string }>
        ).map((tab) => {
          const isAct = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`right-tab-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex items-center justify-center transition ${
                isAct
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
              {isAct && (
                <span className="absolute bottom-0 inset-x-1.5 h-[2px] rounded-full bg-[#6c5ce7]" />
              )}
            </button>
          );
        })}
        {onClosePanel && (
          <button
            type="button"
            data-testid="right-inspector-close-btn"
            onClick={onClosePanel}
            title="Close Properties"
            className="flex items-center justify-center text-zinc-500 hover:text-white transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
        {activeTab === "video" && (
          <>
            <div className="space-y-2.5 pb-3 border-b border-[#25253d]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-100">Transform</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCanvasTransform({ zoom: 1, pan_x: 0, pan_y: 0 })
                  }
                  title="Reset Transform"
                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-zinc-400 w-14 shrink-0">Scale</span>
                <input
                  type="range"
                  min={50}
                  max={300}
                  value={zoomPct}
                  onChange={(e) =>
                    onChangeCanvasTransform({
                      ...project.canvas_transform,
                      zoom: Number(e.target.value) / 100,
                    })
                  }
                  className="flex-1 accent-[#6c5ce7] cursor-pointer h-1.5"
                />
                <span className="w-12 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 text-center font-mono text-[10px] text-zinc-200">
                  {zoomPct}%
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-zinc-400 w-14 shrink-0">Position</span>
                <div className="flex-1 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                    <span className="text-zinc-500">X</span>
                    <input
                      type="number"
                      min={-50}
                      max={50}
                      value={Math.round(project.canvas_transform.pan_x)}
                      onChange={(e) =>
                        onChangeCanvasTransform({
                          ...project.canvas_transform,
                          pan_x: Math.max(-50, Math.min(50, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-8 bg-transparent text-right text-zinc-100 outline-none"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                    <span className="text-zinc-500">Y</span>
                    <input
                      type="number"
                      min={-50}
                      max={50}
                      value={Math.round(project.canvas_transform.pan_y)}
                      onChange={(e) =>
                        onChangeCanvasTransform({
                          ...project.canvas_transform,
                          pan_y: Math.max(-50, Math.min(50, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-8 bg-transparent text-right text-zinc-100 outline-none"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-zinc-400 w-14 shrink-0">Rotate</span>
                <button
                  type="button"
                  onClick={() => onChangeStyle({ ...style, rotation: 0 })}
                  className="p-1 rounded text-zinc-400 hover:text-white"
                  title="Reset rotation"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <div className="w-16 bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between font-mono text-[10px]">
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={Math.round(style.rotation ?? 0)}
                    onChange={(e) =>
                      onChangeStyle({
                        ...style,
                        rotation: Math.max(-180, Math.min(180, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-9 bg-transparent text-zinc-100 outline-none"
                  />
                  <span className="text-zinc-500">°</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pb-3 border-b border-[#25253d]">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-zinc-400 w-14 shrink-0">Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(style.bg_opacity * 100)}
                  onChange={(e) =>
                    onChangeStyle({
                      ...style,
                      bg_opacity: Number(e.target.value) / 100,
                    })
                  }
                  className="flex-1 accent-[#6c5ce7] cursor-pointer h-1.5"
                />
                <span className="w-12 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 text-center font-mono text-[10px] text-zinc-200">
                  {Math.round(style.bg_opacity * 100)}%
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-zinc-400">Blend Mode</span>
                <select className="w-32 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1 text-[11px] text-zinc-200 outline-none">
                  <option>Normal</option>
                  <option>Screen</option>
                  <option>Overlay</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setOpenAdjust((v) => !v)}
                className="w-full py-1.5 flex items-center justify-between text-zinc-200 hover:text-white"
              >
                <span>Adjust</span>
                {openAdjust ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                )}
              </button>
              {openAdjust && (
                <div className="pb-2 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">Time In</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      value={project.trim_start}
                      onChange={(e) =>
                        onTrimChange(
                          Math.max(0, Math.min((project.trim_end || maxDur) - 0.3, Number(e.target.value) || 0)),
                          project.trim_end || maxDur
                        )
                      }
                      className="w-10 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                    <span className="text-zinc-500">Time Out</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0.3}
                      value={project.trim_end || maxDur}
                      onChange={(e) =>
                        onTrimChange(
                          project.trim_start,
                          Math.max(project.trim_start + 0.3, Number(e.target.value) || maxDur)
                        )
                      }
                      className="w-10 bg-transparent text-right text-white outline-none"
                    />
                  </label>
                </div>
              )}

              {/* Clip Timing & After-Video Canvas Background Color (e.g. 15s timing on a 10s video) */}
              {(() => {
                const targetClip =
                  (selectedItem?.kind === "video" &&
                    project.clips.find((c) => c.id === selectedItem.id)) ||
                  project.clips[0];
                if (!targetClip) return null;
                return (
                  <div className="pt-2 pb-1 border-t border-[#25253d] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-zinc-200 truncate">
                        Clip Timing &amp; Tail BG
                      </span>
                      {targetClip.source_duration != null && (
                        <span className="text-[9px] font-mono text-sky-300">
                          Src {targetClip.source_duration.toFixed(1)}s
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between font-mono">
                        <span className="text-zinc-500">In (s)</span>
                        <input
                          data-testid="clip-source-offset-input"
                          type="number"
                          min={0}
                          max={Math.max(0, (targetClip.source_duration ?? targetClip.duration) - 0.5)}
                          step={0.5}
                          value={Number((targetClip.source_offset || 0).toFixed(1))}
                          onChange={(e) => {
                            const nextOffset = Math.max(0, Number(e.target.value) || 0);
                            const prevOffset = targetClip.source_offset || 0;
                            const diff = nextOffset - prevOffset;
                            const nextDur = Math.max(0.5, targetClip.duration - diff);
                            onResizeClip(targetClip.id, nextDur, nextOffset);
                          }}
                          className="w-10 bg-transparent text-right text-white outline-none"
                          title="Crop starting seconds from video clip"
                        />
                      </label>
                      <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between font-mono">
                        <span className="text-zinc-500">Dur (s)</span>
                        <input
                          data-testid="clip-duration-input"
                          type="number"
                          min={0.5}
                          max={300}
                          step={0.5}
                          value={Number(targetClip.duration.toFixed(1))}
                          onChange={(e) => {
                            const nextDur = Math.max(0.5, Number(e.target.value) || 5);
                            onResizeClip(targetClip.id, nextDur);
                          }}
                          className="w-10 bg-transparent text-right text-white outline-none"
                        />
                      </label>
                      <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                        <span className="text-zinc-400">Tail</span>
                        <input
                          data-testid="clip-tail-bg-input"
                          type="color"
                          value={targetClip.bg_color || "#0b0d12"}
                          onChange={(e) =>
                            onChangeClips(
                              project.clips.map((c) =>
                                c.id === targetClip.id
                                  ? { ...c, bg_color: e.target.value }
                                  : c
                              )
                            )
                          }
                          className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                          title="Canvas background color shown after source video finishes"
                        />
                      </label>
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setOpenColor((v) => !v)}
                className="w-full py-1.5 flex items-center justify-between text-zinc-200 hover:text-white border-t border-[#25253d]"
              >
                <span>Color</span>
                {openColor ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                )}
              </button>
              {openColor && (
                <div className="pb-2 grid grid-cols-2 gap-2 text-[10px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                    <span className="text-zinc-400">Text</span>
                    <input
                      type="color"
                      value={style.text_color}
                      onChange={(e) =>
                        onChangeStyle({ ...style, text_color: e.target.value })
                      }
                      className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex items-center justify-between">
                    <span className="text-zinc-400">BG</span>
                    <input
                      type="color"
                      value={style.bg_color}
                      onChange={(e) =>
                        onChangeStyle({ ...style, bg_color: e.target.value })
                      }
                      className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={() => setOpenBackground((v) => !v)}
                className="w-full py-1.5 flex items-center justify-between text-zinc-200 hover:text-white border-t border-[#25253d]"
              >
                <span>Background</span>
                {openBackground ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                )}
              </button>
              {openBackground && (
                <div className="pb-2 grid grid-cols-2 gap-1.5">
                  {CANVAS_SIZE_PRESETS.slice(0, 4).map((p) => {
                    const active =
                      project.metadata.width === p.width &&
                      project.metadata.height === p.height;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onChangeCanvasSize(p.width, p.height)}
                        className={`py-1 px-1.5 rounded text-[10px] border truncate ${
                          active
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                        }`}
                      >
                        {p.ratio} • {p.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "audio" && (
          <div className="space-y-3">
            <div className="font-semibold text-zinc-100">Audio Mixing</div>
            <label className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-1.5 text-zinc-200">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                Normalize Audio (loudnorm)
              </span>
              <input
                type="checkbox"
                checked={project.normalize_audio}
                onChange={(e) => onToggleNormalizeAudio(e.target.checked)}
                className="accent-[#6c5ce7]"
              />
            </label>

            <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-1.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-1.5 text-zinc-200">
                  <AudioWaveform className="w-3.5 h-3.5 text-sky-400" />
                  Denoise Audio
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(project.audio_denoise)}
                  onChange={(e) =>
                    onChangeAudioDenoise?.(
                      e.target.checked,
                      project.audio_denoise_strength ?? 0.65
                    )
                  }
                  className="accent-[#6c5ce7]"
                />
              </label>
              {project.audio_denoise && (
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={project.audio_denoise_strength ?? 0.65}
                  onChange={(e) =>
                    onChangeAudioDenoise?.(true, Number(e.target.value))
                  }
                  className="w-full accent-sky-400 h-1"
                />
              )}
            </div>

            <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-1.5">
              <button
                type="button"
                onClick={handleRunBeatsSync}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#6c5ce7]/25 hover:bg-[#6c5ce7]/40 border border-[#6c5ce7]/50 text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#a29bfe]" />
                BeatsClips: Sync Slides to Beats
              </button>
              {beatsStatus && (
                <div className="text-[10px] text-emerald-300 font-mono">
                  {beatsStatus}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "speed" && (
          <div className="space-y-3">
            <div className="font-semibold text-zinc-100">Timing &amp; Durations</div>
            <label className="block space-y-1 text-[11px] text-zinc-300">
              <div className="flex justify-between">
                <span>Transition Duration</span>
                <span className="font-mono text-[#a29bfe]">
                  {(project.transition.duration || 0.6).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                value={project.transition.duration || 0.6}
                onChange={(e) =>
                  onChangeTransition({
                    ...project.transition,
                    duration: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[#6c5ce7]"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-zinc-300">
              <div className="flex justify-between">
                <span>Animation Duration</span>
                <span className="font-mono text-[#a29bfe]">
                  {(style.animation_duration || 0.35).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={2.5}
                step={0.05}
                value={style.animation_duration || 0.35}
                onChange={(e) =>
                  onChangeStyle({
                    ...style,
                    animation_duration: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[#6c5ce7]"
              />
            </label>
          </div>
        )}

        {activeTab === "animation" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#a29bfe]" />
                Caption Animations (20)
              </span>
              <button
                type="button"
                onClick={onReplayAnimation}
                className="text-[10px] text-[#a29bfe] hover:text-white"
              >
                Replay
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CAPTION_ANIMATIONS.map((anim) => (
                <button
                  key={anim.id}
                  type="button"
                  onClick={() => {
                    onChangeStyle({ ...style, animation: anim.id });
                    onReplayAnimation();
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[10px] text-left truncate border transition ${
                    style.animation === anim.id
                      ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                      : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300 hover:border-white/20"
                  }`}
                >
                  {anim.label}
                </button>
              ))}
            </div>
            <div className="border-t border-[#25253d] pt-2.5 space-y-1.5">
              <span className="font-semibold text-zinc-100 text-[11px]">
                Intro Transition ({project.transition.intro_transition})
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {VIDEO_TRANSITIONS.slice(0, 8).map((tx) => (
                  <button
                    key={tx.xfade}
                    type="button"
                    onClick={() => {
                      onChangeTransition({
                        ...project.transition,
                        intro_transition: tx.xfade,
                      });
                      onPreviewTransition(tx.xfade === "none" ? "" : tx.xfade);
                    }}
                    className={`py-1 px-2 rounded text-[10px] truncate border ${
                      project.transition.intro_transition === tx.xfade
                        ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                        : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                    }`}
                  >
                    {tx.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "transition" && (
          <div className="space-y-3.5" data-testid="right-transition-panel">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">
                Manual Transition Settings
              </span>
              {onOpenLeftTransitions && (
                <button
                  type="button"
                  onClick={onOpenLeftTransitions}
                  className="text-[10px] text-[#a29bfe] hover:text-white underline"
                >
                  Pick Effect
                </button>
              )}
            </div>

            {selectedCutIndex !== null && project.clips[selectedCutIndex] ? (
              <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Cut Target</span>
                  <span className="text-white font-semibold truncate max-w-[160px]">
                    {project.clips[selectedCutIndex - 1]?.label || "Prev"} →{" "}
                    {project.clips[selectedCutIndex].label}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Active Effect</span>
                  <span className="px-2 py-0.5 rounded bg-[#6c5ce7]/25 border border-[#6c5ce7]/50 font-mono text-[10px] text-[#c4b5fd]">
                    {project.clips[selectedCutIndex].transition || "none"}
                  </span>
                </div>
                <label className="block space-y-1 text-[11px] text-zinc-300 pt-1">
                  <div className="flex justify-between">
                    <span>Duration</span>
                    <span className="font-mono text-[#a29bfe]">
                      {(
                        project.clips[selectedCutIndex].transition_duration ??
                        project.transition.duration ??
                        0.6
                      ).toFixed(1)}
                      s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    value={
                      project.clips[selectedCutIndex].transition_duration ??
                      project.transition.duration ??
                      0.6
                    }
                    onChange={(e) => {
                      const d = parseFloat(e.target.value);
                      onChangeClips(
                        project.clips.map((c, i) =>
                          i === selectedCutIndex ? { ...c, transition_duration: d } : c
                        )
                      );
                    }}
                    className="w-full accent-[#6c5ce7]"
                  />
                </label>

                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const fx = project.clips[selectedCutIndex]?.transition;
                      if (fx && fx !== "none") onPreviewTransition(fx);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-[#6c5ce7] hover:bg-[#7c6cf0] text-[11px] font-semibold text-white"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeClips(
                        project.clips.map((c, i) =>
                          i === selectedCutIndex ? { ...c, transition: "none" } : c
                        )
                      );
                      onPreviewTransition("");
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#25253d] hover:bg-[#323254] text-[11px] text-zinc-200"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#1b1b2e] border border-[#2c2c48] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Intro Effect</span>
                  <span className="font-mono text-[#a29bfe]">
                    {project.transition.intro_transition}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Outro Effect</span>
                  <span className="font-mono text-[#a29bfe]">
                    {project.transition.outro_transition}
                  </span>
                </div>
                <label className="block space-y-1 text-[11px] text-zinc-300 pt-1">
                  <div className="flex justify-between">
                    <span>Duration</span>
                    <span className="font-mono text-[#a29bfe]">
                      {(project.transition.duration || 0.6).toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    value={project.transition.duration || 0.6}
                    onChange={(e) =>
                      onChangeTransition({
                        ...project.transition,
                        duration: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#6c5ce7]"
                  />
                </label>
              </div>
            )}

            {/* Manual Time In / Time Out Controls */}
            <div className="border-t border-[#25253d] pt-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200">
                <span>Timeline Time In / Out</span>
                {(project.trim_start > 0.02 || (project.trim_end || maxDur) < maxDur - 0.02) && (
                  <button
                    type="button"
                    onClick={() => onTrimChange(0, maxDur)}
                    className="text-[10px] text-[#a29bfe] hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">In (s)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={project.trim_start}
                    onChange={(e) =>
                      onTrimChange(
                        Math.max(0, Math.min((project.trim_end || maxDur) - 0.3, Number(e.target.value) || 0)),
                        project.trim_end || maxDur
                      )
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
                <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded px-2 py-1 flex justify-between">
                  <span className="text-zinc-500">Out (s)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.3}
                    value={project.trim_end || maxDur}
                    onChange={(e) =>
                      onTrimChange(
                        project.trim_start,
                        Math.min(maxDur, Math.max(project.trim_start + 0.3, Number(e.target.value) || maxDur))
                      )
                    }
                    className="w-10 bg-transparent text-right text-white outline-none"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
