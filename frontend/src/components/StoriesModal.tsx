import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Copy,
  Film,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { VideoClipItem } from "../types/studio";

function recomputeClipStarts(clips: VideoClipItem[]): VideoClipItem[] {
  let cursor = 0;
  return clips.map((clip) => {
    const start = Number(cursor.toFixed(2));
    cursor += Math.max(0.5, clip.duration || 5);
    return { ...clip, start };
  });
}

interface StoriesModalProps {
  isOpen: boolean;
  clips: VideoClipItem[];
  onClose: () => void;
  onChangeClips: (clips: VideoClipItem[]) => void;
  onSeekToClip?: (startSec: number, idx: number) => void;
}

const STORY_ARCS: Array<{
  id: string;
  title: string;
  notes: string[];
}> = [
  {
    id: "hook_body_cta",
    title: "Hook → Story → CTA",
    notes: [
      "01 • Hook: Grab attention in 3s",
      "02 • Conflict / Context setup",
      "03 • Key Reveal / Transformation",
      "04 • Call-to-Action & Outro",
    ],
  },
  {
    id: "tutorial",
    title: "Tutorial Breakdown",
    notes: [
      "01 • What you'll build today",
      "02 • Step 1: Core setup",
      "03 • Step 2: Pro technique",
      "04 • Final Result & Summary",
    ],
  },
  {
    id: "reel",
    title: "Fast Social Reel",
    notes: [
      "01 • Visual Punch",
      "02 • Beat Drop Highlight",
      "03 • Finale Frame",
    ],
  },
];

