import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  ClipboardPaste,
  Copy,
  Film,
  Layers,
  Mic,
  Minus,
  MoveRight,
  Music,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Shapes,
  Sparkles,
  SlidersHorizontal,
  Subtitles,
  Trash2,
  Type,
} from "lucide-react";
import { MEDIA_LIBRARY_DRAG_TYPE } from "../types/studio";
import type {
  CaptionSegment,
  MediaLibraryItem,
  MusicTrackItem,
  OverlayItem,
  ShapeElementItem,
  TransitionConfig,
  VideoClipItem,
  VideoEffectConfig,
  VoiceoverTrackItem,
} from "../types/studio";
import { formatTimecode } from "../utils/time";

export type TimelineItemKind =
  | "video"
  | "caption"
  | "voiceover"
  | "music"
  | "element"
  | "overlay";

export interface SelectedTimelineItem {
  kind: TimelineItemKind;
  id: string;
}

interface BottomTimelineProps {
  duration: number;
  clips: VideoClipItem[];
  currentTime: number;
  trimStart: number;
  trimEnd: number;
  timelineZoom: number;
  captions: CaptionSegment[];
  voiceovers: VoiceoverTrackItem[];
  musicTracks: MusicTrackItem[];
  elements: ShapeElementItem[];
  overlays: OverlayItem[];
  transition: TransitionConfig;
  videoEffect?: VideoEffectConfig | null;
  subtitleAnimation?: string;
  selectedItem: SelectedTimelineItem | null;
  silenceRemoved: boolean;
  hasClipboard?: boolean;
  onSeek: (time: number) => void;
  onOpenEffectSettings?: () => void;
  onTimelineZoomChange: (zoom: number) => void;
  onTrimChange: (trimStart: number, trimEnd: number) => void;
  onChangeCaptions: (captions: CaptionSegment[]) => void;
  onChangeVoiceovers: (voiceovers: VoiceoverTrackItem[]) => void;
  onChangeMusicTracks: (tracks: MusicTrackItem[]) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onAddSlide5s: () => void;
  onAppendVideoClick: () => void;
  onDropMedia?: (item: MediaLibraryItem, atTime: number) => void;
  onResizeClip?: (clipId: string, newDuration: number) => void;
  onSelectItem: (item: SelectedTimelineItem | null) => void;
  onSelectAudioTrack?: () => void;
  onOpenClipTransition?: (clipIndex: number) => void;
  onCopySelected?: () => void;
  onPasteAtTime?: (time: number) => void;
  onFocusItemTab?: (kind: TimelineItemKind) => void;
  onDuplicateSelected: () => void;
  onSplitCaptionAtPlayhead: (atTime?: number) => void;
  onDeleteSelected: () => void;
}

interface TimelineContextMenuState {
  clientX: number;
  clientY: number;
  time: number;
  item: SelectedTimelineItem | null;
  label: string;
}

function parseDraggedMedia(payload: string): MediaLibraryItem | null {
  try {
    const parsed: unknown = JSON.parse(payload);
    if (!parsed || typeof parsed !== "object") return null;
    const item = parsed as Partial<MediaLibraryItem>;
    if (
      typeof item.id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.duration !== "number" ||
      (item.kind !== "video" && item.kind !== "image" && item.kind !== "audio")
    ) {
      return null;
    }
    return item as MediaLibraryItem;
  } catch {
    return null;
  }
}

type DragState =
  | { kind: "playhead" }
  | { kind: "trim-start" }
  | { kind: "trim-end" }
  | { kind: "video-left"; id: string; fixedEnd: number }
  | { kind: "video-right"; id: string; fixedStart: number }
  | { kind: "caption-move"; id: string; grabOffset: number; length: number }
  | { kind: "caption-left"; id: string; fixedEnd: number }
  | { kind: "caption-right"; id: string; fixedStart: number }
  | { kind: "voiceover-move"; id: string; grabOffset: number }
  | { kind: "voiceover-left"; id: string; fixedEnd: number }
  | { kind: "voiceover-right"; id: string; fixedStart: number }
  | { kind: "music-move"; id: string; grabOffset: number }
  | { kind: "music-left"; id: string; fixedEnd: number }
  | { kind: "music-right"; id: string; fixedStart: number }
  | { kind: "element-move"; id: string; grabOffset: number; length: number }
  | { kind: "element-left"; id: string; fixedEnd: number }
  | { kind: "element-right"; id: string; fixedStart: number }
  | { kind: "overlay-move"; id: string; grabOffset: number; length: number }
  | { kind: "overlay-left"; id: string; fixedEnd: number }
  | { kind: "overlay-right"; id: string; fixedStart: number }
  | null;

/**
 * Automatically place overlapping timeline items into stacked lanes underneath
 * so overlapping captions, music clips, voiceovers, or overlays never collide.
 */
function assignLanes<T extends { start: number; end: number }>(
  items: T[]
): Array<{ item: T; lane: number }> {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const laneEnds: number[] = [];
  return sorted.map((item) => {
    let lane = laneEnds.findIndex((endT) => item.start >= endT - 0.01);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }
    return { item, lane };
  });
}

