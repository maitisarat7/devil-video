import type { FontWeightId } from "../data/catalog";

export const MEDIA_LIBRARY_DRAG_TYPE = "application/x-devil-video-media";

export interface CaptionSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  language?: string | null;
  position?: SubtitlePosition | null;
  pos_x?: number | null;
  pos_y?: number | null;
  rotation?: number | null;
  animation?: string | null;
  group_id?: string | null;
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
  group_id?: string | null;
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
  bpm?: number;
  beat_markers?: number[];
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
  label?: string;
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
  shadow_enabled?: boolean;
  shadow_color?: string;
  animation?: string;
  group_id?: string | null;
}

export interface OverlayItem {
  id: string;
  kind: "badge" | "image" | "video" | "vignette";
  preset_id?: string;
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
  font_family?: string;
  font_size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  bg_enabled?: boolean;
  shadow_enabled?: boolean;
  shadow_color?: string;
  animation?: string;
  is_background?: boolean;
  fit_mode?: "contain" | "cover";
  keyframes?: OverlayKeyframe[];
  brightness?: number;
  contrast?: number;
  saturation?: number;
  blur?: number;
  grayscale?: boolean;
  flip_h?: boolean;
  flip_v?: boolean;
  border_radius?: number;
  crop?: { top: number; right: number; bottom: number; left: number };
  start: number;
  end: number;
  group_id?: string | null;
}

export interface OverlayKeyframe {
  time: number;
  x: number;
  y: number;
  width: number;
  opacity: number;
  rotation: number;
}

export interface SpeedCurvePoint {
  position: number;
  speed: number;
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
  mode: "delogo" | "blur" | "mosaic" | "fill";
  x: number;
  y: number;
  width: number;
  height: number;
  blur_strength: number;
  group_id?: string | null;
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
  source_url?: string;
  image_url?: string;
  localUrl?: string;
  start: number;
  duration: number;
  source_duration?: number;
  source_offset?: number;
  speed_curve?: SpeedCurvePoint[];
  sample_scene?: string;
  bg_color?: string;
  transition?: string;
  transition_duration?: number;
  story_note?: string;
  crop?: { top: number; right: number; bottom: number; left: number };
}

export interface VideoColorFilter {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  hue?: number;
  sepia?: number;
  blur?: number;
}

export interface UserLayoutPreferences {
  studioPreset: "standard" | "canvas_focus" | "mirrored" | "timeline_focus";
  sidebarSide: "left" | "right";
  timelineSize: "compact" | "standard" | "expanded";
  showPropertiesByDefault: boolean;
  dashboardView: "sidebar" | "grid";
  dashboardOrder: Array<
    "editor" | "projects" | "media" | "history" | "account"
  >;
  hiddenDashboardSections: Array<
    "editor" | "projects" | "media" | "history" | "account"
  >;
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

export interface VideoEffectConfig {
  effect_id: string;
  name: string;
  duration: number;
  ease: "Ease In Out" | "Linear" | "Ease In" | "Ease Out" | "Bounce";
  opacity: number;
  apply_to: "in" | "out" | "both";
}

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
  audio_denoise?: boolean;
  audio_denoise_strength?: number;
  video_filter?: VideoColorFilter;
  language: CaptionLanguage;
  metadata: VideoMetadata;
  subtitle_style: SubtitleStyle;
  transition: TransitionConfig;
  video_effect?: VideoEffectConfig | null;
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

export interface FeatureFlagsConfig {
  free_user_whisper_enabled: boolean;
  free_user_tts_enabled: boolean;
  free_user_server_export_enabled: boolean;
}

export interface Capabilities {
  ffmpeg: string | null;
  ffprobe: string | null;
  auto_editor: string | null;
  faster_whisper: boolean;
  local_tts: string;
  bengali_fonts: BengaliFontInfo[];
  platform: string;
  feature_flags?: FeatureFlagsConfig;
}

export interface ExportResult {
  project_id: string;
  mp4_filename: string;
  mp4_url: string;
  srt_filename: string | null;
  srt_url: string | null;
}

export interface MediaLibraryItem {
  id: string;
  kind: "video" | "image" | "audio";
  category?: "video" | "photo" | "music" | "sfx";
  name: string;
  duration: number;
  source_duration?: number;
  sample_scene?: string;
  sfx_id?: string;
  music_id?: string;
  url?: string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  filename?: string;
  bg_color?: string;
  gradient?: string;
}

export interface StockVideoItem {
  id: number;
  tags: string;
  duration: number;
  thumbnail_url: string;
  video_url: string;
  page_url: string;
  user: string;
  width: number;
  height: number;
}

export interface StockVideosResponse {
  total: number;
  total_hits: number;
  page: number;
  per_page: number;
  videos: StockVideoItem[];
}

export interface UserProfile {
  id: string;
  email: string;
  role: "user" | "admin";
  storage_used_bytes: number;
  storage_limit_bytes: number;
  is_banned: boolean;
  created_at: string;
}

export interface MediaAssetRecord {
  id: string;
  user_id: string;
  r2_key: string;
  original_name: string;
  file_size_bytes: number;
  mime_type: string;
  created_at: string;
}

export interface ProjectHistoryEntry {
  id: string;
  project_id: string;
  project_title: string;
  created_at: string;
}

export interface AuthSessionStatusResponse {
  authenticated: boolean;
  database_configured: boolean;
  r2_configured: boolean;
  require_auth: boolean;
  profile: UserProfile | null;
  feature_flags?: FeatureFlagsConfig;
}

export interface AdminOverviewResponse {
  total_users: number;
  total_projects: number;
  total_assets: number;
  total_storage_used_bytes: number;
  r2_global_quota_bytes: number;
  feature_flags: FeatureFlagsConfig;
  users: UserProfile[];
}