export const StoriesModal: React.FC<StoriesModalProps> = ({
  isOpen,
  clips,
  onClose,
  onChangeClips,
  onSeekToClip,
}) => {
  if (!isOpen) return null;

  const moveClip = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= clips.length) return;
    const copy = [...clips];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    onChangeClips(recomputeClipStarts(copy));
  };

  const duplicateClip = (idx: number) => {
    const src = clips[idx];
    const dup: VideoClipItem = {
      ...src,
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `${src.label} (Copy)`,
    };
    const copy = [...clips];
    copy.splice(idx + 1, 0, dup);
    onChangeClips(recomputeClipStarts(copy));
  };

  const deleteClip = (idx: number) => {
    onChangeClips(recomputeClipStarts(clips.filter((_, i) => i !== idx)));
  };

  const updateNote = (id: string, story_note: string) => {
    onChangeClips(clips.map((c) => (c.id === id ? { ...c, story_note } : c)));
  };

  const addStoryBeatSlide = () => {
    const nextIdx = clips.length + 1;
    const newClip: VideoClipItem = {
      id: `story-slide-${Date.now()}`,
      label: `Scene ${nextIdx}`,
      filename: "",
      start: 0,
      duration: 5,
      source_offset: 0,
      source_duration: 5,
      bg_color: "#15172b",
      story_note: `Scene ${nextIdx} beat`,
    };
    onChangeClips(recomputeClipStarts([...clips, newClip]));
  };

  const applyStoryArc = (notes: string[]) => {
    const updated: VideoClipItem[] = [...clips];
    notes.forEach((note, i) => {
      if (updated[i]) {
        updated[i] = { ...updated[i], story_note: note };
      } else {
        updated.push({
          id: `story-arc-${Date.now()}-${i}`,
          label: `Scene ${i + 1}`,
          filename: "",
          start: 0,
          duration: 4,
          source_offset: 0,
          source_duration: 4,
          bg_color: "#15172b",
          story_note: note,
        });
      }
    });
    onChangeClips(recomputeClipStarts(updated));
  };

  const totalDur = clips.reduce((sum, c) => sum + c.duration, 0);

  return (
    <div
      data-testid="stories-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131320] border border-[#2c2c48] shadow-2xl overflow-hidden"
      >
        <div className="h-12 px-4 border-b border-[#25253d] flex items-center justify-between bg-[#161626] shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#a29bfe]" />
            <span className="text-sm font-semibold text-white">
              Stories Organizer &amp; Storyboard
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              {clips.length} scenes • {totalDur.toFixed(1)}s total
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="stories-add-scene-btn"
              onClick={addStoryBeatSlide}
              className="px-2.5 py-1 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] text-white text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Story Scene
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Story Arc Presets */}
        <div className="px-4 py-2.5 border-b border-[#25253d] bg-[#11111c] flex items-center gap-2 flex-wrap shrink-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#a29bfe]" /> Story Templates:
          </span>
          {STORY_ARCS.map((arc) => (
            <button
              key={arc.id}
              type="button"
              data-testid={`story-arc-${arc.id}`}
              onClick={() => applyStoryArc(arc.notes)}
              className="px-2.5 py-1 rounded-md bg-[#1d1d33] hover:bg-[#272745] border border-[#2f2f52] text-[11px] text-zinc-200 transition"
            >
              {arc.title}
            </button>
          ))}
        </div>

        {/* Scene Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {clips.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm font-medium text-zinc-300">
                No scenes in your story yet.
              </div>
              <p className="text-xs text-zinc-500">
                Click Add Story Scene or pick a Story Template above to structure your video.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {clips.map((clip, idx) => (
                <div
                  key={clip.id}
                  data-testid={`story-card-${idx}`}
                  className="rounded-xl bg-[#19192b] border border-[#2c2c48] p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSeekToClip?.(clip.start + 0.05, idx);
                        onClose();
                      }}
                      className="text-left min-w-0 flex items-center gap-1.5 group"
                    >
                      <span className="w-5 h-5 rounded-md bg-[#6c5ce7]/25 border border-[#6c5ce7]/40 text-[#c4bfff] text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-white group-hover:text-[#a29bfe] truncate">
                        {clip.label}
                      </span>
                    </button>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                      {clip.start.toFixed(1)}s • {clip.duration.toFixed(1)}s
                    </span>
                  </div>

                  {/* Scene Visual Preview */}
                  <div
                    onClick={() => {
                      onSeekToClip?.(clip.start + 0.05, idx);
                      onClose();
                    }}
                    style={{ backgroundColor: clip.bg_color || "#141625" }}
                    className="h-20 rounded-lg border border-white/[0.06] overflow-hidden flex items-center justify-center cursor-pointer relative"
                  >
                    {clip.image_url ? (
                      <img
                        src={clip.image_url}
                        alt={clip.label}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex items-center gap-1.5 text-zinc-400 text-[11px]">
                        <Film className="w-4 h-4 text-[#a29bfe]" />
                        <span>{clip.transition || "cut"}</span>
                      </div>
                    )}
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-200">
                      {clip.duration.toFixed(1)}s
                    </span>
                  </div>

                  {/* Story Beat Note */}
                  <input
                    value={clip.story_note || ""}
                    onChange={(e) => updateNote(clip.id, e.target.value)}
                    placeholder="Add scene note / script beat..."
                    className="w-full bg-[#11111d] border border-[#282842] focus:border-[#6c5ce7] rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 outline-none"
                  />

                  {/* Reorder / Duplicate / Delete Actions */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveClip(idx, -1)}
                        title="Move Earlier"
                        className="p-1 rounded bg-[#23233d] hover:bg-[#313157] disabled:opacity-40 text-zinc-200"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === clips.length - 1}
                        onClick={() => moveClip(idx, 1)}
                        title="Move Later"
                        className="p-1 rounded bg-[#23233d] hover:bg-[#313157] disabled:opacity-40 text-zinc-200"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => duplicateClip(idx)}
                        title="Duplicate Scene"
                        className="p-1 rounded bg-[#23233d] hover:bg-[#313157] text-zinc-200"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteClip(idx)}
                        title="Delete Scene"
                        className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