export const BottomTimeline: React.FC<BottomTimelineProps> = ({
  duration,
  clips,
  currentTime,
  trimStart,
  trimEnd,
  timelineZoom,
  captions,
  voiceovers,
  musicTracks,
  elements,
  overlays,
  transition,
  videoEffect = null,
  subtitleAnimation = "none",
  selectedItem,
  silenceRemoved,
  hasClipboard = false,
  onSeek,
  onOpenEffectSettings,
  onTimelineZoomChange,
  onTrimChange,
  onChangeCaptions,
  onChangeVoiceovers,
  onChangeMusicTracks,
  onChangeElements,
  onChangeOverlays,
  onAddSlide5s,
  onAppendVideoClick,
  onDropMedia,
  onResizeClip,
  onSelectItem,
  onSelectAudioTrack,
  onOpenClipTransition,
  onCopySelected,
  onPasteAtTime,
  onFocusItemTab,
  onDuplicateSelected,
  onSplitCaptionAtPlayhead,
  onDeleteSelected,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<DragState>(null);
  const [hoverX, setHoverX] = useState<{ pct: number; time: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<TimelineContextMenuState | null>(null);
  const zoom = Math.max(1, Math.min(8, timelineZoom || 1));

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 0.5 : -0.5;
        onTimelineZoomChange(
          Math.max(1, Math.min(8, Number((zoom + step).toFixed(2))))
        );
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [zoom, onTimelineZoomChange]);

  const safeDuration = Math.max(1, duration || 0);
  const timelineSpan = Math.max(30, safeDuration);
  const displayDuration = duration || 0;
  const effectiveTrimEnd =
    trimEnd > trimStart ? Math.min(safeDuration, trimEnd) : displayDuration;

  const clientXToRulerTime = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Number((ratio * timelineSpan).toFixed(2));
    },
    [timelineSpan]
  );

  const clientXToTime = useCallback(
    (clientX: number) => {
      return Number(Math.min(safeDuration, clientXToRulerTime(clientX)).toFixed(2));
    },
    [safeDuration, clientXToRulerTime]
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const t = clientXToTime(e.clientX);
      const rawT = clientXToRulerTime(e.clientX);
      switch (dragState.kind) {
        case "playhead":
          onSeek(t);
          break;
        case "trim-start": {
          const clamped = Math.min(t, effectiveTrimEnd - 0.3);
          onTrimChange(Math.max(0, clamped), effectiveTrimEnd);
          break;
        }
        case "trim-end": {
          const clamped = Math.max(t, trimStart + 0.3);
          onTrimChange(trimStart, Math.min(safeDuration, clamped));
          break;
        }
        case "video-left": {
          const nextDur = Math.max(0.5, Number((dragState.fixedEnd - rawT).toFixed(2)));
          onResizeClip?.(dragState.id, nextDur);
          break;
        }
        case "video-right": {
          const nextDur = Math.max(0.5, Number((rawT - dragState.fixedStart).toFixed(2)));
          onResizeClip?.(dragState.id, nextDur);
          break;
        }
        case "caption-move": {
          const nextStart = Math.max(
            0,
            Math.min(
              safeDuration - dragState.length,
              Number((t - dragState.grabOffset).toFixed(2))
            )
          );
          const nextEnd = Number((nextStart + dragState.length).toFixed(2));
          onChangeCaptions(
            captions.map((c) =>
              c.id === dragState.id ? { ...c, start: nextStart, end: nextEnd } : c
            )
          );
          break;
        }
        case "caption-left": {
          const nextStart = Math.max(0, Math.min(dragState.fixedEnd - 0.2, t));
          onChangeCaptions(
            captions.map((c) =>
              c.id === dragState.id ? { ...c, start: Number(nextStart.toFixed(2)) } : c
            )
          );
          break;
        }
        case "caption-right": {
          const nextEnd = Math.min(safeDuration, Math.max(dragState.fixedStart + 0.2, t));
          onChangeCaptions(
            captions.map((c) =>
              c.id === dragState.id ? { ...c, end: Number(nextEnd.toFixed(2)) } : c
            )
          );
          break;
        }
        case "voiceover-move": {
          const nextStart = Math.max(
            0,
            Math.min(safeDuration - 0.5, Number((t - dragState.grabOffset).toFixed(2)))
          );
          onChangeVoiceovers(
            voiceovers.map((v) => (v.id === dragState.id ? { ...v, start: nextStart } : v))
          );
          break;
        }
        case "voiceover-left": {
          const nextStart = Math.max(0, Math.min(dragState.fixedEnd - 0.4, t));
          const nextDur = Number((dragState.fixedEnd - nextStart).toFixed(2));
          onChangeVoiceovers(
            voiceovers.map((v) =>
              v.id === dragState.id
                ? { ...v, start: Number(nextStart.toFixed(2)), duration: nextDur }
                : v
            )
          );
          break;
        }
        case "voiceover-right": {
          const nextEnd = Math.min(safeDuration, Math.max(dragState.fixedStart + 0.4, t));
          const nextDur = Number((nextEnd - dragState.fixedStart).toFixed(2));
          onChangeVoiceovers(
            voiceovers.map((v) =>
              v.id === dragState.id ? { ...v, duration: nextDur } : v
            )
          );
          break;
        }
        case "music-move": {
          const nextStart = Math.max(
            0,
            Math.min(safeDuration - 0.5, Number((t - dragState.grabOffset).toFixed(2)))
          );
          onChangeMusicTracks(
            musicTracks.map((m) => (m.id === dragState.id ? { ...m, start: nextStart } : m))
          );
          break;
        }
        case "music-left": {
          const nextStart = Math.max(0, Math.min(dragState.fixedEnd - 0.4, t));
          const nextDur = Number((dragState.fixedEnd - nextStart).toFixed(2));
          onChangeMusicTracks(
            musicTracks.map((m) =>
              m.id === dragState.id
                ? { ...m, start: Number(nextStart.toFixed(2)), duration: nextDur }
                : m
            )
          );
          break;
        }
        case "music-right": {
          const nextEnd = Math.min(safeDuration, Math.max(dragState.fixedStart + 0.4, t));
          const nextDur = Number((nextEnd - dragState.fixedStart).toFixed(2));
          onChangeMusicTracks(
            musicTracks.map((m) =>
              m.id === dragState.id ? { ...m, duration: nextDur } : m
            )
          );
          break;
        }
        case "element-move": {
          const nextStart = Math.max(
            0,
            Math.min(
              Math.max(0, safeDuration - dragState.length),
              Number((t - dragState.grabOffset).toFixed(2))
            )
          );
          onChangeElements(
            elements.map((el) =>
              el.id === dragState.id
                ? {
                    ...el,
                    start: nextStart,
                    end: Number((nextStart + dragState.length).toFixed(2)),
                  }
                : el
            )
          );
          break;
        }
        case "element-left": {
          const nextStart = Math.max(0, Math.min(dragState.fixedEnd - 0.3, t));
          onChangeElements(
            elements.map((el) =>
              el.id === dragState.id
                ? { ...el, start: Number(nextStart.toFixed(2)) }
                : el
            )
          );
          break;
        }
        case "element-right": {
          const nextEnd = Math.min(safeDuration, Math.max(dragState.fixedStart + 0.3, t));
          onChangeElements(
            elements.map((el) =>
              el.id === dragState.id
                ? { ...el, end: Number(nextEnd.toFixed(2)) }
                : el
            )
          );
          break;
        }
        case "overlay-move": {
          const nextStart = Math.max(
            0,
            Math.min(
              Math.max(0, safeDuration - dragState.length),
              Number((t - dragState.grabOffset).toFixed(2))
            )
          );
          onChangeOverlays(
            overlays.map((ov) =>
              ov.id === dragState.id
                ? {
                    ...ov,
                    start: nextStart,
                    end: Number((nextStart + dragState.length).toFixed(2)),
                  }
                : ov
            )
          );
          break;
        }
        case "overlay-left": {
          const nextStart = Math.max(0, Math.min(dragState.fixedEnd - 0.3, t));
          onChangeOverlays(
            overlays.map((ov) =>
              ov.id === dragState.id
                ? { ...ov, start: Number(nextStart.toFixed(2)) }
                : ov
            )
          );
          break;
        }
        case "overlay-right": {
          const nextEnd = Math.min(safeDuration, Math.max(dragState.fixedStart + 0.3, t));
          onChangeOverlays(
            overlays.map((ov) =>
              ov.id === dragState.id
                ? { ...ov, end: Number(nextEnd.toFixed(2)) }
                : ov
            )
          );
          break;
        }
      }
    };

    const handleUp = () => setDragState(null);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [
    dragState,
    clientXToTime,
    clientXToRulerTime,
    onSeek,
    onTrimChange,
    onResizeClip,
    trimStart,
    effectiveTrimEnd,
    safeDuration,
    captions,
    voiceovers,
    musicTracks,
    elements,
    overlays,
    onChangeCaptions,
    onChangeVoiceovers,
    onChangeMusicTracks,
    onChangeElements,
    onChangeOverlays,
  ]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [contextMenu]);

  const openTimelineContextMenu = (
    e: React.MouseEvent,
    item: SelectedTimelineItem | null,
    label: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (item) {
      onSelectItem(item);
    }
    setContextMenu({
      clientX: e.clientX,
      clientY: e.clientY,
      time: clientXToTime(e.clientX),
      item,
      label,
    });
  };

  const moveItemToTime = (item: SelectedTimelineItem, targetTime: number) => {
    const start = Math.max(0, Math.min(safeDuration - 0.3, Number(targetTime.toFixed(2))));
    if (item.kind === "caption") {
      onChangeCaptions(
        captions.map((c) => {
          if (c.id !== item.id) return c;
          const len = Math.max(0.3, c.end - c.start);
          return { ...c, start, end: Number(Math.min(safeDuration, start + len).toFixed(2)) };
        })
      );
    } else if (item.kind === "element") {
      onChangeElements(
        elements.map((el) => {
          if (el.id !== item.id) return el;
          const len = Math.max(0.3, el.end - el.start);
          return { ...el, start, end: Number(Math.min(safeDuration, start + len).toFixed(2)) };
        })
      );
    } else if (item.kind === "overlay") {
      onChangeOverlays(
        overlays.map((ov) => {
          if (ov.id !== item.id) return ov;
          const len = Math.max(0.3, ov.end - ov.start);
          return { ...ov, start, end: Number(Math.min(safeDuration, start + len).toFixed(2)) };
        })
      );
    } else if (item.kind === "voiceover") {
      onChangeVoiceovers(voiceovers.map((v) => (v.id === item.id ? { ...v, start } : v)));
    } else if (item.kind === "music") {
      onChangeMusicTracks(musicTracks.map((m) => (m.id === item.id ? { ...m, start } : m)));
    }
  };

  const ticks = useMemo(() => {
    const stepSec =
      zoom >= 4 ? 2 : zoom >= 2 ? 5 : timelineSpan <= 40 ? 10 : Math.ceil(timelineSpan / 4 / 10) * 10;
    const minorStep = Math.max(0.5, stepSec / 5);
    const totalMinor = Math.floor(timelineSpan / minorStep);
    return Array.from({ length: totalMinor + 1 }, (_, idx) => {
      const t = Number((idx * minorStep).toFixed(2));
      const isMajor = Math.abs(t % stepSec) < 0.01 || idx === 0;
      return {
        pct: Math.min(100, (t / timelineSpan) * 100),
        isMajor,
        label: isMajor ? `${Math.round(t)}s` : "",
      };
    });
  }, [timelineSpan, zoom]);

  const captionLanes = useMemo(() => assignLanes(captions), [captions]);
  const captionLaneCount = Math.max(1, ...captionLanes.map((l) => l.lane + 1));

  const voiceoverLanes = useMemo(
    () =>
      assignLanes(
        voiceovers.map((v) => ({
          ...v,
          end: v.start + Math.max(1.0, v.duration || 2.0),
        }))
      ),
    [voiceovers]
  );
  const voiceoverLaneCount = Math.max(1, ...voiceoverLanes.map((l) => l.lane + 1));

  const musicLanes = useMemo(
    () =>
      assignLanes(
        musicTracks.map((m) => ({
          ...m,
          end: m.start + Math.max(1.0, m.duration || 4.0),
        }))
      ),
    [musicTracks]
  );
  const musicLaneCount = Math.max(1, ...musicLanes.map((l) => l.lane + 1));

  const visualAddons = useMemo(
    () => [
      ...elements.map((el) => ({ kind: "element" as const, id: el.id, start: el.start, end: el.end, label: el.label || el.shape, isText: false })),
      ...overlays.map((ov) => ({
        kind: "overlay" as const,
        id: ov.id,
        start: ov.start,
        end: ov.end,
        label: ov.label,
        isText: Boolean(ov.preset_id?.startsWith("text_") || ov.preset_id === "modern_text"),
      })),
    ],
    [elements, overlays]
  );
  const visualAddonLanes = useMemo(() => assignLanes(visualAddons), [visualAddons]);
  const visualAddonLaneCount = Math.max(1, ...visualAddonLanes.map((l) => l.lane + 1));

  const toPct = (time: number) =>
    `${Math.max(0, Math.min(100, (time / timelineSpan) * 100))}%`;

  const clipsEndSec = useMemo(
    () =>
      clips.reduce(
        (acc, c) => Math.max(acc, (c.start || 0) + (c.duration || 0)),
        0
      ) || safeDuration,
    [clips, safeDuration]
  );

  const trimStartPct = (trimStart / timelineSpan) * 100;
  const trimEndPct = (effectiveTrimEnd / timelineSpan) * 100;
  const playheadPct = (currentTime / timelineSpan) * 100;
  const hasAudioItems = musicTracks.length > 0 || voiceovers.length > 0;

  return (
    <section
      onContextMenu={(e) => openTimelineContextMenu(e, selectedItem, "Timeline")}
      className="h-56 shrink-0 border-t border-[#25253d] bg-[#101116] flex flex-col select-none"
    >
      {/* Clean Top Timeline Controls Strip */}
      <div className="h-8 shrink-0 px-3 bg-[#13141c] border-b border-white/[0.05] flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onSplitCaptionAtPlayhead()}
            title="Split caption at playhead (S)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedItem}
            title="Duplicate selected item (Ctrl+D)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedItem}
            title="Delete selected item (Del)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-white/5 disabled:opacity-30 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-3.5 bg-white/[0.08] mx-1" />

          <button
            type="button"
            onClick={() =>
              onTrimChange(Math.min(currentTime, effectiveTrimEnd - 0.3), effectiveTrimEnd)
            }
            title="Set Trim In at playhead (I)"
            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition"
          >
            <ArrowLeftToLine className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() =>
              onTrimChange(
                trimStart,
                Math.max(trimStart + 0.3, Math.min(safeDuration, currentTime))
              )
            }
            title="Set Trim Out at playhead (O)"
            className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition"
          >
            <ArrowRightToLine className="w-3 h-3" />
          </button>
          {(trimStart > 0.02 || effectiveTrimEnd < safeDuration - 0.02) && (
            <button
              type="button"
              onClick={() => onTrimChange(0, safeDuration)}
              title="Reset Trim"
              className="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}

          <div className="w-px h-3.5 bg-white/[0.08] mx-1" />

          <button
            type="button"
            data-testid="append-video-btn"
            onClick={onAppendVideoClick}
            title="Append another video file onto this timeline"
            className="px-2 py-0.5 rounded bg-[#1b1c26] hover:bg-[#252736] border border-white/[0.07] text-[10px] font-medium text-zinc-300 hover:text-white flex items-center gap-1 transition"
          >
            <Film className="w-3 h-3 text-[#a29bfe]" />
            <span>+ Video</span>
          </button>
        </div>

        <div className="font-mono text-[11px] text-zinc-400 tabular-nums flex items-center gap-1.5">
          <span className="text-zinc-100 font-semibold">{formatTimecode(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span>{formatTimecode(displayDuration)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="timeline-zoom-out"
            onClick={() =>
              onTimelineZoomChange(Math.max(1, Number((zoom - 0.5).toFixed(2))))
            }
            disabled={zoom <= 1}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Zoom out timeline (Ctrl + -)"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            data-testid="timeline-zoom-slider"
            aria-label="Timeline Zoom"
            min={1}
            max={8}
            step={0.25}
            value={zoom}
            onChange={(e) => onTimelineZoomChange(parseFloat(e.target.value))}
            className="w-20 accent-[#8b5cf6] cursor-pointer"
            title="Drag or Ctrl+Wheel over timeline to zoom"
          />
          <button
            type="button"
            data-testid="timeline-zoom-in"
            onClick={() =>
              onTimelineZoomChange(Math.min(8, Number((zoom + 0.5).toFixed(2))))
            }
            disabled={zoom >= 8}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Zoom in timeline (Ctrl + +)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span
            data-testid="timeline-zoom-label"
            className="font-mono text-[10px] text-[#a29bfe] w-10 text-center"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            data-testid="timeline-zoom-fit"
            onClick={() => onTimelineZoomChange(1)}
            className="px-1.5 py-0.5 rounded bg-[#1b1b2e] hover:bg-[#262644] text-[10px] font-mono text-zinc-300 hover:text-white transition"
            title="Fit timeline (Ctrl + 0)"
          >
            Fit
          </button>
        </div>
      </div>

      {/* Canva-Style Clean Track Canvas matching Screenshot */}
      <div
        ref={scrollContainerRef}
        data-testid="timeline-scroll-container"
        className="flex-1 min-h-0 overflow-x-auto overflow-y-auto px-4 py-2"
      >
        <div
          ref={trackRef}
          data-testid="timeline-coordinate-canvas"
          style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
          onContextMenu={(e) => openTimelineContextMenu(e, null, "Timeline")}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes(MEDIA_LIBRARY_DRAG_TYPE)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            const payload = e.dataTransfer.getData(MEDIA_LIBRARY_DRAG_TYPE);
            if (!payload) return;
            e.preventDefault();
            e.stopPropagation();
            const item = parseDraggedMedia(payload);
            if (item) onDropMedia?.(item, clientXToTime(e.clientX));
          }}
          onPointerDown={(e) => {
            if (e.button === 2) return;
            setDragState({ kind: "playhead" });
            onSeek(clientXToTime(e.clientX));
          }}
          onPointerMove={(e) => {
            const el = trackRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setHoverX({
              pct: ratio * 100,
              time: Number(Math.min(safeDuration, ratio * timelineSpan).toFixed(2)),
            });
          }}
          onPointerLeave={() => setHoverX(null)}
          className="relative min-h-full cursor-crosshair flex flex-col"
        >
          {/* Ruler (0s ... 10s ... 20s ... 30s with minor ticks) */}
          <div className="h-5 relative shrink-0 mb-1.5">
            {ticks.map((tick, i) => (
              <div
                key={i}
                style={{ left: `${tick.pct}%` }}
                className="absolute top-0 bottom-0 flex items-center pointer-events-none"
              >
                {tick.isMajor ? (
                  <div className="flex items-center gap-1">
                    <span className="h-2.5 w-px bg-zinc-700" />
                    <span className="text-[11px] font-sans text-zinc-400">
                      {tick.label}
                    </span>
                  </div>
                ) : (
                  <span className="h-1.5 w-px bg-zinc-700/70" />
                )}
              </div>
            ))}
          </div>

          <div className="flex-1 flex flex-col gap-1.5 relative pb-1">
            {/* Row 1: "Add elements" Rounded Pill Track */}
            <div
              onClick={(e) => {
                if (visualAddons.length === 0) {
                  e.stopPropagation();
                  onFocusItemTab?.("element");
                }
              }}
              style={{
                height:
                  visualAddons.length > 0
                    ? `${Math.max(30, visualAddonLaneCount * 22 + 6)}px`
                    : "30px",
              }}
              className="relative rounded-xl bg-[#1a1b22] border border-white/[0.04] hover:border-white/[0.1] px-3 flex items-center shrink-0 transition"
            >
              {visualAddons.length === 0 ? (
                <button
                  type="button"
                  data-testid="timeline-add-elements-pill"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFocusItemTab?.("element");
                  }}
                  className="flex items-center gap-2 text-xs font-medium text-zinc-300 hover:text-white transition"
                >
                  <Shapes className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Add elements</span>
                </button>
              ) : (
                visualAddonLanes.map(({ item, lane }) => {
                  const len = Math.max(0.4, item.end - item.start);
                  const widthPct = Math.max(2.5, (len / timelineSpan) * 100);
                  const isSel =
                    selectedItem?.kind === item.kind && selectedItem?.id === item.id;
                  const srcAnim =
                    item.kind === "element"
                      ? elements.find((e) => e.id === item.id)?.animation
                      : overlays.find((o) => o.id === item.id)?.animation;
                  const hasItemAnim = Boolean(srcAnim && srcAnim !== "none");
                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      data-testid={`addon-bar-${item.id}`}
                      onContextMenu={(e) =>
                        openTimelineContextMenu(
                          e,
                          { kind: item.kind, id: item.id },
                          `${item.kind === "element" ? "Shape" : "Overlay"}: ${item.label}`
                        )
                      }
                      onPointerDown={(e) => {
                        if (e.button === 2) return;
                        e.stopPropagation();
                        onSelectItem({ kind: item.kind, id: item.id });
                        const t = clientXToTime(e.clientX);
                        setDragState({
                          kind: item.kind === "element" ? "element-move" : "overlay-move",
                          id: item.id,
                          grabOffset: Math.max(0, t - item.start),
                          length: len,
                        });
                      }}
                      style={{
                        left: toPct(item.start),
                        width: `${widthPct}%`,
                        top: `${lane * 22 + 4}px`,
                        height: "19px",
                      }}
                      title={`${item.label} (${formatTimecode(item.start)} → ${formatTimecode(item.end)})${
                        hasItemAnim ? ` • Animated: ${srcAnim}` : ""
                      } • Drag bar to move, drag side edges to set Start/Stop`}
                      className={`group absolute rounded-md px-2 text-[9px] text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                        hasItemAnim
                          ? "shadow-[0_0_12px_rgba(167,139,250,0.85)] ring-1 ring-amber-300/70"
                          : ""
                      } ${
                        item.kind === "element"
                          ? isSel
                            ? "bg-amber-500 border-white"
                            : "bg-amber-600/85 hover:bg-amber-500 border-amber-300/40"
                          : item.isText
                          ? isSel
                            ? "bg-[#7c6ef7] border-white"
                            : "bg-[#6c5ce7] hover:bg-[#7c6ef7] border-[#a29bfe]/50"
                          : isSel
                          ? "bg-cyan-500 border-white"
                          : "bg-cyan-600/85 hover:bg-cyan-500 border-cyan-300/40"
                      }`}
                    >
                      <div
                        data-testid={`addon-left-${item.id}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectItem({ kind: item.kind, id: item.id });
                          setDragState({
                            kind: item.kind === "element" ? "element-left" : "overlay-left",
                            id: item.id,
                            fixedEnd: item.end,
                          });
                        }}
                        title="Drag left side to set Start time"
                        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/15 hover:bg-white/60 rounded-l"
                      />
                      {item.kind === "element" ? (
                        <Shapes className="w-2.5 h-2.5 shrink-0 ml-0.5" />
                      ) : item.isText ? (
                        <Type className="w-2.5 h-2.5 shrink-0 ml-0.5" />
                      ) : (
                        <Layers className="w-2.5 h-2.5 shrink-0 ml-0.5" />
                      )}
                      <span className="truncate">{item.label}</span>
                      {hasItemAnim && (
                        <Sparkles
                          data-testid={`addon-anim-shadow-${item.id}`}
                          className="w-2.5 h-2.5 text-amber-200 shrink-0 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                        />
                      )}
                      <div
                        data-testid={`addon-right-${item.id}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectItem({ kind: item.kind, id: item.id });
                          setDragState({
                            kind: item.kind === "element" ? "element-right" : "overlay-right",
                            id: item.id,
                            fixedStart: item.start,
                          });
                        }}
                        title="Drag right side to set Stop time"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/15 hover:bg-white/60 rounded-r"
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Row 2: Main Video Clip Card(s) + Between-Slide Transition Gap/Icon + Inline "+" */}
            <div className="relative h-14 shrink-0 flex items-center group/videorow">
              {clips.length > 0 ? (
                <>
                  {clips.map((clip, idx) => {
                    const isSel =
                      selectedItem?.kind === "video" && selectedItem?.id === clip.id;
                    const clipLeft = toPct(clip.start);
                    const clipW = `${Math.max(4, (clip.duration / timelineSpan) * 100)}%`;
                    const leftGap = idx > 0 ? 12 : 0;
                    const rightGap = idx < clips.length - 1 ? 12 : 0;
                    const nextClip = idx < clips.length - 1 ? clips[idx + 1] : null;
                    const junctionTx =
                      nextClip?.transition && nextClip.transition !== "none"
                        ? nextClip.transition
                        : null;
                    const hasClipAnim = Boolean(
                      (clip.transition && clip.transition !== "none") ||
                        (idx === 0 && transition.intro_transition !== "none") ||
                        (videoEffect && videoEffect.effect_id !== "none")
                    );

                    return (
                      <React.Fragment key={clip.id}>
                        <div
                          data-testid={idx === 0 ? "main-video-clip" : `video-clip-${idx}`}
                          onContextMenu={(e) =>
                            openTimelineContextMenu(
                              e,
                              { kind: "video", id: clip.id },
                              `Video: ${clip.label}`
                            )
                          }
                          onPointerDown={(e) => {
                            if (e.button === 2) return;
                            e.stopPropagation();
                            onSelectItem({ kind: "video", id: clip.id });
                            onSeek(clientXToTime(e.clientX));
                          }}
                          style={{
                            left: `calc(${clipLeft} + ${leftGap}px)`,
                            width: `calc(${clipW} - ${leftGap + rightGap}px)`,
                          }}
                          title={`${clip.label} (${clip.duration.toFixed(1)}s)${
                            hasClipAnim ? " • Animated / Transition / FX active" : ""
                          } — Drag left/right edges to trim clip`}
                          className={`group/clip absolute inset-y-0 rounded-xl px-3 py-1.5 flex flex-col justify-between overflow-hidden cursor-pointer transition ${
                            isSel
                              ? `bg-white text-zinc-900 ring-2 ring-[#a855f7] border border-white ${
                                  hasClipAnim
                                    ? "shadow-[0_0_18px_rgba(168,85,247,0.75)]"
                                    : "shadow-md"
                                }`
                              : `bg-[#f4f4f6] text-zinc-900 border border-white/70 hover:ring-2 hover:ring-[#a855f7]/70 ${
                                  hasClipAnim
                                    ? "shadow-[0_0_16px_rgba(168,85,247,0.6)] ring-1 ring-[#a855f7]/60"
                                    : ""
                                }`
                          }`}
                        >
                          <div
                            data-testid={`clip-trim-left-${idx}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectItem({ kind: "video", id: clip.id });
                              setDragState({
                                kind: "video-left",
                                id: clip.id,
                                fixedEnd: clip.start + clip.duration,
                              });
                            }}
                            title="Drag left edge to trim clip duration"
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#7c3aed]/35 rounded-l-xl z-20"
                          />
                          <div className="text-[10px] font-medium text-zinc-500 truncate flex items-center gap-1 pointer-events-none">
                            <Film className="w-3 h-3 text-[#7c3aed] shrink-0" />
                            <span className="truncate">{clip.label}</span>
                          </div>
                          <div className="text-[11px] font-semibold text-zinc-900 tabular-nums pointer-events-none flex items-center justify-between gap-1">
                            <span>{clip.duration.toFixed(1)}s</span>
                            {hasClipAnim && (
                              <span
                                data-testid={`clip-anim-shadow-${idx}`}
                                className="px-1 py-0.2 rounded bg-purple-600/15 text-purple-700 text-[9px] font-semibold inline-flex items-center gap-0.5 shadow-[0_0_8px_rgba(168,85,247,0.45)]"
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                FX
                              </span>
                            )}
                          </div>
                          <div
                            data-testid={`clip-trim-right-${idx}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectItem({ kind: "video", id: clip.id });
                              setDragState({
                                kind: "video-right",
                                id: clip.id,
                                fixedStart: clip.start,
                              });
                            }}
                            title="Drag right edge to trim clip duration"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#7c3aed]/35 rounded-r-xl z-20"
                          />
                        </div>

                        {nextClip && (
                          <button
                            type="button"
                            data-testid={`clip-transition-btn-${idx}`}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenClipTransition?.(idx + 1);
                            }}
                            style={{ left: toPct(clip.start + clip.duration) }}
                            title={
                              junctionTx
                                ? `Transition: ${junctionTx} (Click to change)`
                                : "Add transition between slides"
                            }
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-lg border flex items-center justify-center z-20 transition shadow ${
                              junctionTx
                                ? "bg-[#6c5ce7] border-[#a29bfe] text-white"
                                : "bg-[#1f212b] hover:bg-[#6c5ce7] border-white/15 text-zinc-300 hover:text-white"
                            }`}
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                          </button>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Inline "+" Square Button immediately after last clip */}
                  <button
                    type="button"
                    data-testid="add-more-slide-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddSlide5s();
                    }}
                    style={{ left: `calc(${toPct(clipsEndSec)} + 8px)` }}
                    title="Add a 5.0s slide"
                    className="absolute w-10 h-11 rounded-xl bg-[#22242d] hover:bg-[#2d303c] border border-white/[0.08] text-zinc-200 hover:text-white flex items-center justify-center transition shadow"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="add-more-slide-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddSlide5s();
                    }}
                    title="Add a 5.0s slide"
                    className="w-11 h-11 rounded-xl bg-[#22242d] hover:bg-[#2d303c] border border-white/[0.08] text-zinc-200 hover:text-white flex items-center justify-center transition shadow"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] text-zinc-500">
                    Click + to add a 5.0s scene or Import video
                  </span>
                </div>
              )}

              {videoEffect && (
                <button
                  type="button"
                  data-testid="timeline-effect-badge"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenEffectSettings?.();
                  }}
                  style={{ left: `${trimStartPct}%` }}
                  title={`Active Effect: ${videoEffect.name} (${videoEffect.duration.toFixed(1)}s) • Click to edit`}
                  className="absolute -top-3.5 ml-1 px-2 py-0.5 rounded-md bg-[#6c5ce7] hover:bg-[#7c6cf0] text-[10px] font-semibold text-white flex items-center gap-1 z-30 shadow cursor-pointer"
                >
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span>{videoEffect.name}</span>
                </button>
              )}

              {transition.intro_transition !== "none" && (
                <span
                  style={{ left: `${trimStartPct}%` }}
                  className="pointer-events-none absolute -top-2 ml-2 px-1.5 py-0.2 rounded bg-[#6c5ce7] text-[9px] font-mono text-white z-20 shadow"
                >
                  IN: {transition.intro_transition}
                </span>
              )}
              {transition.outro_transition !== "none" && (
                <span
                  style={{ left: `${trimEndPct}%` }}
                  className="pointer-events-none absolute -top-2 -translate-x-full -ml-2 px-1.5 py-0.2 rounded bg-[#6c5ce7] text-[9px] font-mono text-white z-20 shadow"
                >
                  OUT: {transition.outro_transition}
                </span>
              )}

              {clips.length > 0 && (
                <>
                  {/* Clean Trim Range Indicator Line & Edge Handles (no dark card overlay!) */}
                  {(trimStart > 0.02 || effectiveTrimEnd < safeDuration - 0.02) && (
                    <div
                      style={{
                        left: `${trimStartPct}%`,
                        width: `${Math.max(1, trimEndPct - trimStartPct)}%`,
                      }}
                      className="pointer-events-none absolute -bottom-1 h-[3px] rounded-full bg-[#a855f7] z-20"
                    />
                  )}

                  <div
                    role="slider"
                    aria-label="Trim Start"
                    aria-valuenow={trimStart}
                    style={{ left: `${trimStartPct}%` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragState({ kind: "trim-start" });
                    }}
                    title="Drag global Trim In"
                    className="absolute -bottom-1.5 w-3 h-3 -translate-x-1/2 bg-[#a855f7] hover:bg-white rounded-full cursor-ew-resize z-30 border-2 border-[#101116] opacity-85 group-hover/videorow:opacity-100 transition shadow"
                  />

                  <div
                    role="slider"
                    aria-label="Trim End"
                    aria-valuenow={effectiveTrimEnd}
                    style={{ left: `${trimEndPct}%` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragState({ kind: "trim-end" });
                    }}
                    title="Drag global Trim Out"
                    className="absolute -bottom-1.5 w-3 h-3 -translate-x-1/2 bg-[#a855f7] hover:bg-white rounded-full cursor-ew-resize z-30 border-2 border-[#101116] opacity-85 group-hover/videorow:opacity-100 transition shadow"
                  />
                </>
              )}
            </div>

            {/* Row 3 (When captions exist): Clean Purple Caption Pills */}
            {captions.length > 0 && (
              <div
                style={{ height: `${captionLaneCount * 24 + 4}px` }}
                className="relative rounded-xl bg-[#1a1b22] border border-white/[0.04] shrink-0"
              >
                {captionLanes.map(({ item: cap, lane }) => {
                  const left = toPct(cap.start);
                  const len = Math.max(0.2, cap.end - cap.start);
                  const widthPct = Math.max(
                    2.0,
                    ((Math.min(safeDuration, cap.end) - Math.max(0, cap.start)) /
                      timelineSpan) *
                      100
                  );
                  const isActive = currentTime >= cap.start && currentTime <= cap.end;
                  const isSelected =
                    selectedItem?.kind === "caption" && selectedItem?.id === cap.id;
                  const capAnim = subtitleAnimation;
                  const hasCapAnim = Boolean(capAnim && capAnim !== "none");

                  return (
                    <div
                      key={cap.id}
                      data-lane={lane}
                      data-testid={`timeline-caption-${cap.id}`}
                      onContextMenu={(e) =>
                        openTimelineContextMenu(
                          e,
                          { kind: "caption", id: cap.id },
                          `Caption: ${cap.text.slice(0, 18)}${cap.text.length > 18 ? "…" : ""}`
                        )
                      }
                      onPointerDown={(e) => {
                        if (e.button === 2) return;
                        e.stopPropagation();
                        onSelectItem({ kind: "caption", id: cap.id });
                        const t = clientXToTime(e.clientX);
                        setDragState({
                          kind: "caption-move",
                          id: cap.id,
                          grabOffset: Math.max(0, t - cap.start),
                          length: len,
                        });
                        onSeek(cap.start);
                      }}
                      style={{
                        left,
                        width: `${widthPct}%`,
                        top: `${lane * 24 + 3}px`,
                        height: "20px",
                      }}
                      title={`Click to edit caption & animation on right (${formatTimecode(cap.start)} → ${formatTimecode(cap.end)})${
                        hasCapAnim ? ` • Animated: ${capAnim}` : ""
                      }`}
                      className={`group absolute rounded-md px-2 text-[10px] flex items-center gap-1 truncate text-left transition border cursor-grab active:cursor-grabbing z-10 ${
                        hasCapAnim
                          ? "shadow-[0_0_12px_rgba(192,132,252,0.78)] ring-1 ring-fuchsia-300/60"
                          : ""
                      } ${
                        isSelected
                          ? "bg-[#7c3aed] border-white text-white font-semibold shadow-md"
                          : isActive
                          ? "bg-[#6c5ce7] border-[#a29bfe] text-white font-semibold shadow-md shadow-indigo-950/60"
                          : "bg-[#5b4cd4]/90 hover:bg-[#6c5ce7] border-[#8b5cf6]/40 text-indigo-50"
                      }`}
                    >
                      {hasCapAnim && (
                        <Sparkles
                          data-testid={`caption-anim-shadow-${cap.id}`}
                          className="w-2.5 h-2.5 text-amber-200 shrink-0 drop-shadow-[0_0_5px_rgba(251,191,36,0.9)]"
                        />
                      )}
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectItem({ kind: "caption", id: cap.id });
                          setDragState({
                            kind: "caption-left",
                            id: cap.id,
                            fixedEnd: cap.end,
                          });
                        }}
                        title="Drag left edge to change start time"
                        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/60 rounded-l"
                      />
                      <Subtitles className="w-3 h-3 shrink-0 opacity-85 ml-0.5" />
                      <span className="truncate">{cap.text}</span>
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectItem({ kind: "caption", id: cap.id });
                          setDragState({
                            kind: "caption-right",
                            id: cap.id,
                            fixedStart: cap.start,
                          });
                        }}
                        title="Drag right edge to change end time"
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/60 rounded-r"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Row 4: "Add audio" Rounded Pill Track (expands with music/voiceover tracks) */}
            <div
              data-testid="timeline-audio-bar"
              onPointerDown={(e) => {
                if (e.button === 2) return;
                if (!hasAudioItems) {
                  e.stopPropagation();
                  onSelectAudioTrack?.();
                }
              }}
              style={{
                height: hasAudioItems
                  ? `${Math.max(30, (musicTracks.length > 0 ? musicLaneCount * 22 : 0) + (voiceovers.length > 0 ? voiceoverLaneCount * 22 : 0) + 6)}px`
                  : "30px",
              }}
              title="Click to open Audio controls or Music"
              className="relative rounded-xl bg-[#1a1b22] border border-white/[0.04] hover:border-white/[0.1] px-3 flex items-center cursor-pointer shrink-0 transition"
            >
              {!hasAudioItems ? (
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                  <Music className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Add audio</span>
                  {silenceRemoved && (
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-mono">
                      Silence Cut
                    </span>
                  )}
                </div>
              ) : (
                <>
                  {musicLanes.map(({ item: m, lane }) => {
                    const widthPct = Math.max(
                      4,
                      (Math.min(safeDuration, m.duration) / timelineSpan) * 100
                    );
                    const isSel =
                      selectedItem?.kind === "music" && selectedItem?.id === m.id;
                    return (
                      <div
                        key={m.id}
                        data-testid={`music-bar-${m.id}`}
                        onContextMenu={(e) =>
                          openTimelineContextMenu(
                            e,
                            { kind: "music", id: m.id },
                            `Music: ${m.title}`
                          )
                        }
                        onPointerDown={(e) => {
                          if (e.button === 2) return;
                          e.stopPropagation();
                          onSelectItem({ kind: "music", id: m.id });
                          const t = clientXToTime(e.clientX);
                          setDragState({
                            kind: "music-move",
                            id: m.id,
                            grabOffset: Math.max(0, t - m.start),
                          });
                        }}
                        style={{
                          left: toPct(m.start),
                          width: `${widthPct}%`,
                          top: `${lane * 22 + 4}px`,
                          height: "19px",
                        }}
                        className={`group absolute rounded-md px-2 text-[9px] font-medium text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                          isSel
                            ? "bg-emerald-500 border-white"
                            : "bg-emerald-600/85 hover:bg-emerald-500 border-emerald-300/40"
                        }`}
                      >
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectItem({ kind: "music", id: m.id });
                            setDragState({
                              kind: "music-left",
                              id: m.id,
                              fixedEnd: m.start + m.duration,
                            });
                          }}
                          title="Drag left side to set Music Start"
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/60 rounded-l"
                        />
                        <Music className="w-2.5 h-2.5 shrink-0 ml-0.5" />
                        <span className="truncate">{m.title}</span>
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectItem({ kind: "music", id: m.id });
                            setDragState({
                              kind: "music-right",
                              id: m.id,
                              fixedStart: m.start,
                            });
                          }}
                          title="Drag right side to set Music Stop"
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/60 rounded-r"
                        />
                      </div>
                    );
                  })}
                  {voiceoverLanes.map(({ item: vo, lane }) => {
                    const topOffset =
                      (musicTracks.length > 0 ? musicLaneCount * 22 : 0) +
                      lane * 22 +
                      4;
                    const widthPct = Math.max(
                      3,
                      (Math.max(1.2, vo.duration || 2.5) / timelineSpan) * 100
                    );
                    const isSel =
                      selectedItem?.kind === "voiceover" && selectedItem?.id === vo.id;
                    return (
                      <div
                        key={vo.id}
                        data-testid={`vo-bar-${vo.id}`}
                        onContextMenu={(e) =>
                          openTimelineContextMenu(
                            e,
                            { kind: "voiceover", id: vo.id },
                            `Voice: ${vo.voice_name}`
                          )
                        }
                        onPointerDown={(e) => {
                          if (e.button === 2) return;
                          e.stopPropagation();
                          onSelectItem({ kind: "voiceover", id: vo.id });
                          const t = clientXToTime(e.clientX);
                          setDragState({
                            kind: "voiceover-move",
                            id: vo.id,
                            grabOffset: Math.max(0, t - vo.start),
                          });
                          onSeek(vo.start);
                        }}
                        style={{
                          left: toPct(vo.start),
                          width: `${widthPct}%`,
                          top: `${topOffset}px`,
                          height: "19px",
                        }}
                        className={`group absolute rounded-md px-2 text-[9px] text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                          isSel
                            ? "bg-sky-500 border-white"
                            : "bg-sky-600/85 hover:bg-sky-500 border-sky-300/40"
                        }`}
                      >
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectItem({ kind: "voiceover", id: vo.id });
                            setDragState({
                              kind: "voiceover-left",
                              id: vo.id,
                              fixedEnd: vo.start + (vo.duration || 2.5),
                            });
                          }}
                          title="Drag left side to set Voiceover Start"
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/60 rounded-l"
                        />
                        <Mic className="w-2.5 h-2.5 shrink-0 ml-0.5" />
                        <span className="truncate">{vo.voice_name}</span>
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectItem({ kind: "voiceover", id: vo.id });
                            setDragState({
                              kind: "voiceover-right",
                              id: vo.id,
                              fixedStart: vo.start,
                            });
                          }}
                          title="Drag right side to set Voiceover Stop"
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/60 rounded-r"
                        />
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          {/* Live Mouse Hover Cursor Guide + Timecode Tooltip */}
          {hoverX && (
            <div
              style={{ left: `${hoverX.pct}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-sky-400/70 z-25"
            >
              <span className="absolute -top-0.5 -translate-x-1/2 px-1 py-0.2 rounded bg-sky-500 text-[9px] font-mono text-white shadow">
                {formatTimecode(hoverX.time)}
              </span>
            </div>
          )}

          {/* Crisp White Playhead Needle with Top Cap matching Screenshot */}
          <div
            data-testid="timeline-playhead"
            style={{ left: `${Math.max(0, Math.min(100, playheadPct))}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)] z-30"
          >
            <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 bg-white rotate-45 rounded-[2px] shadow" />
          </div>
        </div>
      </div>

      {/* Custom Timeline Right-Click Context Menu (replaces browser Inspect) */}
      {contextMenu && (
        <div
          data-testid="timeline-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            left: `${Math.min(window.innerWidth - 220, Math.max(8, contextMenu.clientX))}px`,
            top: `${Math.min(window.innerHeight - 280, Math.max(8, contextMenu.clientY - 12))}px`,
          }}
          className="fixed z-50 w-52 rounded-xl border border-white/15 bg-[#181b23] shadow-2xl p-1.5 space-y-0.5 text-[11px] select-none"
        >
          <div className="px-2 py-1 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <span className="font-semibold text-zinc-200 truncate">
              {contextMenu.label}
            </span>
            <span className="font-mono text-[10px] text-sky-300 shrink-0">
              {formatTimecode(contextMenu.time)}
            </span>
          </div>

          <button
            type="button"
            data-testid="tl-ctx-seek"
            onClick={() => {
              onSeek(contextMenu.time);
              setContextMenu(null);
            }}
            className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center gap-2"
          >
            <Play className="w-3 h-3 text-sky-400" />
            Jump Playhead Here
          </button>

          {contextMenu.item && (
            <>
              {contextMenu.item.kind !== "video" && (
                <button
                  type="button"
                  data-testid="tl-ctx-move-playhead"
                  onClick={() => {
                    if (contextMenu.item) moveItemToTime(contextMenu.item, currentTime);
                    setContextMenu(null);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center gap-2"
                >
                  <MoveRight className="w-3 h-3 text-emerald-400" />
                  Move Start to Playhead
                </button>
              )}

              {contextMenu.item.kind === "caption" && (
                <button
                  type="button"
                  data-testid="tl-ctx-split"
                  onClick={() => {
                    onSeek(contextMenu.time);
                    onSplitCaptionAtPlayhead(contextMenu.time);
                    setContextMenu(null);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center gap-2"
                >
                  <Scissors className="w-3 h-3 text-amber-400" />
                  Split Caption
                </button>
              )}

              {onFocusItemTab && (
                <button
                  type="button"
                  data-testid="tl-ctx-edit"
                  onClick={() => {
                    if (contextMenu.item) onFocusItemTab(contextMenu.item.kind);
                    setContextMenu(null);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center gap-2"
                >
                  <SlidersHorizontal className="w-3 h-3 text-sky-300" />
                  Open in Sidebar
                </button>
              )}

              {onCopySelected && contextMenu.item.kind !== "video" && (
                <button
                  type="button"
                  data-testid="tl-ctx-copy"
                  onClick={() => {
                    onCopySelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Copy className="w-3 h-3 text-zinc-400" /> Copy
                  </span>
                  <span className="text-[9px] font-mono text-zinc-500">Ctrl+C</span>
                </button>
              )}

              <button
                type="button"
                data-testid="tl-ctx-duplicate"
                onClick={() => {
                  onDuplicateSelected();
                  setContextMenu(null);
                }}
                className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Copy className="w-3 h-3 text-sky-400" /> Duplicate
                </span>
                <span className="text-[9px] font-mono text-zinc-500">Ctrl+D</span>
              </button>

              <button
                type="button"
                data-testid="tl-ctx-delete"
                onClick={() => {
                  onDeleteSelected();
                  setContextMenu(null);
                }}
                className="w-full px-2 py-1.5 rounded-lg hover:bg-rose-500/20 text-left text-rose-300 flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-3 h-3" /> Delete
                </span>
                <span className="text-[9px] font-mono text-rose-400/70">Del</span>
              </button>
            </>
          )}

          {hasClipboard && onPasteAtTime && (
            <button
              type="button"
              data-testid="tl-ctx-paste"
              onClick={() => {
                onPasteAtTime(contextMenu.time);
                setContextMenu(null);
              }}
              className="w-full px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-200 flex items-center gap-2 border-t border-white/[0.07] mt-0.5 pt-1.5"
            >
              <ClipboardPaste className="w-3 h-3 text-emerald-400" />
              Paste at {formatTimecode(contextMenu.time)}
            </button>
          )}

          <div className="border-t border-white/[0.07] pt-0.5 mt-0.5 flex gap-1">
            <button
              type="button"
              data-testid="tl-ctx-trim-in"
              onClick={() => {
                onTrimChange(Math.min(contextMenu.time, effectiveTrimEnd - 0.3), effectiveTrimEnd);
                setContextMenu(null);
              }}
              className="flex-1 py-1 rounded bg-[#111317] hover:bg-white/10 text-[10px] text-zinc-300 text-center"
            >
              Set In
            </button>
            <button
              type="button"
              data-testid="tl-ctx-trim-out"
              onClick={() => {
                onTrimChange(trimStart, Math.max(trimStart + 0.3, Math.min(safeDuration, contextMenu.time)));
                setContextMenu(null);
              }}
              className="flex-1 py-1 rounded bg-[#111317] hover:bg-white/10 text-[10px] text-zinc-300 text-center"
            >
              Set Out
            </button>
            <button
              type="button"
              data-testid="tl-ctx-add-slide"
              onClick={() => {
                onAddSlide5s();
                setContextMenu(null);
              }}
              className="flex-1 py-1 rounded bg-[#0075ff]/25 hover:bg-[#0075ff]/40 text-[10px] text-sky-200 text-center"
            >
              +5s
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
