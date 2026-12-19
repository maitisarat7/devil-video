import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Expand,
  Group,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Move,
  Pause,
  Play,
  RectangleHorizontal,
  Repeat,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Ungroup,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CANVAS_SIZE_PRESETS,
  CAPTION_ANIMATIONS,
  FONT_WEIGHT_VARIANTS,
  VIDEO_EFFECT_PRESETS,
  VIDEO_TRANSITIONS,
} from "../data/catalog";
import type {
  BrandWatermarkConfig,
  CanvasTransform,
  CaptionSegment,
  DrawStrokeItem,
  OverlayItem,
  Project,
  ShapeElementItem,
  SubtitleStyle,
  VideoClipItem,
  WatermarkRemovalRegion,
} from "../types/studio";
import { formatTimecode, hexToRgba } from "../utils/time";
import { drawAnimatedSampleScene } from "../utils/sampleMediaGen";
import {
  evaluateOverlayKeyframes,
  getClipSourceTime,
  getClipSpeedAt,
  getClipTimelineTime,
} from "../utils/timelineAnimation";
import type { SelectedTimelineItem } from "./BottomTimeline";
import type { StudioTab } from "./LeftRail";

interface VideoPreviewProps {
  project: Project;
  hasMainClip: boolean;
  localVideoUrl: string | null;
  currentTime: number;
  isPlaying: boolean;
  activeTab: StudioTab;
  toolMode: "select" | "hand";
  selectedItem: SelectedTimelineItem | null;
  selectedItems: SelectedTimelineItem[];
  animReplayKey: number;
  previewTx: { xfade: string; key: number } | null;
  drawTool: DrawStrokeItem["tool"];
  drawColor: string;
  drawSize: number;
  drawOpacity: number;
  onSelectItem: (item: SelectedTimelineItem | null, additive?: boolean) => void;
  onSelectAllCanvasItems: () => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onTimeUpdate: (time: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSeek: (time: number) => void;
  onDetectedDuration?: (duration: number, width: number, height: number) => void;
  onChangeStyle: (style: SubtitleStyle) => void;
  onChangeClips?: (clips: VideoClipItem[]) => void;
  onChangeCaptions: (captions: CaptionSegment[]) => void;
  onChangeCanvasTransform: (transform: CanvasTransform) => void;
  onChangeCanvasSize?: (width: number, height: number) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onAddOverlayAsNextSlide?: (overlayId: string) => void;
  onChangeDrawStrokes: (strokes: DrawStrokeItem[]) => void;
  onChangeWatermarkRemovals: (regions: WatermarkRemovalRegion[]) => void;
  onChangeBrandWatermark: (wm: BrandWatermarkConfig) => void;
}

type DragTarget =
  | { kind: "pan"; startX: number; startY: number; origX: number; origY: number }
  | { kind: "video-zoom"; startX: number; startY: number; origZoom: number }
  | { kind: "video-crop"; clipId: string; edge: "top" | "right" | "bottom" | "left"; startX: number; startY: number; origVal: number }
  | { kind: "overlay-crop"; id: string; edge: "top" | "right" | "bottom" | "left"; startX: number; startY: number; origVal: number }
  | {
      kind: "multi-move";
      startX: number;
      startY: number;
      origPositions: {
        captions: Record<string, { x: number; y: number }>;
        elements: Record<string, { x: number; y: number }>;
        overlays: Record<string, { x: number; y: number }>;
        wmCuts: Record<string, { x: number; y: number }>;
      };
    }
  | { kind: "caption"; id: string; mode: "resize" | "rotate" | "ctrl"; startX: number; startY: number; origSize: number; origRot: number }
  | { kind: "element"; id: string; mode: "resize" | "rotate" | "ctrl"; startX: number; startY: number; origW: number; origH: number; origRot: number }
  | { kind: "overlay"; id: string; mode: "resize" | "rotate" | "ctrl"; startX: number; startY: number; origW: number; origRot: number }
  | { kind: "wm_cut"; id: string; mode: "move" | "resize"; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number }
  | { kind: "brand_wm" }
  | null;

interface CanvasContextMenuState {
  clientX: number;
  clientY: number;
  target:
    | { kind: "element"; id: string }
    | { kind: "overlay"; id: string }
    | { kind: "caption"; id: string }
    | { kind: "wm_cut"; id: string }
    | { kind: "brand_wm" };
}

const ALIGN_GRID_PRESETS = [
  { label: "Top-Left", x: 14, y: 14 },
  { label: "Top-Center", x: 50, y: 14 },
  { label: "Top-Right", x: 86, y: 14 },
  { label: "Mid-Left", x: 14, y: 50 },
  { label: "Center", x: 50, y: 50 },
  { label: "Mid-Right", x: 86, y: 50 },
  { label: "Bottom-Left", x: 14, y: 86 },
  { label: "Bottom-Center", x: 50, y: 86 },
  { label: "Bottom-Right", x: 86, y: 86 },
];

function renderSingleShapeSvg(
  shape: ShapeElementItem["shape"],
  fill: string,
  stroke: string,
  key: string | number
) {
  switch (shape) {
    case "circle":
      return <circle key={key} cx="50" cy="50" r="40" fill={fill} stroke={stroke} strokeWidth="4" />;
    case "pill":
      return <rect key={key} x="6" y="22" width="88" height="56" rx="28" fill={fill} stroke={stroke} strokeWidth="4" />;
    case "star":
      return (
        <polygon
          key={key}
          points="50,6 63,35 95,38 70,59 78,91 50,74 22,91 30,59 5,38 37,35"
          fill={fill}
          stroke={stroke}
          strokeWidth="4"
        />
      );
    case "triangle":
      return <polygon key={key} points="50,8 92,88 8,88" fill={fill} stroke={stroke} strokeWidth="4" />;
    case "arrow":
      return (
        <path
          key={key}
          d="M10 42 H60 V22 L92 50 L60 78 V58 H10 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="4"
        />
      );
    case "line":
      return <line key={key} x1="6" y1="50" x2="94" y2="50" stroke={fill} strokeWidth="10" strokeLinecap="round" />;
    default:
      return <rect key={key} x="8" y="14" width="84" height="72" rx="10" fill={fill} stroke={stroke} strokeWidth="4" />;
  }
}

function renderShapePattern(el: ShapeElementItem) {
  if (el.pattern === "frame") {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
        <rect
          x="2"
          y="2"
          width="96"
          height="96"
          rx="4"
          fill="none"
          stroke={el.fill_color}
          strokeWidth="3.5"
        />
      </svg>
    );
  }
  if (el.pattern === "stripes") {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
        {[12, 32, 52, 72, 92].map((x) => (
          <rect key={x} x={x - 6} y="6" width="10" height="88" rx="4" fill={el.fill_color} stroke={el.stroke_color} strokeWidth="1.5" />
        ))}
      </svg>
    );
  }
  const cols = el.pattern === "grid_3x3" || el.pattern === "dots" ? 3 : el.pattern === "grid_2x2" ? 2 : 1;
  const rows = cols;
  if (cols === 1) {
    return (
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {renderSingleShapeSvg(el.shape, el.fill_color, el.stroke_color, "single")}
      </svg>
    );
  }
  return (
    <div
      className="w-full h-full grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cols * rows }).map((_, i) => (
        <svg key={i} viewBox="0 0 100 100" className="w-full h-full">
          {el.pattern === "dots" ? (
            <circle cx="50" cy="50" r="24" fill={el.fill_color} />
          ) : (
            renderSingleShapeSvg(el.shape, el.fill_color, el.stroke_color, i)
          )}
        </svg>
      ))}
    </div>
  );
}

