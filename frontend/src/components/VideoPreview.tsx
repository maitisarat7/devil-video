import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  CAPTION_ANIMATIONS,
  FONT_WEIGHT_VARIANTS,
  VIDEO_TRANSITIONS,
} from "../data/catalog";
import type {
  BrandWatermarkConfig,
  CanvasTransform,
  DrawStrokeItem,
  OverlayItem,
  Project,
  ShapeElementItem,
  SubtitleStyle,
  WatermarkRemovalRegion,
} from "../types/studio";
import { formatTimecode, hexToRgba } from "../utils/time";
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
  animReplayKey: number;
  previewTx: { xfade: string; key: number } | null;
  drawTool: DrawStrokeItem["tool"];
  drawColor: string;
  drawSize: number;
  drawOpacity: number;
  onSelectItem: (item: SelectedTimelineItem | null) => void;
  onTimeUpdate: (time: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSeek: (time: number) => void;
  onDetectedDuration?: (duration: number, width: number, height: number) => void;
  onChangeStyle: (style: SubtitleStyle) => void;
  onChangeCanvasTransform: (transform: CanvasTransform) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onChangeDrawStrokes: (strokes: DrawStrokeItem[]) => void;
  onChangeWatermarkRemovals: (regions: WatermarkRemovalRegion[]) => void;
  onChangeBrandWatermark: (wm: BrandWatermarkConfig) => void;
}

