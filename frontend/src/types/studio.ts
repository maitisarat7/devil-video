import type { FontWeightId } from "../data/catalog";

export interface CaptionSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  language?: string | null;
}

export type SubtitlePosition = "bottom" | "center" | "top" | "custom";

export interface SubtitleStyle {
  font_family: string;
  font_weight: FontWeightId;
  font_size: number;
  text_color: string;
  bg_color: string;
  bg_opacity: number;
  outline_color: string;
  outline_width: number;
  position: SubtitlePosition;
  pos_x: number;
  pos_y: number;
  margin_v: number;
  bold: boolean;
  italic: boolean;
  animation: string;
  animation_duration: number;
  rotation?: number;
}

export interface TransitionConfig {
  intro_transition: string;
  outro_transition: string;
  duration: number;
}

export interface VoiceoverTrackItem {
  id: string;
  voice_id: string;
  voice_name: string;
  text: string;
  filename: string;
  start: number;
  duration: number;
  speed: number;
  pitch_st: number;
  volume: number;
}

export interface MusicTrackItem {
  id: string;
  title: string;
  source: string;
  filename: string;
  audioUrl?: string;
  start: number;
  duration: number;
  volume: number;
}

export type ElementShapeType =
  | "rect"
  | "circle"
  | "pill"
  | "star"
  | "triangle"
  | "arrow"
  | "line";

export type ElementPatternType =
  | "single"
  | "grid_2x2"
  | "grid_3x3"
  | "dots"
  | "stripes"
  | "frame";

export interface ShapeElementItem {
  id: string;
  shape: ElementShapeType;
  pattern: ElementPatternType;
  fill_color: string;
  stroke_color: string;
  opacity: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  start: number;
  end: number;
}

export interface OverlayItem {
  id: string;
  kind: "badge" | "image" | "vignette";
  label: string;
  filename: string;
  localUrl?: string;
  x: number;
  y: number;
  width: number;
  opacity: number;
  bg_color: string;
  text_color: string;
  rotation?: number;
  start: number;
  end: number;
}

export interface DrawStrokeItem {
  id: string;
  tool: "pen" | "highlighter" | "rect" | "arrow";
  color: string;
  size: number;
  opacity: number;
  points: number[][];
  start: number;
  end: number;
}

export interface WatermarkRemovalRegion {
  id: string;
  enabled: boolean;
  mode: "delogo" | "blur" | "fill";
  x: number;
  y: number;
  width: number;
  height: number;
  blur_strength: number;
}

export interface BrandWatermarkConfig {
  enabled: boolean;
  text: string;
  x: number;
  y: number;
  opacity: number;
}

export interface CanvasTransform {
  zoom: number;
  pan_x: number;
  pan_y: number;
}

export interface VideoClipItem {
  id: string;
  label: string;
  filename: string;
  localUrl?: string;
  start: number;
  duration: number;
  bg_color?: string;
}

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  fps: number;
  has_audio: boolean;
  codec: string;
}

export type CaptionLanguage = "auto" | "bn" | "en";
export type WhisperModelSize = "tiny" | "base" | "small" | "medium";

export interface Project {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  source_filename: string;
  active_filename: string;
  trim_start: number;
  trim_end: number;
  normalize_audio: boolean;
  language: CaptionLanguage;
  metadata: VideoMetadata;
  subtitle_style: SubtitleStyle;
  transition: TransitionConfig;
  canvas_transform: CanvasTransform;
  captions: CaptionSegment[];
  clips: VideoClipItem[];
  voiceovers: VoiceoverTrackItem[];
  music_tracks: MusicTrackItem[];
  elements: ShapeElementItem[];
  overlays: OverlayItem[];
  draw_strokes: DrawStrokeItem[];
  watermark_removals: WatermarkRemovalRegion[];
  brand_watermark: BrandWatermarkConfig;
  last_export_filename?: string | null;
  silence_removed: boolean;
  is_demo?: boolean;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updated_at: string;
  duration: number;
  caption_count: number;
  silence_removed: boolean;
  is_demo?: boolean;
}

export interface BengaliFontInfo {
  family: string;
  path: string;
  bengali_ready: string;
}

export interface Capabilities {
  ffmpeg: string | null;
  ffprobe: string | null;
  auto_editor: string | null;
  faster_whisper: boolean;
  local_tts: string;
  bengali_fonts: BengaliFontInfo[];
  platform: string;
}

export interface ExportResult {
  project_id: string;
  mp4_filename: string;
  mp4_url: string;
  srt_filename: string | null;
  srt_url: string | null;
}
