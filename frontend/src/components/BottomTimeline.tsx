import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Copy,
  Film,
  Layers,
  Mic,
  Minus,
  Music,
  Plus,
  RotateCcw,
  Scissors,
  Shapes,
  Subtitles,
  Trash2,
} from "lucide-react";
import type {
  CaptionSegment,
  MusicTrackItem,
  OverlayItem,
  ShapeElementItem,
  TransitionConfig,
  VideoClipItem,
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
  selectedItem: SelectedTimelineItem | null;
  silenceRemoved: boolean;
  onSeek: (time: number) => void;
  onTimelineZoomChange: (zoom: number) => void;
  onTrimChange: (trimStart: number, trimEnd: number) => void;
  onChangeCaptions: (captions: CaptionSegment[]) => void;
  onChangeVoiceovers: (voiceovers: VoiceoverTrackItem[]) => void;
  onChangeMusicTracks: (tracks: MusicTrackItem[]) => void;
  onChangeElements: (elements: ShapeElementItem[]) => void;
  onChangeOverlays: (overlays: OverlayItem[]) => void;
  onAddSlide5s: () => void;
  onAppendVideoClick: () => void;
  onSelectItem: (item: SelectedTimelineItem | null) => void;
  onDuplicateSelected: () => void;
  onSplitCaptionAtPlayhead: () => void;
  onDeleteSelected: () => void;
}

type DragState =
  | { kind: "playhead" }
  | { kind: "trim-start" }
  | { kind: "trim-end" }
  | { kind: "caption-move"; id: string; grabOffset: number; length: number }
  | { kind: "caption-left"; id: string; fixedEnd: number }
  | { kind: "caption-right"; id: string; fixedStart: number }
  | { kind: "voiceover-move"; id: string; grabOffset: number }
  | { kind: "music-move"; id: string; grabOffset: number }
  | { kind: "element-move"; id: string; grabOffset: number; length: number }
  | { kind: "overlay-move"; id: string; grabOffset: number; length: number }
  | null;

