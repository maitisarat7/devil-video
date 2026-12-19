import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CheckSquare,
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
  Scissors,
  Shapes,
  Sparkles,
  SlidersHorizontal,
  Subtitles,
  Trash2,
  Type,
  X,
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
import { SlideFilmstrip } from "./SlideFilmstrip";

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
  selectedItems?: SelectedTimelineItem[];
  silenceRemoved: boolean;
  hasClipboard?: boolean;
  timelineSize?: "compact" | "standard" | "expanded";
  onOpenStories?: () => void;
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
  onResizeClip?: (clipId: string, newDuration: number, nextSourceOffset?: number) => void;
  onReorderClip?: (clipId: string, targetIndex: number) => void;
  onSelectItem: (item: SelectedTimelineItem | null, additive?: boolean) => void;
  onSelectManyItems?: (items: SelectedTimelineItem[]) => void;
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
  | {
      kind: "marquee";
      startClientX: number;
      startClientY: number;
      curClientX: number;
      curClientY: number;
    }
  | {
      kind: "video-left";
      id: string;
      origStart: number;
      fixedEnd: number;
      origDuration: number;
      origOffset: number;
      startClientX: number;
    }
  | {
      kind: "video-right";
      id: string;
      fixedStart: number;
      origOffset: number;
    }
  | {
      kind: "video-reorder";
      id: string;
      fromIndex: number;
      startClientX: number;
      clickTime: number;
    }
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
  selectedItems = [],
  silenceRemoved,
  hasClipboard = false,
  onSeek,
  onOpenEffectSettings,
  onTimelineZoomChange,
  onTrimChange: _onTrimChange,
  onChangeCaptions,
  onChangeVoiceovers,
  onChangeMusicTracks,
  onChangeElements,
  onChangeOverlays,
  onAddSlide5s,
  onAppendVideoClick,
  onDropMedia,
  onResizeClip,
  onReorderClip,
  onSelectItem,
  onSelectManyItems,
  onSelectAudioTrack,
  onOpenClipTransition,
  onCopySelected,
  onPasteAtTime,
  onFocusItemTab,
  onDuplicateSelected,
  onSplitCaptionAtPlayhead,
  onDeleteSelected,
  timelineSize = "standard",
  onOpenStories,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const playheadHandleRef = useRef<HTMLButtonElement>(null);
  const [dragState, setDragState] = useState<DragState>(null);
  const [marqueeMode, setMarqueeMode] = useState(false);
  const [videoTrimPreview, setVideoTrimPreview] = useState<{
    id: string;
    leftSec: number;
    durSec: number;
    offsetSec?: number;
    origStart: number;
    fixedEnd: number;
    deltaOffset: number;
  } | null>(null);
  const videoTrimPreviewRef = useRef(videoTrimPreview);
  videoTrimPreviewRef.current = videoTrimPreview;
  const [reorderPreview, setReorderPreview] = useState<{
    id: string;
    fromIndex: number;
    dropSlot: number;
    active: boolean;
    clickTime: number;
  } | null>(null);
  const reorderPreviewRef = useRef(reorderPreview);
  reorderPreviewRef.current = reorderPreview;
  const [hoverX, setHoverX] = useState<{ pct: number; time: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<TimelineContextMenuState | null>(null);
  const zoom = Math.max(1, Math.min(8, timelineZoom || 1));

  const isTimelineSelected = useCallback(
    (kind: TimelineItemKind, id: string) =>
      (selectedItem?.kind === kind && selectedItem?.id === id) ||
      selectedItems.some((s) => s.kind === kind && s.id === id),
    [selectedItem, selectedItems]
  );

  const selectionCount =
    selectedItems.length > 0 ? selectedItems.length : selectedItem ? 1 : 0;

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
        case "marquee": {
          const nextMarquee: DragState = {
            ...dragState,
            curClientX: e.clientX,
            curClientY: e.clientY,
          };
          setDragState(nextMarquee);
          const container = trackRef.current;
          if (container && onSelectManyItems) {
            const left = Math.min(dragState.startClientX, e.clientX);
            const right = Math.max(dragState.startClientX, e.clientX);
            const top = Math.min(dragState.startClientY, e.clientY);
            const bottom = Math.max(dragState.startClientY, e.clientY);
            if (right - left > 4 || bottom - top > 4) {
              const hit: SelectedTimelineItem[] = [];
              container
                .querySelectorAll<HTMLElement>("[data-tl-kind][data-tl-id]")
                .forEach((node) => {
                  const r = node.getBoundingClientRect();
                  const overlaps =
                    r.right >= left && r.left <= right && r.bottom >= top && r.top <= bottom;
                  if (overlaps) {
                    const k = node.dataset.tlKind as TimelineItemKind;
                    const id = node.dataset.tlId;
                    if (k && id) hit.push({ kind: k, id });
                  }
                });
              onSelectManyItems(hit);
            }
          }
          break;
        }
        case "video-left": {
          // Left-to-right cut: move left edge rightwards while keeping right edge pinned at fixedEnd
          const trackEl = trackRef.current;
          const rectW = Math.max(1, trackEl?.getBoundingClientRect().width || 1);
          const deltaT = ((e.clientX - dragState.startClientX) / rectW) * timelineSpan;
          const maxOffset = dragState.origOffset + dragState.origDuration - 0.5;
          const nextOffset = Math.max(
            0,
            Math.min(maxOffset, Number((dragState.origOffset + deltaT).toFixed(2)))
          );
          const deltaOffset = Number((nextOffset - dragState.origOffset).toFixed(2));
          const nextDur = Math.max(
            0.5,
            Number((dragState.origDuration - deltaOffset).toFixed(2))
          );
          const nextLeft = Number((dragState.fixedEnd - nextDur).toFixed(2));
          setVideoTrimPreview({
            id: dragState.id,
            leftSec: nextLeft,
            durSec: nextDur,
            offsetSec: nextOffset,
            origStart: dragState.origStart,
            fixedEnd: dragState.fixedEnd,
            deltaOffset,
          });
          break;
        }
        case "video-right": {
          const nextDur = Math.max(0.5, Number((rawT - dragState.fixedStart).toFixed(2)));
          setVideoTrimPreview({
            id: dragState.id,
            leftSec: dragState.fixedStart,
            durSec: nextDur,
            offsetSec: dragState.origOffset,
            origStart: dragState.fixedStart,
            fixedEnd: Number((dragState.fixedStart + nextDur).toFixed(2)),
            deltaOffset: 0,
          });
          break;
        }
        case "video-reorder": {
          const movedEnough =
            reorderPreviewRef.current?.active ||
            Math.abs(e.clientX - dragState.startClientX) > 6;
          if (!movedEnough) break;
          let slot = clips.length;
          for (let i = 0; i < clips.length; i++) {
            const c = clips[i];
            const mid = c.start + c.duration * 0.5;
            if (rawT < mid) {
              slot = i;
              break;
            }
          }
          setReorderPreview({
            id: dragState.id,
            fromIndex: dragState.fromIndex,
            dropSlot: slot,
            active: true,
            clickTime: dragState.clickTime,
          });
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

    const handleUp = () => {
      const pendingTrim = videoTrimPreviewRef.current;
      if (pendingTrim) {
        onResizeClip?.(pendingTrim.id, pendingTrim.durSec, pendingTrim.offsetSec);
        setVideoTrimPreview(null);
      }
      const pendingReorder = reorderPreviewRef.current;
      if (pendingReorder) {
        if (pendingReorder.active) {
          const destIndex =
            pendingReorder.dropSlot > pendingReorder.fromIndex
              ? pendingReorder.dropSlot - 1
              : pendingReorder.dropSlot;
          if (destIndex !== pendingReorder.fromIndex) {
            onReorderClip?.(pendingReorder.id, destIndex);
          }
        } else {
          onSeek(pendingReorder.clickTime);
        }
        setReorderPreview(null);
      }
      setDragState(null);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [
    dragState,
    clips,
    clientXToTime,
    clientXToRulerTime,
    onSeek,
    onResizeClip,
    onReorderClip,
    onSelectManyItems,
    timelineSpan,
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
  const isAtLastPosition =
    Math.max(safeDuration, clipsEndSec) > 0 &&
    currentTime >= Math.max(safeDuration, clipsEndSec) - 0.08;

  useEffect(() => {
    const sc = scrollContainerRef.current;
    const tr = trackRef.current;
    if (!sc || !tr) return;
    const ratio = Math.max(0, Math.min(1, currentTime / Math.max(1, timelineSpan)));
    const playheadX = ratio * tr.scrollWidth;
    const pad = 32;
    if (playheadX < sc.scrollLeft + pad || playheadX > sc.scrollLeft + sc.clientWidth - pad) {
      sc.scrollTo({
        left: Math.max(0, playheadX - sc.clientWidth * 0.72),
        behavior: dragState?.kind === "playhead" ? "auto" : "smooth",
      });
    }
    if (isAtLastPosition) {
      const ae = document.activeElement as HTMLElement | null;
      const typing =
        ae &&
        (ae.tagName === "INPUT" ||
          ae.tagName === "TEXTAREA" ||
          ae.tagName === "SELECT" ||
          ae.isContentEditable);
      if (!typing) {
        playheadHandleRef.current?.focus({ preventScroll: true });
      }
    }
  }, [currentTime, timelineSpan, zoom, isAtLastPosition, dragState?.kind]);

  const timelineHeightClass =
    timelineSize === "compact"
      ? "h-36 sm:h-40 md:h-44"
      : timelineSize === "expanded"
      ? "h-56 sm:h-64 md:h-72"
      : "h-44 sm:h-52 md:h-56";

  return (
    <section
      data-testid="bottom-timeline-section"
      onContextMenu={(e) => openTimelineContextMenu(e, selectedItem, "Timeline")}
      className={`${timelineHeightClass} shrink-0 border-t border-[#25253d] bg-[#101116] flex flex-col select-none`}
    >
      {/* Clean Top Timeline Controls Strip */}
      <div className="h-8 shrink-0 px-2 sm:px-3 bg-[#13141c] border-b border-white/[0.05] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="timeline-split-btn"
            onClick={() => onSplitCaptionAtPlayhead()}
            disabled={!selectedItem}
            title={
              selectedItem
                ? `Cut selected ${selectedItem.kind} at playhead (S)`
                : "Click a clip or text first, then click Cut"
            }
            className="px-2 py-1 rounded-md text-zinc-300 hover:text-white hover:bg-white/5 disabled:opacity-30 flex items-center gap-1 text-[10px] font-medium transition"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Cut</span>
          </button>
          <button
            type="button"
            data-testid="timeline-duplicate-btn"
            onClick={onDuplicateSelected}
            disabled={selectionCount === 0}
            title="Copy selected item (Ctrl+D)"
            className="px-2 py-1 rounded-md text-zinc-300 hover:text-white hover:bg-white/5 disabled:opacity-30 flex items-center gap-1 text-[10px] font-medium transition"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            data-testid="timeline-delete-btn"
            onClick={onDeleteSelected}
            disabled={selectionCount === 0}
            title="Delete selected item (Del)"
            className="px-2 py-1 rounded-md text-zinc-300 hover:text-rose-400 hover:bg-white/5 disabled:opacity-30 flex items-center gap-1 text-[10px] font-medium transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>

          <div className="w-px h-3.5 bg-white/[0.08] mx-1" />

          <button
            type="button"
            data-testid="timeline-multiselect-toggle"
            onClick={() => setMarqueeMode((v) => !v)}
            title="Multi-Select Mode (drag box on timeline, or hold Shift/Ctrl + Click items)"
            className={`px-2 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 transition ${
              marqueeMode
                ? "bg-[#6c5ce7] border-[#a29bfe] text-white"
                : "bg-[#1b1c26] hover:bg-[#252736] border-white/[0.07] text-zinc-300 hover:text-white"
            }`}
          >
            <CheckSquare className="w-3 h-3" />
            <span>Multi-Select</span>
          </button>

          {selectionCount > 1 && (
            <span
              data-testid="timeline-selection-count"
              className="ml-1 px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[10px] font-mono text-sky-200 inline-flex items-center gap-1"
            >
              {selectionCount} selected
              <button
                type="button"
                onClick={() => onSelectItem(null, false)}
                title="Clear selection"
                className="hover:text-white"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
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

          {onOpenStories && (
            <button
              type="button"
              data-testid="timeline-stories-btn"
              onClick={onOpenStories}
              title="Organize story scenes and beats"
              className="px-2 py-0.5 rounded bg-[#1b1c26] hover:bg-[#252736] border border-white/[0.07] text-[10px] font-medium text-zinc-300 hover:text-white flex items-center gap-1 transition"
            >
              <BookOpen className="w-3 h-3 text-[#a29bfe]" />
              <span>Stories</span>
            </button>
          )}

          {selectedItem?.kind === "video" &&
            clips.length > 1 &&
            (() => {
              const selClipIdx = clips.findIndex((c) => c.id === selectedItem.id);
              if (selClipIdx === -1) return null;
              return (
                <>
                  <button
                    type="button"
                    data-testid="timeline-slide-left-btn"
                    disabled={selClipIdx === 0}
                    onClick={() => onReorderClip?.(selectedItem.id, selClipIdx - 1)}
                    title="Move slide left"
                    className="p-1 rounded bg-[#1b1c26] hover:bg-[#252736] border border-white/[0.07] text-zinc-300 hover:text-white disabled:opacity-30 transition"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="timeline-slide-right-btn"
                    disabled={selClipIdx >= clips.length - 1}
                    onClick={() => onReorderClip?.(selectedItem.id, selClipIdx + 1)}
                    title="Move slide right"
                    className="p-1 rounded bg-[#1b1c26] hover:bg-[#252736] border border-white/[0.07] text-zinc-300 hover:text-white disabled:opacity-30 transition"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              );
            })()}
        </div>

        <div className="font-mono text-[10px] sm:text-[11px] text-zinc-400 tabular-nums flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className="text-zinc-100 font-semibold">{formatTimecode(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span>{formatTimecode(displayDuration)}</span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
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
            if (marqueeMode || e.shiftKey) {
              setDragState({
                kind: "marquee",
                startClientX: e.clientX,
                startClientY: e.clientY,
                curClientX: e.clientX,
                curClientY: e.clientY,
              });
              return;
            }
            if (selectedItems.length > 1) {
              onSelectItem(null, false);
            }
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
                  const isSel = isTimelineSelected(item.kind, item.id);
                  const srcAnim =
                    item.kind === "element"
                      ? elements.find((e) => e.id === item.id)?.animation
                      : overlays.find((o) => o.id === item.id)?.animation;
                  const hasItemAnim = Boolean(srcAnim && srcAnim !== "none");
                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      data-testid={`addon-bar-${item.id}`}
                      data-tl-kind={item.kind}
                      data-tl-id={item.id}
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
                        const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                        onSelectItem({ kind: item.kind, id: item.id }, additive);
                        if (additive) return;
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
                    const isSel = isTimelineSelected("video", clip.id);
                    const isPlayheadOnSlide =
                      currentTime >= clip.start - 0.01 &&
                      currentTime < clip.start + clip.duration - 0.01;
                    const activePreview =
                      videoTrimPreview && videoTrimPreview.id === clip.id
                        ? videoTrimPreview
                        : null;
                    const dispStart = activePreview ? activePreview.leftSec : clip.start;
                    const dispDur = activePreview ? activePreview.durSec : clip.duration;
                    const dispOffset = activePreview
                      ? activePreview.offsetSec ?? (clip.source_offset || 0)
                      : clip.source_offset || 0;
                    const nextClip = idx < clips.length - 1 ? clips[idx + 1] : null;
                    const clipLeft = toPct(dispStart);
                    const rawPct = Math.max(0.8, (dispDur / timelineSpan) * 100);
                    const slotPct = nextClip
                      ? Math.max(0.8, ((nextClip.start - dispStart) / timelineSpan) * 100)
                      : rawPct;
                    const clipW = `${Math.min(rawPct, slotPct)}%`;
                    const safeGapPx = rawPct > 4 ? 10 : 2;
                    const leftGap = idx > 0 ? safeGapPx : 0;
                    const rightGap = idx < clips.length - 1 ? safeGapPx : 0;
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
                        {activePreview && activePreview.deltaOffset > 0.05 && (
                          <div
                            data-testid="clip-left-cut-preview"
                            style={{
                              left: toPct(activePreview.origStart),
                              width: `${Math.max(
                                1,
                                ((activePreview.leftSec - activePreview.origStart) /
                                  timelineSpan) *
                                  100
                              )}%`,
                            }}
                            className="pointer-events-none absolute inset-y-1 rounded-l-xl border border-dashed border-amber-400/70 bg-amber-500/20 flex items-center justify-center text-[9px] font-mono text-amber-200 z-10 overflow-hidden"
                          >
                            Cut {activePreview.deltaOffset.toFixed(1)}s
                          </div>
                        )}
                        <div
                          data-testid={idx === 0 ? "main-video-clip" : `video-clip-${idx}`}
                          data-tl-kind="video"
                          data-tl-id={clip.id}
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
                            const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                            onSelectItem({ kind: "video", id: clip.id }, additive);
                            if (additive) return;
                            const clickT = clientXToTime(e.clientX);
                            if (clips.length > 1) {
                              setReorderPreview({
                                id: clip.id,
                                fromIndex: idx,
                                dropSlot: idx,
                                active: false,
                                clickTime: clickT,
                              });
                              setDragState({
                                kind: "video-reorder",
                                id: clip.id,
                                fromIndex: idx,
                                startClientX: e.clientX,
                                clickTime: clickT,
                              });
                            } else {
                              onSeek(clickT);
                            }
                          }}
                          style={{
                            left: `calc(${clipLeft} + ${leftGap}px)`,
                            width: `calc(${clipW} - ${leftGap + rightGap}px)`,
                          }}
                          title={`${clip.label} (${dispDur.toFixed(1)}s)${
                            hasClipAnim ? " • Animated / Transition / FX active" : ""
                          }${
                            clips.length > 1
                              ? " — Drag card to reorder slide, or drag edges to trim"
                              : " — Drag left/right edges to trim clip"
                          }`}
                          className={`group/clip absolute inset-y-0 rounded-xl px-2.5 py-1.5 flex flex-col justify-between overflow-hidden transition ${
                            reorderPreview?.active && reorderPreview.id === clip.id
                              ? "opacity-55 scale-[0.98] cursor-grabbing ring-2 ring-sky-400 z-30"
                              : clips.length > 1
                              ? "cursor-grab active:cursor-grabbing"
                              : "cursor-pointer"
                          } ${
                            isSel
                              ? `bg-[#141724] text-white ring-2 ring-white border border-white ${
                                  hasClipAnim
                                    ? "shadow-[0_0_18px_rgba(168,85,247,0.85)]"
                                    : "shadow-[0_0_14px_rgba(139,92,246,0.55)]"
                                }`
                              : isPlayheadOnSlide
                              ? `bg-[#141724] text-white ring-2 ring-[#a855f7] border border-white/80 ${
                                  hasClipAnim
                                    ? "shadow-[0_0_18px_rgba(168,85,247,0.75)]"
                                    : "shadow-[0_0_12px_rgba(168,85,247,0.4)]"
                                }`
                              : `bg-[#141724] text-white border border-white/20 hover:ring-2 hover:ring-[#a855f7]/80 ${
                                  hasClipAnim
                                    ? "shadow-[0_0_14px_rgba(168,85,247,0.55)] ring-1 ring-[#a855f7]/60"
                                    : ""
                                }`
                          }`}
                        >
                          <SlideFilmstrip
                            clip={clip}
                            dispDur={dispDur}
                            dispOffset={dispOffset}
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/65" />
                          <div
                            data-testid={`clip-trim-left-${idx}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectItem({ kind: "video", id: clip.id }, false);
                              setDragState({
                                kind: "video-left",
                                id: clip.id,
                                origStart: clip.start,
                                fixedEnd: clip.start + clip.duration,
                                origDuration: clip.duration,
                                origOffset: clip.source_offset || 0,
                                startClientX: e.clientX,
                              });
                            }}
                            title="Drag left-to-right to crop start of video"
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 rounded-l-xl z-20"
                          />
                          <div className="relative z-10 text-[10px] font-medium text-white truncate flex items-center gap-1 pointer-events-none drop-shadow">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-xs truncate max-w-full">
                              <Film className="w-2.5 h-2.5 text-[#c4b5fd] shrink-0" />
                              <span className="truncate">{clip.label}</span>
                            </span>
                            {dispOffset > 0.05 && (
                              <span
                                data-testid={`clip-crop-badge-${idx}`}
                                className="px-1 py-0.5 rounded bg-amber-500/90 text-slate-950 font-mono font-bold text-[8px] shrink-0"
                              >
                                In+{dispOffset.toFixed(1)}s
                              </span>
                            )}
                          </div>
                          <div className="relative z-10 text-[10px] font-semibold text-white tabular-nums pointer-events-none flex items-center justify-between gap-1">
                            <span className="px-1.5 py-0.2 rounded bg-black/60 backdrop-blur-xs">
                              {dispDur.toFixed(1)}s
                            </span>
                            {hasClipAnim && (
                              <span
                                data-testid={`clip-anim-shadow-${idx}`}
                                className="px-1.5 py-0.2 rounded bg-[#6c5ce7]/90 text-white text-[9px] font-semibold inline-flex items-center gap-0.5 shadow-[0_0_8px_rgba(168,85,247,0.65)]"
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
                              onSelectItem({ kind: "video", id: clip.id }, false);
                              setDragState({
                                kind: "video-right",
                                id: clip.id,
                                fixedStart: clip.start,
                                origOffset: clip.source_offset || 0,
                              });
                            }}
                            title="Drag right edge to trim clip duration"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 rounded-r-xl z-20"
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

                  {/* Drop Slot Indicator when dragging slide horizontally */}
                  {reorderPreview?.active && (
                    <div
                      data-testid="clip-drop-indicator"
                      style={{
                        left: toPct(
                          reorderPreview.dropSlot >= clips.length
                            ? clipsEndSec
                            : clips[reorderPreview.dropSlot]?.start ?? 0
                        ),
                      }}
                      className="pointer-events-none absolute -top-2 -bottom-1 w-1 -translate-x-1/2 rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.95)] z-40"
                    >
                      <span className="absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-sky-500 text-[9px] font-semibold text-white whitespace-nowrap shadow">
                        Slide{" "}
                        {reorderPreview.dropSlot > reorderPreview.fromIndex
                          ? reorderPreview.dropSlot
                          : reorderPreview.dropSlot + 1}
                      </span>
                    </div>
                  )}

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
                  const isSelected = isTimelineSelected("caption", cap.id);
                  const capAnim = subtitleAnimation;
                  const hasCapAnim = Boolean(capAnim && capAnim !== "none");

                  return (
                    <div
                      key={cap.id}
                      data-lane={lane}
                      data-testid={`timeline-caption-${cap.id}`}
                      data-tl-kind="caption"
                      data-tl-id={cap.id}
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
                        const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                        onSelectItem({ kind: "caption", id: cap.id }, additive);
                        if (additive) return;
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
                    const isSel = isTimelineSelected("music", m.id);
                    const beatStepSec = 60 / Math.max(60, Math.min(180, m.bpm || 96));
                    const beatOffsets: number[] =
                      m.beat_markers && m.beat_markers.length > 0
                        ? m.beat_markers.filter((bt) => bt > 0.05 && bt < m.duration - 0.05)
                        : (() => {
                            const arr: number[] = [];
                            for (let bt = beatStepSec; bt < m.duration - 0.05 && arr.length < 140; bt += beatStepSec) {
                              arr.push(Number(bt.toFixed(2)));
                            }
                            return arr;
                          })();
                    return (
                      <div
                        key={m.id}
                        data-testid={`music-bar-${m.id}`}
                        data-tl-kind="music"
                        data-tl-id={m.id}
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
                          const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                          onSelectItem({ kind: "music", id: m.id }, additive);
                          if (additive) return;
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
                        className={`group absolute rounded-md px-2 text-[9px] font-medium text-white flex items-center gap-1 overflow-hidden cursor-grab active:cursor-grabbing z-10 border ${
                          isSel
                            ? "bg-emerald-500 border-white"
                            : "bg-emerald-600/85 hover:bg-emerald-500 border-emerald-300/40"
                        }`}
                      >
                        {/* Musical Beat Lines & Waveform Rhythm Bars */}
                        <div
                          data-testid={`music-beats-layer-${m.id}`}
                          className="pointer-events-none absolute inset-0 overflow-hidden"
                        >
                          {beatOffsets.map((bt, bIdx) => {
                            const leftPct = Math.max(0, Math.min(100, (bt / Math.max(0.2, m.duration)) * 100));
                            const isDownbeat = bIdx % 4 === 0;
                            return (
                              <span
                                key={`${m.id}-b-${bIdx}`}
                                style={{ left: `${leftPct}%` }}
                                className={`absolute bottom-0 ${
                                  isDownbeat
                                    ? "top-0 w-[1.5px] bg-white/75 shadow-[0_0_4px_rgba(6,182,212,0.95)]"
                                    : "top-1.5 w-[1px] bg-cyan-200/55"
                                }`}
                              />
                            );
                          })}
                        </div>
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
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/60 rounded-l z-20"
                        />
                        <Music className="w-2.5 h-2.5 shrink-0 ml-0.5 relative z-10 drop-shadow" />
                        <span className="truncate relative z-10 drop-shadow">{m.title}</span>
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
                    const isSel = isTimelineSelected("voiceover", vo.id);
                    return (
                      <div
                        key={vo.id}
                        data-testid={`vo-bar-${vo.id}`}
                        data-tl-kind="voiceover"
                        data-tl-id={vo.id}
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
                          const additive = e.shiftKey || e.ctrlKey || e.metaKey;
                          onSelectItem({ kind: "voiceover", id: vo.id }, additive);
                          if (additive) return;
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

          {/* Crisp White Playhead Needle with Interactive Focusable Top Cap */}
          <div
            data-testid="timeline-playhead"
            style={{ left: `${Math.max(0, Math.min(100, playheadPct))}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)] z-30"
          >
            <button
              ref={playheadHandleRef}
              type="button"
              data-testid="timeline-playhead-handle"
              aria-label="Playhead position"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.focus();
                setDragState({ kind: "playhead" });
              }}
              title="Drag playhead or use Left/Right arrows"
              className={`pointer-events-auto block w-3 h-3 -ml-[5px] -mt-0.5 rotate-45 rounded-[2px] shadow cursor-ew-resize transition focus:outline-none ${
                isAtLastPosition
                  ? "bg-[#a855f7] ring-2 ring-white shadow-[0_0_12px_rgba(168,85,247,0.95)]"
                  : "bg-white focus:ring-2 focus:ring-sky-400"
              }`}
            />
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

              {contextMenu.item.kind === "video" &&
                clips.length > 1 &&
                (() => {
                  const ctxClipIdx = clips.findIndex(
                    (c) => c.id === contextMenu.item?.id
                  );
                  if (ctxClipIdx === -1) return null;
                  const cid = contextMenu.item.id;
                  return (
                    <div className="border-t border-white/[0.07] pt-1 mt-0.5 space-y-0.5">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          data-testid="tl-ctx-slide-left"
                          disabled={ctxClipIdx === 0}
                          onClick={() => {
                            onReorderClip?.(cid, ctxClipIdx - 1);
                            setContextMenu(null);
                          }}
                          className="flex-1 px-2 py-1 rounded bg-[#111317] hover:bg-white/10 disabled:opacity-30 text-zinc-200 flex items-center justify-center gap-1"
                        >
                          <ArrowLeft className="w-3 h-3" /> Left
                        </button>
                        <button
                          type="button"
                          data-testid="tl-ctx-slide-right"
                          disabled={ctxClipIdx >= clips.length - 1}
                          onClick={() => {
                            onReorderClip?.(cid, ctxClipIdx + 1);
                            setContextMenu(null);
                          }}
                          className="flex-1 px-2 py-1 rounded bg-[#111317] hover:bg-white/10 disabled:opacity-30 text-zinc-200 flex items-center justify-center gap-1"
                        >
                          Right <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          data-testid="tl-ctx-slide-first"
                          disabled={ctxClipIdx === 0}
                          onClick={() => {
                            onReorderClip?.(cid, 0);
                            setContextMenu(null);
                          }}
                          className="flex-1 px-2 py-1 rounded bg-[#111317] hover:bg-white/10 disabled:opacity-30 text-[10px] text-sky-300 text-center"
                        >
                          Move to Start
                        </button>
                        <button
                          type="button"
                          data-testid="tl-ctx-slide-last"
                          disabled={ctxClipIdx >= clips.length - 1}
                          onClick={() => {
                            onReorderClip?.(cid, clips.length - 1);
                            setContextMenu(null);
                          }}
                          className="flex-1 px-2 py-1 rounded bg-[#111317] hover:bg-white/10 disabled:opacity-30 text-[10px] text-sky-300 text-center"
                        >
                          Move to End
                        </button>
                      </div>
                    </div>
                  );
                })()}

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
                Split Selected
              </button>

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
              data-testid="tl-ctx-add-slide"
              onClick={() => {
                onAddSlide5s();
                setContextMenu(null);
              }}
              className="flex-1 py-1 rounded bg-[#0075ff]/25 hover:bg-[#0075ff]/40 text-[10px] text-sky-200 text-center"
            >
              +5s Slide
            </button>
          </div>
        </div>
      )}

      {/* Multi-Select Marquee Box Overlay */}
      {dragState?.kind === "marquee" && (
        <div
          data-testid="timeline-marquee-box"
          style={{
            left: `${Math.min(dragState.startClientX, dragState.curClientX)}px`,
            top: `${Math.min(dragState.startClientY, dragState.curClientY)}px`,
            width: `${Math.abs(dragState.curClientX - dragState.startClientX)}px`,
            height: `${Math.abs(dragState.curClientY - dragState.startClientY)}px`,
          }}
          className="fixed z-50 pointer-events-none rounded border border-sky-400 bg-sky-500/20"
        />
      )}
    </section>
  );
};