const CornerHandles: React.FC<{
  label?: string;
  onCornerDown: (e: React.PointerEvent) => void;
  onRotateDown?: (e: React.PointerEvent) => void;
  onCropEdgeDown?: (edge: "top" | "right" | "bottom" | "left", e: React.PointerEvent) => void;
}> = ({ label, onCornerDown, onRotateDown, onCropEdgeDown }) => (
  <>
    {label && (
      <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#8B5CF6] text-[9px] font-mono text-white whitespace-nowrap shadow">
        {label}
      </span>
    )}
    {onRotateDown && (
      <div
        onPointerDown={onRotateDown}
        title="Drag to rotate angle (or hold Ctrl + drag)"
        className="absolute -top-5 right-1 w-4 h-4 rounded-full bg-white border border-[#8B5CF6] text-[#8B5CF6] flex items-center justify-center cursor-grab shadow z-40"
      >
        <RotateCw className="w-2.5 h-2.5" />
      </div>
    )}
    {/* 4 White Circular Corner Handles */}
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize"
      className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-[#8B5CF6] rounded-full cursor-nwse-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize"
      className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-[#8B5CF6] rounded-full cursor-nesw-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize"
      className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-[#8B5CF6] rounded-full cursor-nesw-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize"
      className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-[#8B5CF6] rounded-full cursor-nwse-resize z-40 shadow"
    />
    {/* 4 Edge Pill Handles for Crop & Focus */}
    {onCropEdgeDown && (
      <>
        <div
          data-testid="crop-handle-top"
          onPointerDown={(e) => onCropEdgeDown("top", e)}
          title="Drag down to crop top edge"
          className="absolute -top-1 left-1/2 -translate-x-1/2 w-6 h-1.5 rounded-full bg-white border border-[#8B5CF6] cursor-ns-resize z-40 shadow"
        />
        <div
          data-testid="crop-handle-bottom"
          onPointerDown={(e) => onCropEdgeDown("bottom", e)}
          title="Drag up to crop bottom edge"
          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-6 h-1.5 rounded-full bg-white border border-[#8B5CF6] cursor-ns-resize z-40 shadow"
        />
        <div
          data-testid="crop-handle-left"
          onPointerDown={(e) => onCropEdgeDown("left", e)}
          title="Drag right to crop left edge"
          className="absolute top-1/2 -left-1 -translate-y-1/2 w-1.5 h-6 rounded-full bg-white border border-[#8B5CF6] cursor-ew-resize z-40 shadow"
        />
        <div
          data-testid="crop-handle-right"
          onPointerDown={(e) => onCropEdgeDown("right", e)}
          title="Drag left to crop right edge"
          className="absolute top-1/2 -right-1 -translate-y-1/2 w-1.5 h-6 rounded-full bg-[#8B5CF6] border border-white cursor-ew-resize z-40 shadow"
        />
      </>
    )}
  </>
);

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  project,
  hasMainClip,
  localVideoUrl,
  currentTime,
  isPlaying,
  activeTab,
  toolMode,
  selectedItem,
  selectedItems,
  animReplayKey,
  previewTx,
  drawTool,
  drawColor,
  drawSize,
  drawOpacity,
  onSelectItem,
  onSelectAllCanvasItems,
  onGroupSelected,
  onUngroupSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onTimeUpdate,
  onPlayingChange,
  onSeek,
  onDetectedDuration,
  onChangeStyle,
  onChangeClips,
  onChangeCaptions,
  onChangeCanvasTransform,
  onChangeCanvasSize,
  onChangeElements,
  onChangeOverlays,
  onAddOverlayAsNextSlide,
  onChangeDrawStrokes,
  onChangeWatermarkRemovals,
  onChangeBrandWatermark,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayVideoRefs = useRef(new Map<string, HTMLVideoElement>());
  const sampleCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [vidNativeDur, setVidNativeDur] = useState<number | null>(null);
  const [stageHeight, setStageHeight] = useState(400);
  const [muted, setMuted] = useState(false);
  const [loopTrim, setLoopTrim] = useState(false);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [activeStroke, setActiveStroke] = useState<DrawStrokeItem | null>(null);
  const [captionSelectedOnCanvas, setCaptionSelectedOnCanvas] = useState(false);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [edgeToEdge, setEdgeToEdge] = useState(true);
  const [customCanvasMode, setCustomCanvasMode] = useState(false);
  const [customW, setCustomW] = useState(() => String(project.metadata.width || 1920));
  const [customH, setCustomH] = useState(() => String(project.metadata.height || 1080));

  const playheadRef = useRef(currentTime);
  const lastPlayEmitRef = useRef(currentTime);
  const suppressSeekUpdateRef = useRef(false);
  const prevClipIdRef = useRef<string | null>(null);
  const prevIsPlayingVideoRef = useRef(isPlaying);
  const prevIsPlayingRafRef = useRef(isPlaying);
  const loopTrimRef = useRef(loopTrim);
  loopTrimRef.current = loopTrim;
  const trimStartRef = useRef(project.trim_start || 0);
  trimStartRef.current = project.trim_start || 0;

  if (!isPlaying || Math.abs(currentTime - playheadRef.current) > 0.25) {
    playheadRef.current = currentTime;
    if (!isPlaying) {
      lastPlayEmitRef.current = currentTime;
    }
  }

  const isSelected = (kind: SelectedTimelineItem["kind"], id: string) =>
    (selectedItem?.kind === kind && selectedItem?.id === id) ||
    selectedItems.some((s) => s.kind === kind && s.id === id);

  const activeClip = useMemo(() => {
    if (!project.clips || project.clips.length === 0) return null;
    return (
      project.clips.find(
        (c) => currentTime >= c.start && currentTime < c.start + c.duration
      ) ?? project.clips[project.clips.length - 1]
    );
  }, [project.clips, currentTime]);

  const videoSrc = useMemo(() => {
    if (activeClip) {
      if (activeClip.source_url) return activeClip.source_url;
      if (activeClip.localUrl) return activeClip.localUrl;
      if (activeClip.filename) {
        return `/api/media/uploads/${encodeURIComponent(activeClip.filename)}`;
      }
      return null;
    }
    if (localVideoUrl) return localVideoUrl;
    if (project.active_filename) {
      return `/api/media/uploads/${encodeURIComponent(project.active_filename)}`;
    }
    return null;
  }, [activeClip, localVideoUrl, project.active_filename]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageHeight(entry.contentRect.height || 400);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [contextMenu]);

  useEffect(() => {
    setVidNativeDur(null);
  }, [videoSrc]);

  const effectiveSourceDur = videoSrc
    ? vidNativeDur && Number.isFinite(vidNativeDur) && vidNativeDur > 0
      ? vidNativeDur
      : activeClip?.source_duration ?? Infinity
    : activeClip?.sample_scene
    ? activeClip.source_duration ?? activeClip.duration
    : 0;
  const clipTimelineSec = activeClip
    ? Math.max(0, currentTime - activeClip.start)
    : currentTime;
  const clipLocalSec = activeClip
    ? getClipSourceTime(activeClip, clipTimelineSec)
    : currentTime;
  const clipStillWithinWindow = activeClip
    ? clipTimelineSec < Math.max(0.05, activeClip.duration) - 0.015
    : true;
  const videoStillActive = Boolean(
    (videoSrc || activeClip?.sample_scene) &&
      clipStillWithinWindow &&
      clipLocalSec < Math.max(0.05, effectiveSourceDur) - 0.04
  );

  // Draw real animated built-in sample scene onto stage canvas when sample_scene is active
  useEffect(() => {
    const cvs = sampleCanvasRef.current;
    if (!cvs || videoSrc || !activeClip?.sample_scene || !videoStillActive) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    drawAnimatedSampleScene(
      ctx,
      activeClip.sample_scene,
      clipLocalSec,
      cvs.width,
      cvs.height
    );
  }, [videoSrc, activeClip?.sample_scene, videoStillActive, clipLocalSec]);

  const safePlayVideo = (vid: HTMLVideoElement) => {
    vid.play().catch((err: unknown) => {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError") {
        vid.muted = true;
        setMuted(true);
        vid.play().catch(() => undefined);
      }
      // Do not flip isPlaying to false on buffering/cross-origin errors so timeline RAF fallback continues playing cleanly
    });
  };

  useEffect(() => {
    const justStarted = isPlaying && !prevIsPlayingVideoRef.current;
    prevIsPlayingVideoRef.current = isPlaying;
    const vid = videoRef.current;
    if (!vid || !videoSrc) return;
    if (isPlaying) {
      const startFloor = project.trim_start || 0;
      const endCeil = trimEnd || project.metadata.duration || vid.duration || 5;
      if (justStarted && (currentTime >= endCeil - 0.05 || currentTime < startFloor)) {
        const clipStart = activeClip?.start ?? 0;
        const sourceTime = activeClip
          ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
          : Math.max(0, startFloor - clipStart);
        suppressSeekUpdateRef.current = true;
        vid.currentTime = sourceTime;
        playheadRef.current = startFloor;
        lastPlayEmitRef.current = startFloor;
        onTimeUpdate(startFloor);
      }
      if (videoStillActive) {
        safePlayVideo(vid);
      } else {
        vid.pause();
      }
    } else {
      vid.pause();
    }
  }, [isPlaying, videoSrc, videoStillActive, onPlayingChange]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !videoSrc || vid.readyState < 1) return;
    const clipId = activeClip?.id ?? null;
    const clipSwitched = prevClipIdRef.current !== clipId;
    prevClipIdRef.current = clipId;

    const clipStart = activeClip?.start ?? 0;
    const timelineRelTime = Math.max(0, currentTime - clipStart);
    const relTime = activeClip
      ? getClipSourceTime(activeClip, timelineRelTime)
      : timelineRelTime;
    vid.playbackRate = activeClip
      ? getClipSpeedAt(activeClip, timelineRelTime)
      : 1;
    const maxVid = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : Infinity;
    const threshold = isPlaying ? (clipSwitched ? 0.12 : 0.65) : 0.04;

    if (
      Math.abs(vid.currentTime - relTime) > threshold &&
      (!isPlaying || relTime < maxVid - 0.05)
    ) {
      suppressSeekUpdateRef.current = true;
      vid.currentTime = Math.min(relTime, maxVid);
      window.setTimeout(() => {
        suppressSeekUpdateRef.current = false;
      }, 150);
      if (isPlaying) {
        lastPlayEmitRef.current = currentTime;
      }
    }
  }, [currentTime, isPlaying, videoSrc, activeClip]);

  useEffect(() => {
    for (const overlay of project.overlays) {
      if (overlay.kind !== "video") continue;
      const video = overlayVideoRefs.current.get(overlay.id);
      if (!video) continue;

      if (currentTime < overlay.start || currentTime > overlay.end) {
        video.pause();
        continue;
      }

      const overlayTime = currentTime - overlay.start;
      if (Math.abs(video.currentTime - overlayTime) > (isPlaying ? 0.3 : 0.04)) {
        video.currentTime = overlayTime;
      }
      if (isPlaying) {
        video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    }
  }, [currentTime, isPlaying, project.overlays]);

  useEffect(() => {
    const justStarted = isPlaying && !prevIsPlayingRafRef.current;
    prevIsPlayingRafRef.current = isPlaying;
    if (!isPlaying) return;
    const endCeilInit = project.trim_end || project.metadata.duration || 5;
    const startFloorInit = trimStartRef.current;
    if (justStarted && (playheadRef.current >= endCeilInit - 0.05 || playheadRef.current < startFloorInit)) {
      playheadRef.current = startFloorInit;
      lastPlayEmitRef.current = startFloorInit;
      onTimeUpdate(startFloorInit);
    } else if (playheadRef.current >= endCeilInit) {
      if (loopTrimRef.current) {
        playheadRef.current = startFloorInit;
        lastPlayEmitRef.current = startFloorInit;
        onTimeUpdate(startFloorInit);
      } else {
        playheadRef.current = endCeilInit;
        lastPlayEmitRef.current = endCeilInit;
        onTimeUpdate(endCeilInit);
        onPlayingChange(false);
        return;
      }
    }

    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const v = videoRef.current;
      const nativeVideoDriving = Boolean(
        videoSrc && videoStillActive && v && !v.paused && v.readyState >= 2 && !v.error
      );
      if (nativeVideoDriving) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const endCeil = project.trim_end || project.metadata.duration || 5;
      const startFloor = trimStartRef.current;
      let next = playheadRef.current + dt;
      if (next >= endCeil) {
        if (loopTrimRef.current) {
          next = startFloor;
        } else {
          playheadRef.current = endCeil;
          lastPlayEmitRef.current = endCeil;
          onTimeUpdate(endCeil);
          onPlayingChange(false);
          return;
        }
      }
      playheadRef.current = next;
      lastPlayEmitRef.current = next;
      onTimeUpdate(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    videoSrc,
    videoStillActive,
    isPlaying,
    project.trim_end,
    project.metadata.duration,
    onTimeUpdate,
    onPlayingChange,
  ]);

  const handleTogglePlay = () => {
    const startFloor = project.trim_start || 0;
    const endCeil = trimEnd || project.metadata.duration || 5;
    if (!isPlaying && (currentTime >= endCeil - 0.05 || currentTime < startFloor)) {
      playheadRef.current = startFloor;
      lastPlayEmitRef.current = startFloor;
      onSeek(startFloor);
      if (videoRef.current) {
        const clipStart = activeClip?.start ?? 0;
        suppressSeekUpdateRef.current = true;
        videoRef.current.currentTime = activeClip
          ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
          : Math.max(0, startFloor - clipStart);
      }
    }
    onPlayingChange(!isPlaying);
  };

  const handleStopPlayback = () => {
    const startFloor = project.trim_start || 0;
    onPlayingChange(false);
    if (videoRef.current) {
      videoRef.current.pause();
      const clipStart = activeClip?.start ?? 0;
      suppressSeekUpdateRef.current = true;
      videoRef.current.currentTime = activeClip
        ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
        : Math.max(0, startFloor - clipStart);
    }
    overlayVideoRefs.current.forEach((ovVid) => {
      ovVid.pause();
    });
    playheadRef.current = startFloor;
    lastPlayEmitRef.current = startFloor;
    onSeek(startFloor);
  };

  const toStagePct = (clientX: number, clientY: number): [number, number] => {
    const el = stageRef.current;
    if (!el) return [50, 50];
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return [Number(xPct.toFixed(1)), Number(yPct.toFixed(1))];
  };

  const startMultiMove = (
    e: React.PointerEvent,
    clickedKind: SelectedTimelineItem["kind"],
    clickedId: string
  ) => {
    const alreadyInMulti = selectedItems.some(
      (s) => s.kind === clickedKind && s.id === clickedId
    );
    let activeList: SelectedTimelineItem[];
    if (e.shiftKey || e.ctrlKey) {
      onSelectItem({ kind: clickedKind, id: clickedId }, true);
      activeList = alreadyInMulti
        ? selectedItems
        : [...selectedItems, { kind: clickedKind, id: clickedId }];
    } else if (alreadyInMulti && selectedItems.length > 1) {
      activeList = selectedItems;
    } else {
      onSelectItem({ kind: clickedKind, id: clickedId }, false);
      // Also expand if item has a group_id
      let gid: string | null | undefined = null;
      if (clickedKind === "element") {
        gid = project.elements.find((x) => x.id === clickedId)?.group_id;
      } else if (clickedKind === "overlay") {
        gid = project.overlays.find((x) => x.id === clickedId)?.group_id;
      } else if (clickedKind === "caption") {
        gid = project.captions.find((x) => x.id === clickedId)?.group_id ?? project.subtitle_style.group_id;
      }
      if (gid) {
        activeList = [
          ...project.elements.filter((x) => x.group_id === gid).map((x) => ({ kind: "element" as const, id: x.id })),
          ...project.overlays.filter((x) => x.group_id === gid).map((x) => ({ kind: "overlay" as const, id: x.id })),
          ...project.captions.filter((x) => x.group_id === gid).map((x) => ({ kind: "caption" as const, id: x.id })),
        ];
      } else {
        activeList = [{ kind: clickedKind, id: clickedId }];
      }
    }

    const origElements: Record<string, { x: number; y: number }> = {};
    const origOverlays: Record<string, { x: number; y: number }> = {};
    const origWm: Record<string, { x: number; y: number }> = {};
    const origCaptions: Record<string, { x: number; y: number }> = {};

    const resolveCapPos = (cap: CaptionSegment) => {
      if (cap.pos_x != null && cap.pos_y != null && (cap.position ?? "custom") === "custom") {
        return { x: cap.pos_x, y: cap.pos_y };
      }
      const pos = cap.position ?? project.subtitle_style.position;
      if (pos === "custom") {
        return { x: project.subtitle_style.pos_x, y: project.subtitle_style.pos_y };
      }
      return {
        x: 50,
        y: pos === "top" ? 14 : pos === "center" ? 50 : 86,
      };
    };

    for (const s of activeList) {
      if (s.kind === "element") {
        const el = project.elements.find((item) => item.id === s.id);
        if (el) origElements[el.id] = { x: el.x, y: el.y };
      } else if (s.kind === "overlay") {
        const ov = project.overlays.find((item) => item.id === s.id);
        if (ov) origOverlays[ov.id] = { x: ov.x, y: ov.y };
      } else if (s.kind === "caption") {
        const cap = project.captions.find((item) => item.id === s.id);
        if (cap) origCaptions[cap.id] = resolveCapPos(cap);
      }
    }

    if (clickedKind === "element" && !origElements[clickedId]) {
      const el = project.elements.find((item) => item.id === clickedId);
      if (el) origElements[el.id] = { x: el.x, y: el.y };
    }
    if (clickedKind === "overlay" && !origOverlays[clickedId]) {
      const ov = project.overlays.find((item) => item.id === clickedId);
      if (ov) origOverlays[ov.id] = { x: ov.x, y: ov.y };
    }
    if (clickedKind === "caption" && !origCaptions[clickedId]) {
      const cap = project.captions.find((item) => item.id === clickedId);
      if (cap) origCaptions[cap.id] = resolveCapPos(cap);
    }

    setDragTarget({
      kind: "multi-move",
      startX: e.clientX,
      startY: e.clientY,
      origPositions: {
        captions: origCaptions,
        elements: origElements,
        overlays: origOverlays,
        wmCuts: origWm,
      },
    });
  };

  useEffect(() => {
    if (!dragTarget) return;

    const onMove = (e: PointerEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      if (dragTarget.kind === "pan") {
        const dx = ((e.clientX - dragTarget.startX) / rect.width) * 100;
        const dy = ((e.clientY - dragTarget.startY) / rect.height) * 100;
        onChangeCanvasTransform({
          ...project.canvas_transform,
          pan_x: Math.max(-50, Math.min(50, Number((dragTarget.origX + dx).toFixed(1)))),
          pan_y: Math.max(-50, Math.min(50, Number((dragTarget.origY + dy).toFixed(1)))),
        });
        return;
      }

      if (dragTarget.kind === "video-zoom") {
        const dScale = ((e.clientX - dragTarget.startX) + (e.clientY - dragTarget.startY)) * 0.004;
        const nextZoom = Math.max(0.5, Math.min(3.0, Number((dragTarget.origZoom + dScale).toFixed(2))));
        onChangeCanvasTransform({
          ...project.canvas_transform,
          zoom: nextZoom,
        });
        return;
      }

      if (dragTarget.kind === "video-crop" && onChangeClips) {
        const dx = ((e.clientX - dragTarget.startX) / rect.width) * 100;
        const dy = ((e.clientY - dragTarget.startY) / rect.height) * 100;
        const delta =
          dragTarget.edge === "left"
            ? dx
            : dragTarget.edge === "right"
            ? -dx
            : dragTarget.edge === "top"
            ? dy
            : -dy;
        const nextEdgeVal = Math.max(0, Math.min(45, Math.round(dragTarget.origVal + delta)));
        onChangeClips(
          project.clips.map((c) =>
            c.id === dragTarget.clipId
              ? {
                  ...c,
                  crop: {
                    top: c.crop?.top ?? 0,
                    right: c.crop?.right ?? 0,
                    bottom: c.crop?.bottom ?? 0,
                    left: c.crop?.left ?? 0,
                    [dragTarget.edge]: nextEdgeVal,
                  },
                }
              : c
          )
        );
        return;
      }

      if (dragTarget.kind === "overlay-crop") {
        const dx = ((e.clientX - dragTarget.startX) / rect.width) * 100;
        const dy = ((e.clientY - dragTarget.startY) / rect.height) * 100;
        const delta =
          dragTarget.edge === "left"
            ? dx
            : dragTarget.edge === "right"
            ? -dx
            : dragTarget.edge === "top"
            ? dy
            : -dy;
        const nextEdgeVal = Math.max(0, Math.min(45, Math.round(dragTarget.origVal + delta)));
        onChangeOverlays(
          project.overlays.map((ov) =>
            ov.id === dragTarget.id
              ? {
                  ...ov,
                  crop: {
                    top: ov.crop?.top ?? 0,
                    right: ov.crop?.right ?? 0,
                    bottom: ov.crop?.bottom ?? 0,
                    left: ov.crop?.left ?? 0,
                    [dragTarget.edge]: nextEdgeVal,
                  },
                }
              : ov
          )
        );
        return;
      }

      const dxPx = "startX" in dragTarget ? e.clientX - dragTarget.startX : 0;
      const dyPx = "startY" in dragTarget ? e.clientY - dragTarget.startY : 0;
      const dxPct = (dxPx / rect.width) * 100;
      const dyPct = (dyPx / rect.height) * 100;

      if (dragTarget.kind === "multi-move") {
        const { elements: origEl, overlays: origOv, captions: origCaps } = dragTarget.origPositions;
        if (Object.keys(origEl).length > 0) {
          onChangeElements(
            project.elements.map((item) => {
              const orig = origEl[item.id];
              if (!orig) return item;
              return {
                ...item,
                x: Math.max(0, Math.min(100, Number((orig.x + dxPct).toFixed(1)))),
                y: Math.max(0, Math.min(100, Number((orig.y + dyPct).toFixed(1)))),
              };
            })
          );
        }
        if (Object.keys(origOv).length > 0) {
          onChangeOverlays(
            project.overlays.map((item) => {
              const orig = origOv[item.id];
              if (!orig) return item;
              return {
                ...item,
                x: Math.max(0, Math.min(100, Number((orig.x + dxPct).toFixed(1)))),
                y: Math.max(0, Math.min(100, Number((orig.y + dyPct).toFixed(1)))),
              };
            })
          );
        }
        if (Object.keys(origCaps).length > 0) {
          onChangeCaptions(
            project.captions.map((cap) => {
              const orig = origCaps[cap.id];
              if (!orig) return cap;
              return {
                ...cap,
                position: "custom",
                pos_x: Math.max(5, Math.min(95, Number((orig.x + dxPct).toFixed(1)))),
                pos_y: Math.max(5, Math.min(95, Number((orig.y + dyPct).toFixed(1)))),
              };
            })
          );
        }
        return;
      }

      const [x, y] = toStagePct(e.clientX, e.clientY);

      if (dragTarget.kind === "caption") {
        if (dragTarget.mode === "resize" || (dragTarget.mode === "ctrl" && e.ctrlKey)) {
          const nextSize = Math.max(14, Math.min(72, Math.round(dragTarget.origSize + dxPx * 0.25)));
          const nextRot = e.ctrlKey
            ? Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dyPx * 0.6)))
            : dragTarget.origRot;
          onChangeStyle({
            ...project.subtitle_style,
            font_size: nextSize,
          });
          if (e.ctrlKey) {
            onChangeCaptions(
              project.captions.map((cap) =>
                cap.id === dragTarget.id ? { ...cap, rotation: nextRot } : cap
              )
            );
          }
        } else if (dragTarget.mode === "rotate") {
          const nextRot = Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dxPx * 0.7)));
          onChangeCaptions(
            project.captions.map((cap) =>
              cap.id === dragTarget.id ? { ...cap, rotation: nextRot } : cap
            )
          );
        }
      } else if (dragTarget.kind === "element") {
        if (dragTarget.mode === "resize" || (dragTarget.mode === "ctrl" && e.ctrlKey)) {
          const nextW = Math.max(4, Math.min(100, Number((dragTarget.origW + dxPx * 0.22).toFixed(1))));
          const nextH = Math.max(4, Math.min(100, Number((dragTarget.origH + dyPx * 0.22).toFixed(1))));
          const nextRot = e.ctrlKey
            ? Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dxPx * 0.5)))
            : dragTarget.origRot;
          onChangeElements(
            project.elements.map((item) =>
              item.id === dragTarget.id
                ? { ...item, width: nextW, height: nextH, rotation: nextRot }
                : item
            )
          );
        } else if (dragTarget.mode === "rotate") {
          const nextRot = Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dxPx * 0.7)));
          onChangeElements(
            project.elements.map((item) =>
              item.id === dragTarget.id ? { ...item, rotation: nextRot } : item
            )
          );
        }
      } else if (dragTarget.kind === "overlay") {
        if (dragTarget.mode === "resize" || (dragTarget.mode === "ctrl" && e.ctrlKey)) {
          const nextW = Math.max(6, Math.min(100, Number((dragTarget.origW + dxPx * 0.2).toFixed(1))));
          const nextRot = e.ctrlKey
            ? Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dyPx * 0.5)))
            : dragTarget.origRot;
          onChangeOverlays(
            project.overlays.map((item) =>
              item.id === dragTarget.id
                ? { ...item, width: nextW, rotation: nextRot }
                : item
            )
          );
        } else if (dragTarget.mode === "rotate") {
          const nextRot = Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dxPx * 0.7)));
          onChangeOverlays(
            project.overlays.map((item) =>
              item.id === dragTarget.id ? { ...item, rotation: nextRot } : item
            )
          );
        }
      } else if (dragTarget.kind === "wm_cut") {
        const z = project.canvas_transform.zoom || 1;
        const zDxPct = dxPct / z;
        const zDyPct = dyPct / z;
        if (dragTarget.mode === "resize") {
          const nextW = Math.max(4, Math.min(95 - dragTarget.origX, Number((dragTarget.origW + zDxPct).toFixed(1))));
          const nextH = Math.max(4, Math.min(95 - dragTarget.origY, Number((dragTarget.origH + zDyPct).toFixed(1))));
          onChangeWatermarkRemovals(
            project.watermark_removals.map((item) =>
              item.id === dragTarget.id ? { ...item, width: nextW, height: nextH } : item
            )
          );
        } else {
          onChangeWatermarkRemovals(
            project.watermark_removals.map((item) =>
              item.id === dragTarget.id
                ? {
                    ...item,
                    x: Math.max(0, Math.min(100 - item.width, Number((dragTarget.origX + zDxPct).toFixed(1)))),
                    y: Math.max(0, Math.min(100 - item.height, Number((dragTarget.origY + zDyPct).toFixed(1)))),
                  }
                : item
            )
          );
        }
      } else if (dragTarget.kind === "brand_wm") {
        onChangeBrandWatermark({ ...project.brand_watermark, x, y });
      }
    };

    const onUp = () => setDragTarget(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [
    dragTarget,
    project.canvas_transform,
    project.clips,
    project.subtitle_style,
    project.captions,
    project.elements,
    project.overlays,
    project.watermark_removals,
    project.brand_watermark,
    onChangeCanvasTransform,
    onChangeClips,
    onChangeStyle,
    onChangeCaptions,
    onChangeElements,
    onChangeOverlays,
    onChangeWatermarkRemovals,
    onChangeBrandWatermark,
  ]);

  const activeCaptions = useMemo(() => {
    return project.captions.filter(
      (cap) => currentTime >= cap.start && currentTime <= cap.end
    );
  }, [project.captions, currentTime]);

  const visibleElements = useMemo(
    () => project.elements.filter((el) => currentTime >= el.start && currentTime <= el.end),
    [project.elements, currentTime]
  );

  const visibleOverlays = useMemo(
    () => project.overlays.filter((ov) => currentTime >= ov.start && currentTime <= ov.end),
    [project.overlays, currentTime]
  );

  const visibleStrokes = useMemo(
    () => [
      ...project.draw_strokes.filter((s) => currentTime >= s.start && currentTime <= s.end),
      ...(activeStroke ? [activeStroke] : []),
    ],
    [project.draw_strokes, currentTime, activeStroke]
  );

  const style = project.subtitle_style;
  const refVideoHeight = project.metadata.height || 720;
  const scaleFactor = Math.max(0.25, stageHeight / refVideoHeight);
  const scaledFontSize = Math.max(12, Math.round(style.font_size * scaleFactor));
  const scaledMarginV = Math.round(style.margin_v * scaleFactor);

  const weightMeta =
    FONT_WEIGHT_VARIANTS.find((w) => w.id === style.font_weight) ??
    FONT_WEIGHT_VARIANTS[1];
  const resolvedWeight = style.bold
    ? Math.max(700, weightMeta.cssWeight)
    : weightMeta.cssWeight;
  const resolvedItalic = style.italic || weightMeta.cssStyle === "italic";

  const animMeta =
    CAPTION_ANIMATIONS.find((a) => a.id === style.animation) ??
    CAPTION_ANIMATIONS[0];
  const animDurationMs = Math.round((style.animation_duration || 0.35) * 1000);

  const trimEnd = project.trim_end || project.metadata.duration || 5;

  // High-frequency watcher while a real <video> clip is playing so cropped clip boundaries
  // stop or transition to the next slide cleanly without overshooting into the full uncropped video
  useEffect(() => {
    if (!isPlaying || !videoSrc || !videoStillActive) return;
    let rafId = 0;
    const checkClipBounds = () => {
      const v = videoRef.current;
      if (v && !v.paused && !v.seeking && !suppressSeekUpdateRef.current) {
        const clipStart = activeClip?.start ?? 0;
        const clipEnd = activeClip ? activeClip.start + activeClip.duration : trimEnd;
        const stopBoundary = Math.min(clipEnd, trimEnd);
        const clipOffset = activeClip
          ? getClipTimelineTime(activeClip, v.currentTime)
          : v.currentTime;
        const t = clipStart + clipOffset;
        if (t >= stopBoundary - 0.015) {
          if (clipEnd < trimEnd - 0.03) {
            v.pause();
            const nextT = Number((clipEnd + 0.005).toFixed(3));
            playheadRef.current = nextT;
            lastPlayEmitRef.current = nextT;
            onTimeUpdate(nextT);
            return;
          }
          const startFloor = project.trim_start || 0;
          if (loopTrimRef.current) {
            suppressSeekUpdateRef.current = true;
            v.currentTime = activeClip
              ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
              : Math.max(0, startFloor - clipStart);
            window.setTimeout(() => {
              suppressSeekUpdateRef.current = false;
            }, 150);
            playheadRef.current = startFloor;
            lastPlayEmitRef.current = startFloor;
            onTimeUpdate(startFloor);
          } else {
            v.pause();
            suppressSeekUpdateRef.current = true;
            v.currentTime = activeClip
              ? getClipSourceTime(activeClip, Math.max(0, stopBoundary - clipStart))
              : Math.max(0, stopBoundary - clipStart);
            window.setTimeout(() => {
              suppressSeekUpdateRef.current = false;
            }, 150);
            playheadRef.current = stopBoundary;
            lastPlayEmitRef.current = stopBoundary;
            onTimeUpdate(stopBoundary);
            onPlayingChange(false);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(checkClipBounds);
    };
    rafId = requestAnimationFrame(checkClipBounds);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    videoSrc,
    videoStillActive,
    activeClip,
    trimEnd,
    project.trim_start,
    onTimeUpdate,
    onPlayingChange,
  ]);
  const txDuration = project.transition.duration || 0.6;

  const activeTx = useMemo(() => {
    if (previewTx) {
      if (!previewTx.xfade || previewTx.xfade === "none") return null;
      const found = VIDEO_TRANSITIONS.find((t) => t.xfade === previewTx.xfade);
      if (found && found.cssClass) return { cssClass: found.cssClass, key: `pv-${previewTx.key}` };
      return null;
    }
    const cutMatch = project.clips.find(
      (c, i) =>
        i > 0 &&
        c.transition &&
        c.transition !== "none" &&
        currentTime >= c.start &&
        currentTime <= c.start + (c.transition_duration || txDuration)
    );
    if (cutMatch) {
      const found = VIDEO_TRANSITIONS.find((t) => t.xfade === cutMatch.transition);
      if (found && found.cssClass) return { cssClass: found.cssClass, key: `cut-${cutMatch.id}` };
    }
    if (
      project.transition.intro_transition !== "none" &&
      currentTime >= project.trim_start &&
      currentTime <= project.trim_start + txDuration
    ) {
      const found = VIDEO_TRANSITIONS.find(
        (t) => t.xfade === project.transition.intro_transition
      );
      if (found && found.cssClass) return { cssClass: found.cssClass, key: `in-${found.xfade}` };
    }
    if (
      project.transition.outro_transition !== "none" &&
      currentTime >= trimEnd - txDuration &&
      currentTime <= trimEnd
    ) {
      const found = VIDEO_TRANSITIONS.find(
        (t) => t.xfade === project.transition.outro_transition
      );
      if (found && found.cssClass) return { cssClass: found.cssClass, key: `out-${found.xfade}` };
    }
    return null;
  }, [previewTx, project.clips, project.transition, project.trim_start, trimEnd, currentTime, txDuration]);

  const outlineShadow =
    style.outline_width > 0
      ? `${style.outline_width}px 0 0 ${style.outline_color}, -${style.outline_width}px 0 0 ${style.outline_color}, 0 ${style.outline_width}px 0 ${style.outline_color}, 0 -${style.outline_width}px 0 ${style.outline_color}, 0 2px 6px rgba(0,0,0,0.8)`
      : "0 2px 6px rgba(0,0,0,0.7)";

  const aspectRatioNum =
    project.metadata.width && project.metadata.height
      ? project.metadata.width / project.metadata.height
      : 16 / 9;
  const aspectRatio =
    project.metadata.width && project.metadata.height
      ? `${project.metadata.width} / ${project.metadata.height}`
      : "16 / 9";

  const bgOverlays = visibleOverlays.filter(
    (ov) =>
      (ov.kind === "image" || ov.kind === "video") &&
      Boolean(ov.is_background)
  );
  const fgOverlays = visibleOverlays;
  const activeCanvasPresetId =
    CANVAS_SIZE_PRESETS.find(
      (p) =>
        p.width === project.metadata.width &&
        p.height === project.metadata.height
    )?.id ?? "custom";

  const isDrawMode = activeTab === "draw";
  const zoom = project.canvas_transform.zoom || 1.0;

  // Context Menu Position & Layering Helpers
  const getTargetCoords = (): { x: number; y: number; groupId?: string | null } => {
    if (!contextMenu) return { x: 50, y: 50 };
    const t = contextMenu.target;
    if (t.kind === "element") {
      const el = project.elements.find((i) => i.id === t.id);
      return { x: el?.x ?? 50, y: el?.y ?? 50, groupId: el?.group_id };
    }
    if (t.kind === "overlay") {
      const ov = project.overlays.find((i) => i.id === t.id);
      return { x: ov?.x ?? 50, y: ov?.y ?? 50, groupId: ov?.group_id };
    }
    if (t.kind === "wm_cut") {
      const wm = project.watermark_removals.find((i) => i.id === t.id);
      return { x: wm?.x ?? 75, y: wm?.y ?? 80, groupId: wm?.group_id };
    }
    if (t.kind === "brand_wm") {
      return { x: project.brand_watermark.x, y: project.brand_watermark.y };
    }
    const cap = project.captions.find((c) => c.id === t.id);
    if (cap && cap.pos_x != null && cap.pos_y != null && (cap.position ?? "custom") === "custom") {
      return { x: cap.pos_x, y: cap.pos_y, groupId: cap.group_id ?? style.group_id };
    }
    const capPos = cap?.position ?? style.position;
    return {
      x: capPos === "custom" ? style.pos_x : 50,
      y: capPos === "custom" ? style.pos_y : capPos === "top" ? 14 : capPos === "center" ? 50 : 86,
      groupId: cap?.group_id ?? style.group_id,
    };
  };

  const applyContextPosition = (nx: number, ny: number) => {
    if (!contextMenu) return;
    const t = contextMenu.target;
    const clampedX = Math.max(0, Math.min(100, nx));
    const clampedY = Math.max(0, Math.min(100, ny));

    if (t.kind === "element") {
      onChangeElements(
        project.elements.map((item) =>
          item.id === t.id || isSelected("element", item.id)
            ? { ...item, x: clampedX, y: clampedY }
            : item
        )
      );
    } else if (t.kind === "overlay") {
      onChangeOverlays(
        project.overlays.map((item) =>
          item.id === t.id || isSelected("overlay", item.id)
            ? { ...item, x: clampedX, y: clampedY }
            : item
        )
      );
    } else if (t.kind === "caption") {
      const capX = Math.max(5, Math.min(95, clampedX));
      const capY = Math.max(5, Math.min(95, clampedY));
      onChangeCaptions(
        project.captions.map((item) =>
          item.id === t.id || isSelected("caption", item.id)
            ? { ...item, position: "custom", pos_x: capX, pos_y: capY }
            : item
        )
      );
    } else if (t.kind === "wm_cut") {
      onChangeWatermarkRemovals(
        project.watermark_removals.map((item) =>
          item.id === t.id
            ? {
                ...item,
                x: Math.max(0, Math.min(100 - item.width, Number((clampedX - item.width / 2).toFixed(1)))),
                y: Math.max(0, Math.min(100 - item.height, Number((clampedY - item.height / 2).toFixed(1)))),
              }
            : item
        )
      );
    } else if (t.kind === "brand_wm") {
      onChangeBrandWatermark({ ...project.brand_watermark, x: clampedX, y: clampedY });
    }
  };

  const handleLayerOrder = (direction: "front" | "back") => {
    if (!contextMenu) return;
    const t = contextMenu.target;
    if (t.kind === "element") {
      const target = project.elements.find((i) => i.id === t.id);
      if (!target) return;
      const rest = project.elements.filter((i) => i.id !== t.id);
      onChangeElements(direction === "front" ? [...rest, target] : [target, ...rest]);
    } else if (t.kind === "overlay") {
      const target = project.overlays.find((i) => i.id === t.id);
      if (!target) return;
      const rest = project.overlays.filter((i) => i.id !== t.id);
      onChangeOverlays(direction === "front" ? [...rest, target] : [target, ...rest]);
    }
    setContextMenu(null);
  };

  const ctxCoords = getTargetCoords();
  const anyGrouped =
    Boolean(ctxCoords.groupId) ||
    selectedItems.some((s) => {
      if (s.kind === "element") return Boolean(project.elements.find((i) => i.id === s.id)?.group_id);
      if (s.kind === "overlay") return Boolean(project.overlays.find((i) => i.id === s.id)?.group_id);
      if (s.kind === "caption") return Boolean(project.captions.find((i) => i.id === s.id)?.group_id ?? style.group_id);
      return false;
    });

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0d0d16]">
      {/* Compact Direct Canvas Size Dropdown, Zero-Margin & Background Strip */}
      <div
        data-testid="canvas-aspect-bar"
        className="min-h-9 shrink-0 px-2 sm:px-2.5 py-1 bg-[#12121e] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-[10px]"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-zinc-500 font-semibold uppercase tracking-wider hidden md:inline">
            Canvas Size
          </span>
          <select
            data-testid="canvas-size-dropdown"
            aria-label="Canvas Size"
            value={customCanvasMode ? "custom" : activeCanvasPresetId}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "custom") {
                setCustomCanvasMode(true);
                setCustomW(String(project.metadata.width || 1920));
                setCustomH(String(project.metadata.height || 1080));
                return;
              }
              setCustomCanvasMode(false);
              const chosen = CANVAS_SIZE_PRESETS.find((p) => p.id === val);
              if (chosen) {
                setCustomW(String(chosen.width));
                setCustomH(String(chosen.height));
                onChangeCanvasSize?.(chosen.width, chosen.height);
              }
            }}
            className="max-w-[165px] sm:max-w-[220px] lg:max-w-none bg-[#1b1b2e] border border-[#2c2c48] hover:border-[#6c5ce7] focus:border-[#6c5ce7] rounded-md px-2 py-1 text-[11px] font-medium text-white outline-none cursor-pointer truncate"
          >
            {CANVAS_SIZE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.ratio} • {preset.label} ({preset.width}×{preset.height})
              </option>
            ))}
            <option value="custom">Custom Size...</option>
          </select>

          {(customCanvasMode || activeCanvasPresetId === "custom") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const w = Math.max(240, Math.min(3840, Number(customW) || 1920));
                const h = Math.max(240, Math.min(3840, Number(customH) || 1080));
                onChangeCanvasSize?.(w, h);
              }}
              className="flex items-center gap-1"
            >
              <input
                data-testid="canvas-custom-width-input"
                type="number"
                min={240}
                max={3840}
                value={customW}
                onChange={(e) => setCustomW(e.target.value)}
                className="w-14 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-0.5 text-[10px] font-mono text-white text-center outline-none"
                title="Canvas Width (px)"
              />
              <span className="text-zinc-500">×</span>
              <input
                data-testid="canvas-custom-height-input"
                type="number"
                min={240}
                max={3840}
                value={customH}
                onChange={(e) => setCustomH(e.target.value)}
                className="w-14 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-0.5 text-[10px] font-mono text-white text-center outline-none"
                title="Canvas Height (px)"
              />
              <button
                type="submit"
                data-testid="canvas-custom-apply-btn"
                className="px-2 py-0.5 rounded bg-[#6c5ce7] hover:bg-[#5f4de0] text-white font-semibold text-[10px]"
              >
                Apply
              </button>
            </form>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="canvas-dimensions-badge"
            className="px-1.5 py-0.5 rounded bg-black/40 border border-white/[0.06] font-mono text-[10px] text-zinc-300"
          >
            {project.metadata.width}×{project.metadata.height}
          </span>
          <button
            type="button"
            data-testid="canvas-edge-toggle"
            onClick={() => setEdgeToEdge((v) => !v)}
            title="Toggle zero-margin full-canvas workspace vs padded frame"
            className={`px-2 py-0.5 rounded border transition flex items-center gap-1 ${
              edgeToEdge
                ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-200"
                : "bg-[#1a1a2c] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <RectangleHorizontal className="w-3 h-3" />
            <span>{edgeToEdge ? "Full Edge" : "Framed"}</span>
          </button>
          {bgOverlays.length > 0 && (
            <button
              type="button"
              data-testid="canvas-detach-bg-btn"
              onClick={() => {
                const bgIds = new Set(bgOverlays.map((b) => b.id));
                onChangeOverlays(
                  project.overlays.map((item) =>
                    bgIds.has(item.id)
                      ? { ...item, is_background: false, fit_mode: "contain", width: 42 }
                      : item
                  )
                );
              }}
              title="Detach background image back to floating overlay"
              className="px-2 py-0.5 rounded border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 flex items-center gap-1"
            >
              <ImageIcon className="w-3 h-3" />
              <span>Detach BG</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-select / Group Floating Toolbar Strip when 2+ items or a group is selected */}
      {(selectedItems.length > 1 || anyGrouped) && (
        <div
          data-testid="canvas-group-bar"
          className="h-8 shrink-0 px-4 bg-[#161628] border-b border-[#25253d] flex items-center justify-between text-[11px]"
        >
          <span className="text-sky-300 font-medium flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            {selectedItems.length} elements selected
            {anyGrouped && (
              <span className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[9px] font-mono">
                GROUPED
              </span>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            {selectedItems.length >= 2 && (
              <button
                type="button"
                data-testid="toolbar-group-btn"
                onClick={onGroupSelected}
                className="px-2 py-0.5 rounded bg-[#0075ff] hover:bg-[#1a84ff] text-white font-semibold flex items-center gap-1"
              >
                <Group className="w-3 h-3" /> Group (Ctrl+G)
              </button>
            )}
            {anyGrouped && (
              <button
                type="button"
                data-testid="toolbar-ungroup-btn"
                onClick={onUngroupSelected}
                className="px-2 py-0.5 rounded bg-[#232732] hover:bg-[#2d3342] text-zinc-200 border border-white/10 flex items-center gap-1"
              >
                <Ungroup className="w-3 h-3" /> Ungroup
              </button>
            )}
          </div>
        </div>
      )}

      {/* Video Frame Canvas (Zero-Margin Edge-to-Edge Container) */}
      <div
        data-testid="canvas-stage-wrapper"
        style={{ containerType: "size" }}
        className={`flex-1 min-h-0 flex items-center justify-center overflow-hidden ${
          edgeToEdge ? "p-0" : "px-5 pt-3 pb-2"
        }`}
      >
        <div
          ref={stageRef}
          data-testid="video-preview-stage"
          style={{
            aspectRatio,
            width: `min(100cqw, calc(100cqh * ${aspectRatioNum}))`,
            height: "auto",
          }}
          onPointerDown={(e) => {
            setCaptionSelectedOnCanvas(false);
            if (isDrawMode) {
              if (!e.shiftKey && !e.ctrlKey) {
                onSelectItem(null, false);
              }
              const [x, y] = toStagePct(e.clientX, e.clientY);
              setActiveStroke({
                id: `draw-${Date.now()}`,
                tool: drawTool,
                color: drawColor,
                size: drawSize,
                opacity: drawOpacity,
                points: [[x, y]],
                start: Number(currentTime.toFixed(2)),
                end: trimEnd,
              });
              return;
            }
            if (hasMainClip && activeClip && !e.shiftKey && !e.ctrlKey) {
              onSelectItem({ kind: "video", id: activeClip.id }, false);
              setDragTarget({
                kind: "pan",
                startX: e.clientX,
                startY: e.clientY,
                origX: project.canvas_transform.pan_x,
                origY: project.canvas_transform.pan_y,
              });
              return;
            }
            if (!e.shiftKey && !e.ctrlKey) {
              onSelectItem(null, false);
            }
            if (toolMode === "hand" || zoom > 1.02) {
              setDragTarget({
                kind: "pan",
                startX: e.clientX,
                startY: e.clientY,
                origX: project.canvas_transform.pan_x,
                origY: project.canvas_transform.pan_y,
              });
            }
          }}
          onPointerMove={(e) => {
            if (!isDrawMode || !activeStroke) return;
            const [x, y] = toStagePct(e.clientX, e.clientY);
            setActiveStroke((prev) => {
              if (!prev) return null;
              if (prev.tool === "rect" || prev.tool === "arrow") {
                return { ...prev, points: [prev.points[0], [x, y]] };
              }
              return { ...prev, points: [...prev.points, [x, y]] };
            });
          }}
          onPointerUp={() => {
            if (isDrawMode && activeStroke) {
              if (activeStroke.points.length >= 2) {
                onChangeDrawStrokes([...project.draw_strokes, activeStroke]);
              }
              setActiveStroke(null);
            }
          }}
          className={`relative max-h-full max-w-full overflow-hidden bg-[#08090c] ${
            edgeToEdge
              ? "rounded-none border-0 shadow-none"
              : "rounded-md border border-white/[0.06] shadow-2xl"
          } flex items-center justify-center ${
            isDrawMode
              ? "cursor-crosshair"
              : toolMode === "hand" || zoom > 1.02
              ? "cursor-grab active:cursor-grabbing"
              : ""
          }`}
        >
          {/* Zoomable & Pannable Video Layer + Active Video Effect */}
          {(() => {
            const vfx = project.video_effect;
            const vfxPreset = vfx
              ? VIDEO_EFFECT_PRESETS.find((e) => e.id === vfx.effect_id)
              : undefined;
            const inWindow =
              vfx &&
              ((vfx.apply_to === "in" && currentTime <= vfx.duration + 0.05) ||
                (vfx.apply_to === "out" &&
                  currentTime >= Math.max(0, (project.metadata.duration || 5) - vfx.duration)) ||
                vfx.apply_to === "both");
            const isContinuousFilter =
              vfx &&
              ["blur", "vintage", "bw", "sepia", "dreamy", "light_leak"].includes(
                vfx.effect_id
              );
            const activeFxCssClass =
              vfx && vfxPreset?.cssClass && inWindow ? vfxPreset.cssClass : "";
            const activeFxFilter =
              vfx && vfxPreset?.cssFilter && (isContinuousFilter || inWindow)
                ? vfxPreset.cssFilter
                : undefined;
            const vf = project.video_filter;
            const colorFilterParts = [
              vf?.brightness !== undefined && vf.brightness !== 100
                ? `brightness(${vf.brightness}%)`
                : "",
              vf?.contrast !== undefined && vf.contrast !== 100
                ? `contrast(${vf.contrast}%)`
                : "",
              vf?.saturation !== undefined && vf.saturation !== 100
                ? `saturate(${vf.saturation}%)`
                : "",
              vf?.hue !== undefined && vf.hue !== 0
                ? `hue-rotate(${vf.hue}deg)`
                : "",
            ].filter(Boolean);
            const combinedFilter = [activeFxFilter, ...colorFilterParts]
              .filter(Boolean)
              .join(" ") || undefined;
            const clipCrop = activeClip?.crop;
            const clipPathStr =
              clipCrop && (clipCrop.top || clipCrop.right || clipCrop.bottom || clipCrop.left)
                ? `inset(${clipCrop.top}% ${clipCrop.right}% ${clipCrop.bottom}% ${clipCrop.left}%)`
                : undefined;

            return (
          <div
            key={`${activeTx?.key ?? "static-stage"}-${vfx?.effect_id ?? "none"}`}
            data-testid="video-layer-stage"
            style={{
              animationDuration: activeTx
                ? `${Math.round(txDuration * 1000)}ms`
                : vfx
                ? `${Math.round((vfx.duration || 1) * 1000)}ms`
                : undefined,
              opacity: vfx ? vfx.opacity : 1,
              filter: combinedFilter,
              clipPath: clipPathStr,
              transform: `scale(${zoom}) translate(${project.canvas_transform.pan_x}%, ${project.canvas_transform.pan_y}%)`,
              transformOrigin: "center center",
            }}
            className={`relative w-full h-full transition-transform duration-75 ${activeTx?.cssClass ?? ""} ${activeFxCssClass}`}
          >
            {!hasMainClip ? (
              bgOverlays.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center bg-[#101114] p-6 text-center space-y-3">
                  <div className="px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[10px] font-mono text-[#c4b5fd]">
                    Canvas: {project.metadata.width} × {project.metadata.height}
                  </div>
                  <div className="text-sm font-semibold text-white">
                    Let&apos;s Make a Video in 3 Easy Steps!
                  </div>
                  <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">
                    1. Pick a <strong className="text-white">Video or Free Clip</strong> on the left &rarr;{" "}
                    2. Add <strong className="text-white">Text or Music</strong> &rarr;{" "}
                    3. Click <strong className="text-[#06B6D4]">Download</strong>!
                  </p>
                </div>
              ) : null
            ) : videoSrc ? (
              <>
                <div
                  data-testid="canvas-post-video-bg"
                  style={{ backgroundColor: activeClip?.bg_color || "#0b0d12" }}
                  className="absolute inset-0 z-0"
                />
                <video
                  ref={videoRef}
                  src={videoSrc}
                  muted={muted}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.duration && Number.isFinite(v.duration)) {
                      setVidNativeDur(v.duration);
                    }
                    if (onDetectedDuration && v.duration) {
                      onDetectedDuration(
                        Number(v.duration.toFixed(3)),
                        v.videoWidth || 1920,
                        v.videoHeight || 1080
                      );
                    }
                    const clipStart = activeClip?.start ?? 0;
                    const desiredSrcTime = activeClip
                      ? getClipSourceTime(activeClip, Math.max(0, currentTime - clipStart))
                      : Math.max(0, currentTime);
                    if (
                      Number.isFinite(v.duration) &&
                      Math.abs(v.currentTime - desiredSrcTime) > 0.04
                    ) {
                      suppressSeekUpdateRef.current = true;
                      v.currentTime = Math.min(desiredSrcTime, Math.max(0, v.duration - 0.02));
                      window.setTimeout(() => {
                        suppressSeekUpdateRef.current = false;
                      }, 150);
                    } else {
                      suppressSeekUpdateRef.current = false;
                    }
                    if (isPlaying && v.paused && videoStillActive) {
                      safePlayVideo(v);
                    }
                  }}
                  onCanPlay={(e) => {
                    const v = e.currentTarget;
                    if (isPlaying && v.paused && videoStillActive) {
                      safePlayVideo(v);
                    }
                  }}
                  onSeeked={() => {
                    suppressSeekUpdateRef.current = false;
                  }}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (!isPlaying || v.seeking || suppressSeekUpdateRef.current || !videoStillActive)
                      return;
                    const clipStart = activeClip?.start ?? 0;
                    const clipEnd = activeClip ? activeClip.start + activeClip.duration : trimEnd;
                    const stopBoundary = Math.min(clipEnd, trimEnd);
                    const clipOffset = activeClip
                      ? getClipTimelineTime(activeClip, v.currentTime)
                      : v.currentTime;
                    const t = clipStart + clipOffset;
                    if (stopBoundary > project.trim_start && t >= stopBoundary - 0.02) {
                      if (clipEnd < trimEnd - 0.03) {
                        v.pause();
                        const nextT = Number((clipEnd + 0.005).toFixed(3));
                        playheadRef.current = nextT;
                        lastPlayEmitRef.current = nextT;
                        onTimeUpdate(nextT);
                        return;
                      }
                      const startFloor = project.trim_start || 0;
                      if (loopTrim) {
                        suppressSeekUpdateRef.current = true;
                        v.currentTime = activeClip
                          ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
                          : Math.max(0, startFloor - clipStart);
                        window.setTimeout(() => {
                          suppressSeekUpdateRef.current = false;
                        }, 150);
                        playheadRef.current = startFloor;
                        lastPlayEmitRef.current = startFloor;
                        onTimeUpdate(startFloor);
                      } else {
                        v.pause();
                        suppressSeekUpdateRef.current = true;
                        v.currentTime = activeClip
                          ? getClipSourceTime(activeClip, Math.max(0, stopBoundary - clipStart))
                          : Math.max(0, stopBoundary - clipStart);
                        window.setTimeout(() => {
                          suppressSeekUpdateRef.current = false;
                        }, 150);
                        playheadRef.current = stopBoundary;
                        lastPlayEmitRef.current = stopBoundary;
                        onTimeUpdate(stopBoundary);
                        onPlayingChange(false);
                      }
                      return;
                    }
                    if (t < lastPlayEmitRef.current - 0.08) return;
                    playheadRef.current = t;
                    lastPlayEmitRef.current = t;
                    onTimeUpdate(t);
                  }}
                  onEnded={() => {
                    if (activeClip) {
                      const clipEnd = activeClip.start + activeClip.duration;
                      const sourceEnd = videoRef.current?.duration || activeClip.duration;
                      const vidEndTimeline =
                        activeClip.start + getClipTimelineTime(activeClip, sourceEnd);
                      // If user set clip timing (e.g. 15s) longer than the video (e.g. 10s), continue showing canvas background color until clipEnd/trimEnd
                      if (vidEndTimeline < Math.min(clipEnd, trimEnd) - 0.05) {
                        const nextAfter = vidEndTimeline + 0.02;
                        playheadRef.current = nextAfter;
                        lastPlayEmitRef.current = nextAfter;
                        onTimeUpdate(nextAfter);
                        return;
                      }
                      if (clipEnd < trimEnd - 0.05) {
                        playheadRef.current = clipEnd;
                        lastPlayEmitRef.current = clipEnd;
                        onTimeUpdate(clipEnd);
                        return;
                      }
                    }
                    if (loopTrim) {
                      const startFloor = project.trim_start || 0;
                      const clipStart = activeClip?.start ?? 0;
                      if (videoRef.current) {
                        suppressSeekUpdateRef.current = true;
                        videoRef.current.currentTime = activeClip
                          ? getClipSourceTime(activeClip, Math.max(0, startFloor - clipStart))
                          : Math.max(0, startFloor - clipStart);
                        videoRef.current.play().catch(() => onPlayingChange(false));
                      }
                      playheadRef.current = startFloor;
                      lastPlayEmitRef.current = startFloor;
                      onTimeUpdate(startFloor);
                      return;
                    }
                    const finalTime = trimEnd || project.metadata.duration || 5;
                    playheadRef.current = finalTime;
                    lastPlayEmitRef.current = finalTime;
                    onTimeUpdate(finalTime);
                    onPlayingChange(false);
                  }}
                  className={`relative z-[1] w-full h-full object-contain transition-opacity duration-150 ${
                    videoStillActive ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                />
              </>
            ) : activeClip?.sample_scene ? (
              <>
                <div
                  data-testid="canvas-post-video-bg"
                  style={{ backgroundColor: activeClip?.bg_color || "#0b0d12" }}
                  className="absolute inset-0 z-0"
                />
                {videoStillActive && (
                  <canvas
                    ref={sampleCanvasRef}
                    data-testid="sample-video-canvas"
                    width={960}
                    height={540}
                    className="relative z-[1] w-full h-full object-contain"
                  />
                )}
              </>
            ) : activeClip?.image_url ? (
              <>
                <div
                  data-testid="canvas-post-video-bg"
                  style={{ backgroundColor: activeClip?.bg_color || "#0b0d12" }}
                  className="absolute inset-0 z-0"
                />
                <img
                  data-testid="clip-image-slide"
                  src={activeClip.image_url}
                  alt={activeClip.label}
                  className="relative z-[1] w-full h-full object-contain pointer-events-none select-none"
                />
              </>
            ) : bgOverlays.length === 0 ? (
              <div
                style={{
                  backgroundColor: activeClip?.bg_color || "#141822",
                }}
                className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-white/[0.04] via-transparent to-black/40 p-6 text-center relative"
              >
                <div className="px-2.5 py-1 rounded-full bg-[#0075ff]/15 border border-[#0075ff]/30 text-sky-300 text-[11px] font-medium flex items-center gap-1.5 mb-2.5">
                  <Sparkles className="w-3 h-3" />
                  {activeClip ? activeClip.label : "Local Studio Preview Canvas"}
                </div>
                <div className="text-base sm:text-lg font-semibold text-zinc-100">
                  {project.name}
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-md">
                  Right-click any element for Position & Group options • Shift+Click to multi-select & group.
                </p>
                <div className="mt-3 font-mono text-xl font-semibold text-[#3b93ff] tabular-nums">
                  {formatTimecode(currentTime)}
                </div>
              </div>
            ) : null}

            {/* Purple Selection + Focus + Edge Crop Box when Main Video/Slide is Selected */}
            {selectedItem?.kind === "video" && hasMainClip && activeClip && !isPlaying && (
              <div
                data-testid="video-focus-box"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragTarget({
                    kind: "pan",
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: project.canvas_transform.pan_x,
                    origY: project.canvas_transform.pan_y,
                  });
                }}
                onDoubleClick={() => {
                  onChangeCanvasTransform({ zoom: 1, pan_x: 0, pan_y: 0 });
                  onChangeClips?.(
                    project.clips.map((c) =>
                      c.id === activeClip.id
                        ? { ...c, crop: { top: 0, right: 0, bottom: 0, left: 0 } }
                        : c
                    )
                  );
                }}
                style={{
                  top: `${activeClip.crop?.top ?? 0}%`,
                  right: `${activeClip.crop?.right ?? 0}%`,
                  bottom: `${activeClip.crop?.bottom ?? 0}%`,
                  left: `${activeClip.crop?.left ?? 0}%`,
                }}
                title="Drag inside to focus any position • Drag corners to zoom • Drag edge pills to crop • Double-click to reset"
                className="absolute border-2 border-[#8B5CF6] z-30 cursor-move"
              >
                <CornerHandles
                  label={`Focus ${Math.round(zoom * 100)}% • X${Math.round(project.canvas_transform.pan_x)} Y${Math.round(project.canvas_transform.pan_y)}`}
                  onCornerDown={(e) => {
                    e.stopPropagation();
                    setDragTarget({
                      kind: "video-zoom",
                      startX: e.clientX,
                      startY: e.clientY,
                      origZoom: zoom,
                    });
                  }}
                  onCropEdgeDown={(edge, e) => {
                    e.stopPropagation();
                    setDragTarget({
                      kind: "video-crop",
                      clipId: activeClip.id,
                      edge,
                      startX: e.clientX,
                      startY: e.clientY,
                      origVal: activeClip.crop?.[edge] ?? 0,
                    });
                  }}
                />
              </div>
            )}

            {/* Watermark Removal Cut Boxes locked to video coordinates */}
            {project.watermark_removals
              .filter((wm) => wm.enabled)
              .map((wm, idx) => {
                const showGuides = !isPlaying;
                return (
                  <div
                    key={wm.id}
                    data-testid={`canvas-wm-cut-${wm.id}`}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({
                        clientX: e.clientX,
                        clientY: e.clientY,
                        target: { kind: "wm_cut", id: wm.id },
                      });
                    }}
                    onPointerDown={(e) => {
                      if (isDrawMode || e.button === 2) return;
                      e.stopPropagation();
                      setDragTarget({
                        kind: "wm_cut",
                        id: wm.id,
                        mode: "move",
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: wm.x,
                        origY: wm.y,
                        origW: wm.width,
                        origH: wm.height,
                      });
                    }}
                    style={{
                      left: `${wm.x}%`,
                      top: `${wm.y}%`,
                      width: `${wm.width}%`,
                      height: `${wm.height}%`,
                      backdropFilter:
                        wm.mode === "fill"
                          ? undefined
                          : wm.mode === "mosaic"
                          ? `blur(${Math.max(4, Math.round(wm.blur_strength * 0.6))}px) contrast(1.15)`
                          : `blur(${wm.blur_strength}px)`,
                      WebkitBackdropFilter:
                        wm.mode === "fill"
                          ? undefined
                          : wm.mode === "mosaic"
                          ? `blur(${Math.max(4, Math.round(wm.blur_strength * 0.6))}px) contrast(1.15)`
                          : `blur(${wm.blur_strength}px)`,
                      backgroundImage:
                        wm.mode === "mosaic"
                          ? "repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0 6px, rgba(0,0,0,0.18) 6px 12px), repeating-linear-gradient(90deg, rgba(255,255,255,0.12) 0 6px, rgba(0,0,0,0.18) 6px 12px)"
                          : undefined,
                      backgroundColor:
                        wm.mode === "fill"
                          ? "rgba(0,0,0,0.9)"
                          : "rgba(255,255,255,0.03)",
                    }}
                    title="Drag over logo to move • Drag corner to resize • Right-click for snap"
                    className={`group absolute z-20 rounded cursor-move transition-colors ${
                      showGuides
                        ? "border border-dashed border-emerald-400/80 hover:border-emerald-300"
                        : "border border-transparent hover:border-emerald-400/70"
                    }`}
                  >
                    <span
                      className={`pointer-events-none absolute -top-4 left-0 text-[9px] font-mono bg-emerald-950/95 text-emerald-200 px-1 rounded shadow transition-opacity ${
                        showGuides ? "opacity-90" : "opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      WM #{idx + 1}
                    </span>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragTarget({
                          kind: "wm_cut",
                          id: wm.id,
                          mode: "resize",
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: wm.x,
                          origY: wm.y,
                          origW: wm.width,
                          origH: wm.height,
                        });
                      }}
                      className={`absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-emerald-400 border border-black rounded-[2px] cursor-nwse-resize transition-opacity ${
                        showGuides ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                      }`}
                    />
                  </div>
                );
              })}
            {vfxPreset?.warmFlare && (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-amber-400/20 to-rose-500/35 mix-blend-screen" />
            )}
          </div>
            );
          })()}

          {/* Overlays Layer (Right-Click Position + Multi-Select + Corner/Angle Handles) */}
          {fgOverlays.map((rawOverlay) => {
            const motion = evaluateOverlayKeyframes(
              rawOverlay,
              currentTime - rawOverlay.start
            );
            const ov = { ...rawOverlay, ...motion };
            if (ov.kind === "vignette") {
              return (
                <div
                  key={ov.id}
                  style={{
                    opacity: ov.opacity,
                    background:
                      "radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,0.85) 100%)",
                  }}
                  className="pointer-events-none absolute inset-0"
                />
              );
            }
            const isSel = isSelected("overlay", ov.id);
            const rot = ov.rotation ?? 0;
            const ovAnimClass =
              CAPTION_ANIMATIONS.find((a) => a.id === ov.animation)?.cssClass ?? "";
            const scaledFontPx = Math.max(
              11,
              Math.round(((ov.font_size ?? 24) * 0.55 * (ov.width / 24)))
            );
            const shadowStyle =
              ov.shadow_enabled !== false
                ? `0 2px 10px ${ov.shadow_color || "rgba(0,0,0,0.85)"}`
                : "none";
            const textDecor = ov.underline ? "underline" : "none";
            const fontFamilyStr = `"${ov.font_family || "Inter"}", "Nirmala UI", sans-serif`;

            const renderPresetVisual = () => {
              if (ov.kind === "image" && (ov.localUrl || ov.filename)) {
                const imgFilters = [
                  ov.brightness !== undefined && ov.brightness !== 100
                    ? `brightness(${ov.brightness}%)`
                    : "",
                  ov.contrast !== undefined && ov.contrast !== 100
                    ? `contrast(${ov.contrast}%)`
                    : "",
                  ov.saturation !== undefined && ov.saturation !== 100
                    ? `saturate(${ov.saturation}%)`
                    : "",
                  ov.blur ? `blur(${ov.blur}px)` : "",
                  ov.grayscale ? "grayscale(1)" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const imgCrop =
                  ov.crop && (ov.crop.top || ov.crop.right || ov.crop.bottom || ov.crop.left)
                    ? `inset(${ov.crop.top}% ${ov.crop.right}% ${ov.crop.bottom}% ${ov.crop.left}%)`
                    : undefined;
                return (
                  <img
                    src={ov.localUrl || `/api/media/uploads/${encodeURIComponent(ov.filename)}`}
                    alt={ov.label}
                    style={{
                      filter: imgFilters || undefined,
                      transform:
                        ov.flip_h || ov.flip_v
                          ? `scale(${ov.flip_h ? -1 : 1}, ${ov.flip_v ? -1 : 1})`
                          : undefined,
                      borderRadius: ov.border_radius ? `${ov.border_radius}px` : undefined,
                      clipPath: imgCrop,
                    }}
                    className="w-full h-auto object-contain rounded shadow-lg pointer-events-none select-none block"
                  />
                );
              }
              if (ov.kind === "video" && (ov.localUrl || ov.filename)) {
                return (
                  <video
                    ref={(element) => {
                      if (element) overlayVideoRefs.current.set(ov.id, element);
                      else overlayVideoRefs.current.delete(ov.id);
                    }}
                    src={ov.localUrl || `/api/media/uploads/${encodeURIComponent(ov.filename)}`}
                    muted
                    loop
                    playsInline
                    className="w-full h-auto object-contain rounded shadow-lg pointer-events-none select-none block"
                  />
                );
              }
              if (ov.preset_id === "modern_text") {
                const words = (ov.label || "Explore the World").trim().split(/\s+/);
                const lastWord = words.length > 1 ? words.pop() : null;
                const leadWords = words.join(" ");
                return (
                  <div
                    style={{
                      fontFamily: fontFamilyStr,
                      fontSize: `${Math.max(18, Math.round((ov.font_size ?? 46) * 0.68))}px`,
                      fontWeight: ov.bold ? 700 : 400,
                      fontStyle: ov.italic ? "italic" : "normal",
                      textDecoration: textDecor,
                      textAlign: ov.align ?? "center",
                      backgroundColor: ov.bg_enabled ? ov.bg_color : "transparent",
                      textShadow: shadowStyle,
                    }}
                    className="px-3 py-1 rounded-lg leading-tight whitespace-nowrap"
                  >
                    {lastWord ? (
                      <>
                        <span className="text-white">{leadWords} </span>
                        <span style={{ color: ov.text_color }}>{lastWord}</span>
                      </>
                    ) : (
                      <span style={{ color: ov.text_color }}>{leadWords}</span>
                    )}
                    <svg viewBox="0 0 180 14" className="w-full h-2.5 -mt-1">
                      <path
                        d="M12 9 Q 95 2, 168 7"
                        fill="none"
                        stroke={ov.text_color || "#FACC15"}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                );
              }
              if (ov.preset_id === "subscribe_btn") {
                return (
                  <div
                    style={{
                      backgroundColor: ov.bg_enabled === false ? "transparent" : ov.bg_color,
                      color: ov.text_color,
                      fontFamily: fontFamilyStr,
                      fontWeight: ov.bold ? 800 : 700,
                      fontStyle: ov.italic ? "italic" : "normal",
                      textDecoration: textDecor,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 4px 12px ${ov.shadow_color || "rgba(0,0,0,0.65)"})`
                          : undefined,
                    }}
                    className="px-4 py-1.5 rounded-full border border-white/25 flex items-center gap-2 whitespace-nowrap tracking-wide shadow-lg"
                  >
                    <span style={{ fontSize: `${Math.max(11, Math.round((ov.font_size ?? 22) * 0.72))}px` }}>
                      {ov.label || "SUBSCRIBE"}
                    </span>
                    <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center text-xs">
                      🔔
                    </span>
                  </div>
                );
              }
              if (ov.preset_id === "bell_icon") {
                return (
                  <div
                    style={{
                      width: `${Math.max(36, ov.width * 3.4)}px`,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 0 12px ${ov.text_color || "#38BDF8"})`
                          : undefined,
                    }}
                    className="flex flex-col items-center"
                  >
                    <svg viewBox="0 0 64 64" className="w-full h-auto">
                      <path
                        d="M32 10a16 16 0 0 0-16 16v11l-4 6h40l-4-6V26a16 16 0 0 0-16-16Z"
                        fill="rgba(56,189,248,0.22)"
                        stroke={ov.text_color || "#38BDF8"}
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M26 48a6 6 0 0 0 12 0"
                        fill="none"
                        stroke={ov.text_color || "#93C5FD"}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                );
              }
              if (ov.preset_id === "like_badge") {
                return (
                  <div
                    style={{
                      fontFamily: fontFamilyStr,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 4px 10px ${ov.shadow_color || "rgba(236,72,153,0.55)"})`
                          : undefined,
                    }}
                    className="flex items-center rounded-lg overflow-hidden border border-white/20 shadow-lg"
                  >
                    <span className="bg-blue-600 px-2 py-1 text-xs text-white">👍</span>
                    <span
                      style={{
                        backgroundColor: ov.bg_enabled === false ? "transparent" : "#EC4899",
                        color: ov.text_color,
                        fontSize: `${Math.max(11, Math.round((ov.font_size ?? 22) * 0.68))}px`,
                        fontWeight: ov.bold ? 900 : 800,
                        fontStyle: ov.italic ? "italic" : "normal",
                      }}
                      className="px-2.5 py-1 tracking-wide whitespace-nowrap"
                    >
                      {ov.label || "LIKE"}
                    </span>
                  </div>
                );
              }
              if (ov.preset_id === "curved_arrow") {
                return (
                  <svg
                    viewBox="0 0 64 64"
                    style={{
                      width: `${Math.max(40, ov.width * 3.6)}px`,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 3px 8px ${ov.shadow_color || "rgba(0,0,0,0.65)"})`
                          : undefined,
                    }}
                    className="h-auto"
                  >
                    <path
                      d="M12 50 Q 20 18, 44 18"
                      fill="none"
                      stroke={ov.text_color || "#EF4444"}
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    <polygon points="40,8 56,18 42,29" fill={ov.text_color || "#EF4444"} />
                  </svg>
                );
              }
              if (ov.preset_id === "brush_stroke") {
                return (
                  <div
                    style={{
                      width: `${Math.max(80, ov.width * 4.5)}px`,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 3px 8px ${ov.shadow_color || "rgba(0,0,0,0.55)"})`
                          : undefined,
                    }}
                    className="relative flex items-center justify-center"
                  >
                    <svg viewBox="0 0 180 42" className="w-full h-9">
                      <path
                        d="M10 12 L170 8 L162 32 L14 35 Z"
                        fill={ov.text_color || "#FACC15"}
                      />
                    </svg>
                  </div>
                );
              }
              if (ov.preset_id === "lower_third") {
                const [titlePart, subPart] = (ov.label || "John Doe | Vlogger")
                  .split(/\||•/)
                  .map((s) => s.trim());
                return (
                  <div
                    style={{
                      fontFamily: fontFamilyStr,
                      backgroundColor: ov.bg_enabled === false ? "transparent" : ov.bg_color,
                      color: ov.text_color,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 4px 12px ${ov.shadow_color || "rgba(0,0,0,0.6)"})`
                          : undefined,
                    }}
                    className="flex items-stretch rounded-lg overflow-hidden border border-white/20 shadow-lg min-w-[140px]"
                  >
                    <div className="w-7 bg-amber-400 text-slate-900 flex items-center justify-center text-xs font-bold shrink-0">
                      👤
                    </div>
                    <div className="px-2.5 py-1 text-left">
                      <div
                        style={{
                          fontSize: `${Math.max(11, Math.round((ov.font_size ?? 20) * 0.65))}px`,
                          fontWeight: ov.bold !== false ? 700 : 500,
                          fontStyle: ov.italic ? "italic" : "normal",
                          textDecoration: textDecor,
                        }}
                        className="leading-tight whitespace-nowrap"
                      >
                        {titlePart || ov.label}
                      </div>
                      {subPart && (
                        <div className="text-[10px] opacity-75 leading-tight whitespace-nowrap">
                          {subPart}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              if (ov.preset_id === "corner_frame") {
                return (
                  <svg
                    viewBox="0 0 160 90"
                    style={{
                      width: `${Math.max(90, ov.width * 4.5)}px`,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 2px 6px ${ov.shadow_color || "rgba(0,0,0,0.65)"})`
                          : undefined,
                    }}
                    className="h-auto"
                  >
                    <path
                      d="M8 28V8H28 M132 8H152V28 M152 62V82H132 M28 82H8V62"
                      fill="none"
                      stroke={ov.text_color || "#FFFFFF"}
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                );
              }
              if (ov.preset_id === "neon_heart") {
                return (
                  <svg
                    viewBox="0 0 64 64"
                    style={{
                      width: `${Math.max(36, ov.width * 3.4)}px`,
                      filter:
                        ov.shadow_enabled !== false
                          ? `drop-shadow(0 0 12px ${ov.text_color || "#EC4899"})`
                          : undefined,
                    }}
                    className="h-auto"
                  >
                    <path
                      d="M32 52 C14 40 10 28 10 21 C10 14 16 9 23 9 C28 9 31 12 32 16 C33 12 36 9 41 9 C48 9 54 14 54 21 C54 28 50 40 32 52 Z"
                      fill="none"
                      stroke={ov.text_color || "#EC4899"}
                      strokeWidth="4.5"
                    />
                  </svg>
                );
              }
              if (ov.preset_id?.startsWith("text_h")) {
                const headingFontPx = Math.max(
                  12,
                  Math.round((ov.font_size ?? 36) * 0.62)
                );
                return (
                  <span
                    style={{
                      backgroundColor:
                        ov.bg_enabled === true ? ov.bg_color : "transparent",
                      color: ov.text_color,
                      fontFamily: fontFamilyStr,
                      fontSize: `${headingFontPx}px`,
                      fontWeight: ov.bold ? 800 : 500,
                      fontStyle: ov.italic ? "italic" : "normal",
                      textDecoration: textDecor,
                      textAlign: ov.align ?? "center",
                      textShadow: shadowStyle,
                    }}
                    className={`px-3 py-1 rounded-md leading-tight whitespace-nowrap block ${
                      ov.bg_enabled === true ? "shadow-lg border border-white/15" : ""
                    }`}
                  >
                    {ov.label}
                  </span>
                );
              }
              return (
                <span
                  style={{
                    backgroundColor: ov.bg_enabled === false ? "transparent" : ov.bg_color,
                    color: ov.text_color,
                    fontFamily: fontFamilyStr,
                    fontSize: `${scaledFontPx}px`,
                    fontWeight: ov.bold === false ? 500 : 700,
                    fontStyle: ov.italic ? "italic" : "normal",
                    textDecoration: textDecor,
                    textAlign: ov.align ?? "center",
                    textShadow: shadowStyle,
                  }}
                  className={`px-2.5 py-1 rounded-md tracking-wide whitespace-nowrap block ${
                    ov.bg_enabled === false ? "" : "shadow-lg border border-white/15"
                  }`}
                >
                  {ov.label}
                </span>
              );
            };

            return (
              <div
                key={ov.id}
                data-testid={`canvas-overlay-${ov.id}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isSel) onSelectItem({ kind: "overlay", id: ov.id }, false);
                  setContextMenu({
                    clientX: e.clientX,
                    clientY: e.clientY,
                    target: { kind: "overlay", id: ov.id },
                  });
                }}
                onPointerDown={(e) => {
                  if (isDrawMode || e.button === 2) return;
                  e.stopPropagation();
                  startMultiMove(e, "overlay", ov.id);
                }}
                style={{
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  width: ov.kind === "image" || ov.kind === "video" ? `${ov.width}%` : undefined,
                  opacity: ov.opacity,
                  transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                }}
                title="Drag to move • Shift+Click to multi-select • Right-click for Background / Position"
                className={`absolute z-20 cursor-move select-none ${
                  ov.kind === "image" || ov.kind === "video" ? "p-0" : "p-1"
                } ${
                  isSel
                    ? ov.group_id
                      ? "border-2 border-[#8B5CF6]"
                      : ov.kind === "image"
                      ? "border-2 border-[#8B5CF6]"
                      : "border border-dashed border-[#60a5fa] rounded"
                    : "hover:border hover:border-white/30 rounded"
                }`}
              >
                {isSel && (
                  <CornerHandles
                    label={`${ov.group_id ? "GRP • " : ""}W ${Math.round(ov.width)}% • ${rot}°`}
                    onCornerDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "overlay",
                        id: ov.id,
                        mode: "resize",
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: ov.width,
                        origRot: rot,
                      });
                    }}
                    onCropEdgeDown={
                      ov.kind === "image"
                        ? (edge, e) => {
                            e.stopPropagation();
                            setDragTarget({
                              kind: "overlay-crop",
                              id: ov.id,
                              edge,
                              startX: e.clientX,
                              startY: e.clientY,
                              origVal: ov.crop?.[edge] ?? 0,
                            });
                          }
                        : undefined
                    }
                    onRotateDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "overlay",
                        id: ov.id,
                        mode: "rotate",
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: ov.width,
                        origRot: rot,
                      });
                    }}
                  />
                )}
                <div
                  key={`${ov.id}-${ov.animation || "none"}-${animReplayKey}`}
                  className={ovAnimClass}
                >
                  {renderPresetVisual()}
                </div>
              </div>
            );
          })}

          {/* Shape Elements & Patterns Layer (Right-Click Position + Multi-Select + Group) */}
          {visibleElements.map((el) => {
            const isSel = isSelected("element", el.id);
            const elAnimClass =
              CAPTION_ANIMATIONS.find((a) => a.id === el.animation)?.cssClass ?? "";
            return (
              <div
                key={el.id}
                data-testid={`canvas-element-${el.id}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isSel) onSelectItem({ kind: "element", id: el.id }, false);
                  setContextMenu({
                    clientX: e.clientX,
                    clientY: e.clientY,
                    target: { kind: "element", id: el.id },
                  });
                }}
                onPointerDown={(e) => {
                  if (isDrawMode || e.button === 2) return;
                  e.stopPropagation();
                  startMultiMove(e, "element", el.id);
                }}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  height: `${el.height}%`,
                  opacity: el.opacity,
                  transform: `translate(-50%, -50%) rotate(${el.rotation}deg)`,
                  filter: el.shadow_enabled
                    ? `drop-shadow(0 4px 10px ${el.shadow_color || "rgba(0,0,0,0.75)"})`
                    : undefined,
                }}
                title="Drag to move • Shift+Click to multi-select • Right-click for Position & Group"
                className={`absolute z-10 cursor-move ${
                  isSel
                    ? el.group_id
                      ? "border border-dashed border-violet-400"
                      : "border border-dashed border-[#60a5fa]"
                    : "hover:border hover:border-white/25"
                }`}
              >
                {isSel && (
                  <CornerHandles
                    label={`${el.group_id ? "GRP • " : ""}${Math.round(el.width)}%×${Math.round(el.height)}% • ${Math.round(el.rotation)}°`}
                    onCornerDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "element",
                        id: el.id,
                        mode: "resize",
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: el.width,
                        origH: el.height,
                        origRot: el.rotation,
                      });
                    }}
                    onRotateDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "element",
                        id: el.id,
                        mode: "rotate",
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: el.width,
                        origH: el.height,
                        origRot: el.rotation,
                      });
                    }}
                  />
                )}
                <div
                  key={`${el.id}-${el.animation || "none"}-${animReplayKey}`}
                  className={`w-full h-full ${elAnimClass}`}
                >
                  {renderShapePattern(el)}
                </div>
              </div>
            );
          })}

          {/* Canvas Drawing SVG Layer */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
          >
            {visibleStrokes.map((st) => {
              if (st.points.length < 2) return null;
              if (st.tool === "rect") {
                const [x0, y0] = st.points[0];
                const [x1, y1] = st.points[st.points.length - 1];
                return (
                  <rect
                    key={st.id}
                    x={Math.min(x0, x1)}
                    y={Math.min(y0, y1)}
                    width={Math.abs(x1 - x0)}
                    height={Math.abs(y1 - y0)}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.size * 0.25}
                    opacity={st.opacity}
                  />
                );
              }
              if (st.tool === "arrow") {
                const [x0, y0] = st.points[0];
                const [x1, y1] = st.points[st.points.length - 1];
                const angle = Math.atan2(y1 - y0, x1 - x0);
                const head = 2.6;
                const ax1 = x1 - head * Math.cos(angle - Math.PI / 6);
                const ay1 = y1 - head * Math.sin(angle - Math.PI / 6);
                const ax2 = x1 - head * Math.cos(angle + Math.PI / 6);
                const ay2 = y1 - head * Math.sin(angle + Math.PI / 6);
                return (
                  <g key={st.id} opacity={st.opacity}>
                    <line
                      x1={x0}
                      y1={y0}
                      x2={x1}
                      y2={y1}
                      stroke={st.color}
                      strokeWidth={st.size * 0.25}
                      strokeLinecap="round"
                    />
                    <polyline
                      points={`${ax1},${ay1} ${x1},${y1} ${ax2},${ay2}`}
                      fill="none"
                      stroke={st.color}
                      strokeWidth={st.size * 0.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              }
              return (
                <polyline
                  key={st.id}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={st.size * (st.tool === "highlighter" ? 0.55 : 0.24)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={st.opacity}
                  points={st.points.map(([px, py]) => `${px},${py}`).join(" ")}
                />
              );
            })}
          </svg>

          {/* Watermark Removal Cut Boxes are rendered inside the zoomed video stage above */}

          {/* Optional Brand Watermark */}
          {project.brand_watermark.enabled && project.brand_watermark.text && (
            <div
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu({
                  clientX: e.clientX,
                  clientY: e.clientY,
                  target: { kind: "brand_wm" },
                });
              }}
              onPointerDown={(e) => {
                if (isDrawMode || e.button === 2) return;
                e.stopPropagation();
                setDragTarget({ kind: "brand_wm" });
              }}
              style={{
                left: `${project.brand_watermark.x}%`,
                top: `${project.brand_watermark.y}%`,
                opacity: project.brand_watermark.opacity,
                transform: "translate(-50%, -50%)",
              }}
              className="absolute z-20 cursor-move text-xs font-semibold tracking-widest text-white drop-shadow select-none"
            >
              {project.brand_watermark.text}
            </div>
          )}

          {/* Live Synced Independently-Positioned Subtitle Overlays */}
          {activeCaptions.map((cap, idx) => {
            const hasPerCapCustom =
              cap.pos_x != null && cap.pos_y != null && (cap.position ?? "custom") === "custom";
            const effPos = hasPerCapCustom ? "custom" : cap.position ?? style.position;
            const capX = hasPerCapCustom ? cap.pos_x! : style.pos_x;
            const capY = hasPerCapCustom
              ? cap.pos_y!
              : effPos === "custom"
              ? Math.max(8, Math.min(92, style.pos_y - idx * 9))
              : 50;
            const capRot = cap.rotation ?? style.rotation ?? 0;
            const capSelected =
              isSelected("caption", cap.id) || (captionSelectedOnCanvas && selectedItem?.id === cap.id);
            const anchorX = effPos === "custom" ? capX : 50;
            const anchorY = effPos === "custom" ? capY : 50;
            const capTextAlign =
              effPos === "custom"
                ? capX >= 66
                  ? "right"
                  : capX <= 34
                  ? "left"
                  : "center"
                : "center";

            return (
              <div
                key={`${cap.id}-box`}
                data-testid={idx === 0 ? "canvas-caption-box" : `canvas-caption-${cap.id}`}
                data-caption-id={cap.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCaptionSelectedOnCanvas(true);
                  if (!isSelected("caption", cap.id)) {
                    onSelectItem({ kind: "caption", id: cap.id }, false);
                  }
                  setContextMenu({
                    clientX: e.clientX,
                    clientY: e.clientY,
                    target: { kind: "caption", id: cap.id },
                  });
                }}
                onPointerDown={(e) => {
                  if (isDrawMode || e.button === 2) return;
                  e.stopPropagation();
                  setCaptionSelectedOnCanvas(true);
                  if (e.ctrlKey && !e.shiftKey) {
                    onSelectItem({ kind: "caption", id: cap.id }, false);
                    setDragTarget({
                      kind: "caption",
                      id: cap.id,
                      mode: "ctrl",
                      startX: e.clientX,
                      startY: e.clientY,
                      origSize: style.font_size,
                      origRot: capRot,
                    });
                  } else {
                    startMultiMove(e, "caption", cap.id);
                  }
                }}
                style={{
                  left: effPos === "custom" ? `${capX}%` : "50%",
                  top:
                    effPos === "custom"
                      ? `${capY}%`
                      : effPos === "top"
                      ? `${scaledMarginV + idx * 28}px`
                      : effPos === "center"
                      ? `${50 + idx * 8}%`
                      : undefined,
                  bottom:
                    effPos === "bottom" ? `${scaledMarginV + idx * 28}px` : undefined,
                  width: "max-content",
                  maxWidth: "74%",
                  transform: `${
                    effPos === "custom"
                      ? `translate(-${anchorX}%, -${anchorY}%)`
                      : effPos === "center"
                      ? "translate(-50%, -50%)"
                      : "translateX(-50%)"
                  } rotate(${capRot}deg)`,
                }}
                title="Drag anywhere independently • Shift+Click to multi-select • Right-click for Position"
                className={`absolute z-30 cursor-move flex flex-col p-1 rounded ${
                  capTextAlign === "right"
                    ? "items-end"
                    : capTextAlign === "left"
                    ? "items-start"
                    : "items-center"
                } ${
                  capSelected
                    ? cap.group_id
                      ? "border border-violet-400"
                      : "border border-[#3b93ff]"
                    : "hover:border hover:border-white/25"
                }`}
              >
                {capSelected && (
                  <CornerHandles
                    label={`${cap.group_id ? "GRP • " : ""}${style.font_size}px • ${capRot}°`}
                    onCornerDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "caption",
                        id: cap.id,
                        mode: "resize",
                        startX: e.clientX,
                        startY: e.clientY,
                        origSize: style.font_size,
                        origRot: capRot,
                      });
                    }}
                    onRotateDown={(e) => {
                      e.stopPropagation();
                      setDragTarget({
                        kind: "caption",
                        id: cap.id,
                        mode: "rotate",
                        startX: e.clientX,
                        startY: e.clientY,
                        origSize: style.font_size,
                        origRot: capRot,
                      });
                    }}
                  />
                )}

                <div
                  key={`${cap.id}-${style.animation}-${animReplayKey}`}
                  className={`whitespace-pre-wrap break-normal leading-snug rounded-md px-3.5 py-1.5 ${animMeta.cssClass}`}
                  style={{
                    animationDuration: `${animDurationMs}ms`,
                    textAlign: capTextAlign,
                    fontFamily: `"${style.font_family}", "Nirmala UI", "Noto Sans Bengali", sans-serif`,
                    fontSize: `${scaledFontSize}px`,
                    color: style.text_color,
                    backgroundColor:
                      style.bg_opacity > 0.02
                        ? hexToRgba(style.bg_color, style.bg_opacity)
                        : "transparent",
                    fontWeight: resolvedWeight,
                    fontStyle: resolvedItalic ? "italic" : "normal",
                    textShadow: style.bg_opacity > 0.02 ? "none" : outlineShadow,
                  }}
                >
                  {cap.text}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right-Click Element Position & Group Context Menu */}
      {contextMenu && (
        <div
          data-testid="canvas-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(window.innerWidth - 245, Math.max(8, contextMenu.clientX))}px`,
            top: `${Math.min(window.innerHeight - 360, Math.max(8, contextMenu.clientY))}px`,
          }}
          className="fixed z-50 w-56 rounded-xl border border-white/15 bg-[#181b23] shadow-2xl p-2.5 space-y-2.5 text-xs select-none"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200 border-b border-white/[0.07] pb-1.5">
            <span className="flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-sky-400" />
              Element Position
            </span>
            <span className="font-mono text-[10px] text-zinc-400 capitalize">
              {contextMenu.target.kind.replace("_", " ")}
            </span>
          </div>

          {/* 3x3 Snap Position Grid */}
          <div className="grid grid-cols-3 gap-1">
            {ALIGN_GRID_PRESETS.map((pos) => (
              <button
                key={pos.label}
                type="button"
                data-testid={`ctx-pos-${pos.label.toLowerCase()}`}
                onClick={() => applyContextPosition(pos.x, pos.y)}
                className="py-1 px-1 rounded bg-[#111317] hover:bg-[#0075ff]/25 border border-white/[0.06] hover:border-[#0075ff]/60 text-[9px] text-zinc-300 hover:text-white transition truncate"
              >
                {pos.label}
              </button>
            ))}
          </div>

          {/* Exact X% / Y% Coordinates */}
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
            <label className="bg-[#111317] border border-white/[0.07] rounded px-2 py-1 flex items-center justify-between">
              <span className="text-zinc-500">X%</span>
              <input
                type="number"
                data-testid="ctx-pos-x-input"
                min={0}
                max={100}
                value={Math.round(ctxCoords.x)}
                onChange={(e) =>
                  applyContextPosition(Number(e.target.value) || 0, ctxCoords.y)
                }
                className="w-10 bg-transparent text-right text-white outline-none"
              />
            </label>
            <label className="bg-[#111317] border border-white/[0.07] rounded px-2 py-1 flex items-center justify-between">
              <span className="text-zinc-500">Y%</span>
              <input
                type="number"
                data-testid="ctx-pos-y-input"
                min={0}
                max={100}
                value={Math.round(ctxCoords.y)}
                onChange={(e) =>
                  applyContextPosition(ctxCoords.x, Number(e.target.value) || 0)
                }
                className="w-10 bg-transparent text-right text-white outline-none"
              />
            </label>
          </div>

          {/* Group & Multi-Select Actions */}
          <div className="border-t border-white/[0.07] pt-2 space-y-1">
            <button
              type="button"
              data-testid="ctx-select-all"
              onClick={() => {
                onSelectAllCanvasItems();
                setContextMenu(null);
              }}
              className="w-full px-2 py-1.5 rounded-lg hover:bg-white/5 text-left text-[11px] text-zinc-200 flex items-center gap-2"
            >
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              Select All Elements
            </button>

            <button
              type="button"
              data-testid="ctx-group-btn"
              disabled={selectedItems.length < 2}
              onClick={() => {
                onGroupSelected();
                setContextMenu(null);
              }}
              className="w-full px-2 py-1.5 rounded-lg hover:bg-[#0075ff]/20 disabled:opacity-35 text-left text-[11px] text-zinc-100 flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Group className="w-3.5 h-3.5 text-violet-400" />
                Group Selected
              </span>
              <span className="text-[9px] font-mono text-zinc-400">Ctrl+G</span>
            </button>

            {anyGrouped && (
              <button
                type="button"
                data-testid="ctx-ungroup-btn"
                onClick={() => {
                  onUngroupSelected();
                  setContextMenu(null);
                }}
                className="w-full px-2 py-1.5 rounded-lg hover:bg-white/5 text-left text-[11px] text-violet-200 flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Ungroup className="w-3.5 h-3.5 text-violet-400" />
                  Ungroup
                </span>
                <span className="text-[9px] font-mono text-zinc-400">Ctrl+Shift+G</span>
              </button>
            )}
          </div>

          {/* Image Overlay Fullscreen / Canvas Background Actions */}
          {contextMenu.target.kind === "overlay" &&
            (() => {
              const targetId = contextMenu.target.id;
              const targetOv = project.overlays.find((o) => o.id === targetId);
              if (!targetOv || (targetOv.kind !== "image" && targetOv.kind !== "video")) return null;
              const isBg = Boolean(targetOv.is_background);
              return (
                <div className="border-t border-white/[0.07] pt-2 space-y-1">
                  <button
                    type="button"
                    data-testid="ctx-set-bg-btn"
                    onClick={() => {
                      onChangeOverlays(
                        project.overlays.map((item) => {
                          if (item.id === targetId) {
                            const nextBg = !isBg;
                            return {
                              ...item,
                              is_background: nextBg,
                              fit_mode: nextBg ? "cover" : "contain",
                              x: 50,
                              y: 50,
                              rotation: 0,
                              width: nextBg ? 100 : Math.min(80, Math.max(30, item.width || 45)),
                            };
                          }
                          if (!isBg && (item.kind === "image" || item.kind === "video") && item.is_background) {
                            return { ...item, is_background: false, fit_mode: "contain" };
                          }
                          return item;
                        })
                      );
                      setContextMenu(null);
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center gap-2 ${
                      isBg
                        ? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                        : "bg-[#6c5ce7]/20 text-white hover:bg-[#6c5ce7]/35"
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-sky-300" />
                    {isBg ? "Detach from Background" : "Set as Canvas Background"}
                  </button>
                  <button
                    type="button"
                    data-testid="ctx-fit-full-btn"
                    onClick={() => {
                      onChangeOverlays(
                        project.overlays.map((item) =>
                          item.id === targetId
                            ? {
                                ...item,
                                is_background: false,
                                fit_mode: "contain",
                                x: 50,
                                y: 50,
                                width: 100,
                                rotation: 0,
                              }
                            : item
                        )
                      );
                      setContextMenu(null);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-white/5 text-left text-[11px] text-zinc-200 flex items-center gap-2"
                  >
                    <Expand className="w-3.5 h-3.5 text-emerald-300" />
                    Fit Full Screen (100%)
                  </button>
                  {onAddOverlayAsNextSlide && (
                    <button
                      type="button"
                      data-testid="ctx-image-to-slide-btn"
                      onClick={() => {
                        onAddOverlayAsNextSlide(targetId);
                        setContextMenu(null);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-left text-[11px] text-sky-200 flex items-center gap-2"
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-300" />
                      Add Image as Next Slide
                    </button>
                  )}
                </div>
              );
            })()}

          {/* Layering + Duplicate / Delete */}
          <div className="border-t border-white/[0.07] pt-2 grid grid-cols-2 gap-1 text-[10px]">
            {(contextMenu.target.kind === "element" ||
              contextMenu.target.kind === "overlay") && (
              <>
                <button
                  type="button"
                  onClick={() => handleLayerOrder("front")}
                  className="px-2 py-1 rounded bg-[#111317] hover:bg-white/10 text-zinc-200 flex items-center justify-center gap-1"
                >
                  <ArrowUpToLine className="w-3 h-3" /> Front
                </button>
                <button
                  type="button"
                  onClick={() => handleLayerOrder("back")}
                  className="px-2 py-1 rounded bg-[#111317] hover:bg-white/10 text-zinc-200 flex items-center justify-center gap-1"
                >
                  <ArrowDownToLine className="w-3 h-3" /> Back
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                onDuplicateSelected();
                setContextMenu(null);
              }}
              className="px-2 py-1 rounded bg-[#111317] hover:bg-white/10 text-zinc-200 flex items-center justify-center gap-1"
            >
              <Copy className="w-3 h-3" /> Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteSelected();
                setContextMenu(null);
              }}
              className="px-2 py-1 rounded bg-rose-950/50 hover:bg-rose-900/60 text-rose-200 flex items-center justify-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Purple Scrubber + Transport Bar matching Screenshot 1 & 2 */}
      <div className="shrink-0 px-2.5 sm:px-5 pb-2 space-y-1.5">
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(Number((ratio * Math.max(0.5, trimEnd || project.metadata.duration || 5)).toFixed(2)));
          }}
          className="relative h-1.5 rounded-full bg-[#24243e] cursor-pointer group"
        >
          <div
            style={{
              width: `${Math.max(
                0,
                Math.min(
                  100,
                  (currentTime / Math.max(0.5, project.metadata.duration || 5)) * 100
                )
              )}%`,
            }}
            className="h-full rounded-full bg-[#6c5ce7] relative"
          >
            <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#8b5cf6] border-2 border-white shadow" />
          </div>
        </div>

        <div className="h-8 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1 sm:gap-2 font-mono text-[10px] sm:text-[11px] tabular-nums shrink-0">
            <span className="text-[#60a5fa] font-semibold">
              {formatTimecode(currentTime)}
            </span>
            <span className="text-zinc-500">/</span>
            <span className="text-zinc-400">
              {formatTimecode(project.metadata.duration || 5)}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3.5">
            <button
              type="button"
              onClick={() => onSeek(project.trim_start || 0)}
              className="text-zinc-300 hover:text-white transition"
              title="Jump to Trim In"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              data-testid="transport-play-btn"
              onClick={handleTogglePlay}
              className="px-3 py-1 rounded-full bg-[#8B5CF6] hover:bg-[#7c4dff] text-white text-[11px] font-semibold flex items-center justify-center gap-1 shadow transition"
              title="Play / Pause Video (Space)"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="transport-stop-btn"
              onClick={handleStopPlayback}
              className="w-7 h-7 rounded-full hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 flex items-center justify-center transition"
              title="Stop Playback"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => onSeek(trimEnd)}
              className="text-zinc-300 hover:text-white transition"
              title="Jump to Trim Out"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setLoopTrim((v) => !v)}
              className={`p-1.5 rounded-md transition ${
                loopTrim
                  ? "text-[#a29bfe] bg-[#6c5ce7]/20"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
              title="Loop within trim range"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
              title={muted ? "Unmute" : "Mute"}
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                const vid = videoRef.current;
                if (vid && vid.requestFullscreen) {
                  vid.requestFullscreen().catch(() => undefined);
                }
              }}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
              title="Fullscreen video"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
