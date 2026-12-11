import React, { useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eraser,
  ExternalLink,
  FileUp,
  Italic,
  Languages,
  Layers,
  Loader2,
  Mic,
  Minus,
  Move,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Shapes,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  Wand2,
  ZoomIn,
} from "lucide-react";
import {
  CANVAS_SIZE_PRESETS,
  CAPTION_ANIMATIONS,
  FONT_CATALOG,
  FONT_WEIGHT_VARIANTS,
  OVERLAY_BADGE_PRESETS,
  TEMPLATE_CATALOG,
  VIDEO_TRANSITIONS,
  VOICE_CATALOG,
  type FontWeightId,
  type StudioTemplate,
} from "../data/catalog";
import type {
  BengaliFontInfo,
  BrandWatermarkConfig,
  CanvasTransform,
  CaptionLanguage,
  CaptionSegment,
  DrawStrokeItem,
  ElementPatternType,
  ElementShapeType,
  MusicTrackItem,
  OverlayItem,
  Project,
  ProjectSummary,
  ShapeElementItem,
  SubtitlePosition,
  SubtitleStyle,
  TransitionConfig,
  WatermarkRemovalRegion,
  WhisperModelSize,
} from "../types/studio";
import {
  LOCAL_MUSIC_PRESETS,
  synthesizeLocalMusicBlobUrl,
  type LocalMusicPreset,
} from "../utils/musicSynth";
import { buildSrtContent, formatTimecode } from "../utils/time";
import { previewVoiceWithVariety, stopVoicePreview } from "../utils/voicePreview";
import type { StudioTab } from "./LeftRail";

interface InspectorPanelProps {
  activeTab: StudioTab;
  isOpen: boolean;
  project: Project;
  projects: ProjectSummary[];
  currentTime: number;
  selectedCaptionId: string | null;
  availableFonts: BengaliFontInfo[];
  backendOnline: boolean;
  isBusy: string | null;
  drawTool: DrawStrokeItem["tool"];
  drawColor: string;
  drawSize: number;
  drawOpacity: number;
  onDrawConfigChange: (cfg: {
    tool: DrawStrokeItem["tool"];
    color: string;
    size: number;
    opacity: number;
  }) => void;
  onToggleOpen: () => void;
  onSeek: (time: number) => void;
  onSelectCaption: (id: string | null) => void;
  onChangeCaptions: (captions: CaptionSegment[]) => void;
  onChangeStyle: (style: SubtitleStyle) => void;
  onChangeTransition: (transition: TransitionConfig) => void;
  onChangeCanvasTransform: (transform: CanvasTransform) => void;
  onChangeCanvasSize: (width: number, height: number) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onChangeDrawStrokes: (strokes: DrawStrokeItem[]) => void;
  onChangeMusicTracks: (tracks: MusicTrackItem[]) => void;
  onChangeWatermarkRemovals: (regions: WatermarkRemovalRegion[]) => void;
  onChangeBrandWatermark: (wm: BrandWatermarkConfig) => void;
  onApplyTemplate: (template: StudioTemplate, replaceCaptions: boolean) => void;
  onTrimChange: (trimStart: number, trimEnd: number) => void;
  onToggleNormalizeAudio: (normalize: boolean) => void;
  onGenerateCaptions: (
    language: CaptionLanguage,
    modelSize: WhisperModelSize
  ) => Promise<void>;
  onImportSrt: (srtContent: string) => Promise<void>;
  onGenerateVoiceover: (payload: {
    voice_id: string;
    text: string;
    start: number;
    speed: number;
    pitch_st: number;
    volume: number;
  }) => Promise<void>;
  onDeleteVoiceover: (voId: string) => Promise<void>;
  onUploadAsset: (file: File) => Promise<{ filename: string; url: string; duration: number } | null>;
  onReplayAnimation: () => void;
  onPreviewTransition: (xfade: string) => void;
  onSelectProject: (projectId: string) => void;
  onUploadFile: (file: File) => void;
  onCreateDemo: () => void;
}