const WAVE_BARS = Array.from({ length: 76 }, (_, i) => {
  const v = Math.abs(Math.sin(i * 0.65) * 0.55 + Math.cos(i * 1.4) * 0.45);
  return Math.max(20, Math.round(v * 92));
});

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
  selectedItem,
  silenceRemoved,
  onSeek,
  onTimelineZoomChange,
  onTrimChange,
  onChangeCaptions,
  onChangeVoiceovers,
  onChangeMusicTracks,
  onChangeElements,
  onChangeOverlays,
  onAddSlide5s,
  onAppendVideoClick,
  onSelectItem,
  onDuplicateSelected,
  onSplitCaptionAtPlayhead,
  onDeleteSelected,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<DragState>(null);
  const [hoverX, setHoverX] = useState<{ pct: number; time: number } | null>(null);
  const zoom = Math.max(1, Math.min(8, timelineZoom || 1));

  const safeDuration = Math.max(1, duration || 0);
  const displayDuration = duration || 0;
  const effectiveTrimEnd =
    trimEnd > trimStart ? Math.min(safeDuration, trimEnd) : displayDuration;

  const clientXToTime = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Number((ratio * safeDuration).toFixed(2));
    },
    [safeDuration]
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const t = clientXToTime(e.clientX);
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
        case "element-move": {
          const nextStart = Math.max(
            0,
            Math.min(
              safeDuration - dragState.length,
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
        case "overlay-move": {
          const nextStart = Math.max(
            0,
            Math.min(
              safeDuration - dragState.length,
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
    onSeek,
    onTrimChange,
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

  const ticks = useMemo(() => {
    const count = Math.min(48, Math.max(6, Math.round(8 * zoom)));
    return Array.from({ length: count + 1 }, (_, idx) => {
      const time = (safeDuration * idx) / count;
      return {
        pct: (idx / count) * 100,
        label: formatTimecode(time, zoom >= 2),
      };
    });
  }, [safeDuration, zoom]);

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
      ...elements.map((el) => ({ kind: "element" as const, id: el.id, start: el.start, end: el.end, label: el.shape })),
      ...overlays.map((ov) => ({ kind: "overlay" as const, id: ov.id, start: ov.start, end: ov.end, label: ov.label })),
    ],
    [elements, overlays]
  );
  const visualAddonLanes = useMemo(() => assignLanes(visualAddons), [visualAddons]);
  const visualAddonLaneCount = Math.max(1, ...visualAddonLanes.map((l) => l.lane + 1));

  const toPct = (time: number) =>
    `${Math.max(0, Math.min(100, (time / safeDuration) * 100))}%`;

  const trimStartPct = (trimStart / safeDuration) * 100;
  const trimEndPct = (effectiveTrimEnd / safeDuration) * 100;
  const playheadPct = (currentTime / safeDuration) * 100;

  return (
    <section className="h-64 shrink-0 border-t border-white/[0.07] bg-[#14161b] flex flex-col select-none">
      {/* Timeline Toolbar */}
      <div className="h-9 shrink-0 px-4 border-b border-white/[0.06] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSplitCaptionAtPlayhead}
            title="Split caption at playhead (S)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onTrimChange(Math.min(currentTime, effectiveTrimEnd - 0.3), effectiveTrimEnd)
            }
            title="Set Trim In at playhead (I)"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <ArrowLeftToLine className="w-3.5 h-3.5" />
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
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <ArrowRightToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onTrimChange(0, safeDuration)}
            title="Reset Trim"
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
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
            className="w-20 accent-[#0075ff] cursor-pointer"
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
            className="font-mono text-[10px] text-sky-300 w-10 text-center"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            data-testid="timeline-zoom-fit"
            onClick={() => onTimelineZoomChange(1)}
            className="px-1.5 py-0.5 rounded bg-[#1c1f26] hover:bg-[#252a36] text-[10px] font-mono text-zinc-300 hover:text-white transition"
            title="Fit timeline (Ctrl + 0)"
          >
            Fit
          </button>
        </div>
      </div>

      {/* Multi-Track Scrollable Timeline (100% aligned coordinate space + right-side Add More rail) */}
      <div
        className="flex-1 min-h-0 flex flex-row overflow-hidden"
        onWheel={(e) => {
          if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            const step = e.deltaY < 0 ? 0.5 : -0.5;
            onTimelineZoomChange(
              Math.max(1, Math.min(8, Number((zoom + step).toFixed(2))))
            );
          }
        }}
      >
        <div className="flex-1 min-w-0 overflow-x-auto overflow-y-auto px-3 py-1.5">
          <div
            ref={trackRef}
            data-testid="timeline-coordinate-canvas"
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
            onPointerDown={(e) => {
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
                time: Number((ratio * safeDuration).toFixed(2)),
              });
            }}
            onPointerLeave={() => setHoverX(null)}
            className="relative min-h-full cursor-crosshair flex flex-col"
          >
            {/* Ruler */}
            <div className="h-4 relative shrink-0 mb-1">
              {ticks.map((tick, i) => (
                <div
                  key={i}
                  style={{ left: `${tick.pct}%` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <span
                    className={`text-[10px] font-mono text-zinc-500 ${
                      i === 0
                        ? "translate-x-0.5"
                        : i === ticks.length - 1
                        ? "-translate-x-full"
                        : "-translate-x-1/2"
                    }`}
                  >
                    {tick.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex-1 flex flex-col gap-1 relative pb-1">
              {/* Track 1: Elements & Overlays Track (multi-lane) */}
              <div
                style={{ height: `${visualAddonLaneCount * 22}px` }}
                className="relative rounded bg-[#171a20] border border-white/[0.04] shrink-0"
              >
                {visualAddons.length === 0 ? (
                  <span className="px-2 h-full text-[9px] font-mono text-zinc-600 flex items-center gap-1 pointer-events-none">
                    <Shapes className="w-2.5 h-2.5" /> Elements & Overlays Track
                  </span>
                ) : (
                  visualAddonLanes.map(({ item, lane }) => {
                    const len = Math.max(0.4, item.end - item.start);
                    const widthPct = Math.max(2.5, (len / safeDuration) * 100);
                    const isSel =
                      selectedItem?.kind === item.kind && selectedItem?.id === item.id;
                    return (
                      <div
                        key={`${item.kind}-${item.id}`}
                        onPointerDown={(e) => {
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
                          top: `${lane * 22 + 2}px`,
                          height: "18px",
                        }}
                        className={`absolute rounded px-1.5 text-[9px] text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                          item.kind === "element"
                            ? isSel
                              ? "bg-amber-500 border-white"
                              : "bg-amber-600/80 hover:bg-amber-500 border-amber-300/40"
                            : isSel
                            ? "bg-cyan-500 border-white"
                            : "bg-cyan-600/80 hover:bg-cyan-500 border-cyan-300/40"
                        }`}
                      >
                        {item.kind === "element" ? (
                          <Shapes className="w-2.5 h-2.5 shrink-0" />
                        ) : (
                          <Layers className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span className="truncate capitalize">{item.label}</span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Track 2: Voiceover Track (multi-lane) */}
              <div
                style={{ height: `${voiceoverLaneCount * 22}px` }}
                className="relative rounded bg-[#171a20] border border-white/[0.04] shrink-0"
              >
                {voiceovers.length === 0 ? (
                  <span className="px-2 h-full text-[9px] font-mono text-zinc-600 flex items-center gap-1 pointer-events-none">
                    <Mic className="w-2.5 h-2.5" /> Voiceover Track
                  </span>
                ) : (
                  voiceoverLanes.map(({ item: vo, lane }) => {
                    const widthPct = Math.max(
                      3,
                      (Math.max(1.2, vo.duration || 2.5) / safeDuration) * 100
                    );
                    const isSel =
                      selectedItem?.kind === "voiceover" && selectedItem?.id === vo.id;
                    return (
                      <div
                        key={vo.id}
                        onPointerDown={(e) => {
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
                          top: `${lane * 22 + 2}px`,
                          height: "18px",
                        }}
                        title={`Drag to move voiceover (${vo.voice_name})`}
                        className={`absolute rounded px-2 text-[9px] text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                          isSel
                            ? "bg-violet-500 border-white"
                            : "bg-violet-500/85 hover:bg-violet-500 border-violet-300/40"
                        }`}
                      >
                        <Mic className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{vo.voice_name}</span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Track 3: Multi-Clip Filmstrip Video Track (exact 100% aligned width!) */}
              <div className="relative h-9 rounded-lg bg-[#191c23] border border-white/[0.06] overflow-hidden flex items-center shrink-0">
                {clips.length > 0 ? (
                  clips.map((clip, idx) => {
                    const isSel =
                      selectedItem?.kind === "video" && selectedItem?.id === clip.id;
                    const clipLeft = toPct(clip.start);
                    const clipW = `${Math.max(2, (clip.duration / safeDuration) * 100)}%`;
                    return (
                      <div
                        key={clip.id}
                        data-testid={idx === 0 ? "main-video-clip" : `video-clip-${idx}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectItem({ kind: "video", id: clip.id });
                          onSeek(clientXToTime(e.clientX));
                        }}
                        style={{ left: clipLeft, width: clipW }}
                        title={`${clip.label} (${clip.duration.toFixed(1)}s) — Click to seek & select, Del to remove`}
                        className={`absolute inset-y-0.5 rounded-md bg-gradient-to-r from-[#232937] via-[#2c3446] to-[#232937] px-2 flex items-center justify-between gap-1 overflow-hidden cursor-pointer transition ${
                          isSel
                            ? "ring-2 ring-inset ring-[#3b93ff] border border-[#3b93ff]"
                            : "border border-white/10 hover:border-white/30"
                        }`}
                      >
                        <span className="text-[10px] font-medium text-zinc-100 truncate flex items-center gap-1">
                          <Film className="w-3 h-3 text-sky-400 shrink-0" />
                          <span className="truncate">{clip.label}</span>
                        </span>
                        <span className="text-[9px] font-mono text-zinc-400 shrink-0">
                          {clip.duration.toFixed(1)}s
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-zinc-500">
                    Blank Timeline — Upload a video or click +5s Slide on the right
                  </div>
                )}

                {transition.intro_transition !== "none" && (
                  <span
                    style={{ left: `${trimStartPct}%` }}
                    className="pointer-events-none absolute top-1 ml-2 px-1.5 py-0.5 rounded bg-sky-500/85 text-[9px] font-mono text-white z-20"
                  >
                    IN: {transition.intro_transition} ({transition.duration.toFixed(1)}s)
                  </span>
                )}
                {transition.outro_transition !== "none" && (
                  <span
                    style={{ left: `${trimEndPct}%` }}
                    className="pointer-events-none absolute top-1 -translate-x-full -ml-2 px-1.5 py-0.5 rounded bg-sky-500/85 text-[9px] font-mono text-white z-20"
                  >
                    OUT: {transition.outro_transition} ({transition.duration.toFixed(1)}s)
                  </span>
                )}

                {clips.length > 0 && (
                  <>
                    <div
                      style={{ width: `${trimStartPct}%` }}
                      className="pointer-events-none absolute inset-y-0 left-0 bg-black/65 z-10"
                    />
                    <div
                      style={{ width: `${Math.max(0, 100 - trimEndPct)}%` }}
                      className="pointer-events-none absolute inset-y-0 right-0 bg-black/65 z-10"
                    />

                    <div
                      role="slider"
                      aria-label="Trim Start"
                      aria-valuenow={trimStart}
                      style={{ left: `${trimStartPct}%` }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({ kind: "trim-start" });
                      }}
                      className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 bg-zinc-200 hover:bg-white rounded-sm cursor-ew-resize z-20 flex items-center justify-center shadow"
                    >
                      <div className="w-0.5 h-3.5 bg-zinc-900 rounded-full" />
                    </div>

                    <div
                      role="slider"
                      aria-label="Trim End"
                      aria-valuenow={effectiveTrimEnd}
                      style={{ left: `${trimEndPct}%` }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({ kind: "trim-end" });
                      }}
                      className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 bg-zinc-200 hover:bg-white rounded-sm cursor-ew-resize z-20 flex items-center justify-center shadow"
                    >
                      <div className="w-0.5 h-3.5 bg-zinc-900 rounded-full" />
                    </div>
                  </>
                )}
              </div>

              {/* Track 4: Audio Waveform + Multi-Lane Stacked Music Tracks */}
              <div className="space-y-1 shrink-0">
                <div className="relative h-6 rounded bg-[#171a20] border border-white/[0.04] flex items-center overflow-hidden">
                  <div
                    style={{
                      left: `${trimStartPct}%`,
                      width: `${Math.max(2, trimEndPct - trimStartPct)}%`,
                    }}
                    className="absolute inset-y-0.5 rounded bg-emerald-700/80 border border-emerald-400/30 px-2 flex items-center gap-2 overflow-hidden pointer-events-none"
                  >
                    <span className="text-[9px] font-medium text-white shrink-0">
                      {silenceRemoved ? "Audio (Silence Cut)" : "Audio"}
                    </span>
                    <div className="flex-1 h-3.5 flex items-center gap-[2px] overflow-hidden opacity-85">
                      {WAVE_BARS.map((h, i) => (
                        <span
                          key={i}
                          style={{ height: `${h}%` }}
                          className="w-[2px] shrink-0 rounded-full bg-emerald-100/90"
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {musicTracks.length > 0 && (
                  <div
                    style={{ height: `${musicLaneCount * 22}px` }}
                    className="relative rounded bg-[#171a20] border border-white/[0.04]"
                  >
                    {musicLanes.map(({ item: m, lane }) => {
                      const widthPct = Math.max(
                        4,
                        (Math.min(safeDuration, m.duration) / safeDuration) * 100
                      );
                      const isSel =
                        selectedItem?.kind === "music" && selectedItem?.id === m.id;
                      return (
                        <div
                          key={m.id}
                          onPointerDown={(e) => {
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
                            top: `${lane * 22 + 2}px`,
                            height: "18px",
                          }}
                          title={`Drag music timing (${m.title})`}
                          className={`absolute rounded px-2 text-[9px] font-medium text-white flex items-center gap-1 truncate cursor-grab active:cursor-grabbing z-10 border ${
                            isSel
                              ? "bg-teal-400 text-zinc-950 border-white"
                              : "bg-teal-500/85 hover:bg-teal-400 border-teal-200/40"
                          }`}
                        >
                          <Music className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{m.title}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Track 5: Multi-Lane Auto-Stacking Draggable & Resizable Subtitles Track */}
              <div
                style={{ height: `${captionLaneCount * 26 + 4}px` }}
                className="relative rounded bg-[#171a20] border border-white/[0.04] shrink-0"
              >
                {captionLanes.map(({ item: cap, lane }) => {
                  const left = toPct(cap.start);
                  const len = Math.max(0.2, cap.end - cap.start);
                  const widthPct = Math.max(
                    2.0,
                    ((Math.min(safeDuration, cap.end) - Math.max(0, cap.start)) /
                      safeDuration) *
                      100
                  );
                  const isActive = currentTime >= cap.start && currentTime <= cap.end;
                  const isSelected =
                    selectedItem?.kind === "caption" && selectedItem?.id === cap.id;

                  return (
                    <div
                      key={cap.id}
                      data-lane={lane}
                      onPointerDown={(e) => {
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
                        top: `${lane * 26 + 3}px`,
                        height: "22px",
                      }}
                      title={`Lane ${lane + 1} • Drag body or edges (${formatTimecode(cap.start)} → ${formatTimecode(cap.end)})`}
                      className={`group absolute rounded px-2 text-[10px] flex items-center gap-1 truncate text-left transition border cursor-grab active:cursor-grabbing z-10 ${
                        isSelected
                          ? "bg-[#2563eb] border-white text-white font-semibold shadow-md"
                          : isActive
                          ? "bg-[#1d7dfa] border-sky-300 text-white font-semibold shadow-md shadow-blue-950/60"
                          : "bg-[#1a5fb4]/85 hover:bg-[#1d7dfa]/90 border-sky-400/30 text-sky-50"
                      }`}
                    >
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

            {/* White Playhead Needle (100% synced to trackRef coordinate space) */}
            <div
              data-testid="timeline-playhead"
              style={{ left: `${Math.max(0, Math.min(100, playheadPct))}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)] z-30"
            >
              <div className="w-2.5 h-3.5 -ml-[4px] bg-white rounded-full shadow" />
            </div>
          </div>
        </div>

        {/* Dedicated Right-Side Hover Add-More Column (never affects track coordinate math!) */}
        <div className="group/addrail w-28 shrink-0 border-l border-white/[0.07] bg-[#111318] flex flex-col items-center justify-center gap-1.5 p-2">
          <button
            type="button"
            data-testid="add-more-slide-btn"
            onClick={onAddSlide5s}
            title="Add a 5 sec slide to timeline"
            className="w-full py-1.5 px-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-[10px] font-semibold text-white shadow flex items-center justify-center gap-1 transition opacity-85 group-hover/addrail:opacity-100"
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span>+5s Slide</span>
          </button>
          <button
            type="button"
            data-testid="append-video-btn"
            onClick={onAppendVideoClick}
            title="Append another video file onto this timeline"
            className="w-full py-1.5 px-2 rounded-lg bg-[#1c1f26] hover:bg-[#252a36] text-[10px] font-medium text-zinc-200 border border-white/10 flex items-center justify-center gap-1 transition"
          >
            <Film className="w-3 h-3 text-sky-400 shrink-0" />
            <span>+ Video</span>
          </button>
        </div>
      </div>
    </section>
  );
};
