import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  HelpCircle,
  LayoutDashboard,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { StudioTab } from "./LeftRail";

interface GuideFeatureItem {
  num: number;
  category: "Video Editing" | "Advanced Editing" | "Workspaces & Export";
  title: string;
  summary: string;
  howTo: string;
  actionLabel?: string;
  actionType?:
    | { kind: "tab"; tab: StudioTab }
    | { kind: "rightTab"; tab: "video" | "audio" | "speed" | "animation" | "transition" | "export" }
    | { kind: "stories" }
    | { kind: "dashboard" }
    | { kind: "export" };
}

const GUIDE_FEATURES: GuideFeatureItem[] = [
  {
    num: 1,
    category: "Video Editing",
    title: "Multi-Track Timeline",
    summary: "Edit with multiple video, audio, captions, elements, and overlay layers.",
    howTo: "Drag assets onto timeline tracks, Ctrl+Click for multi-select, Ctrl+Wheel to zoom, or drag slide edges.",
    actionLabel: "Open Media Track",
    actionType: { kind: "tab", tab: "uploads" },
  },
  {
    num: 2,
    category: "Video Editing",
    title: "Music & Sound FX",
    summary: "Built-in music tracks, popular SFX library, and audio tracks.",
    howTo: "Open the Audio / SFX tab on the left rail, preview with play icon, and click to insert onto the audio track.",
    actionLabel: "Open Audio & SFX",
    actionType: { kind: "tab", tab: "music" },
  },
  {
    num: 3,
    category: "Video Editing",
    title: "Keyframe Control",
    summary: "Animate motion (X, Y, scale, opacity) with precise keyframe control.",
    howTo: "Select any overlay or element, open Properties → Keyframe Control, and click '+ Keyframe' at playhead times.",
    actionLabel: "Open Elements",
    actionType: { kind: "tab", tab: "elements" },
  },
  {
    num: 4,
    category: "Video Editing",
    title: "Filters & Color Fine-Tune",
    summary: "Apply cinematic filters and fine-tune Brightness, Contrast, Saturation, and Hue.",
    howTo: "Open Effects & Filters on the left rail, pick a preset tile or drag Color Filter sliders live.",
    actionLabel: "Open Effects & Filters",
    actionType: { kind: "tab", tab: "effects" },
  },
  {
    num: 5,
    category: "Video Editing",
    title: "Speed Curves",
    summary: "Control playback speed smoothly with curves and multi-point ramps (0.25x–4x).",
    howTo: "Click any video slide on the timeline, then add speed ramp points inside the Video Inspector.",
    actionLabel: "Open Speed Tab",
    actionType: { kind: "rightTab", tab: "speed" },
  },
  {
    num: 6,
    category: "Video Editing",
    title: "Transitions",
    summary: "18 seamless intro, outro, and between-slide transitions including None.",
    howTo: "Click a transition icon between timeline slides or open Transitions on the left rail.",
    actionLabel: "Open Transitions",
    actionType: { kind: "tab", tab: "transitions" },
  },
  {
    num: 7,
    category: "Video Editing",
    title: "Trim & Split Clips",
    summary: "Cut, split at playhead (Ctrl+B), left/right trim, and refine clips with frame precision.",
    howTo: "Drag left or right handles of any video slide, or use Split at the timeline toolbar.",
    actionLabel: "Open Video Settings",
    actionType: { kind: "rightTab", tab: "video" },
  },
  {
    num: 8,
    category: "Video Editing",
    title: "Motion FX",
    summary: "Add 20 dynamic motion entrance & loop animations with custom duration.",
    howTo: "Select any text, caption, or overlay element and pick an animation in Properties → Animation.",
    actionLabel: "Open Animation Tab",
    actionType: { kind: "rightTab", tab: "animation" },
  },
  {
    num: 9,
    category: "Video Editing",
    title: "Crop & Aspect Reframe",
    summary: "Crop Top/Right/Bottom/Left edges or reframe video & images for 16:9, 9:16, 1:1.",
    howTo: "Click a video slide or image overlay and adjust Crop & Reframe % or aspect presets in Properties.",
    actionLabel: "Canvas Size Presets",
    actionType: { kind: "tab", tab: "canvas" },
  },
  {
    num: 10,
    category: "Advanced Editing",
    title: "Stories Organizer",
    summary: "Organize clips into story arcs, write scene beats, and reorder slides visually.",
    howTo: "Click Stories in the top bar or timeline to open the Storyboard Grid and Story Templates.",
    actionLabel: "Open Stories",
    actionType: { kind: "stories" },
  },
  {
    num: 11,
    category: "Advanced Editing",
    title: "Denoise Audio",
    summary: "Reduce background hiss and hum to improve dialogue and voiceover clarity.",
    howTo: "Open the Audio tab in the right inspector, enable Denoise Audio, and tune the strength slider.",
    actionLabel: "Open Audio Mix",
    actionType: { kind: "rightTab", tab: "audio" },
  },
  {
    num: 12,
    category: "Advanced Editing",
    title: "Mosaic & Privacy Mask",
    summary: "Pixelate (Mosaic), Delogo, Blur, or Solid Mask sensitive areas on video frames.",
    howTo: "Open WM Cut on the left rail, click + Add Box, choose Mosaic mode, and drag over the target region.",
    actionLabel: "Open Mosaic / WM Cut",
    actionType: { kind: "tab", tab: "watermark" },
  },
  {
    num: 13,
    category: "Advanced Editing",
    title: "Upscale Image (2× AI Sharpen)",
    summary: "Enhance image overlay resolution 2× with crisp convolution sharpening locally.",
    howTo: "Select any image overlay on canvas/timeline and click '2× Upscale' in Properties → AI Image Studio.",
    actionLabel: "Open Media Library",
    actionType: { kind: "tab", tab: "uploads" },
  },
  {
    num: 14,
    category: "Advanced Editing",
    title: "Auto Captions (Whisper)",
    summary: "Generate Bengali, English, or auto-detected subtitles and style every word.",
    howTo: "Open Auto Captions on the left rail, pick language & model, or import an .srt file.",
    actionLabel: "Open Auto Captions",
    actionType: { kind: "tab", tab: "subtitles" },
  },
  {
    num: 15,
    category: "Advanced Editing",
    title: "Cutout (AI Background Removal)",
    summary: "Remove solid/corner backgrounds from image overlays cleanly with alpha feathering.",
    howTo: "Select an image overlay and click 'AI Cutout BG' inside Properties → AI Image Studio.",
    actionLabel: "Open Media Library",
    actionType: { kind: "tab", tab: "uploads" },
  },
  {
    num: 16,
    category: "Advanced Editing",
    title: "Image Editing & Styling",
    summary: "Tune Brightness, Contrast, Saturation, Blur, Corner Radius, Flip H/V & B&W live.",
    howTo: "Select any image overlay and adjust Image Editing sliders in the right inspector.",
    actionLabel: "Open Elements",
    actionType: { kind: "tab", tab: "elements" },
  },
  {
    num: 17,
    category: "Advanced Editing",
    title: "BeatsClips Auto-Sync",
    summary: "Automatically detect audio BPM beats and cut/sync video slides cleanly to the rhythm.",
    howTo: "Add a music track or audio clip, open Properties → Audio, and click 'BeatsClips: Sync Slides to Beats'.",
    actionLabel: "Open BeatsClips",
    actionType: { kind: "rightTab", tab: "audio" },
  },
  {
    num: 18,
    category: "Advanced Editing",
    title: "Colorize Image",
    summary: "Turn black-and-white images into realistic full color using Natural/Oceanic/Cinema/Vibrant palettes.",
    howTo: "Select an image overlay, pick a palette in AI Image Studio, and click 'Colorize B&W'.",
    actionLabel: "Open Media Library",
    actionType: { kind: "tab", tab: "uploads" },
  },
  {
    num: 19,
    category: "Workspaces & Export",
    title: "User Dashboard & Custom Panel Layout",
    summary: "Access Video Studio Editor, My Projects, My Media, Project History, Account Settings & rearrange panels.",
    howTo: "Click Dashboard in the top bar to switch sidebar left/right, timeline height, or dashboard card order.",
    actionLabel: "Open Dashboard",
    actionType: { kind: "dashboard" },
  },
  {
    num: 20,
    category: "Workspaces & Export",
    title: "Preview Before Export & Download (.mp4 / .webm / Windows .exe)",
    summary: "Watch a real-time frame-accurate preview before rendering and download your final video.",
    howTo: "Click Export in the top-right header, click Preview Before Export, or export directly.",
    actionLabel: "Open Export Panel",
    actionType: { kind: "export" },
  },
];

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerAction: (
    action: NonNullable<GuideFeatureItem["actionType"]>
  ) => void;
}

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  isOpen,
  onClose,
  onTriggerAction,
}) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<
    "All" | GuideFeatureItem["category"]
  >("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_FEATURES.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.howTo.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="user-guide-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131320] border border-[#2c2c48] shadow-2xl overflow-hidden"
      >
        <div className="h-12 px-4 border-b border-[#25253d] bg-[#161626] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#a29bfe]" />
            <span className="text-sm font-semibold text-white">
              White Devil — Complete User Guide &amp; Help
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#6c5ce7]/20 text-[#c4bfff] text-[10px] font-mono">
              All 18 Editing Features
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-[#25253d] bg-[#11111c] flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              data-testid="user-guide-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (e.g. Mosaic, BeatsClips, Cutout, Crop, Denoise)..."
              className="w-full bg-[#1a1a2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
            />
          </div>
          {(
            ["All", "Video Editing", "Advanced Editing", "Workspaces & Export"] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                category === cat
                  ? "bg-[#6c5ce7] text-white"
                  : "bg-[#1c1c32] text-zinc-300 hover:bg-[#252542]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <div
              key={item.num}
              data-testid={`guide-feature-${item.num}`}
              className="rounded-xl bg-[#19192b] border border-[#2c2c48] p-3 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-[#6c5ce7]/25 text-[#c4bfff] text-[10px] font-bold flex items-center justify-center shrink-0">
                      {item.num}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 shrink-0">
                    {item.category}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300">{item.summary}</p>
                <p className="text-[10px] text-zinc-400 bg-[#11111d] border border-white/[0.04] rounded-lg px-2 py-1.5">
                  <strong className="text-zinc-300">How to use:</strong> {item.howTo}
                </p>
              </div>
              {item.actionType && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerAction(item.actionType!);
                      onClose();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#6c5ce7]/25 hover:bg-[#6c5ce7]/40 border border-[#6c5ce7]/45 text-[10px] font-semibold text-white flex items-center gap-1 transition"
                  >
                    <Sparkles className="w-3 h-3 text-[#a29bfe]" />
                    {item.actionLabel}
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 border-t border-[#25253d] bg-[#161626] flex items-center justify-between text-[11px] text-zinc-400 shrink-0">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#a29bfe]" />
            Shortcuts: Space Play/Pause • Ctrl+B Split • Ctrl+C / V Copy/Paste • Ctrl+Wheel Zoom Timeline
          </span>
          <button
            type="button"
            onClick={() => {
              onTriggerAction({ kind: "dashboard" });
              onClose();
            }}
            className="text-[#a29bfe] hover:text-white flex items-center gap-1 font-medium"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Customize Panels
          </button>
        </div>
      </div>
    </div>
  );
};