type DragTarget =
  | { kind: "pan"; startX: number; startY: number; origX: number; origY: number }
  | { kind: "caption"; mode: "move" | "resize" | "rotate" | "ctrl"; startX: number; startY: number; origSize: number; origRot: number }
  | { kind: "element"; id: string; mode: "move" | "resize" | "rotate" | "ctrl"; startX: number; startY: number; origW: number; origH: number; origRot: number }
  | { kind: "overlay"; id: string; mode: "move" | "resize" | "rotate" | "ctrl"; startX: number; startY: number; origW: number; origRot: number }
  | { kind: "wm_cut"; id: string; mode: "move" | "resize"; startX: number; startY: number; origW: number; origH: number }
  | { kind: "brand_wm" }
  | null;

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
}> = ({ label, onCornerDown, onRotateDown }) => (
  <>
    {label && (
      <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#0075ff] text-[9px] font-mono text-white whitespace-nowrap shadow">
        {label}
      </span>
    )}
    {onRotateDown && (
      <div
        onPointerDown={onRotateDown}
        title="Drag to rotate angle (or hold Ctrl + drag)"
        className="absolute -top-5 right-1 w-4 h-4 rounded-full bg-white border border-[#0075ff] text-[#0075ff] flex items-center justify-center cursor-grab shadow z-40"
      >
        <RotateCw className="w-2.5 h-2.5" />
      </div>
    )}
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize (or Ctrl + drag)"
      className="absolute -top-1.5 -left-1.5 w-2.5 h-2.5 bg-white border border-[#0075ff] rounded-[2px] cursor-nwse-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize (or Ctrl + drag)"
      className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-white border border-[#0075ff] rounded-[2px] cursor-nesw-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize (or Ctrl + drag)"
      className="absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 bg-white border border-[#0075ff] rounded-[2px] cursor-nesw-resize z-40 shadow"
    />
    <div
      onPointerDown={onCornerDown}
      title="Drag corner to resize (or Ctrl + drag)"
      className="absolute -bottom-1.5 -right-1.5 w-2.5 h-2.5 bg-white border border-[#0075ff] rounded-[2px] cursor-nwse-resize z-40 shadow"
    />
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
  animReplayKey,
  previewTx,
  drawTool,
  drawColor,
  drawSize,
  drawOpacity,
  onSelectItem,
  onTimeUpdate,
  onPlayingChange,
  onSeek,
  onDetectedDuration,
  onChangeStyle,
  onChangeCanvasTransform,
  onChangeElements,
  onChangeOverlays,
  onChangeDrawStrokes,
  onChangeWatermarkRemovals,
  onChangeBrandWatermark,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(400);
  const [muted, setMuted] = useState(false);
  const [loopTrim, setLoopTrim] = useState(true);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [activeStroke, setActiveStroke] = useState<DrawStrokeItem | null>(null);
  const [captionSelectedOnCanvas, setCaptionSelectedOnCanvas] = useState(false);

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
    const vid = videoRef.current;
    if (!vid || !videoSrc) return;
    if (isPlaying) {
      vid.play().catch(() => onPlayingChange(false));
    } else {
      vid.pause();
    }
  }, [isPlaying, videoSrc, onPlayingChange]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !videoSrc) return;
    const clipStart = activeClip?.start ?? 0;
    const relTime = Math.max(0, currentTime - clipStart);
    if (Math.abs(vid.currentTime - relTime) > 0.22) {
      vid.currentTime = relTime;
    }
  }, [currentTime, videoSrc, activeClip]);

  useEffect(() => {
    if (videoSrc || !isPlaying) return;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const trimEnd = project.trim_end || project.metadata.duration || 5;
      const trimStart = project.trim_start || 0;
      let next = currentTime + dt;
      if (next >= trimEnd) {
        if (loopTrim) {
          next = trimStart;
        } else {
          onTimeUpdate(trimEnd);
          onPlayingChange(false);
          return;
        }
      }
      onTimeUpdate(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    videoSrc,
    isPlaying,
    currentTime,
    loopTrim,
    project.trim_start,
    project.trim_end,
    project.metadata.duration,
    onTimeUpdate,
    onPlayingChange,
  ]);

  const toStagePct = (clientX: number, clientY: number): [number, number] => {
    const el = stageRef.current;
    if (!el) return [50, 50];
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return [Number(xPct.toFixed(1)), Number(yPct.toFixed(1))];
  };

  useEffect(() => {
    if (!dragTarget) return;

    const onMove = (e: PointerEvent) => {
      if (dragTarget.kind === "pan") {
        const el = stageRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const dx = ((e.clientX - dragTarget.startX) / rect.width) * 100;
        const dy = ((e.clientY - dragTarget.startY) / rect.height) * 100;
        onChangeCanvasTransform({
          ...project.canvas_transform,
          pan_x: Math.max(-50, Math.min(50, Number((dragTarget.origX + dx).toFixed(1)))),
          pan_y: Math.max(-50, Math.min(50, Number((dragTarget.origY + dy).toFixed(1)))),
        });
        return;
      }

      const dxPx = "startX" in dragTarget ? e.clientX - dragTarget.startX : 0;
      const dyPx = "startY" in dragTarget ? e.clientY - dragTarget.startY : 0;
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
            rotation: nextRot,
          });
        } else if (dragTarget.mode === "rotate") {
          const nextRot = Math.max(-180, Math.min(180, Math.round(dragTarget.origRot + dxPx * 0.7)));
          onChangeStyle({ ...project.subtitle_style, rotation: nextRot });
        } else {
          onChangeStyle({
            ...project.subtitle_style,
            position: "custom",
            pos_x: x,
            pos_y: y,
          });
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
        } else {
          onChangeElements(
            project.elements.map((item) =>
              item.id === dragTarget.id ? { ...item, x, y } : item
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
        } else {
          onChangeOverlays(
            project.overlays.map((item) =>
              item.id === dragTarget.id ? { ...item, x, y } : item
            )
          );
        }
      } else if (dragTarget.kind === "wm_cut") {
        if (dragTarget.mode === "resize") {
          const nextW = Math.max(4, Math.min(80, Number((dragTarget.origW + dxPx * 0.2).toFixed(1))));
          const nextH = Math.max(4, Math.min(80, Number((dragTarget.origH + dyPx * 0.2).toFixed(1))));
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
                    x: Math.max(0, Math.min(98 - item.width, Number((x - item.width / 2).toFixed(1)))),
                    y: Math.max(0, Math.min(98 - item.height, Number((y - item.height / 2).toFixed(1)))),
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
    project.subtitle_style,
    project.elements,
    project.overlays,
    project.watermark_removals,
    project.brand_watermark,
    onChangeCanvasTransform,
    onChangeStyle,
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

  const trimEnd = project.trim_end || project.metadata.duration || 12;
  const txDuration = project.transition.duration || 0.6;

  const activeTx = useMemo(() => {
    if (previewTx) {
      const found = VIDEO_TRANSITIONS.find((t) => t.xfade === previewTx.xfade);
      if (found) return { cssClass: found.cssClass, key: `pv-${previewTx.key}` };
    }
    if (
      project.transition.intro_transition !== "none" &&
      currentTime >= project.trim_start &&
      currentTime <= project.trim_start + txDuration
    ) {
      const found = VIDEO_TRANSITIONS.find(
        (t) => t.xfade === project.transition.intro_transition
      );
      if (found) return { cssClass: found.cssClass, key: `in-${found.xfade}` };
    }
    if (
      project.transition.outro_transition !== "none" &&
      currentTime >= trimEnd - txDuration &&
      currentTime <= trimEnd
    ) {
      const found = VIDEO_TRANSITIONS.find(
        (t) => t.xfade === project.transition.outro_transition
      );
      if (found) return { cssClass: found.cssClass, key: `out-${found.xfade}` };
    }
    return null;
  }, [previewTx, project.transition, project.trim_start, trimEnd, currentTime, txDuration]);

  const outlineShadow =
    style.outline_width > 0
      ? `${style.outline_width}px 0 0 ${style.outline_color}, -${style.outline_width}px 0 0 ${style.outline_color}, 0 ${style.outline_width}px 0 ${style.outline_color}, 0 -${style.outline_width}px 0 ${style.outline_color}, 0 2px 6px rgba(0,0,0,0.8)`
      : "0 2px 6px rgba(0,0,0,0.7)";

  const aspectRatio =
    project.metadata.width && project.metadata.height
      ? `${project.metadata.width} / ${project.metadata.height}`
      : "16 / 9";

  const isDrawMode = activeTab === "draw";
  const zoom = project.canvas_transform.zoom || 1.0;

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0f1116]">
      {/* Video Frame Canvas */}
      <div className="flex-1 min-h-0 px-5 pt-3 pb-2 flex items-center justify-center">
        <div
          ref={stageRef}
          style={{ aspectRatio }}
          onWheel={(e) => {
            e.preventDefault();
            if (e.ctrlKey && (captionSelectedOnCanvas || selectedItem?.kind === "caption")) {
              const delta = e.deltaY < 0 ? 2 : -2;
              onChangeStyle({
                ...style,
                font_size: Math.max(14, Math.min(72, style.font_size + delta)),
              });
              return;
            }
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            const nextZoom = Math.max(0.5, Math.min(3.0, Number((zoom + delta).toFixed(2))));
            onChangeCanvasTransform({ ...project.canvas_transform, zoom: nextZoom });
          }}
          onPointerDown={(e) => {
            setCaptionSelectedOnCanvas(false);
            if (isDrawMode) {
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
          className={`relative max-h-full max-w-full w-auto h-full rounded-md overflow-hidden bg-[#08090c] border border-white/[0.06] shadow-2xl flex items-center justify-center ${
            isDrawMode
              ? "cursor-crosshair"
              : toolMode === "hand" || zoom > 1.02
              ? "cursor-grab active:cursor-grabbing"
              : ""
          }`}
        >
          {/* Zoomable & Pannable Video Layer */}
          <div
            key={activeTx?.key ?? "static-stage"}
            style={{
              animationDuration: activeTx ? `${Math.round(txDuration * 1000)}ms` : undefined,
              transform: `scale(${zoom}) translate(${project.canvas_transform.pan_x}%, ${project.canvas_transform.pan_y}%)`,
              transformOrigin: "center center",
            }}
            className={`w-full h-full transition-transform duration-75 ${activeTx?.cssClass ?? ""}`}
          >
            {!hasMainClip ? (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#0b0d12] p-6 text-center">
                <div className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-sky-300 mb-2">
                  {project.metadata.width} × {project.metadata.height}
                </div>
                <div className="text-sm font-semibold text-zinc-200">
                  Blank Timeline Ready
                </div>
                <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                  Upload a video from the top bar or click{" "}
                  <strong className="text-zinc-300">+5s Slide</strong> on the timeline to start building.
                </p>
              </div>
            ) : videoSrc ? (
              <video
                ref={videoRef}
                src={videoSrc}
                muted={muted}
                playsInline
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (onDetectedDuration && v.duration) {
                    onDetectedDuration(
                      Number(v.duration.toFixed(3)),
                      v.videoWidth || 1920,
                      v.videoHeight || 1080
                    );
                  }
                }}
                onTimeUpdate={(e) => {
                  const clipStart = activeClip?.start ?? 0;
                  const t = clipStart + e.currentTarget.currentTime;
                  if (loopTrim && trimEnd > project.trim_start && t >= trimEnd) {
                    e.currentTarget.currentTime = Math.max(0, project.trim_start - clipStart);
                    onTimeUpdate(project.trim_start);
                  } else {
                    onTimeUpdate(t);
                  }
                }}
                onEnded={() => {
                  if (activeClip) {
                    const clipEnd = activeClip.start + activeClip.duration;
                    if (clipEnd < trimEnd - 0.05) {
                      onTimeUpdate(clipEnd);
                      return;
                    }
                  }
                  onPlayingChange(false);
                }}
                onClick={() => {
                  if (!isDrawMode && toolMode !== "hand") onPlayingChange(!isPlaying);
                }}
                className="w-full h-full object-contain cursor-pointer"
              />
            ) : (
              <div
                onClick={() => {
                  if (!isDrawMode && toolMode !== "hand" && zoom <= 1.02) {
                    onPlayingChange(!isPlaying);
                  }
                }}
                style={{
                  backgroundColor: activeClip?.bg_color || "#141822",
                }}
                className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-white/[0.04] via-transparent to-black/40 cursor-pointer p-6 text-center relative"
              >
                <div className="px-2.5 py-1 rounded-full bg-[#0075ff]/15 border border-[#0075ff]/30 text-sky-300 text-[11px] font-medium flex items-center gap-1.5 mb-2.5">
                  <Sparkles className="w-3 h-3" />
                  {activeClip ? activeClip.label : "Local Studio Preview Canvas"}
                </div>
                <div className="text-base sm:text-lg font-semibold text-zinc-100">
                  {project.name}
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-md">
                  Click any caption/shape/overlay for corner resize & angle handles, or hover the right side of the timeline to + Add More (5s).
                </p>
                <div className="mt-3 font-mono text-xl font-semibold text-[#3b93ff] tabular-nums">
                  {formatTimecode(currentTime)}
                </div>
              </div>
            )}
          </div>

          {/* Overlays Layer (with Corner Resize & Angle Handles!) */}
          {visibleOverlays.map((ov) => {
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
            const isSel = selectedItem?.kind === "overlay" && selectedItem?.id === ov.id;
            const rot = ov.rotation ?? 0;
            return (
              <div
                key={ov.id}
                onPointerDown={(e) => {
                  if (isDrawMode) return;
                  e.stopPropagation();
                  onSelectItem({ kind: "overlay", id: ov.id });
                  setDragTarget({
                    kind: "overlay",
                    id: ov.id,
                    mode: e.ctrlKey ? "ctrl" : "move",
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: ov.width,
                    origRot: rot,
                  });
                }}
                style={{
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  opacity: ov.opacity,
                  transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                }}
                title="Drag to move • Drag corner or Ctrl+drag to resize & rotate"
                className={`absolute z-20 cursor-move select-none p-1 ${
                  isSel ? "border border-[#3b93ff] rounded" : "hover:border hover:border-white/30 rounded"
                }`}
              >
                {isSel && (
                  <CornerHandles
                    label={`W ${Math.round(ov.width)}% • ${rot}°`}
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
                {ov.kind === "image" && (ov.localUrl || ov.filename) ? (
                  <img
                    src={ov.localUrl || `/api/media/uploads/${encodeURIComponent(ov.filename)}`}
                    alt={ov.label}
                    style={{ width: `${ov.width * 3.5}px` }}
                    className="rounded shadow-lg pointer-events-none"
                  />
                ) : (
                  <span
                    style={{
                      backgroundColor: ov.bg_color,
                      color: ov.text_color,
                      fontSize: `${Math.max(10, Math.round(ov.width * 0.62))}px`,
                    }}
                    className="px-2.5 py-1 rounded-md font-bold tracking-wide shadow-lg border border-white/15 whitespace-nowrap block"
                  >
                    {ov.label}
                  </span>
                )}
              </div>
            );
          })}

          {/* Shape Elements & Patterns Layer (with Corner Resize & Angle Handles!) */}
          {visibleElements.map((el) => {
            const isSel = selectedItem?.kind === "element" && selectedItem?.id === el.id;
            return (
              <div
                key={el.id}
                onPointerDown={(e) => {
                  if (isDrawMode) return;
                  e.stopPropagation();
                  onSelectItem({ kind: "element", id: el.id });
                  setDragTarget({
                    kind: "element",
                    id: el.id,
                    mode: e.ctrlKey ? "ctrl" : "move",
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: el.width,
                    origH: el.height,
                    origRot: el.rotation,
                  });
                }}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.width}%`,
                  height: `${el.height}%`,
                  opacity: el.opacity,
                  transform: `translate(-50%, -50%) rotate(${el.rotation}deg)`,
                }}
                title="Drag to move • Drag corner or Ctrl+drag to resize & rotate"
                className={`absolute z-10 cursor-move ${
                  isSel ? "border border-[#3b93ff]" : "hover:border hover:border-white/25"
                }`}
              >
                {isSel && (
                  <CornerHandles
                    label={`${Math.round(el.width)}%×${Math.round(el.height)}% • ${Math.round(el.rotation)}°`}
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
                {renderShapePattern(el)}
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

          {/* Watermark Removal Cut Boxes (with corner resize!) */}
          {project.watermark_removals
            .filter((wm) => wm.enabled)
            .map((wm, idx) => (
              <div
                key={wm.id}
                onPointerDown={(e) => {
                  if (isDrawMode) return;
                  e.stopPropagation();
                  setDragTarget({
                    kind: "wm_cut",
                    id: wm.id,
                    mode: "move",
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: wm.width,
                    origH: wm.height,
                  });
                }}
                style={{
                  left: `${wm.x}%`,
                  top: `${wm.y}%`,
                  width: `${wm.width}%`,
                  height: `${wm.height}%`,
                  backdropFilter: wm.mode === "fill" ? undefined : `blur(${wm.blur_strength}px)`,
                  backgroundColor:
                    wm.mode === "fill" ? "rgba(0,0,0,0.88)" : "rgba(255,255,255,0.08)",
                }}
                title="Drag over watermark or resize corners"
                className="absolute z-30 border border-dashed border-emerald-400 rounded cursor-move flex items-center justify-center"
              >
                <span className="text-[9px] font-mono bg-emerald-950/90 text-emerald-200 px-1 rounded">
                  WM CUT #{idx + 1}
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
                      origW: wm.width,
                      origH: wm.height,
                    });
                  }}
                  className="absolute -bottom-1.5 -right-1.5 w-2.5 h-2.5 bg-emerald-400 border border-black rounded-[2px] cursor-nwse-resize"
                />
              </div>
            ))}

          {/* Optional Brand Watermark */}
          {project.brand_watermark.enabled && project.brand_watermark.text && (
            <div
              onPointerDown={(e) => {
                if (isDrawMode) return;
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

          {/* Live Synced Draggable, Corner-Resizable & Angle-Adjustable Subtitle Overlay */}
          {activeCaptions.length > 0 && (
            <div
              onPointerDown={(e) => {
                if (isDrawMode) return;
                e.stopPropagation();
                setCaptionSelectedOnCanvas(true);
                onSelectItem({ kind: "caption", id: activeCaptions[0].id });
                setDragTarget({
                  kind: "caption",
                  mode: e.ctrlKey ? "ctrl" : "move",
                  startX: e.clientX,
                  startY: e.clientY,
                  origSize: style.font_size,
                  origRot: style.rotation ?? 0,
                });
              }}
              style={{
                left: style.position === "custom" ? `${style.pos_x}%` : "50%",
                top:
                  style.position === "custom"
                    ? `${style.pos_y}%`
                    : style.position === "top"
                    ? `${scaledMarginV}px`
                    : style.position === "center"
                    ? "50%"
                    : undefined,
                bottom:
                  style.position === "bottom" ? `${scaledMarginV}px` : undefined,
                transform: `${
                  style.position === "custom" || style.position === "center"
                    ? "translate(-50%, -50%)"
                    : "translateX(-50%)"
                } rotate(${style.rotation ?? 0}deg)`,
              }}
              title="Click to show resize/angle border • Drag corners or hold Ctrl+drag to resize & angle"
              className={`absolute z-30 max-w-[90%] cursor-move flex flex-col items-center gap-1.5 p-1 rounded ${
                captionSelectedOnCanvas || selectedItem?.kind === "caption"
                  ? "border border-[#3b93ff]"
                  : "hover:border hover:border-white/25"
              }`}
            >
              {(captionSelectedOnCanvas || selectedItem?.kind === "caption") && (
                <CornerHandles
                  label={`${style.font_size}px • ${style.rotation ?? 0}°`}
                  onCornerDown={(e) => {
                    e.stopPropagation();
                    setDragTarget({
                      kind: "caption",
                      mode: "resize",
                      startX: e.clientX,
                      startY: e.clientY,
                      origSize: style.font_size,
                      origRot: style.rotation ?? 0,
                    });
                  }}
                  onRotateDown={(e) => {
                    e.stopPropagation();
                    setDragTarget({
                      kind: "caption",
                      mode: "rotate",
                      startX: e.clientX,
                      startY: e.clientY,
                      origSize: style.font_size,
                      origRot: style.rotation ?? 0,
                    });
                  }}
                />
              )}

              {activeCaptions.map((cap) => (
                <div
                  key={`${cap.id}-${style.animation}-${animReplayKey}`}
                  className={`text-center whitespace-pre-wrap leading-snug rounded-md px-3.5 py-1.5 ${animMeta.cssClass}`}
                  style={{
                    animationDuration: `${animDurationMs}ms`,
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
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Minimal Transport Bar + Zoom Controls */}
      <div className="h-10 shrink-0 px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLoopTrim((v) => !v)}
            className={`px-2 py-1 rounded-md text-[11px] flex items-center gap-1 transition ${
              loopTrim
                ? "bg-[#1e2533] text-[#3b93ff]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
            title="Loop within trim range"
          >
            <Repeat className="w-3 h-3" />
            <span className="hidden sm:inline">Loop</span>
          </button>

          <div className="hidden md:flex items-center gap-1 bg-[#171a20] border border-white/[0.06] rounded-md px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
            <button
              type="button"
              onClick={() =>
                onChangeCanvasTransform({
                  ...project.canvas_transform,
                  zoom: Math.max(0.5, Number((zoom - 0.15).toFixed(2))),
                })
              }
              className="p-0.5 hover:text-white"
              title="Zoom Out"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="w-9 text-center">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() =>
                onChangeCanvasTransform({
                  ...project.canvas_transform,
                  zoom: Math.min(3.0, Number((zoom + 0.15).toFixed(2))),
                })
              }
              className="p-0.5 hover:text-white"
              title="Zoom In"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            {zoom !== 1 && (
              <button
                type="button"
                onClick={() =>
                  onChangeCanvasTransform({ zoom: 1, pan_x: 0, pan_y: 0 })
                }
                className="p-0.5 text-[#3b93ff] hover:text-sky-300"
                title="Reset Zoom & Pan"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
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
            onClick={() => onPlayingChange(!isPlaying)}
            className="w-7 h-7 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition"
            title="Play / Pause (Space)"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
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

        <div className="flex items-center justify-end gap-2">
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
    </section>
  );
};
