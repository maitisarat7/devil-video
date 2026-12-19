import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Check,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Film,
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
  Type,
  Undo2,
  Upload,
  Volume2,
  Wand2,
  ZoomIn,
} from "lucide-react";
import { MEDIA_LIBRARY_DRAG_TYPE } from "../types/studio";
import { StockVideosSidebar } from "./StockVideosSidebar";
import {
  CANVAS_SIZE_PRESETS,
  CAPTION_ANIMATIONS,
  ELEMENT_LIBRARY_PRESETS,
  FONT_CATALOG,
  FONT_WEIGHT_VARIANTS,
  OVERLAY_BADGE_PRESETS,
  TEXT_HEADING_PRESETS,
  VIDEO_EFFECT_PRESETS,
  VIDEO_TRANSITIONS,
  VOICE_CATALOG,
  type EffectCategory,
  type ElementLibraryCategory,
  type ElementLibraryPreset,
  type FontWeightId,
  type TextHeadingPreset,
  type VideoEffectPreset,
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
  MediaLibraryItem,
  MusicTrackItem,
  OverlayItem,
  Project,
  ProjectSummary,
  StockVideoItem,
  ShapeElementItem,
  SubtitlePosition,
  SubtitleStyle,
  TransitionConfig,
  VideoClipItem,
  VideoColorFilter,
  WatermarkRemovalRegion,
  WhisperModelSize,
} from "../types/studio";
import {
  LOCAL_MUSIC_PRESETS,
  POPULAR_SFX_PRESETS,
  synthesizeLocalMusicBlobUrl,
  synthesizeSfxBlobUrl,
  type LocalMusicPreset,
} from "../utils/musicSynth";
import { buildSrtContent, formatTimecode } from "../utils/time";
import { previewVoiceWithVariety, stopVoicePreview } from "../utils/voicePreview";
import { drawAnimatedSampleScene } from "../utils/sampleMediaGen";
import type { StudioTab } from "./LeftRail";