const STYLE_PRESETS: Array<{ label: string; patch: Partial<SubtitleStyle> }> = [
  {
    label: "Studio Pill",
    patch: {
      font_family: "Nirmala UI",
      font_weight: "medium",
      font_size: 28,
      text_color: "#FFFFFF",
      bg_color: "#09090B",
      bg_opacity: 0.72,
      outline_width: 1.5,
      position: "bottom",
      animation: "fade_in_out",
      animation_duration: 0.35,
    },
  },
  {
    label: "Electric Blue",
    patch: {
      font_weight: "bold",
      font_size: 30,
      text_color: "#FFFFFF",
      bg_color: "#0075FF",
      bg_opacity: 0.88,
      outline_width: 0,
      position: "bottom",
      animation: "pop_scale",
      animation_duration: 0.35,
    },
  },
  {
    label: "Clean Outline",
    patch: {
      font_weight: "extrabold",
      font_size: 32,
      text_color: "#FFFFFF",
      bg_opacity: 0,
      outline_color: "#000000",
      outline_width: 3.0,
      position: "bottom",
      animation: "slide_up",
      animation_duration: 0.35,
    },
  },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  isOpen,
  project,
  projects,
  currentTime,
  selectedCaptionId,
  availableFonts,
  backendOnline,
  isBusy,
  drawTool,
  drawColor,
  drawSize,
  drawOpacity,
  onDrawConfigChange,
  onToggleOpen,
  onSeek,
  onSelectCaption,
  onChangeCaptions,
  onChangeStyle,
  onChangeTransition,
  onChangeCanvasTransform,
  onChangeCanvasSize,
  onChangeElements,
  onChangeOverlays,
  onChangeDrawStrokes,
  onChangeMusicTracks,
  onChangeWatermarkRemovals,
  onChangeBrandWatermark,
  onApplyTemplate,
  onTrimChange,
  onToggleNormalizeAudio,
  onGenerateCaptions,
  onImportSrt,
  onGenerateVoiceover,
  onDeleteVoiceover,
  onUploadAsset,
  onReplayAnimation,
  onPreviewTransition,
  onSelectProject,
  onUploadFile,
  onCreateDemo,
}) => {
  const [language, setLanguage] = useState<CaptionLanguage>(
    project.language || "auto"
  );
  const [modelSize, setModelSize] = useState<WhisperModelSize>("small");

  // Voiceover State
  const [voiceFilter, setVoiceFilter] = useState<"all" | "bn" | "en" | "fx">("all");
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(VOICE_CATALOG[0].id);
  const [voText, setVoText] = useState<string>(
    "স্বাগতম Devil Video স্টুডিওতে! Welcome to local AI video editing."
  );
  const [voSpeed, setVoSpeed] = useState<number>(1.0);
  const [voPitch, setVoPitch] = useState<number>(0.0);
  const [voStart, setVoStart] = useState<number>(0.0);
  const [voVolume, setVoVolume] = useState<number>(1.0);
  const [voPreviewMode, setVoPreviewMode] = useState<"hybrid" | "synth" | "speech">("hybrid");
  const [lastPreviewStatus, setLastPreviewStatus] = useState<string>("");
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const activeAudioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Elements State
  const [shapeType, setShapeType] = useState<ElementShapeType>("rect");
  const [patternType, setPatternType] = useState<ElementPatternType>("grid_2x2");
  const [shapeFill, setShapeFill] = useState("#0075FF");
  const [shapeStroke, setShapeStroke] = useState("#FFFFFF");
  const [shapeOpacity, setShapeOpacity] = useState(0.85);
  const [shapeDuration, setShapeDuration] = useState(4.0);

  // Templates State
  const [replaceCaptionsOnTemplate, setReplaceCaptionsOnTemplate] = useState(true);

  // Overlays State
  const [overlayLabel, setOverlayLabel] = useState("SUBSCRIBE");
  const [overlayBg, setOverlayBg] = useState("#0075FF");
  const [overlayTextColor, setOverlayTextColor] = useState("#FFFFFF");

  // Music State
  const [pixabayQuery, setPixabayQuery] = useState("cinematic background");

  // Transitions Target
  const [txTarget, setTxTarget] = useState<"intro" | "outro">("intro");

  const srtInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const overlayImgInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);

  const mergedFonts = useMemo(() => {
    const systemMap = new Map(availableFonts.map((f) => [f.family, f]));
    return FONT_CATALOG.map((item) => ({
      ...item,
      installed: systemMap.get(item.family)?.bengali_ready === "true",
    }));
  }, [availableFonts]);

  const filteredVoices = useMemo(() => {
    if (voiceFilter === "all") return VOICE_CATALOG;
    if (voiceFilter === "bn")
      return VOICE_CATALOG.filter((v) => v.lang.startsWith("bn"));
    if (voiceFilter === "fx")
      return VOICE_CATALOG.filter((v) => v.id.startsWith("fx_"));
    return VOICE_CATALOG.filter(
      (v) => v.lang.startsWith("en") && !v.id.startsWith("fx_")
    );
  }, [voiceFilter]);

  const activeVoice = useMemo(
    () => VOICE_CATALOG.find((v) => v.id === selectedVoiceId) ?? VOICE_CATALOG[0],
    [selectedVoiceId]
  );

  if (!isOpen) {
    return (
      <div className="w-8 shrink-0 border-r border-white/[0.07] bg-[#16181e] flex flex-col items-center py-3">
        <button
          type="button"
          onClick={onToggleOpen}
          title="Expand inspector"
          className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const style = project.subtitle_style;
  const activeCaption =
    project.captions.find((c) => c.id === selectedCaptionId) ||
    project.captions.find((c) => currentTime >= c.start && currentTime <= c.end) ||
    project.captions[0] ||
    null;

  const activeAnimMeta =
    CAPTION_ANIMATIONS.find((a) => a.id === style.animation) ??
    CAPTION_ANIMATIONS[0];

  const handleAddCaption = () => {
    const start = Number(currentTime.toFixed(2));
    const maxDur = project.metadata.duration || 12;
    const end = Number(Math.min(maxDur, start + 2.5).toFixed(2));
    const newCap: CaptionSegment = {
      id: `cap-${Date.now()}`,
      start,
      end: end > start ? end : start + 1,
      text: "নতুন ক্যাপশন / New caption",
      language: language === "auto" ? "bn" : language,
    };
    const updated = [...project.captions, newCap].sort((a, b) => a.start - b.start);
    onChangeCaptions(updated);
    onSelectCaption(newCap.id);
  };

  const handleUpdateCaption = (id: string, patch: Partial<CaptionSegment>) => {
    onChangeCaptions(
      project.captions.map((cap) => (cap.id === id ? { ...cap, ...patch } : cap))
    );
  };

  const handleDeleteCaption = (id: string) => {
    onChangeCaptions(project.captions.filter((c) => c.id !== id));
    if (selectedCaptionId === id) onSelectCaption(null);
  };

  const handleDownloadSrt = () => {
    if (backendOnline && !project.is_demo && project.id !== "local_demo") {
      window.open(
        `/api/projects/${encodeURIComponent(project.id)}/subtitles.srt`,
        "_blank"
      );
      return;
    }
    const srt = buildSrtContent(project.captions, project.trim_start, project.trim_end);
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, "_")}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stopAllInspectorAudio = () => {
    stopVoicePreview();
    if (activeAudioPlayerRef.current) {
      activeAudioPlayerRef.current.pause();
      activeAudioPlayerRef.current = null;
    }
    setLoadingAudioId(null);
    setPlayingAudioId(null);
  };

  const handlePreviewVoice = (voice = activeVoice, text = voText, targetId?: string) => {
    const audioId = targetId ?? `voice_${voice.id}`;
    if (playingAudioId === audioId) {
      stopAllInspectorAudio();
      setLastPreviewStatus("");
      return;
    }
    stopAllInspectorAudio();
    setLoadingAudioId(audioId);

    window.setTimeout(() => {
      const res = previewVoiceWithVariety(
        voice,
        text || voice.name,
        voSpeed,
        voPitch,
        voPreviewMode,
        {
          onStart: () => {
            setLoadingAudioId(null);
            setPlayingAudioId(audioId);
          },
          onEnd: () => {
            setLoadingAudioId((cur) => (cur === audioId ? null : cur));
            setPlayingAudioId((cur) => (cur === audioId ? null : cur));
          },
        }
      );
      setLastPreviewStatus(`Playing: ${res.usedVoiceName}`);
    }, 90);
  };

  const handlePlayAudioUrl = (audioId: string, url: string, fallbackVoice?: { voice: typeof activeVoice; text: string }) => {
    if (playingAudioId === audioId) {
      stopAllInspectorAudio();
      return;
    }
    stopAllInspectorAudio();
    setLoadingAudioId(audioId);
    const audio = new Audio(url);
    activeAudioPlayerRef.current = audio;
    audio.volume = 0.6;
    audio.oncanplay = () => {
      setLoadingAudioId((cur) => (cur === audioId ? null : cur));
      setPlayingAudioId(audioId);
    };
    audio.onended = () => {
      setPlayingAudioId((cur) => (cur === audioId ? null : cur));
    };
    audio.onerror = () => {
      setLoadingAudioId(null);
      setPlayingAudioId(null);
      if (fallbackVoice) {
        handlePreviewVoice(fallbackVoice.voice, fallbackVoice.text, audioId);
      }
    };
    audio.play().then(
      () => {
        setLoadingAudioId((cur) => (cur === audioId ? null : cur));
        setPlayingAudioId(audioId);
      },
      () => {
        setLoadingAudioId(null);
        setPlayingAudioId(null);
        if (fallbackVoice) {
          handlePreviewVoice(fallbackVoice.voice, fallbackVoice.text, audioId);
        }
      }
    );
  };

  const handlePreviewMusicPreset = (preset: LocalMusicPreset) => {
    const audioId = `mus_preset_${preset.id}`;
    if (playingAudioId === audioId) {
      stopAllInspectorAudio();
      return;
    }
    stopAllInspectorAudio();
    setLoadingAudioId(audioId);
    window.setTimeout(() => {
      const url = synthesizeLocalMusicBlobUrl(preset);
      handlePlayAudioUrl(audioId, url);
    }, 80);
  };

  const titleMap: Record<StudioTab, string> = {
    uploads: "Uploads & Projects",
    templates: `Templates (${TEMPLATE_CATALOG.length})`,
    canvas: "Canvas Zoom, Pan & Trim",
    style: "Text, Fonts & Animations",
    elements: "Shapes & Pattern Maker",
    draw: "Canvas Draw & Annotate",
    overlays: "Overlays & Badges",
    watermark: "Watermark Remover & Brand",
    transitions: "Video Transitions (18)",
    voiceover: "Voiceover Studio (30)",
    music: "Music & Pixabay Finder",
    subtitles: `Subtitles (${project.captions.length})`,
  };

  const currentTx =
    txTarget === "intro"
      ? project.transition.intro_transition
      : project.transition.outro_transition;

  const maxDur = Math.max(1, project.metadata.duration || 12);

  return (
    <aside className="w-[304px] lg:w-[324px] shrink-0 border-r border-white/[0.07] bg-[#16181e] flex flex-col min-h-0 select-none">
      {/* Header */}
      <div className="h-11 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between">
        <span className="text-[13px] font-semibold text-zinc-100 truncate">
          {titleMap[activeTab]}
        </span>
        <button
          type="button"
          onClick={onToggleOpen}
          title="Collapse panel"
          className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* ==================== TEMPLATES (#4) ==================== */}
        {activeTab === "templates" && (
          <div className="p-4 space-y-3">
            <label className="flex items-center justify-between bg-[#1c1f26] border border-white/[0.06] rounded-lg px-3 py-2 text-[11px] text-zinc-200 cursor-pointer">
              <span>Also load template dummy captions</span>
              <input
                type="checkbox"
                checked={replaceCaptionsOnTemplate}
                onChange={(e) => setReplaceCaptionsOnTemplate(e.target.checked)}
                className="accent-[#0075ff]"
              />
            </label>

            <div className="space-y-2.5">
              {TEMPLATE_CATALOG.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-white/[0.07] bg-[#1c1f26] p-3 space-y-2 hover:border-[#0075ff]/60 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      {tpl.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#0075ff]/20 text-sky-300 text-[10px] font-mono">
                      {tpl.tag}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {tpl.description}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className="px-2 py-0.5 rounded text-[11px]"
                      style={{
                        fontFamily: `"${tpl.font_family}", "Nirmala UI", sans-serif`,
                        color: tpl.text_color,
                        backgroundColor: tpl.bg_opacity > 0 ? tpl.bg_color : "#111317",
                      }}
                    >
                      Aa বাংলা Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(tpl, replaceCaptionsOnTemplate)}
                      className="px-2.5 py-1 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-[11px] font-semibold text-white transition"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== ELEMENTS & SHAPE PATTERNS (#3) ==================== */}
        {activeTab === "elements" && (
          <div className="p-4 space-y-3.5">
            <div className="text-[11px] text-zinc-400">
              Create single shapes or multi-tile geometric patterns, then drag anywhere on the canvas.
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-300">Shape</div>
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {(
                  ["rect", "circle", "pill", "star", "triangle", "arrow", "line"] as ElementShapeType[]
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShapeType(s)}
                    className={`py-1.5 rounded-lg border capitalize transition ${
                      shapeType === s
                        ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                        : "bg-[#1c1f26] border-white/[0.06] text-zinc-300"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-300">Pattern Mode</div>
              <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                {(
                  [
                    { id: "single", label: "Single" },
                    { id: "grid_2x2", label: "2×2 Grid" },
                    { id: "grid_3x3", label: "3×3 Grid" },
                    { id: "dots", label: "Dot Matrix" },
                    { id: "stripes", label: "Stripes" },
                    { id: "frame", label: "Border Frame" },
                  ] as Array<{ id: ElementPatternType; label: string }>
                ).map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => setPatternType(pat.id)}
                    className={`py-1.5 px-2 rounded-lg border transition ${
                      patternType === pat.id
                        ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                        : "bg-[#1c1f26] border-white/[0.06] text-zinc-300"
                    }`}
                  >
                    {pat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-zinc-400">Fill</span>
                <input
                  type="color"
                  value={shapeFill}
                  onChange={(e) => setShapeFill(e.target.value)}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-zinc-400">Stroke</span>
                <input
                  type="color"
                  value={shapeStroke}
                  onChange={(e) => setShapeStroke(e.target.value)}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Opacity</span>
                  <span>{Math.round(shapeOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={shapeOpacity}
                  onChange={(e) => setShapeOpacity(parseFloat(e.target.value))}
                  className="w-full accent-[#0075ff]"
                />
              </label>
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Duration</span>
                  <span>{shapeDuration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={maxDur}
                  step={0.5}
                  value={shapeDuration}
                  onChange={(e) => setShapeDuration(parseFloat(e.target.value))}
                  className="w-full accent-[#0075ff]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                const start = Number(currentTime.toFixed(2));
                const end = Number(Math.min(maxDur, start + shapeDuration).toFixed(2));
                const newEl: ShapeElementItem = {
                  id: `el-${Date.now()}`,
                  shape: shapeType,
                  pattern: patternType,
                  fill_color: shapeFill,
                  stroke_color: shapeStroke,
                  opacity: shapeOpacity,
                  x: 50,
                  y: 45,
                  width: patternType === "frame" ? 88 : 28,
                  height: patternType === "frame" ? 84 : 24,
                  rotation: 0,
                  start,
                  end: end > start ? end : start + 1,
                };
                onChangeElements([...project.elements, newEl]);
              }}
              className="w-full py-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
            >
              <Shapes className="w-3.5 h-3.5" />
              Add Shape Pattern to Canvas
            </button>

            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Canvas Elements ({project.elements.length})
              </div>
              {project.elements.map((el) => (
                <div
                  key={el.id}
                  onClick={() => onSeek(el.start)}
                  className="rounded-lg bg-[#1c1f26] border border-white/[0.06] p-2 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 capitalize truncate">
                      {el.shape} ({el.pattern})
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {formatTimecode(el.start)} → {formatTimecode(el.end)} • X:{Math.round(el.x)}% Y:{Math.round(el.y)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeElements(project.elements.filter((item) => item.id !== el.id));
                    }}
                    className="p-1 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== CANVAS DRAW FEATURE (#5) ==================== */}
        {activeTab === "draw" && (
          <div className="p-4 space-y-3.5">
            <div className="rounded-xl bg-[#0075ff]/10 border border-[#0075ff]/30 p-2.5 text-[11px] text-sky-200 flex items-start gap-2">
              <Pencil className="w-4 h-4 shrink-0 mt-0.5 text-[#3b93ff]" />
              <span>
                Draw mode is active on the video preview! Click & drag directly on the canvas to draw freehand, highlight, boxes, or arrows.
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[11px]">
              {(["pen", "highlighter", "rect", "arrow"] as DrawStrokeItem["tool"][]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    onDrawConfigChange({
                      tool: t,
                      color: drawColor,
                      size: drawSize,
                      opacity: t === "highlighter" ? 0.45 : 0.95,
                    })
                  }
                  className={`py-1.5 rounded-lg border capitalize transition ${
                    drawTool === t
                      ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                      : "bg-[#1c1f26] border-white/[0.06] text-zinc-300"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-zinc-400">Color</span>
                <input
                  type="color"
                  value={drawColor}
                  onChange={(e) =>
                    onDrawConfigChange({
                      tool: drawTool,
                      color: e.target.value,
                      size: drawSize,
                      opacity: drawOpacity,
                    })
                  }
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>

              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Brush</span>
                  <span>{drawSize}px</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={28}
                  value={drawSize}
                  onChange={(e) =>
                    onDrawConfigChange({
                      tool: drawTool,
                      color: drawColor,
                      size: Number(e.target.value),
                      opacity: drawOpacity,
                    })
                  }
                  className="w-full accent-[#0075ff]"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeDrawStrokes(project.draw_strokes.slice(0, -1))
                }
                disabled={project.draw_strokes.length === 0}
                className="flex-1 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#232732] border border-white/[0.07] text-xs text-zinc-200 flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo Stroke
              </button>
              <button
                type="button"
                onClick={() => onChangeDrawStrokes([])}
                disabled={project.draw_strokes.length === 0}
                className="flex-1 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-rose-950/60 border border-white/[0.07] text-xs text-rose-300 flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Drawings ({project.draw_strokes.length})
              </div>
              {project.draw_strokes.map((st, idx) => (
                <div
                  key={st.id}
                  onClick={() => onSeek(st.start)}
                  className="rounded-lg bg-[#1c1f26] border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: st.color }}
                    />
                    <span className="capitalize">
                      #{idx + 1} {st.tool}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {formatTimecode(st.start)}–{formatTimecode(st.end)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeDrawStrokes(
                        project.draw_strokes.filter((item) => item.id !== st.id)
                      );
                    }}
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== OVERLAYS (#9) ==================== */}
        {activeTab === "overlays" && (
          <div className="p-4 space-y-3.5">
            <div className="text-[11px] text-zinc-400">
              Add image logos, corner badges, or cinema vignettes. Drag any overlay anywhere on the canvas and adjust its timeline block.
            </div>

            <input
              ref={overlayImgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const localUrl = URL.createObjectURL(file);
                const uploaded = await onUploadAsset(file);
                const ov: OverlayItem = {
                  id: `ov-${Date.now()}`,
                  kind: "image",
                  label: file.name,
                  filename: uploaded?.filename ?? "",
                  localUrl,
                  x: 80,
                  y: 14,
                  width: 20,
                  opacity: 0.95,
                  bg_color: "transparent",
                  text_color: "#FFFFFF",
                  start: Number(currentTime.toFixed(2)),
                  end: maxDur,
                };
                onChangeOverlays([...project.overlays, ov]);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => overlayImgInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl border border-dashed border-white/15 hover:border-[#0075ff] bg-[#1c1f26] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 transition"
            >
              <Upload className="w-4 h-4 text-[#3b93ff]" />
              Upload Image / PNG Logo Overlay
            </button>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-300">
                Custom Badge Overlay
              </div>
              <div className="flex gap-1.5">
                <input
                  value={overlayLabel}
                  onChange={(e) => setOverlayLabel(e.target.value)}
                  className="flex-1 bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  placeholder="Badge text..."
                />
                <input
                  type="color"
                  value={overlayBg}
                  onChange={(e) => setOverlayBg(e.target.value)}
                  className="w-8 h-8 rounded bg-[#1c1f26] border border-white/10 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    const ov: OverlayItem = {
                      id: `ov-${Date.now()}`,
                      kind: "badge",
                      label: overlayLabel || "LIVE",
                      filename: "",
                      x: 82,
                      y: 12,
                      width: 18,
                      opacity: 0.95,
                      bg_color: overlayBg,
                      text_color: overlayTextColor,
                      start: Number(currentTime.toFixed(2)),
                      end: maxDur,
                    };
                    onChangeOverlays([...project.overlays, ov]);
                  }}
                  className="px-3 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {OVERLAY_BADGE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setOverlayLabel(preset.label);
                      setOverlayBg(preset.bg_color);
                      setOverlayTextColor(preset.text_color);
                      onChangeOverlays([
                        ...project.overlays,
                        {
                          id: `ov-${Date.now()}`,
                          kind: "badge",
                          label: preset.label,
                          filename: "",
                          x: 82,
                          y: 12,
                          width: 18,
                          opacity: 0.95,
                          bg_color: preset.bg_color,
                          text_color: preset.text_color,
                          start: 0,
                          end: maxDur,
                        },
                      ]);
                    }}
                    style={{
                      backgroundColor: preset.bg_color,
                      color: preset.text_color,
                    }}
                    className="py-1 px-2 rounded-md text-[10px] font-bold truncate shadow"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  onChangeOverlays([
                    ...project.overlays,
                    {
                      id: `ov-vig-${Date.now()}`,
                      kind: "vignette",
                      label: "Cinema Vignette",
                      filename: "",
                      x: 50,
                      y: 50,
                      width: 100,
                      opacity: 0.65,
                      bg_color: "#000000",
                      text_color: "#FFFFFF",
                      start: 0,
                      end: maxDur,
                    },
                  ])
                }
                className="w-full py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#232732] border border-white/[0.07] text-[11px] text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-[#3b93ff]" />
                Add Dark Cinema Vignette Overlay
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Active Overlays ({project.overlays.length})
              </div>
              {project.overlays.map((ov) => (
                <div
                  key={ov.id}
                  onClick={() => onSeek(ov.start)}
                  className="rounded-lg bg-[#1c1f26] border border-white/[0.06] p-2 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 truncate">
                      {ov.label} ({ov.kind})
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {formatTimecode(ov.start)}–{formatTimecode(ov.end)} • X:{Math.round(ov.x)}% Y:{Math.round(ov.y)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeOverlays(project.overlays.filter((i) => i.id !== ov.id));
                    }}
                    className="p-1 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== WATERMARK REMOVER & BRAND WATERMARK (#10) ==================== */}
        {activeTab === "watermark" && (
          <div className="p-4 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Eraser className="w-3.5 h-3.5 text-emerald-400" />
                  Watermark Remover (FFmpeg delogo)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeWatermarkRemovals([
                      ...project.watermark_removals,
                      {
                        id: `wm-${Date.now()}`,
                        enabled: true,
                        mode: "delogo",
                        x: 76,
                        y: 80,
                        width: 20,
                        height: 12,
                        blur_strength: 14,
                      },
                    ])
                  }
                  className="px-2 py-1 rounded bg-[#0075ff] hover:bg-[#1a84ff] text-[11px] font-semibold text-white"
                >
                  + Add Cut Box
                </button>
              </div>
              <p className="text-[11px] text-zinc-400">
                Place & drag a Watermark Removal box over any corner logo on the video preview. FFmpeg removes it cleanly via <code className="text-zinc-200">delogo</code> / blur patch on export.
              </p>

              {project.watermark_removals.map((wm, idx) => (
                <div
                  key={wm.id}
                  className="rounded-xl bg-[#1c1f26] border border-white/[0.07] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-300">
                      Remover Box #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        value={wm.mode}
                        onChange={(e) =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.map((item) =>
                              item.id === wm.id
                                ? {
                                    ...item,
                                    mode: e.target.value as WatermarkRemovalRegion["mode"],
                                  }
                                : item
                            )
                          )
                        }
                        className="bg-[#111317] border border-white/10 rounded px-1.5 py-0.5 text-[11px] text-zinc-200"
                      >
                        <option value="delogo">FFmpeg Delogo</option>
                        <option value="blur">Gaussian Blur</option>
                        <option value="fill">Mask Fill</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.filter((item) => item.id !== wm.id)
                          )
                        }
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                    <label className="bg-[#111317] rounded px-2 py-1 flex justify-between">
                      <span>W%</span>
                      <input
                        type="number"
                        min={4}
                        max={80}
                        value={Math.round(wm.width)}
                        onChange={(e) =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.map((item) =>
                              item.id === wm.id
                                ? { ...item, width: Math.max(4, Math.min(80, Number(e.target.value) || 18)) }
                                : item
                            )
                          )
                        }
                        className="w-10 bg-transparent text-right text-white outline-none"
                      />
                    </label>
                    <label className="bg-[#111317] rounded px-2 py-1 flex justify-between">
                      <span>H%</span>
                      <input
                        type="number"
                        min={4}
                        max={80}
                        value={Math.round(wm.height)}
                        onChange={(e) =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.map((item) =>
                              item.id === wm.id
                                ? { ...item, height: Math.max(4, Math.min(80, Number(e.target.value) || 12)) }
                                : item
                            )
                          )
                        }
                        className="w-10 bg-transparent text-right text-white outline-none"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-white/[0.07] pt-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">
                  Own Brand Watermark
                </span>
                <input
                  type="checkbox"
                  checked={project.brand_watermark.enabled}
                  onChange={(e) =>
                    onChangeBrandWatermark({
                      ...project.brand_watermark,
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-[#0075ff]"
                />
              </div>

              {project.brand_watermark.enabled && (
                <div className="space-y-2">
                  <input
                    value={project.brand_watermark.text}
                    onChange={(e) =>
                      onChangeBrandWatermark({
                        ...project.brand_watermark,
                        text: e.target.value,
                      })
                    }
                    className="w-full bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                    placeholder="Brand watermark text..."
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBrandWatermark({
                        ...project.brand_watermark,
                        enabled: false,
                      })
                    }
                    className="w-full py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-700/50 text-[11px] font-medium text-rose-200"
                  >
                    Remove Brand Watermark
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TEXT, 29 FONTS, 7 WEIGHTS & 20 ANIMATIONS (#6, #5) ==================== */}
        {activeTab === "style" && (
          <div className="divide-y divide-white/[0.06]">
            {/* Align & Free Drag Position */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400 w-14 shrink-0">
                  Align
                </span>
                <div className="flex-1 flex items-center justify-between bg-[#111317] border border-white/[0.06] rounded-lg px-1.5 py-1">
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
                        onChangeStyle({
                          ...style,
                          position: pos,
                          pos_x: 50,
                          pos_y: pos === "top" ? 14 : pos === "center" ? 50 : 86,
                        })
                      }
                      className={`px-2.5 py-1 rounded-md flex items-center gap-1 text-[11px] transition ${
                        style.position === pos
                          ? "bg-[#232732] text-[#3b93ff] font-medium"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2 py-1 flex items-center justify-between">
                  <span className="text-zinc-500">X%</span>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={Math.round(style.pos_x)}
                    onChange={(e) =>
                      onChangeStyle({
                        ...style,
                        position: "custom",
                        pos_x: Math.max(5, Math.min(95, Number(e.target.value) || 50)),
                      })
                    }
                    className="w-10 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
                <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2 py-1 flex items-center justify-between">
                  <span className="text-zinc-500">Y%</span>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={Math.round(style.pos_y)}
                    onChange={(e) =>
                      onChangeStyle({
                        ...style,
                        position: "custom",
                        pos_y: Math.max(5, Math.min(95, Number(e.target.value) || 86)),
                      })
                    }
                    className="w-10 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
                <div className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2 py-1 flex items-center justify-center gap-1 text-sky-300">
                  <Move className="w-3 h-3" />
                  <span>Drag</span>
                </div>
              </div>
            </div>

            {/* 29 Fonts + 7 Weights */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>Text & Typography</span>
                <span className="text-[10px] font-mono text-[#3b93ff]">
                  {mergedFonts.length} Fonts • 7 Weights
                </span>
              </div>

              {activeCaption ? (
                <textarea
                  rows={2}
                  value={activeCaption.text}
                  onChange={(e) =>
                    handleUpdateCaption(activeCaption.id, {
                      text: e.target.value,
                    })
                  }
                  style={{
                    fontFamily: `"${style.font_family}", "Nirmala UI", "Noto Sans Bengali", sans-serif`,
                  }}
                  className="w-full bg-[#1c1f26] border border-white/[0.07] focus:border-[#0075ff] rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none resize-none leading-relaxed"
                />
              ) : (
                <div className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-3 py-2 text-xs text-zinc-500">
                  No active caption selected
                </div>
              )}

              <select
                aria-label="Font Family (29 Fonts)"
                value={style.font_family}
                onChange={(e) =>
                  onChangeStyle({ ...style, font_family: e.target.value })
                }
                className="w-full bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2.5 py-2 text-xs text-zinc-100 outline-none"
              >
                {mergedFonts.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.family} — {f.category}
                    {f.bengali ? " ★ BN" : ""}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Font Weight Variant"
                  value={style.font_weight}
                  onChange={(e) => {
                    const weightId = e.target.value as FontWeightId;
                    onChangeStyle({
                      ...style,
                      font_weight: weightId,
                      bold:
                        weightId === "bold" ||
                        weightId === "extrabold" ||
                        weightId === "black",
                      italic: weightId === "italic",
                    });
                  }}
                  className="bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2 py-1.5 text-xs text-zinc-100 outline-none"
                >
                  {FONT_WEIGHT_VARIANTS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>

                <div className="bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2 py-1 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle({
                        ...style,
                        font_size: Math.max(14, style.font_size - 2),
                      })
                    }
                    className="p-0.5 text-zinc-400 hover:text-white"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-zinc-100">
                    {style.font_size}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle({
                        ...style,
                        font_size: Math.min(72, style.font_size + 2),
                      })
                    }
                    className="p-0.5 text-zinc-400 hover:text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#1c1f26] border border-white/[0.07] rounded-lg p-1 flex items-center justify-around">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle({
                        ...style,
                        bold: !style.bold,
                        font_weight: !style.bold ? "bold" : "regular",
                      })
                    }
                    className={`p-1 rounded ${
                      style.bold
                        ? "bg-[#2a2f3a] text-[#3b93ff]"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle({
                        ...style,
                        italic: !style.italic,
                        font_weight: !style.italic ? "italic" : "medium",
                      })
                    }
                    className={`p-1 rounded ${
                      style.italic
                        ? "bg-[#2a2f3a] text-[#3b93ff]"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="bg-[#1c1f26] border border-white/[0.07] rounded-lg p-1 flex items-center justify-around text-zinc-400">
                  <AlignLeft className="w-3.5 h-3.5 opacity-50" />
                  <AlignCenter className="w-3.5 h-3.5 text-[#3b93ff]" />
                  <AlignRight className="w-3.5 h-3.5 opacity-50" />
                </div>
              </div>
            </div>

            {/* 20 Caption Animations + Animation Duration (#6) */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-[#3b93ff]" />
                  Caption Animation ({CAPTION_ANIMATIONS.length})
                </span>
                <button
                  type="button"
                  onClick={onReplayAnimation}
                  className="text-[10px] text-[#3b93ff] hover:text-sky-300 flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" /> Replay
                </button>
              </div>

              <select
                aria-label="Caption Animation (20 Animations)"
                value={style.animation}
                onChange={(e) => {
                  onChangeStyle({ ...style, animation: e.target.value });
                  onReplayAnimation();
                }}
                className="w-full bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2.5 py-2 text-xs text-zinc-100 outline-none"
              >
                {CAPTION_ANIMATIONS.map((anim) => (
                  <option key={anim.id} value={anim.id}>
                    {anim.label}
                  </option>
                ))}
              </select>

              <label className="block text-[11px] text-zinc-300">
                <div className="flex justify-between mb-1">
                  <span>Animation Duration</span>
                  <span className="font-mono text-zinc-200">
                    {(style.animation_duration || 0.35).toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={2.0}
                  step={0.05}
                  value={style.animation_duration || 0.35}
                  onChange={(e) => {
                    onChangeStyle({
                      ...style,
                      animation_duration: parseFloat(e.target.value),
                    });
                    onReplayAnimation();
                  }}
                  className="w-full accent-[#0075ff]"
                />
              </label>

              <div className="rounded-lg bg-[#111317] border border-white/[0.06] px-2.5 py-1.5 text-[10px] font-mono text-zinc-400 truncate">
                ASS Tag: <span className="text-sky-300">{activeAnimMeta.assTag}</span>
              </div>
            </div>

            {/* Fill & Color */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>Fill (Text & Box)</span>
                <span className="font-mono text-zinc-500">
                  {Math.round(style.bg_opacity * 100)}% box
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-400 w-10 shrink-0">
                  Text
                </span>
                <div className="flex-1 bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2 py-1.5 flex items-center gap-2">
                  <input
                    type="color"
                    value={style.text_color}
                    onChange={(e) =>
                      onChangeStyle({ ...style, text_color: e.target.value })
                    }
                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                  />
                  <span className="font-mono text-[11px] text-zinc-200 uppercase flex-1">
                    {style.text_color.replace("#", "")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-400 w-10 shrink-0">
                  Box
                </span>
                <div className="flex-1 bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2 py-1.5 flex items-center gap-2">
                  <input
                    type="color"
                    value={style.bg_color}
                    onChange={(e) =>
                      onChangeStyle({ ...style, bg_color: e.target.value })
                    }
                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer shrink-0"
                  />
                  <span className="font-mono text-[11px] text-zinc-200 uppercase flex-1">
                    {style.bg_color.replace("#", "")}
                  </span>
                </div>
              </div>

              <input
                type="range"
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
                className="w-full accent-[#0075ff]"
              />
            </div>

            {/* Border & Presets */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>Border / Outline</span>
                <span className="font-mono text-zinc-400">
                  {style.outline_width}px
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={style.outline_color}
                  onChange={(e) =>
                    onChangeStyle({ ...style, outline_color: e.target.value })
                  }
                  className="w-7 h-7 rounded bg-[#1c1f26] border border-white/10 cursor-pointer shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={style.outline_width}
                  onChange={(e) =>
                    onChangeStyle({
                      ...style,
                      outline_width: parseFloat(e.target.value),
                    })
                  }
                  className="flex-1 accent-[#0075ff]"
                />
              </div>

              <div className="pt-2 grid grid-cols-3 gap-1.5">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChangeStyle({ ...style, ...preset.patch })}
                    className="px-2 py-1.5 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.07] text-[10px] font-medium text-zinc-300 transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TRANSITIONS + DURATION (#6) ==================== */}
        {activeTab === "transitions" && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-1.5 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setTxTarget("intro")}
                className={`py-1.5 rounded-md text-xs font-medium transition ${
                  txTarget === "intro"
                    ? "bg-[#232732] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Intro ({project.transition.intro_transition})
              </button>
              <button
                type="button"
                onClick={() => setTxTarget("outro")}
                className={`py-1.5 rounded-md text-xs font-medium transition ${
                  txTarget === "outro"
                    ? "bg-[#232732] text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Outro ({project.transition.outro_transition})
              </button>
            </div>

            <label className="block text-[11px] text-zinc-300 bg-[#1c1f26] border border-white/[0.06] rounded-xl p-3">
              <div className="flex justify-between mb-1.5">
                <span className="font-medium">Transition Duration</span>
                <span className="font-mono text-sky-300">
                  {project.transition.duration.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                value={project.transition.duration}
                onChange={(e) =>
                  onChangeTransition({
                    ...project.transition,
                    duration: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[#0075ff]"
              />
            </label>

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                18 FFmpeg xfade Transitions
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeTransition({
                    ...project.transition,
                    ...(txTarget === "intro"
                      ? { intro_transition: "none" }
                      : { outro_transition: "none" }),
                  })
                }
                className="text-[11px] text-zinc-400 hover:text-white"
              >
                Clear
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {VIDEO_TRANSITIONS.map((tx) => {
                const isSelected = currentTx === tx.xfade;
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      onChangeTransition({
                        ...project.transition,
                        ...(txTarget === "intro"
                          ? { intro_transition: tx.xfade }
                          : { outro_transition: tx.xfade }),
                      });
                      onPreviewTransition(tx.xfade);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      isSelected
                        ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                        : "bg-[#1c1f26] border-white/[0.06] text-zinc-300 hover:border-white/20"
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{tx.label}</div>
                    <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                      xfade: {tx.xfade}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== VOICEOVER 30 VOICES WITH VARIETY (#1) ==================== */}
        {activeTab === "voiceover" && (
          <div className="p-3.5 space-y-3">
            <div className="grid grid-cols-4 gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06] text-[10px] font-medium">
              {(
                [
                  { id: "all", label: "All (30)" },
                  { id: "bn", label: "BN (8)" },
                  { id: "en", label: "EN (19)" },
                  { id: "fx", label: "FX (3)" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setVoiceFilter(chip.id)}
                  className={`py-1 rounded transition ${
                    voiceFilter === chip.id
                      ? "bg-[#232732] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-[10px] bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
              <span className="text-zinc-400">Audition Engine</span>
              <select
                value={voPreviewMode}
                onChange={(e) =>
                  setVoPreviewMode(e.target.value as "hybrid" | "synth" | "speech")
                }
                className="bg-[#111317] border border-white/10 rounded px-1.5 py-0.5 text-zinc-200 outline-none"
              >
                <option value="hybrid">Formant + Speech (Distinct)</option>
                <option value="synth">WebAudio Formant Synth</option>
                <option value="speech">OS SpeechSynthesis Only</option>
              </select>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-0.5">
              {filteredVoices.map((voice) => {
                const isSelected = voice.id === selectedVoiceId;
                return (
                  <div
                    key={voice.id}
                    onClick={() => {
                      setSelectedVoiceId(voice.id);
                      handlePreviewVoice(voice, voText);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? "bg-[#0075ff]/15 border-[#0075ff] text-white"
                        : "bg-[#1c1f26] border-white/[0.06] text-zinc-300 hover:border-white/15"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {voice.name}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {voice.lang} • {voice.gender} • {voice.style}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#111317] text-zinc-400">
                        {voice.pitch_st >= 0 ? `+${voice.pitch_st}` : voice.pitch_st}st
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVoiceId(voice.id);
                          handlePreviewVoice(voice, voText, `voice_${voice.id}`);
                        }}
                        className={`p-1 rounded transition ${
                          playingAudioId === `voice_${voice.id}`
                            ? "bg-emerald-500/25 text-emerald-300"
                            : "bg-white/5 hover:bg-emerald-500/20 text-emerald-400"
                        }`}
                        title={
                          playingAudioId === `voice_${voice.id}`
                            ? "Stop preview"
                            : "Audition this voice"
                        }
                      >
                        {loadingAudioId === `voice_${voice.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : playingAudioId === `voice_${voice.id}` ? (
                          <Square className="w-3 h-3 fill-current animate-pulse" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {lastPreviewStatus && (
              <div className="text-[10px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-md px-2 py-1 truncate">
                {lastPreviewStatus}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Voiceover Script</span>
                {activeCaption && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoText(activeCaption.text);
                      setVoStart(activeCaption.start);
                    }}
                    className="text-[10px] text-[#3b93ff] hover:text-sky-300"
                  >
                    Use Active Caption
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={voText}
                onChange={(e) => setVoText(e.target.value)}
                style={{
                  fontFamily:
                    '"Nirmala UI", "Noto Sans Bengali", "Inter", sans-serif',
                }}
                className="w-full bg-[#1c1f26] border border-white/[0.07] focus:border-[#0075ff] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none resize-none leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Speed</span>
                  <span className="font-mono text-zinc-200">{voSpeed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={voSpeed}
                  onChange={(e) => setVoSpeed(parseFloat(e.target.value))}
                  className="w-full accent-[#0075ff]"
                />
              </label>

              <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between text-zinc-400 mb-1">
                  <span>Pitch</span>
                  <span className="font-mono text-zinc-200">
                    {voPitch >= 0 ? `+${voPitch}` : voPitch}st
                  </span>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={voPitch}
                  onChange={(e) => setVoPitch(parseFloat(e.target.value))}
                  className="w-full accent-[#0075ff]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
              <div className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-zinc-400">Start</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={voStart}
                    onChange={(e) =>
                      setVoStart(Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-10 bg-transparent text-right text-zinc-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setVoStart(Number(currentTime.toFixed(2)))}
                    className="text-[9px] text-[#3b93ff]"
                  >
                    Now
                  </button>
                </div>
              </div>

              <div className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                <span className="text-zinc-400">Vol</span>
                <span className="text-zinc-200">{Math.round(voVolume * 100)}%</span>
                <input
                  type="range"
                  min={0.2}
                  max={1.8}
                  step={0.1}
                  value={voVolume}
                  onChange={(e) => setVoVolume(parseFloat(e.target.value))}
                  className="w-12 accent-[#0075ff]"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handlePreviewVoice(activeVoice, voText, "audition_main")}
                disabled={!voText.trim()}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                  playingAudioId === "audition_main" || playingAudioId === `voice_${activeVoice.id}`
                    ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-200"
                    : "bg-[#232732] hover:bg-[#2c3240] text-zinc-200"
                }`}
              >
                {loadingAudioId === "audition_main" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    <span>Loading...</span>
                  </>
                ) : playingAudioId === "audition_main" || playingAudioId === `voice_${activeVoice.id}` ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                    <span>Playing</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Audition</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  onGenerateVoiceover({
                    voice_id: activeVoice.id,
                    text: voText,
                    start: voStart,
                    speed: voSpeed,
                    pitch_st: voPitch,
                    volume: voVolume,
                  })
                }
                disabled={!!isBusy || !voText.trim()}
                className="flex-1 py-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] disabled:bg-[#232732] disabled:text-zinc-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
              >
                {isBusy === "voiceover" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Synthesizing...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Add Voiceover
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Timeline Voiceovers ({project.voiceovers.length})
              </div>
              {project.voiceovers.map((vo) => {
                const matchedPreset =
                  VOICE_CATALOG.find((v) => v.id === vo.voice_id) ?? VOICE_CATALOG[0];
                return (
                  <div
                    key={vo.id}
                    onClick={() => onSeek(vo.start)}
                    className="rounded-lg bg-[#1c1f26] border border-white/[0.06] hover:border-violet-400/50 p-2 cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-violet-200 truncate">
                        {vo.voice_name}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {formatTimecode(vo.start)} ({vo.duration.toFixed(1)}s) •{" "}
                        {vo.text}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const clipId = `vo_clip_${vo.id}`;
                          if (vo.filename) {
                            handlePlayAudioUrl(
                              clipId,
                              `/api/media/uploads/${encodeURIComponent(vo.filename)}`,
                              { voice: matchedPreset, text: vo.text }
                            );
                          } else {
                            handlePreviewVoice(matchedPreset, vo.text, clipId);
                          }
                        }}
                        className={`p-1 rounded transition ${
                          playingAudioId === `vo_clip_${vo.id}`
                            ? "bg-emerald-500/25 text-emerald-300"
                            : "text-emerald-400 hover:bg-white/5"
                        }`}
                        title={playingAudioId === `vo_clip_${vo.id}` ? "Stop" : "Play voiceover"}
                      >
                        {loadingAudioId === `vo_clip_${vo.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : playingAudioId === `vo_clip_${vo.id}` ? (
                          <Square className="w-3 h-3 fill-current animate-pulse" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteVoiceover(vo.id);
                        }}
                        className="p-1 rounded text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== MUSIC + PIXABAY FINDER (#8) ==================== */}
        {activeTab === "music" && (
          <div className="p-4 space-y-4">
            {/* Pixabay Royalty-Free Search */}
            <div className="rounded-xl bg-[#1c1f26] border border-white/[0.07] p-3 space-y-2.5">
              <div className="text-xs font-semibold text-white flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-emerald-400" />
                  Pixabay Royalty-Free Music
                </span>
                <span className="text-[10px] text-emerald-400">Free MP3</span>
              </div>
              <div className="flex gap-1.5">
                <div className="flex-1 bg-[#111317] border border-white/[0.07] rounded-lg px-2 py-1.5 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-zinc-500" />
                  <input
                    value={pixabayQuery}
                    onChange={(e) => setPixabayQuery(e.target.value)}
                    placeholder="Search Pixabay music..."
                    className="w-full bg-transparent text-xs text-white outline-none"
                  />
                </div>
                <a
                  href={`https://pixabay.com/music/search/${encodeURIComponent(
                    pixabayQuery.trim() || "background"
                  )}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-xs font-semibold text-white flex items-center gap-1 shrink-0"
                >
                  <span>Pixabay</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <input
                ref={musicInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const audioUrl = URL.createObjectURL(file);
                  const uploaded = await onUploadAsset(file);
                  const dur = uploaded?.duration && uploaded.duration > 0 ? uploaded.duration : maxDur;
                  onChangeMusicTracks([
                    ...project.music_tracks,
                    {
                      id: `mus-${Date.now()}`,
                      title: file.name.replace(/\.[^.]+$/, ""),
                      source: "pixabay-import",
                      filename: uploaded?.filename ?? "",
                      audioUrl,
                      start: Number(currentTime.toFixed(2)),
                      duration: Number(Math.min(maxDur, dur).toFixed(2)),
                      volume: 0.45,
                    },
                  ]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => musicInputRef.current?.click()}
                className="w-full py-2 rounded-lg bg-[#232732] hover:bg-[#2b303e] border border-white/10 text-xs font-medium text-zinc-100 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                Import Downloaded Pixabay MP3 / WAV
              </button>
            </div>

            {/* Instant Local Royalty-Free Synth Loops */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Built-In Local Royalty-Free Tracks
              </div>
              {LOCAL_MUSIC_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-xl bg-[#1c1f26] border border-white/[0.06] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">
                      {preset.title}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      {preset.genre} • {preset.bpm} BPM
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePreviewMusicPreset(preset)}
                      className={`px-2 py-1 rounded-lg flex items-center gap-1 text-[10px] transition ${
                        playingAudioId === `mus_preset_${preset.id}`
                          ? "bg-emerald-500/25 border border-emerald-500/40 text-emerald-200"
                          : "bg-[#111317] hover:bg-emerald-500/20 text-emerald-400"
                      }`}
                      title={playingAudioId === `mus_preset_${preset.id}` ? "Stop music" : "Preview track"}
                    >
                      {loadingAudioId === `mus_preset_${preset.id}` ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Load</span>
                        </>
                      ) : playingAudioId === `mus_preset_${preset.id}` ? (
                        <>
                          <Volume2 className="w-3 h-3 animate-pulse" />
                          <span>Playing</span>
                        </>
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const url = synthesizeLocalMusicBlobUrl(preset);
                        onChangeMusicTracks([
                          ...project.music_tracks,
                          {
                            id: `mus-${Date.now()}`,
                            title: preset.title,
                            source: "local-synth",
                            filename: "",
                            audioUrl: url,
                            start: 0,
                            duration: maxDur,
                            volume: 0.4,
                          },
                        ]);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-[10px] font-semibold text-white"
                    >
                      + Track
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {project.music_tracks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Timeline Music ({project.music_tracks.length})
                </div>
                {project.music_tracks.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg bg-[#1c1f26] border border-emerald-500/30 p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-emerald-200 truncate">
                        {m.title}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        {formatTimecode(m.start)} • {m.duration.toFixed(1)}s • Vol {Math.round(m.volume * 100)}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const src =
                            m.audioUrl ||
                            (m.filename
                              ? `/api/media/uploads/${encodeURIComponent(m.filename)}`
                              : "");
                          if (src) handlePlayAudioUrl(`mus_clip_${m.id}`, src);
                        }}
                        className={`p-1 rounded transition ${
                          playingAudioId === `mus_clip_${m.id}`
                            ? "bg-emerald-500/25 text-emerald-300"
                            : "text-emerald-400 hover:bg-white/5"
                        }`}
                        title={playingAudioId === `mus_clip_${m.id}` ? "Stop music" : "Play music"}
                      >
                        {loadingAudioId === `mus_clip_${m.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : playingAudioId === `mus_clip_${m.id}` ? (
                          <Square className="w-3 h-3 fill-current animate-pulse" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMusicTracks(
                            project.music_tracks.filter((item) => item.id !== m.id)
                          )
                        }
                        className="p-1 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== SUBTITLES ==================== */}
        {activeTab === "subtitles" && (
          <div className="flex flex-col h-full">
            <div className="p-3.5 border-b border-white/[0.07] space-y-2.5 bg-[#14161b]/50">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-[#3b93ff]" />
                  faster-whisper AI
                </span>
                <select
                  value={modelSize}
                  onChange={(e) =>
                    setModelSize(e.target.value as WhisperModelSize)
                  }
                  className="bg-[#1c1f26] border border-white/[0.07] rounded px-1.5 py-0.5 text-[11px] text-zinc-200 outline-none"
                >
                  <option value="tiny">tiny</option>
                  <option value="base">base</option>
                  <option value="small">small</option>
                  <option value="medium">medium</option>
                </select>
              </div>

              <div className="flex gap-2">
                <select
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as CaptionLanguage)
                  }
                  className="bg-[#1c1f26] border border-white/[0.07] rounded-lg px-2 py-1.5 text-xs text-zinc-200 outline-none"
                >
                  <option value="auto">Auto</option>
                  <option value="bn">Bengali (বাংলা)</option>
                  <option value="en">English (EN)</option>
                </select>

                <button
                  type="button"
                  onClick={() => onGenerateCaptions(language, modelSize)}
                  disabled={
                    !!isBusy || !backendOnline || !project.active_filename
                  }
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] disabled:bg-[#232732] disabled:text-zinc-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                >
                  {isBusy === "transcribe" ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Auto-Captions
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleAddCaption}
                  className="px-2.5 py-1 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.07] text-[11px] font-medium text-zinc-200 flex items-center gap-1 transition"
                >
                  <Plus className="w-3 h-3 text-[#3b93ff]" />
                  Add
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={srtInputRef}
                    type="file"
                    accept=".srt,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        await onImportSrt(await file.text());
                        e.target.value = "";
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => srtInputRef.current?.click()}
                    className="px-2 py-1 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.07] text-[11px] text-zinc-300 flex items-center gap-1 transition"
                  >
                    <FileUp className="w-3 h-3" />
                    Import
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    disabled={project.captions.length === 0}
                    className="px-2 py-1 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.07] text-[11px] text-zinc-300 flex items-center gap-1 transition disabled:opacity-40"
                  >
                    <Download className="w-3 h-3" />
                    .SRT
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {project.captions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                  No captions yet. Run <strong>Auto-Captions</strong> or click{" "}
                  <strong>Add</strong>.
                </div>
              ) : (
                project.captions.map((cap, index) => {
                  const isActive =
                    currentTime >= cap.start && currentTime <= cap.end;
                  const isSelected = selectedCaptionId === cap.id;
                  return (
                    <div
                      key={cap.id}
                      onClick={() => {
                        onSelectCaption(cap.id);
                        onSeek(cap.start);
                      }}
                      className={`rounded-xl border p-2.5 cursor-pointer transition ${
                        isActive
                          ? "bg-[#0075ff]/15 border-[#0075ff]/70"
                          : isSelected
                          ? "bg-[#222630] border-white/25"
                          : "bg-[#1c1f26] border-white/[0.06] hover:border-white/15"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-zinc-500">
                            #{index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSeek(cap.start);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition ${
                              isActive
                                ? "bg-[#0075ff] text-white"
                                : "bg-[#252934] text-zinc-300 hover:bg-[#2f3542]"
                            }`}
                          >
                            {formatTimecode(cap.start)} →{" "}
                            {formatTimecode(cap.end)}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCaption(cap.id);
                          }}
                          className="p-1 rounded text-zinc-500 hover:text-rose-400 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={cap.text}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          handleUpdateCaption(cap.id, { text: e.target.value })
                        }
                        style={{
                          fontFamily:
                            '"Nirmala UI", "Noto Sans Bengali", "Inter", sans-serif',
                        }}
                        className="w-full bg-[#111317] border border-white/[0.07] focus:border-[#0075ff] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none resize-none leading-relaxed"
                      />

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px] font-mono text-zinc-400"
                      >
                        <label className="flex items-center justify-between bg-[#111317] border border-white/[0.05] rounded px-2 py-0.5">
                          <span>In</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            value={cap.start}
                            onChange={(e) =>
                              handleUpdateCaption(cap.id, {
                                start: Number(
                                  Math.max(
                                    0,
                                    parseFloat(e.target.value) || 0
                                  ).toFixed(2)
                                ),
                              })
                            }
                            className="w-12 bg-transparent text-right text-zinc-200 outline-none"
                          />
                        </label>
                        <label className="flex items-center justify-between bg-[#111317] border border-white/[0.05] rounded px-2 py-0.5">
                          <span>Out</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0.1}
                            value={cap.end}
                            onChange={(e) =>
                              handleUpdateCaption(cap.id, {
                                end: Number(
                                  Math.max(
                                    cap.start + 0.1,
                                    parseFloat(e.target.value) ||
                                      cap.start + 0.5
                                  ).toFixed(2)
                                ),
                              })
                            }
                            className="w-12 bg-transparent text-right text-zinc-200 outline-none"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== UPLOADS ==================== */}
        {activeTab === "uploads" && (
          <div className="p-4 space-y-4">
            <input
              ref={uploadInputRef}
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
              onClick={() => uploadInputRef.current?.click()}
              className="w-full py-6 rounded-xl border border-dashed border-white/15 hover:border-[#0075ff]/70 bg-[#1c1f26]/70 hover:bg-[#1c1f26] flex flex-col items-center justify-center gap-2 transition"
            >
              <Upload className="w-5 h-5 text-[#3b93ff]" />
              <span className="text-xs font-semibold text-zinc-200">
                Upload Local Video
              </span>
              <span className="text-[11px] text-zinc-500">
                MP4, MOV, MKV, WebM (100% local)
              </span>
            </button>

            <button
              type="button"
              onClick={onCreateDemo}
              className="w-full py-2 rounded-lg bg-[#1c1f26] hover:bg-[#252932] border border-white/[0.07] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#3b93ff]" />
              Load Bilingual Demo Project
            </button>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Saved Projects ({projects.length})
              </div>
              {projects.length === 0 ? (
                <div className="text-xs text-zinc-500 py-2">
                  Current session is using local demo state.
                </div>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between transition ${
                      p.id === project.id
                        ? "bg-[#0075ff]/15 border-[#0075ff]/50 text-white"
                        : "bg-[#1c1f26] border-white/[0.06] text-zinc-300 hover:bg-[#232732]"
                    }`}
                  >
                    <span className="truncate pr-2 font-medium">{p.name}</span>
                    <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                      {formatTimecode(p.duration, false)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== CANVAS SIZE, ZOOM/PAN & TRIM ==================== */}
        {activeTab === "canvas" && (
          <div className="p-4 space-y-4">
            <div className="bg-[#1c1f26] border border-white/[0.06] rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-300">
                <span>Canvas Size Preset</span>
                <span className="font-mono text-sky-300">
                  {project.metadata.width}×{project.metadata.height}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CANVAS_SIZE_PRESETS.map((preset) => {
                  const active =
                    project.metadata.width === preset.width &&
                    project.metadata.height === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeCanvasSize(preset.width, preset.height)}
                      className={`px-2 py-1.5 rounded-lg border text-left transition ${
                        active
                          ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                          : "bg-[#111317] border-white/[0.06] text-zinc-300 hover:border-white/20"
                      }`}
                    >
                      <div className="text-[10px] font-semibold truncate">
                        {preset.label}
                      </div>
                      <div className="text-[9px] font-mono text-zinc-400">
                        {preset.ratio} • {preset.width}×{preset.height}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#1c1f26] border border-white/[0.06] rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <ZoomIn className="w-3.5 h-3.5 text-[#3b93ff]" />
                  Video Zoom & Mouse Drag Pan
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCanvasTransform({ zoom: 1.0, pan_x: 0, pan_y: 0 })
                  }
                  className="text-[10px] text-sky-400 hover:text-sky-300 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
              <label className="block text-[11px] text-zinc-400">
                <div className="flex justify-between mb-1">
                  <span>Zoom</span>
                  <span className="font-mono text-zinc-100">
                    {Math.round(project.canvas_transform.zoom * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.05}
                  value={project.canvas_transform.zoom}
                  onChange={(e) =>
                    onChangeCanvasTransform({
                      ...project.canvas_transform,
                      zoom: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-[#0075ff]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-zinc-400">
                <div className="bg-[#111317] rounded px-2 py-1 flex justify-between">
                  <span>Pan X</span>
                  <span className="text-zinc-200">{Math.round(project.canvas_transform.pan_x)}%</span>
                </div>
                <div className="bg-[#111317] rounded px-2 py-1 flex justify-between">
                  <span>Pan Y</span>
                  <span className="text-zinc-200">{Math.round(project.canvas_transform.pan_y)}%</span>
                </div>
              </div>
            </div>

            <div className="bg-[#1c1f26] border border-white/[0.06] rounded-xl p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                <Scissors className="w-3.5 h-3.5 text-[#3b93ff]" />
                Trim Range (Seconds)
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <label className="bg-[#111317] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-zinc-500">In</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={project.trim_start}
                    onChange={(e) => {
                      const val = Math.max(0, parseFloat(e.target.value) || 0);
                      const maxEnd =
                        project.trim_end || project.metadata.duration || 12;
                      onTrimChange(Math.min(val, maxEnd - 0.2), maxEnd);
                    }}
                    className="w-14 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
                <label className="bg-[#111317] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-zinc-500">Out</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    value={project.trim_end || project.metadata.duration}
                    onChange={(e) => {
                      const val = Math.min(
                        maxDur,
                        Math.max(
                          project.trim_start + 0.2,
                          parseFloat(e.target.value) || maxDur
                        )
                      );
                      onTrimChange(project.trim_start, val);
                    }}
                    className="w-14 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
              </div>
            </div>

            <label className="bg-[#1c1f26] border border-white/[0.06] rounded-xl p-3 flex items-center justify-between text-xs cursor-pointer">
              <span className="flex items-center gap-2 text-zinc-200">
                <Volume2 className="w-4 h-4 text-emerald-400" />
                Normalize Audio on Export
              </span>
              <input
                type="checkbox"
                checked={project.normalize_audio}
                onChange={(e) => onToggleNormalizeAudio(e.target.checked)}
                className="accent-[#0075ff]"
              />
            </label>
          </div>
        )}
      </div>
    </aside>
  );
};
