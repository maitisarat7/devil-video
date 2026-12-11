import type { CaptionSegment, Project, SubtitleStyle } from "../types/studio";

export function formatTimecode(seconds: number, withMillis = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  const base = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return withMillis ? `${base}.${tenths}` : base;
}

export function formatSrtTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrtContent(
  captions: CaptionSegment[],
  trimStart = 0,
  trimEnd?: number
): string {
  const sorted = [...captions].sort((a, b) => a.start - b.start);
  const blocks: string[] = [];
  let idx = 1;
  for (const cap of sorted) {
    const text = cap.text.trim();
    if (!text) continue;
    const endLimit = trimEnd && trimEnd > trimStart ? trimEnd : undefined;
    const start = Math.max(cap.start, trimStart);
    const end = endLimit !== undefined ? Math.min(cap.end, endLimit) : cap.end;
    if (end <= start + 0.02) continue;
    blocks.push(
      `${idx}\n${formatSrtTimestamp(start - trimStart)} --> ${formatSrtTimestamp(end - trimStart)}\n${text}`
    );
    idx += 1;
  }
  return blocks.join("\n\n") + (blocks.length ? "\n" : "");
}

export function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity)).toFixed(2)})`;
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  font_family: "Nirmala UI",
  font_weight: "medium",
  font_size: 30,
  text_color: "#FFFFFF",
  bg_color: "#09090B",
  bg_opacity: 0.72,
  outline_color: "#000000",
  outline_width: 2.0,
  position: "bottom",
  pos_x: 50,
  pos_y: 86,
  margin_v: 36,
  bold: false,
  italic: false,
  animation: "fade_in_out",
  animation_duration: 0.35,
};

export function createOfflineDemoProject(): Project {
  const now = new Date().toISOString();
  return {
    id: "local_demo",
    name: "Devil Video Studio Demo (BN + EN)",
    created_at: now,
    updated_at: now,
    source_filename: "",
    active_filename: "",
    trim_start: 0,
    trim_end: 5,
    normalize_audio: true,
    language: "auto",
    metadata: {
      duration: 5,
      width: 1280,
      height: 720,
      fps: 30,
      has_audio: true,
      codec: "h264",
    },
    subtitle_style: { ...DEFAULT_SUBTITLE_STYLE },
    transition: {
      intro_transition: "none",
      outro_transition: "none",
      duration: 0.6,
    },
    canvas_transform: {
      zoom: 1.0,
      pan_x: 0.0,
      pan_y: 0.0,
    },
    captions: [
      {
        id: "cap-1",
        start: 0.2,
        end: 2.4,
        text: "স্বাগতম Devil Video স্টুডিওতে!",
        language: "bn",
      },
      {
        id: "cap-2",
        start: 2.6,
        end: 4.8,
        text: "100% local AI captions for Bengali & English.",
        language: "en",
      },
    ],
    clips: [
      {
        id: "clip-1",
        label: "Slide 1 (5s)",
        filename: "",
        start: 0,
        duration: 5,
        bg_color: "#161d2b",
      },
    ],
    voiceovers: [],
    music_tracks: [],
    elements: [],
    overlays: [],
    draw_strokes: [],
    watermark_removals: [],
    brand_watermark: {
      enabled: false,
      text: "DEVIL VIDEO",
      x: 85,
      y: 10,
      opacity: 0.55,
    },
    silence_removed: false,
    is_demo: true,
  };
}

export function createBlankProject(
  name = "Untitled Project",
  width = 1920,
  height = 1080
): Project {
  const now = new Date().toISOString();
  return {
    id: `local_${Date.now().toString(36)}`,
    name: name.trim() || "Untitled Project",
    created_at: now,
    updated_at: now,
    source_filename: "",
    active_filename: "",
    trim_start: 0,
    trim_end: 0,
    normalize_audio: true,
    language: "auto",
    metadata: {
      duration: 0,
      width,
      height,
      fps: 30,
      has_audio: false,
      codec: "h264",
    },
    subtitle_style: { ...DEFAULT_SUBTITLE_STYLE },
    transition: {
      intro_transition: "none",
      outro_transition: "none",
      duration: 0.6,
    },
    canvas_transform: {
      zoom: 1.0,
      pan_x: 0.0,
      pan_y: 0.0,
    },
    captions: [],
    clips: [],
    voiceovers: [],
    music_tracks: [],
    elements: [],
    overlays: [],
    draw_strokes: [],
    watermark_removals: [],
    brand_watermark: {
      enabled: false,
      text: "DEVIL VIDEO",
      x: 85,
      y: 10,
      opacity: 0.55,
    },
    silence_removed: false,
    is_demo: false,
  };
}