const HoverSampleVideoCanvas: React.FC<{ scene: string }> = ({ scene }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    let rafId = 0;
    const start = performance.now();
    const render = (now: number) => {
      const fastSec = ((now - start) / 1000) * 3.8;
      drawAnimatedSampleScene(ctx, scene, fastSec, cvs.width, cvs.height);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [scene]);
  return (
    <canvas
      ref={canvasRef}
      data-testid="hover-fast-video-canvas"
      width={320}
      height={180}
      className="w-full h-full object-cover"
    />
  );
};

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
  onImportMediaFiles?: (files: File[]) => void;
  onImportMediaError?: (message: string) => void;
  mediaLibrary?: MediaLibraryItem[];
  onAddLibraryMediaToTimeline?: (item: MediaLibraryItem) => void;
  onAddStockVideo: (video: StockVideoItem) => void;
  onSetMediaAsBackground?: (item: MediaLibraryItem) => void;
  onCreateDemo: () => void;
  onSwitchTab: (tab: StudioTab) => void;
  selectedCutIndex?: number | null;
  onChangeClips?: (clips: VideoClipItem[]) => void;
  onClearCutIndex?: () => void;
  onSelectElementItem?: (target: { kind: "element" | "overlay"; id: string }) => void;
  selectedEffectId?: string | null;
  onSelectEffectPreset?: (preset: VideoEffectPreset) => void;
  onChangeVideoFilter?: (filter: VideoColorFilter) => void;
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
  onImportMediaFiles,
  onImportMediaError,
  mediaLibrary = [],
  onAddLibraryMediaToTimeline,
  onAddStockVideo,
  onSetMediaAsBackground,
  onCreateDemo,
  onSwitchTab,
  selectedCutIndex = null,
  onChangeClips,
  onClearCutIndex,
  onSelectElementItem,
  selectedEffectId = null,
  onSelectEffectPreset,
  onChangeVideoFilter,
}) => {
  const [mediaSearch, setMediaSearch] = useState("");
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
  const [elementsSubTab, setElementsSubTab] = useState<"elements" | "stickers" | "shapes" | "overlays">("elements");
  const [elementsSearch, setElementsSearch] = useState("");
  const [elementsCategory, setElementsCategory] = useState<ElementLibraryCategory>("All");
  const [effectsSubTab, setEffectsSubTab] = useState<"effects" | "filters">("effects");
  const [effectsSearch, setEffectsSearch] = useState("");
  const [effectsCategory, setEffectsCategory] = useState<EffectCategory>("All");
  const [textSearch, setTextSearch] = useState("");
  const [shapeType, setShapeType] = useState<ElementShapeType>("rect");
  const [patternType, setPatternType] = useState<ElementPatternType>("grid_2x2");
  const [shapeFill, setShapeFill] = useState("#0075FF");
  const [shapeStroke, setShapeStroke] = useState("#FFFFFF");
  const [shapeOpacity, setShapeOpacity] = useState(0.85);
  const [shapeDuration, setShapeDuration] = useState(4.0);

  // Overlays State
  const [overlayLabel, setOverlayLabel] = useState("SUBSCRIBE");
  const [overlayBg, setOverlayBg] = useState("#0075FF");
  const [overlayTextColor, setOverlayTextColor] = useState("#FFFFFF");

  // Media & Music State
  const [mediaCategory, setMediaCategory] = useState<
    "all" | "video" | "photo" | "music" | "sfx"
  >("all");
  const [hoveredMediaId, setHoveredMediaId] = useState<string | null>(null);
  const [pixabayQuery, setPixabayQuery] = useState("cinematic background");

  // Transitions Target
  const [txTarget, setTxTarget] = useState<"intro" | "outro">("intro");

  const srtInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadFolderInputRef = useRef<HTMLInputElement | null>(null);
  const overlayImgInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);

  const importMediaFiles = (files: FileList | File[]) => {
    const selectedFiles = Array.from(files);
    if (onImportMediaFiles) {
      onImportMediaFiles(selectedFiles);
    } else {
      selectedFiles.forEach(onUploadFile);
    }
  };

  const importDroppedMedia = async (items: DataTransferItemList, fallback: FileList) => {
    const droppedFiles: File[] = [];
    let foundEntries = false;

    const readEntry = async (entry: FileSystemEntry, parentPath = ""): Promise<void> => {
      if (entry.isFile) {
        const file = await new Promise<File>((resolve, reject) => {
          (entry as FileSystemFileEntry).file(resolve, reject);
        });
        const relativePath = [parentPath, file.name].filter(Boolean).join("/");
        Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
        droppedFiles.push(file);
        return;
      }

      if (!entry.isDirectory) return;
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      while (true) {
        const children = await new Promise<FileSystemEntry[]>((resolve, reject) => {
          reader.readEntries(resolve, reject);
        });
        if (children.length === 0) break;
        for (const child of children) {
          await readEntry(child, [parentPath, entry.name].filter(Boolean).join("/"));
        }
      }
    };

    for (const item of Array.from(items)) {
      const entry = item.webkitGetAsEntry();
      if (entry) {
        foundEntries = true;
        await readEntry(entry);
      }
    }

    if (foundEntries) {
      if (droppedFiles.length) importMediaFiles(droppedFiles);
      return;
    }
    importMediaFiles(fallback);
  };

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

  const currentElementsSubTab =
    activeTab === "overlays" ? "overlays" : elementsSubTab;

  const filteredEffectPresets = useMemo(() => {
    const q = effectsSearch.trim().toLowerCase();
    return VIDEO_EFFECT_PRESETS.filter((fx) => {
      if (effectsSubTab === "filters" && fx.tab !== "filters" && fx.id !== "blur" && fx.id !== "dreamy") {
        return false;
      }
      if (effectsCategory !== "All" && !fx.categories.includes(effectsCategory)) {
        return false;
      }
      if (q && !fx.name.toLowerCase().includes(q) && !fx.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [effectsCategory, effectsSearch, effectsSubTab]);

  const filteredElementPresets = useMemo(() => {
    const q = elementsSearch.trim().toLowerCase();
    return ELEMENT_LIBRARY_PRESETS.filter((preset) => {
      if (currentElementsSubTab === "stickers" && preset.tab !== "stickers" && preset.id !== "bell_icon" && preset.id !== "like_badge" && preset.id !== "neon_heart" && preset.id !== "subscribe_btn") {
        return false;
      }
      if (currentElementsSubTab === "elements" && preset.tab !== "elements") {
        return false;
      }
      if (elementsCategory !== "All" && !preset.categories.includes(elementsCategory)) {
        return false;
      }
      if (q && !preset.name.toLowerCase().includes(q) && !preset.defaultText.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [currentElementsSubTab, elementsCategory, elementsSearch]);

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
    uploads: "Media Library",
    stock: "Stock Videos",
    canvas: "Settings & Canvas Size",
    text: "Add Text & Headings",
    style: "Text & Typography",
    elements: "Elements & Patterns",
    effects: "Effects & Filters",
    draw: "Effects • Draw",
    overlays: "Stickers & Overlays",
    watermark: "Effects • WM Cut",
    transitions: "Video Transitions (18)",
    voiceover: "Audio • Voiceover (30)",
    music: "Audio • Music",
    subtitles: `Text • Captions (${project.captions.length})`,
  };

  const currentTx =
    txTarget === "intro"
      ? project.transition.intro_transition
      : project.transition.outro_transition;

  const maxDur = Math.max(1, project.metadata.duration || 12);

  const subTabs: Array<{ id: StudioTab; label: string }> | null =
    activeTab === "uploads"
      ? [
          { id: "uploads", label: "Local Media" },
          { id: "music", label: "Audio" },
        ]
      : activeTab === "music" || activeTab === "voiceover"
      ? [
          { id: "music", label: "Audio" },
          { id: "voiceover", label: "Voice (30)" },
        ]
      : activeTab === "text" || activeTab === "subtitles" || activeTab === "style"
      ? [
          { id: "text", label: "Text" },
          { id: "subtitles", label: "Captions" },
          { id: "style", label: "Style" },
        ]
      : activeTab === "watermark" || activeTab === "draw"
      ? [
          { id: "watermark", label: "WM Cut" },
          { id: "draw", label: "Draw" },
        ]
      : null;

  const isElementsFamily = activeTab === "elements" || activeTab === "overlays";
  const isEffectsFamily = activeTab === "effects";
  const handleAddElementPreset = (preset: ElementLibraryPreset) => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(maxDur, Math.max(start + 5.0, start + 1.0)).toFixed(2));
    const newOv: OverlayItem = {
      id: `ov-${Date.now()}`,
      kind: "badge",
      preset_id: preset.id,
      label: preset.defaultText,
      filename: "",
      x: preset.x,
      y: preset.y,
      width: preset.width,
      opacity: 1,
      bg_color: preset.bg_color,
      text_color: preset.text_color,
      rotation: 0,
      font_family: preset.font_family,
      font_size: preset.font_size,
      bold: false,
      italic: false,
      underline: false,
      align: "center",
      bg_enabled: preset.bg_enabled,
      shadow_enabled: preset.shadow_enabled,
      shadow_color: preset.shadow_color,
      animation: "none",
      start,
      end: end > start ? end : maxDur,
    };
    onChangeOverlays([...project.overlays, newOv]);
    onSelectElementItem?.({ kind: "overlay", id: newOv.id });
  };

  const handleAddHeadingPreset = (heading: TextHeadingPreset) => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(maxDur, Math.max(start + 5.0, start + 1.0)).toFixed(2));
    const newOv: OverlayItem = {
      id: `ov-${Date.now()}`,
      kind: "badge",
      preset_id: heading.id,
      label: heading.defaultText,
      filename: "",
      x: 50,
      y: 50,
      width: Math.max(24, Math.min(62, heading.font_size)),
      opacity: 1,
      bg_color: "#181826",
      text_color: heading.text_color,
      rotation: 0,
      font_family: heading.font_family,
      font_size: heading.font_size,
      bold: heading.bold,
      italic: false,
      underline: false,
      align: "center",
      bg_enabled: false,
      shadow_enabled: true,
      shadow_color: "#000000",
      animation: "none",
      start,
      end: end > start ? end : maxDur,
    };
    onChangeOverlays([...project.overlays, newOv]);
    onSelectElementItem?.({ kind: "overlay", id: newOv.id });
  };

  const renderElementPresetThumb = (presetId: string) => {
    switch (presetId) {
      case "modern_text":
        return (
          <div className="flex flex-col items-center justify-center px-1 leading-tight">
            <span
              style={{ fontFamily: '"Pacifico", cursive' }}
              className="text-[11px] text-white drop-shadow"
            >
              Your
            </span>
            <span
              style={{ fontFamily: '"Pacifico", cursive' }}
              className="text-[11px] text-amber-400 -mt-0.5 drop-shadow"
            >
              Text Here
            </span>
            <svg viewBox="0 0 80 10" className="w-12 h-2 -mt-0.5">
              <path
                d="M6 6 Q 40 1, 74 5"
                fill="none"
                stroke="#FACC15"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        );
      case "subscribe_btn":
        return (
          <div className="flex items-center gap-0.5 bg-gradient-to-r from-red-600 to-rose-500 rounded-md px-1.5 py-1 shadow">
            <span className="text-[8px] font-extrabold tracking-wide text-white">
              SUBSCRIBE
            </span>
            <span className="w-3 h-3 rounded-full bg-amber-400 flex items-center justify-center text-[7px]">
              🔔
            </span>
          </div>
        );
      case "bell_icon":
        return (
          <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]">
            <path
              d="M32 10a16 16 0 0 0-16 16v11l-4 6h40l-4-6V26a16 16 0 0 0-16-16Z"
              fill="rgba(56,189,248,0.2)"
              stroke="#60A5FA"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M26 48a6 6 0 0 0 12 0" fill="none" stroke="#93C5FD" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="32" cy="8" r="2.5" fill="#93C5FD" />
          </svg>
        );
      case "like_badge":
        return (
          <div className="flex items-center rounded-md overflow-hidden shadow">
            <span className="bg-blue-500 px-1.5 py-1 text-[9px] text-white font-bold">👍</span>
            <span className="bg-pink-500 px-1.5 py-1 text-[8px] font-black text-white tracking-wide">
              LIKE
            </span>
          </div>
        );
      case "curved_arrow":
        return (
          <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow">
            <path
              d="M14 48 Q 20 20, 44 18"
              fill="none"
              stroke="#EF4444"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <polygon points="40,8 56,18 42,29" fill="#EF4444" />
          </svg>
        );
      case "brush_stroke":
        return (
          <svg viewBox="0 0 90 42" className="w-14 h-7">
            <path
              d="M8 15 L80 11 L75 27 L10 31 Z"
              fill="#FACC15"
              stroke="#EAB308"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M6 21 L84 18" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
          </svg>
        );
      case "lower_third":
        return (
          <div className="w-16 rounded overflow-hidden flex shadow border border-white/15">
            <div className="w-5 bg-amber-400 flex items-center justify-center text-[9px] text-slate-900 font-bold">
              👤
            </div>
            <div className="flex-1 bg-white px-1 py-1 text-left">
              <div className="text-[7px] font-bold text-slate-900 leading-none truncate">
                John Doe
              </div>
              <div className="text-[6px] text-slate-500 leading-tight truncate">
                Vlogger
              </div>
            </div>
          </div>
        );
      case "corner_frame":
        return (
          <svg viewBox="0 0 64 64" className="w-10 h-10">
            <path d="M10 22V10H22 M42 10H54V22 M54 42V54H42 M22 54H10V42" fill="none" stroke="#F8FAFC" strokeWidth="4" strokeLinecap="round" />
          </svg>
        );
      case "neon_heart":
        return (
          <svg viewBox="0 0 64 64" className="w-10 h-10 drop-shadow-[0_0_8px_rgba(236,72,153,0.75)]">
            <path
              d="M32 52 C14 40 10 28 10 21 C10 14 16 9 23 9 C28 9 31 12 32 16 C33 12 36 9 41 9 C48 9 54 14 54 21 C54 28 50 40 32 52 Z"
              fill="none"
              stroke="#EC4899"
              strokeWidth="4"
            />
          </svg>
        );
      case "sticker_fire":
        return (
          <span className="px-2 py-1 rounded-full bg-orange-600 text-white text-[8px] font-black tracking-wide shadow">
            🔥 TREND
          </span>
        );
      case "sticker_live":
        return (
          <span className="px-2 py-1 rounded bg-red-600 text-white text-[9px] font-black tracking-wider shadow">
            ● LIVE
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 rounded bg-amber-400 text-slate-900 text-[8px] font-black tracking-wide shadow">
            ★ TOP PICK
          </span>
        );
    }
  };

  return (
    <aside
      data-testid="left-inspector-panel"
      className="absolute md:static top-0 bottom-0 left-[56px] sm:left-[68px] z-40 w-[min(292px,calc(100vw-60px))] md:w-[292px] lg:w-[308px] shrink-0 border-r border-[#25253d] bg-[#141422] flex flex-col min-h-0 select-none shadow-2xl md:shadow-none"
    >
      {/* Header matching Screenshot 1 & Mockups */}
      {isEffectsFamily ? (
        <div
          data-testid="effects-subtabs"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-3.5 text-xs font-medium">
            {(
              [
                { id: "effects", label: "Effects" },
                { id: "filters", label: "Filters" },
                { id: "overlays", label: "Overlays" },
                { id: "elements", label: "Elements" },
              ] as const
            ).map((st) => {
              const act =
                (st.id === "effects" && effectsSubTab === "effects") ||
                (st.id === "filters" && effectsSubTab === "filters");
              return (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`effects-subtab-${st.id}`}
                  onClick={() => {
                    if (st.id === "overlays") {
                      onSwitchTab("overlays");
                    } else if (st.id === "elements") {
                      onSwitchTab("elements");
                    } else {
                      setEffectsSubTab(st.id);
                    }
                  }}
                  className={`relative py-2.5 transition ${
                    act ? "text-white font-semibold" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {st.label}
                  {act && (
                    <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse panel"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
        </div>
      ) : isElementsFamily ? (
        <div
          data-testid="elements-subtabs"
          className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-3.5 text-xs font-medium">
            {(
              [
                { id: "elements", label: "Elements" },
                { id: "stickers", label: "Stickers" },
                { id: "shapes", label: "Shapes" },
                { id: "overlays", label: "Overlays" },
              ] as const
            ).map((st) => {
              const act = currentElementsSubTab === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`elements-subtab-${st.id}`}
                  onClick={() => {
                    setElementsSubTab(st.id);
                    if (st.id === "overlays") {
                      onSwitchTab("overlays");
                    } else if (activeTab !== "elements") {
                      onSwitchTab("elements");
                    }
                  }}
                  className={`relative py-2.5 transition ${
                    act ? "text-white font-semibold" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {st.label}
                  {act && (
                    <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse panel"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
        </div>
      ) : subTabs ? (
        <div className="h-10 shrink-0 px-3 border-b border-[#25253d] flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 text-xs font-medium">
            {subTabs.map((st) => {
              const act = activeTab === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSwitchTab(st.id)}
                  className={`relative py-2.5 transition ${
                    act ? "text-white font-semibold" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {st.label}
                  {act && (
                    <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#6c5ce7]" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onToggleOpen}
            title="Collapse panel"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="h-10 shrink-0 px-4 border-b border-[#25253d] flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-100 truncate">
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
      )}

      {/* Body (renders directly without skeleton loader animations) */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === "stock" && (
          <StockVideosSidebar onAddVideo={onAddStockVideo} />
        )}

        {/* ==================== EFFECTS & FILTERS GALLERY ==================== */}
        {activeTab === "effects" && (
          <div data-testid="left-effects-panel" className="p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                data-testid="effects-search-input"
                value={effectsSearch}
                onChange={(e) => setEffectsSearch(e.target.value)}
                placeholder="Search effects..."
                className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none transition"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {(["All", "Basic", "Blur", "Color", "Stylize", "Retro"] as EffectCategory[]).map(
                (cat) => {
                  const act = effectsCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-testid={`effects-cat-${cat.toLowerCase()}`}
                      onClick={() => setEffectsCategory(cat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition ${
                        act
                          ? "bg-[#6c5ce7] text-white shadow"
                          : "bg-[#1e1e33] text-zinc-300 hover:bg-[#272742]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                }
              )}
              <button
                type="button"
                onClick={() => onSwitchTab("watermark")}
                className="px-2 py-1 rounded-md text-[10px] font-medium shrink-0 bg-[#1e1e33] text-zinc-400 hover:text-white border border-white/[0.06]"
              >
                WM Cut
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab("draw")}
                className="px-2 py-1 rounded-md text-[10px] font-medium shrink-0 bg-[#1e1e33] text-zinc-400 hover:text-white border border-white/[0.06]"
              >
                Draw
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {filteredEffectPresets.map((fx) => {
                const isSelectedFx =
                  selectedEffectId === fx.id ||
                  project.video_effect?.effect_id === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    data-testid={`effect-card-${fx.id}`}
                    onClick={() => onSelectEffectPreset?.(fx)}
                    className="group flex flex-col items-center text-center gap-1"
                  >
                    <div
                      className={`relative w-full aspect-square rounded-xl overflow-hidden border transition ${
                        isSelectedFx
                          ? "border-[#6c5ce7] ring-1 ring-[#6c5ce7]/60 shadow-[0_0_12px_rgba(108,92,231,0.3)]"
                          : "border-[#2a2a44] group-hover:border-[#6c5ce7]/70"
                      }`}
                    >
                      {/* Sunset silhouette miniature matching Effects preview */}
                      <div
                        style={{
                          filter: fx.cssFilter,
                        }}
                        className="w-full h-full bg-gradient-to-b from-indigo-500 via-fuchsia-500 to-amber-400 relative flex items-end justify-center"
                      >
                        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-slate-950/90 via-indigo-950/45 to-transparent" />
                        <div className="relative z-10 w-5 h-7 rounded-t-full bg-slate-950/95 mb-1.5" />
                        <div className="absolute top-2.5 w-3.5 h-3.5 rounded-full bg-amber-200/80 blur-[1px]" />
                      </div>
                      {fx.warmFlare && (
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-amber-400/20 to-rose-500/45" />
                      )}
                      {isSelectedFx && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#6c5ce7] text-white flex items-center justify-center shadow z-20">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-300 group-hover:text-white leading-tight truncate w-full">
                      {fx.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Live Color Filters Fine-Tune */}
            <div className="pt-2.5 border-t border-[#25253d] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Color Filters
                </span>
                <button
                  type="button"
                  data-testid="video-filter-reset-btn"
                  onClick={() =>
                    onChangeVideoFilter?.({
                      brightness: 100,
                      contrast: 100,
                      saturation: 100,
                      hue: 0,
                      sepia: 0,
                      blur: 0,
                    })
                  }
                  className="text-[10px] text-[#a29bfe] hover:text-white"
                >
                  Reset
                </button>
              </div>
              {(
                [
                  { key: "brightness", label: "Brightness", min: 40, max: 180, unit: "%", def: 100 },
                  { key: "contrast", label: "Contrast", min: 40, max: 180, unit: "%", def: 100 },
                  { key: "saturation", label: "Saturation", min: 0, max: 200, unit: "%", def: 100 },
                  { key: "hue", label: "Hue Shift", min: -180, max: 180, unit: "deg", def: 0 },
                ] as const
              ).map((ctrl) => {
                const vf = project.video_filter || {};
                const val = Number(vf[ctrl.key] ?? ctrl.def);
                return (
                  <label key={ctrl.key} className="block space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-zinc-400">{ctrl.label}</span>
                      <span className="font-mono text-zinc-200">
                        {val}
                        {ctrl.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      data-testid={`video-filter-${ctrl.key}`}
                      min={ctrl.min}
                      max={ctrl.max}
                      value={val}
                      onChange={(e) =>
                        onChangeVideoFilter?.({
                          ...(project.video_filter || {}),
                          [ctrl.key]: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#6c5ce7] h-1 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== ELEMENTS, STICKERS, SHAPES LIBRARY ==================== */}
        {activeTab === "elements" && (
          <div data-testid="left-elements-panel" className="p-3.5 space-y-3">
            {(currentElementsSubTab === "elements" ||
              currentElementsSubTab === "stickers") && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    data-testid="elements-search-input"
                    value={elementsSearch}
                    onChange={(e) => setElementsSearch(e.target.value)}
                    placeholder="Search elements..."
                    className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none transition"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {(
                    ["All", "Titles", "Social", "Subscribe", "Icons"] as ElementLibraryCategory[]
                  ).map((cat) => {
                    const activeCat = elementsCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        data-testid={`elements-cat-${cat.toLowerCase()}`}
                        onClick={() => setElementsCategory(cat)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium shrink-0 transition ${
                          activeCat
                            ? "bg-[#6c5ce7] text-white shadow"
                            : "bg-[#1e1e33] text-zinc-300 hover:bg-[#272742]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {filteredElementPresets.map((preset) => {
                    const isUsed = project.overlays.some(
                      (o) => o.preset_id === preset.id
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`element-preset-${preset.id}`}
                        onClick={() => handleAddElementPreset(preset)}
                        className="group flex flex-col items-center text-center gap-0.5"
                      >
                        <div
                          className={`relative w-full h-12 rounded-lg flex items-center justify-center overflow-hidden bg-[#1a1a2e] border transition p-1 ${
                            isUsed
                              ? "border-[#6c5ce7] ring-1 ring-[#6c5ce7]/50 shadow-[0_0_10px_rgba(108,92,231,0.22)]"
                              : "border-[#2a2a44] group-hover:border-[#6c5ce7]/70 group-hover:bg-[#20203a]"
                          }`}
                        >
                          {isUsed && (
                            <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#6c5ce7] text-white flex items-center justify-center shadow z-10">
                              <Check className="w-2 h-2" />
                            </span>
                          )}
                          <div className="scale-[0.82] origin-center flex items-center justify-center">
                            {renderElementPresetThumb(preset.id)}
                          </div>
                        </div>
                        <span className="text-[9px] text-zinc-300 group-hover:text-white leading-tight line-clamp-1">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {filteredElementPresets.length === 0 && (
                  <div className="py-6 text-center text-[11px] text-zinc-500">
                    No matching elements. Clear filters to view all presets.
                  </div>
                )}

                {project.overlays.length > 0 && (
                  <div className="pt-2 border-t border-[#25253d] space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      On Canvas ({project.overlays.length})
                    </div>
                    {project.overlays.map((ov) => (
                      <div
                        key={ov.id}
                        onClick={() => {
                          onSeek(ov.start);
                          onSelectElementItem?.({ kind: "overlay", id: ov.id });
                        }}
                        className="rounded-lg bg-[#1b1b2e] border border-[#2c2c48] hover:border-[#6c5ce7]/60 px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-zinc-100 truncate">
                            {ov.label}
                          </div>
                          <div className="text-[9px] font-mono text-zinc-400">
                            {formatTimecode(ov.start)}–{formatTimecode(ov.end)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeOverlays(
                              project.overlays.filter((i) => i.id !== ov.id)
                            );
                          }}
                          className="p-1 text-zinc-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {currentElementsSubTab === "shapes" && (
              <div className="space-y-3.5">
                <div className="text-[11px] text-zinc-400">
                  Create single shapes or geometric patterns, then style & animate them on the right.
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
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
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
                            ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                            : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300"
                        }`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-zinc-400">Fill</span>
                    <input
                      type="color"
                      value={shapeFill}
                      onChange={(e) => setShapeFill(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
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
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5">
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
                      className="w-full accent-[#6c5ce7]"
                    />
                  </label>
                  <label className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1.5">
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
                      className="w-full accent-[#6c5ce7]"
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
                      label: `${shapeType} (${patternType})`,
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
                    onSelectElementItem?.({ kind: "element", id: newEl.id });
                  }}
                  className="w-full py-2 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                >
                  <Shapes className="w-3.5 h-3.5" />
                  Add Shape Pattern to Canvas
                </button>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Canvas Shapes ({project.elements.length})
                  </div>
                  {project.elements.map((el) => (
                    <div
                      key={el.id}
                      onClick={() => {
                        onSeek(el.start);
                        onSelectElementItem?.({ kind: "element", id: el.id });
                      }}
                      className="rounded-lg bg-[#1b1b2e] border border-[#2c2c48] p-2 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-200 capitalize truncate">
                          {el.label || `${el.shape} (${el.pattern})`}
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
          <div className="p-3 space-y-3" data-testid="watermark-panel">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Eraser className="w-3.5 h-3.5 text-emerald-400" />
                  Watermark Cut
                  {project.watermark_removals.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-mono">
                      {project.watermark_removals.length}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  data-testid="add-wm-box-btn"
                  onClick={() =>
                    onChangeWatermarkRemovals([
                      ...project.watermark_removals,
                      {
                        id: `wm-${Date.now()}`,
                        enabled: true,
                        mode: "delogo",
                        x: 78,
                        y: 84,
                        width: 18,
                        height: 11,
                        blur_strength: 14,
                      },
                    ])
                  }
                  className="px-2 py-1 rounded-md bg-[#0075ff] hover:bg-[#1a84ff] text-[10px] font-semibold text-white flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Box
                </button>
              </div>

              {/* 1-Click Corner Remover Presets */}
              <div className="grid grid-cols-4 gap-1" data-testid="wm-corner-presets">
                {[
                  { label: "Top-L", x: 3, y: 4 },
                  { label: "Top-R", x: 79, y: 4 },
                  { label: "Bot-L", x: 3, y: 85 },
                  { label: "Bot-R", x: 79, y: 85 },
                ].map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    data-testid={`wm-preset-${c.label.toLowerCase()}`}
                    onClick={() =>
                      onChangeWatermarkRemovals([
                        ...project.watermark_removals,
                        {
                          id: `wm-${Date.now()}`,
                          enabled: true,
                          mode: "delogo",
                          x: c.x,
                          y: c.y,
                          width: 18,
                          height: 11,
                          blur_strength: 16,
                        },
                      ])
                    }
                    className="py-1 rounded bg-[#181b22] hover:bg-emerald-500/15 border border-white/[0.06] hover:border-emerald-400/50 text-[10px] font-medium text-zinc-300 hover:text-emerald-200 transition"
                  >
                    + {c.label}
                  </button>
                ))}
              </div>

              {project.watermark_removals.length === 0 && (
                <div className="rounded-lg bg-[#171a21] border border-dashed border-white/[0.08] px-2.5 py-2 text-[10px] text-zinc-400">
                  Click a corner above or <strong className="text-zinc-200">Add Box</strong>, then drag/resize over the logo on video.
                </div>
              )}

              <div className="space-y-1.5">
                {project.watermark_removals.map((wm, idx) => (
                  <div
                    key={wm.id}
                    data-testid={`wm-card-${idx}`}
                    className={`rounded-lg border p-2 space-y-1.5 transition ${
                      wm.enabled
                        ? "bg-[#1a1d24] border-emerald-500/25"
                        : "bg-[#15171d] border-white/[0.05] opacity-60"
                    }`}
                  >
                    {/* Compact Row 1: Visibility, Index, Mode, Blur/Delogo Strength, Delete */}
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <button
                        type="button"
                        title={wm.enabled ? "Hide box" : "Show box"}
                        onClick={() =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.map((item) =>
                              item.id === wm.id ? { ...item, enabled: !item.enabled } : item
                            )
                          )
                        }
                        className={`p-1 rounded ${
                          wm.enabled
                            ? "text-emerald-300 bg-emerald-500/15"
                            : "text-zinc-500 bg-white/5"
                        }`}
                      >
                        {wm.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <span className="font-mono font-semibold text-emerald-300 shrink-0">
                        #{idx + 1}
                      </span>
                      <select
                        data-testid={`wm-mode-${idx}`}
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
                        className="bg-[#111317] border border-white/10 rounded px-1 py-0.5 text-[10px] text-zinc-200 outline-none"
                      >
                        <option value="delogo">Delogo</option>
                        <option value="blur">Blur</option>
                        <option value="mosaic">Mosaic</option>
                        <option value="fill">Mask</option>
                      </select>

                      {wm.mode !== "fill" ? (
                        <div className="flex-1 flex items-center gap-1 min-w-0">
                          <input
                            type="range"
                            min={4}
                            max={36}
                            value={wm.blur_strength}
                            onChange={(e) =>
                              onChangeWatermarkRemovals(
                                project.watermark_removals.map((item) =>
                                  item.id === wm.id
                                    ? { ...item, blur_strength: Number(e.target.value) }
                                    : item
                                )
                              )
                            }
                            className="w-full accent-emerald-400 h-1 cursor-pointer"
                            title={wm.mode === "mosaic" ? "Mosaic Block Strength" : "Blur / Delogo Strength"}
                          />
                          <span className="font-mono text-[9px] text-zinc-400 w-6 text-right shrink-0">
                            {wm.blur_strength}
                          </span>
                        </div>
                      ) : (
                        <span className="flex-1 text-[9px] text-zinc-500 px-1">Solid mask</span>
                      )}

                      <button
                        type="button"
                        data-testid={`wm-delete-${idx}`}
                        onClick={() =>
                          onChangeWatermarkRemovals(
                            project.watermark_removals.filter((item) => item.id !== wm.id)
                          )
                        }
                        className="p-0.5 text-zinc-500 hover:text-rose-400 shrink-0"
                        title="Remove box"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Compact Row 2: Inline 4-Column X% Y% W% H% */}
                    <div className="grid grid-cols-4 gap-1 text-[10px] font-mono">
                      <label className="bg-[#111317] border border-white/[0.05] rounded px-1.5 py-0.5 flex items-center justify-between">
                        <span className="text-zinc-500">X</span>
                        <input
                          type="number"
                          min={0}
                          max={96}
                          value={Math.round(wm.x)}
                          onChange={(e) =>
                            onChangeWatermarkRemovals(
                              project.watermark_removals.map((item) =>
                                item.id === wm.id
                                  ? {
                                      ...item,
                                      x: Math.max(0, Math.min(100 - item.width, Number(e.target.value) || 0)),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-7 bg-transparent text-right text-white outline-none"
                        />
                      </label>
                      <label className="bg-[#111317] border border-white/[0.05] rounded px-1.5 py-0.5 flex items-center justify-between">
                        <span className="text-zinc-500">Y</span>
                        <input
                          type="number"
                          min={0}
                          max={96}
                          value={Math.round(wm.y)}
                          onChange={(e) =>
                            onChangeWatermarkRemovals(
                              project.watermark_removals.map((item) =>
                                item.id === wm.id
                                  ? {
                                      ...item,
                                      y: Math.max(0, Math.min(100 - item.height, Number(e.target.value) || 0)),
                                    }
                                  : item
                              )
                            )
                          }
                          className="w-7 bg-transparent text-right text-white outline-none"
                        />
                      </label>
                      <label className="bg-[#111317] border border-white/[0.05] rounded px-1.5 py-0.5 flex items-center justify-between">
                        <span className="text-zinc-500">W</span>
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
                          className="w-7 bg-transparent text-right text-white outline-none"
                        />
                      </label>
                      <label className="bg-[#111317] border border-white/[0.05] rounded px-1.5 py-0.5 flex items-center justify-between">
                        <span className="text-zinc-500">H</span>
                        <input
                          type="number"
                          min={4}
                          max={80}
                          value={Math.round(wm.height)}
                          onChange={(e) =>
                            onChangeWatermarkRemovals(
                              project.watermark_removals.map((item) =>
                                item.id === wm.id
                                  ? { ...item, height: Math.max(4, Math.min(80, Number(e.target.value) || 11)) }
                                  : item
                              )
                            )
                          }
                          className="w-7 bg-transparent text-right text-white outline-none"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Compact Brand Watermark Toggle */}
            <div className="border-t border-white/[0.07] pt-2.5 space-y-2">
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
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      value={project.brand_watermark.text}
                      onChange={(e) =>
                        onChangeBrandWatermark({
                          ...project.brand_watermark,
                          text: e.target.value,
                        })
                      }
                      className="flex-1 min-w-0 bg-[#1c1f26] border border-white/[0.07] rounded-md px-2 py-1 text-[11px] text-white outline-none"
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
                      className="px-2 py-1 rounded-md bg-rose-950/60 hover:bg-rose-900/60 border border-rose-700/50 text-[10px] font-medium text-rose-200 shrink-0"
                    >
                      Off
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                    <span>Opacity</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={project.brand_watermark.opacity}
                      onChange={(e) =>
                        onChangeBrandWatermark({
                          ...project.brand_watermark,
                          opacity: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#0075ff] h-1 cursor-pointer"
                    />
                    <span className="font-mono w-7 text-right">
                      {Math.round(project.brand_watermark.opacity * 100)}%
                    </span>
                  </div>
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
                      onClick={() => {
                        const presetY = pos === "top" ? 14 : pos === "center" ? 50 : 86;
                        if (activeCaption) {
                          handleUpdateCaption(activeCaption.id, {
                            position: pos,
                            pos_x: 50,
                            pos_y: presetY,
                          });
                        } else {
                          onChangeStyle({
                            ...style,
                            position: pos,
                            pos_x: 50,
                            pos_y: presetY,
                          });
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md flex items-center gap-1 text-[11px] transition ${
                        (activeCaption?.position ?? style.position) === pos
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
                    value={Math.round(activeCaption?.pos_x ?? style.pos_x)}
                    onChange={(e) => {
                      const nx = Math.max(5, Math.min(95, Number(e.target.value) || 50));
                      if (activeCaption) {
                        handleUpdateCaption(activeCaption.id, {
                          position: "custom",
                          pos_x: nx,
                          pos_y: activeCaption.pos_y ?? style.pos_y,
                        });
                      } else {
                        onChangeStyle({
                          ...style,
                          position: "custom",
                          pos_x: nx,
                        });
                      }
                    }}
                    className="w-10 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
                <label className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2 py-1 flex items-center justify-between">
                  <span className="text-zinc-500">Y%</span>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={Math.round(activeCaption?.pos_y ?? style.pos_y)}
                    onChange={(e) => {
                      const ny = Math.max(5, Math.min(95, Number(e.target.value) || 86));
                      if (activeCaption) {
                        handleUpdateCaption(activeCaption.id, {
                          position: "custom",
                          pos_x: activeCaption.pos_x ?? style.pos_x,
                          pos_y: ny,
                        });
                      } else {
                        onChangeStyle({
                          ...style,
                          position: "custom",
                          pos_y: ny,
                        });
                      }
                    }}
                    className="w-10 bg-transparent text-right text-zinc-100 outline-none"
                  />
                </label>
                <div className="bg-[#1c1f26] border border-white/[0.06] rounded-lg px-2 py-1 flex items-center justify-center gap-1 text-sky-300 truncate">
                  <Move className="w-3 h-3 shrink-0" />
                  <span className="truncate">{activeCaption ? "This Cap" : "Drag"}</span>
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
          <div className="p-4 space-y-4" data-testid="left-transitions-panel">
            {selectedCutIndex !== null && project.clips[selectedCutIndex] ? (
              <div className="rounded-xl bg-[#6c5ce7]/20 border border-[#6c5ce7]/50 p-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-[10px] text-[#c4b5fd] uppercase font-semibold">
                    Cut Transition Target
                  </div>
                  <div className="text-white font-semibold truncate">
                    {project.clips[selectedCutIndex - 1]?.label || "Prev"} →{" "}
                    {project.clips[selectedCutIndex].label}
                  </div>
                </div>
                {onClearCutIndex && (
                  <button
                    type="button"
                    onClick={onClearCutIndex}
                    className="px-2 py-1 rounded bg-[#1b1b2e] hover:bg-[#262644] text-[10px] text-zinc-300 shrink-0"
                  >
                    Intro/Outro
                  </button>
                )}
              </div>
            ) : (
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
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                18 FFmpeg xfade Transitions
              </span>
              <button
                type="button"
                onClick={() => {
                  if (selectedCutIndex !== null && project.clips[selectedCutIndex] && onChangeClips) {
                    onChangeClips(
                      project.clips.map((c, i) =>
                        i === selectedCutIndex ? { ...c, transition: "none" } : c
                      )
                    );
                  } else {
                    onChangeTransition({
                      ...project.transition,
                      ...(txTarget === "intro"
                        ? { intro_transition: "none" }
                        : { outro_transition: "none" }),
                    });
                  }
                }}
                className="text-[11px] text-zinc-400 hover:text-white"
              >
                Clear
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {VIDEO_TRANSITIONS.map((tx) => {
                const activeCutTx =
                  selectedCutIndex !== null && project.clips[selectedCutIndex]
                    ? project.clips[selectedCutIndex].transition || "none"
                    : currentTx;
                const isSelected = activeCutTx === tx.xfade;
                return (
                  <button
                    key={tx.id}
                    type="button"
                    data-testid={`left-tx-${tx.xfade}`}
                    onClick={() => {
                      if (selectedCutIndex !== null && project.clips[selectedCutIndex] && onChangeClips) {
                        onChangeClips(
                          project.clips.map((c, i) =>
                            i === selectedCutIndex
                              ? {
                                  ...c,
                                  transition: tx.xfade,
                                  transition_duration:
                                    c.transition_duration ??
                                    project.transition.duration ??
                                    0.6,
                                }
                              : c
                          )
                        );
                      } else {
                        onChangeTransition({
                          ...project.transition,
                          ...(txTarget === "intro"
                            ? { intro_transition: tx.xfade }
                            : { outro_transition: tx.xfade }),
                        });
                      }
                      onPreviewTransition(tx.xfade === "none" ? "" : tx.xfade);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      isSelected
                        ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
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

        {/* ==================== MUSIC + FREE STOCK AUDIO FINDER (#8) ==================== */}
        {activeTab === "music" && (
          <div className="p-4 space-y-4">
            {/* Free Stock Audio Search */}
            <div className="rounded-xl bg-[#1c1f26] border border-white/[0.07] p-3 space-y-2.5">
              <div className="text-xs font-semibold text-white flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-emerald-400" />
                  Free Royalty-Free Music &amp; Archive
                </span>
                <span className="text-[10px] text-[#06B6D4]">Free CC0</span>
              </div>
              <div className="flex gap-1.5">
                <div className="flex-1 bg-[#111317] border border-white/[0.07] rounded-lg px-2 py-1.5 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-zinc-500" />
                  <input
                    value={pixabayQuery}
                    onChange={(e) => setPixabayQuery(e.target.value)}
                    placeholder="Search Free Audio Archive..."
                    className="w-full bg-transparent text-xs text-white outline-none"
                  />
                </div>
                <a
                  href={`https://archive.org/details/audio?query=${encodeURIComponent(
                    pixabayQuery.trim() || "background music"
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7c4dff] text-xs font-semibold text-white flex items-center gap-1 shrink-0"
                >
                  <span>Archive</span>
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
                      source: "stock-audio-import",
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
                Import Audio / MP3 / WAV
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
                            bpm: preset.bpm,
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

            {/* Popular Sound Effects (Real WAV Audio) */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Popular Sound Effects (SFX)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {POPULAR_SFX_PRESETS.map((sfx) => {
                  const sfxKey = `sfx_${sfx.id}`;
                  const isPlayingSfx = playingAudioId === sfxKey;
                  return (
                    <div
                      key={sfx.id}
                      data-testid={`audio-sfx-card-${sfx.id}`}
                      className="rounded-xl bg-[#1c1f26] border border-white/[0.06] p-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">
                          {sfx.name}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {sfx.tag} • {sfx.duration.toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handlePlayAudioUrl(sfxKey, synthesizeSfxBlobUrl(sfx))
                          }
                          className={`px-2 py-1 rounded-lg flex items-center gap-1 text-[10px] transition ${
                            isPlayingSfx
                              ? "bg-amber-500/25 border border-amber-400/40 text-amber-200"
                              : "bg-[#111317] hover:bg-amber-500/20 text-amber-300"
                          }`}
                          title={isPlayingSfx ? "Stop SFX" : "Preview Sound Effect"}
                        >
                          {isPlayingSfx ? (
                            <Volume2 className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeMusicTracks([
                              ...project.music_tracks,
                              {
                                id: `mus-${Date.now()}`,
                                title: `${sfx.name}.wav`,
                                source: "sfx",
                                filename: "",
                                audioUrl: synthesizeSfxBlobUrl(sfx),
                                start: Number(currentTime.toFixed(2)),
                                duration: sfx.duration,
                                volume: 0.85,
                              },
                            ])
                          }
                          className="px-2 py-1 rounded-lg bg-[#6c5ce7] hover:bg-[#7c6cf0] text-[10px] font-semibold text-white"
                        >
                          + SFX
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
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

        {/* ==================== ADD TEXT & HEADINGS (H1 - H6) ==================== */}
        {activeTab === "text" && (
          <div data-testid="left-text-panel" className="p-3.5 space-y-3.5">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">
                What text do you want to add?
              </div>
              <div className="text-[11px] text-zinc-400">
                Choose Heading 1–6 or a styled text graphic to place on your video.
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                data-testid="text-search-input"
                value={textSearch}
                onChange={(e) => setTextSearch(e.target.value)}
                placeholder="Search headings & text styles..."
                className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none transition"
              />
            </div>

            <button
              type="button"
              data-testid="add-text-box-btn"
              onClick={() => handleAddHeadingPreset(TEXT_HEADING_PRESETS[0])}
              className="w-full py-2 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center justify-center gap-1.5 shadow transition"
            >
              <Type className="w-3.5 h-3.5" />
              Add Text Block
            </button>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Headings (H1 – H6)
              </div>
              <div className="space-y-1.5">
                {TEXT_HEADING_PRESETS.filter((h) => {
                  const q = textSearch.trim().toLowerCase();
                  return !q || h.label.toLowerCase().includes(q) || h.tag.toLowerCase().includes(q);
                }).map((heading) => (
                  <button
                    key={heading.id}
                    type="button"
                    data-testid={`text-heading-${heading.tag.toLowerCase()}`}
                    onClick={() => handleAddHeadingPreset(heading)}
                    className="w-full rounded-xl bg-[#1a1a2e] hover:bg-[#22223c] border border-[#2a2a44] hover:border-[#6c5ce7] px-3 py-2 flex items-center justify-between gap-2 text-left transition group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-[#6c5ce7]/20 text-[#a29bfe] font-mono text-[10px] font-bold shrink-0">
                        {heading.tag}
                      </span>
                      <span
                        style={{
                          fontFamily: `"${heading.font_family}", sans-serif`,
                          fontSize: `${heading.previewPx}px`,
                          fontWeight: heading.bold ? 700 : 500,
                          color: heading.text_color,
                        }}
                        className="truncate leading-tight"
                      >
                        {heading.label}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500 group-hover:text-zinc-300 shrink-0">
                      {heading.font_size}px +
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-[#25253d]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Styled Text Presets
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ELEMENT_LIBRARY_PRESETS.filter(
                  (p) => p.id === "modern_text" || p.id === "lower_third"
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`text-styled-${preset.id}`}
                    onClick={() => handleAddElementPreset(preset)}
                    className="rounded-xl bg-[#1a1a2e] hover:bg-[#22223c] border border-[#2a2a44] hover:border-[#6c5ce7] p-2.5 flex flex-col items-center justify-center gap-1.5 transition"
                  >
                    {renderElementPresetThumb(preset.id)}
                    <span className="text-[10px] text-zinc-300">{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              data-testid="switch-to-captions-btn"
              onClick={() => onSwitchTab("subtitles")}
              className="w-full py-2 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-[11px] text-zinc-300 hover:text-white flex items-center justify-center gap-1.5 transition"
            >
              <Languages className="w-3.5 h-3.5 text-[#a29bfe]" />
              Need speech subtitles? Open Captions
            </button>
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
                          {cap.position === "custom" && cap.pos_x != null && cap.pos_y != null && (
                            <span
                              title="Independent position (click canvas or right-click to adjust)"
                              className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-[9px] font-mono text-sky-300"
                            >
                              {Math.round(cap.pos_x)}%,{Math.round(cap.pos_y)}%
                            </span>
                          )}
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

        {/* ==================== LOCAL MEDIA LIBRARY (No Timeline Slides) ==================== */}
        {activeTab === "uploads" && (
          <div data-testid="left-media-panel" className="p-3 space-y-3">
            <input
              ref={uploadInputRef}
              type="file"
              accept="video/*,image/*,audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                importMediaFiles(e.currentTarget.files ?? []);
                e.currentTarget.value = "";
              }}
            />
            <input
              ref={(input) => {
                uploadFolderInputRef.current = input;
                input?.setAttribute("webkitdirectory", "");
              }}
              type="file"
              accept="video/*,image/*,audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                importMediaFiles(e.currentTarget.files ?? []);
                e.currentTarget.value = "";
              }}
            />

            {/* Compact Upload Bar */}
            <div
              data-testid="media-upload-dropzone"
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void importDroppedMedia(e.dataTransfer.items, e.dataTransfer.files).catch(
                  (err) => {
                    const message = (err as Error).message || "Could not read dropped media.";
                    if (onImportMediaError) onImportMediaError(message);
                    else console.error(message, err);
                  }
                );
              }}
              className="rounded-lg border border-dashed border-[#43406e] hover:border-[#6c5ce7] bg-[#19192b] px-2.5 py-2 flex items-center justify-between gap-2 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-md bg-[#24243e] text-[#a29bfe] flex items-center justify-center shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white truncate">
                    Import Media
                  </div>
                  <div className="text-[9px] text-zinc-400 truncate">
                    Drop files or browse
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="media-browse-btn"
                  onClick={() => uploadInputRef.current?.click()}
                  className="px-2 py-1 rounded bg-[#6c5ce7] hover:bg-[#5f4de0] text-white text-[10px] font-semibold transition"
                >
                  Files
                </button>
                <button
                  type="button"
                  data-testid="media-browse-folder-btn"
                  onClick={() => uploadFolderInputRef.current?.click()}
                  className="px-2 py-1 rounded bg-[#24243e] hover:bg-[#303050] border border-[#343456] text-zinc-200 text-[10px] font-semibold transition"
                >
                  Folder
                </button>
              </div>
            </div>

            <div className="bg-[#11111d] border border-[#282842] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <input
                data-testid="media-search-input"
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="Search videos, photos, audio, SFX..."
                className="w-full bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 outline-none"
              />
            </div>

            {/* Real Content Category Filter Pills */}
            <div data-testid="media-category-tabs" className="flex flex-wrap gap-1 text-[10px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "video", label: "Videos" },
                  { id: "photo", label: "Photos" },
                  { id: "music", label: "2m Audio" },
                  { id: "sfx", label: "Sound FX" },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`media-cat-${cat.id}`}
                  onClick={() => setMediaCategory(cat.id)}
                  className={`px-2 py-1 rounded-md border transition font-medium ${
                    mediaCategory === cat.id
                      ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                      : "bg-[#1a1a2c] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Compact 3-Column Small Media Asset Grid */}
            <div data-testid="media-library-grid" className="grid grid-cols-3 gap-1.5">
              {mediaLibrary
                .filter((m) => {
                  if (mediaCategory !== "all") {
                    const cat =
                      m.category ||
                      (m.kind === "image"
                        ? "photo"
                        : m.kind === "audio"
                        ? m.duration <= 4
                          ? "sfx"
                          : "music"
                        : "video");
                    if (cat !== mediaCategory) return false;
                  }
                  if (mediaSearch.trim()) {
                    return m.name.toLowerCase().includes(mediaSearch.toLowerCase());
                  }
                  return true;
                })
                .map((item) => {
                  const isUsedOnTimeline =
                    item.kind === "video"
                      ? project.clips.some(
                          (c) =>
                            c.label === item.name ||
                            (item.filename && c.filename === item.filename) ||
                            (item.url && c.localUrl === item.url)
                        )
                      : item.kind === "audio"
                      ? project.music_tracks.some((t) => t.title === item.name)
                      : project.overlays.some((o) => o.label === item.name);
                  const previewThumb =
                    item.thumbnailUrl || (item.kind === "image" ? item.url : undefined);
                  const isHoveredVideo =
                    item.kind === "video" && hoveredMediaId === item.id;
                  const videoHoverUrl =
                    item.url ||
                    (item.filename
                      ? `/api/media/uploads/${encodeURIComponent(item.filename)}`
                      : undefined);

                  if (item.kind === "audio") {
                    return (
                      <div
                        key={item.id}
                        className={`col-span-3 group flex items-center gap-1.5 px-2 py-1 rounded-md border bg-[#19192b] transition ${
                          isUsedOnTimeline
                            ? "border-[#6c5ce7] ring-1 ring-[#6c5ce7]/40"
                            : "border-[#2c2c48] hover:border-[#6c5ce7]"
                        }`}
                      >
                        {item.url ? (
                          <button
                            type="button"
                            data-testid={`media-preview-${item.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayAudioUrl(`lib_aud_${item.id}`, item.url!);
                            }}
                            title="Preview Audio / SFX"
                            className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center transition ${
                              playingAudioId === `lib_aud_${item.id}`
                                ? "bg-emerald-500 text-white"
                                : "bg-[#252540] hover:bg-[#6c5ce7] text-zinc-200"
                            }`}
                          >
                            {playingAudioId === `lib_aud_${item.id}` ? (
                              <Volume2 className="w-2.5 h-2.5" />
                            ) : (
                              <Play className="w-2.5 h-2.5 ml-0.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-5 h-5 shrink-0 rounded-full bg-[#252540] text-[#a29bfe] flex items-center justify-center">
                            <Music className="w-2.5 h-2.5" />
                          </span>
                        )}
                        <button
                          type="button"
                          data-testid={`media-card-${item.id}`}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              MEDIA_LIBRARY_DRAG_TYPE,
                              JSON.stringify(item)
                            );
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onClick={() => onAddLibraryMediaToTimeline?.(item)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-left"
                        >
                          <div className="min-w-0 flex items-center gap-1">
                            <span className="text-[10px] font-medium text-zinc-200 group-hover:text-white truncate">
                              {item.name}
                            </span>
                            <span className="px-1 rounded bg-white/[0.06] text-[8px] font-mono text-zinc-400 shrink-0">
                              {item.category === "sfx" ? "SFX" : "MP3"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[9px] font-mono text-zinc-400">
                              {formatTimecode(item.duration, false)}
                            </span>
                            {isUsedOnTimeline && (
                              <span className="w-3.5 h-3.5 rounded bg-[#6c5ce7] text-white text-[8px] flex items-center justify-center font-bold">
                                ✓
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => {
                        if (item.kind === "video") setHoveredMediaId(item.id);
                      }}
                      onMouseLeave={() => {
                        if (hoveredMediaId === item.id) setHoveredMediaId(null);
                      }}
                      className="group text-left space-y-0.5"
                    >
                      <div className="relative">
                        <button
                          type="button"
                          data-testid={`media-card-${item.id}`}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              MEDIA_LIBRARY_DRAG_TYPE,
                              JSON.stringify(item)
                            );
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onClick={() => onAddLibraryMediaToTimeline?.(item)}
                          className="w-full text-left"
                        >
                          <div
                            style={{ backgroundColor: item.bg_color || "#1c1f35" }}
                            className={`relative w-full h-11 rounded-md overflow-hidden border bg-gradient-to-br ${
                              item.gradient || "from-[#2a2750] via-[#1c233a] to-[#111322]"
                            } flex items-center justify-center transition ${
                              isUsedOnTimeline
                                ? "border-[#6c5ce7] ring-1 ring-[#6c5ce7]/50"
                                : "border-[#2c2c48] group-hover:border-[#6c5ce7]"
                            }`}
                          >
                            {isHoveredVideo && videoHoverUrl ? (
                              <video
                                data-testid={`hover-fast-video-${item.id}`}
                                src={videoHoverUrl}
                                muted
                                loop
                                playsInline
                                autoPlay
                                onLoadedMetadata={(e) => {
                                  e.currentTarget.playbackRate = 3.5;
                                }}
                                onCanPlay={(e) => {
                                  e.currentTarget.playbackRate = 3.5;
                                }}
                                className="w-full h-full object-cover"
                              />
                            ) : isHoveredVideo && item.sample_scene ? (
                              <HoverSampleVideoCanvas scene={item.sample_scene} />
                            ) : previewThumb ? (
                              <img
                                src={previewThumb}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Film className="w-3.5 h-3.5 text-white/80" />
                            )}

                            {isHoveredVideo && (
                              <span className="absolute top-0.5 left-0.5 px-1 rounded bg-emerald-500/90 text-[7px] font-bold text-slate-950">
                                3.5×
                              </span>
                            )}

                            {isUsedOnTimeline && (
                              <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded bg-[#6c5ce7] text-white text-[8px] flex items-center justify-center font-bold shadow">
                                ✓
                              </span>
                            )}
                            <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/75 text-[8px] font-mono text-zinc-200">
                              {formatTimecode(item.duration, false)}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSetMediaAsBackground?.(item);
                          }}
                          title="Set as canvas background"
                          className="absolute bottom-0.5 left-0.5 rounded bg-black/75 px-1 py-0.2 text-[8px] text-white opacity-0 group-hover:opacity-100 hover:bg-[#6c5ce7] transition"
                        >
                          BG
                        </button>
                      </div>
                      <div className="text-[9px] text-zinc-300 group-hover:text-white truncate">
                        {item.name}
                      </div>
                    </div>
                  );
                })}

              <button
                type="button"
                data-testid="media-add-more-card"
                onClick={() => uploadInputRef.current?.click()}
                className="group text-left space-y-0.5"
              >
                <div className="relative h-11 rounded-md overflow-hidden border border-dashed border-[#343456] hover:border-[#6c5ce7] bg-[#19192b] flex items-center justify-center gap-1 transition">
                  <Plus className="w-3.5 h-3.5 text-[#a29bfe]" />
                  <span className="text-[9px] text-zinc-400">Import</span>
                </div>
                <div className="text-[9px] text-zinc-400 truncate">Add File</div>
              </button>
            </div>

            <div className="border-t border-[#25253d] pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                <span>Saved Projects ({projects.length})</span>
                <button
                  type="button"
                  onClick={onCreateDemo}
                  className="text-[#a29bfe] hover:text-white normal-case font-medium"
                >
                  Load Demo
                </button>
              </div>
              {projects.length === 0 ? (
                <div className="text-[11px] text-zinc-500 py-1">
                  Browser Studio session active.
                </div>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between transition ${
                      p.id === project.id
                        ? "bg-[#6c5ce7]/20 border-[#6c5ce7]/60 text-white"
                        : "bg-[#1b1b2e] border-[#2c2c48] text-zinc-300 hover:bg-[#23233b]"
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
