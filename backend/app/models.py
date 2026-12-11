"""Pydantic data models for Devil Video projects, captions, elements, overlays, drawings, music, watermark removal, and voiceovers."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

FontWeightVariant = Literal[
    "regular", "medium", "semibold", "bold", "extrabold", "black", "italic"
]


class CaptionSegment(BaseModel):
    id: str
    start: float = Field(ge=0.0)
    end: float = Field(ge=0.0)
    text: str
    language: Optional[str] = None


class SubtitleStyle(BaseModel):
    font_family: str = "Nirmala UI"
    font_weight: FontWeightVariant = "medium"
    font_size: int = Field(default=30, ge=12, le=96)
    text_color: str = "#FFFFFF"
    bg_color: str = "#09090B"
    bg_opacity: float = Field(default=0.72, ge=0.0, le=1.0)
    outline_color: str = "#000000"
    outline_width: float = Field(default=2.0, ge=0.0, le=8.0)
    position: Literal["bottom", "center", "top", "custom"] = "bottom"
    pos_x: float = Field(default=50.0, ge=0.0, le=100.0)
    pos_y: float = Field(default=86.0, ge=0.0, le=100.0)
    margin_v: int = Field(default=36, ge=0, le=200)
    bold: bool = False
    italic: bool = False
    animation: str = "fade_in_out"
    animation_duration: float = Field(default=0.35, ge=0.1, le=2.5)


class TransitionConfig(BaseModel):
    intro_transition: str = "none"
    outro_transition: str = "none"
    duration: float = Field(default=0.6, ge=0.2, le=3.0)


class VoiceoverTrackItem(BaseModel):
    id: str
    voice_id: str
    voice_name: str
    text: str
    filename: str
    start: float = Field(default=0.0, ge=0.0)
    duration: float = Field(default=0.0, ge=0.0)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    pitch_st: float = Field(default=0.0, ge=-8.0, le=8.0)
    volume: float = Field(default=1.0, ge=0.0, le=2.0)


class MusicTrackItem(BaseModel):
    id: str
    title: str
    source: str = "local"
    filename: str = ""
    start: float = Field(default=0.0, ge=0.0)
    duration: float = Field(default=10.0, ge=0.1)
    volume: float = Field(default=0.45, ge=0.0, le=1.5)


class ShapeElementItem(BaseModel):
    id: str
    shape: Literal["rect", "circle", "pill", "star", "triangle", "arrow", "line"] = "rect"
    pattern: Literal["single", "grid_2x2", "grid_3x3", "dots", "stripes", "frame"] = "single"
    fill_color: str = "#0075FF"
    stroke_color: str = "#FFFFFF"
    opacity: float = Field(default=0.85, ge=0.05, le=1.0)
    x: float = Field(default=50.0, ge=0.0, le=100.0)
    y: float = Field(default=50.0, ge=0.0, le=100.0)
    width: float = Field(default=24.0, ge=2.0, le=100.0)
    height: float = Field(default=18.0, ge=2.0, le=100.0)
    rotation: float = Field(default=0.0, ge=-180.0, le=180.0)
    start: float = Field(default=0.0, ge=0.0)
    end: float = Field(default=5.0, ge=0.1)


class OverlayItem(BaseModel):
    id: str
    kind: Literal["badge", "image", "vignette"] = "badge"
    label: str = "LIVE"
    filename: str = ""
    x: float = Field(default=84.0, ge=0.0, le=100.0)
    y: float = Field(default=14.0, ge=0.0, le=100.0)
    width: float = Field(default=18.0, ge=4.0, le=100.0)
    opacity: float = Field(default=0.92, ge=0.05, le=1.0)
    bg_color: str = "#EF4444"
    text_color: str = "#FFFFFF"
    start: float = Field(default=0.0, ge=0.0)
    end: float = Field(default=12.0, ge=0.1)


class DrawStrokeItem(BaseModel):
    id: str
    tool: Literal["pen", "highlighter", "rect", "arrow"] = "pen"
    color: str = "#FACC15"
    size: int = Field(default=5, ge=1, le=36)
    opacity: float = Field(default=0.95, ge=0.1, le=1.0)
    points: list[list[float]] = Field(default_factory=list)
    start: float = Field(default=0.0, ge=0.0)
    end: float = Field(default=12.0, ge=0.1)


class WatermarkRemovalRegion(BaseModel):
    id: str
    enabled: bool = True
    mode: Literal["delogo", "blur", "fill"] = "delogo"
    x: float = Field(default=78.0, ge=0.0, le=98.0)
    y: float = Field(default=80.0, ge=0.0, le=98.0)
    width: float = Field(default=18.0, ge=2.0, le=80.0)
    height: float = Field(default=12.0, ge=2.0, le=80.0)
    blur_strength: int = Field(default=14, ge=2, le=40)


class BrandWatermarkConfig(BaseModel):
    enabled: bool = False
    text: str = "DEVIL VIDEO"
    x: float = Field(default=85.0, ge=0.0, le=100.0)
    y: float = Field(default=10.0, ge=0.0, le=100.0)
    opacity: float = Field(default=0.55, ge=0.05, le=1.0)


class CanvasTransform(BaseModel):
    zoom: float = Field(default=1.0, ge=0.5, le=3.0)
    pan_x: float = Field(default=0.0, ge=-50.0, le=50.0)
    pan_y: float = Field(default=0.0, ge=-50.0, le=50.0)


class VideoClipItem(BaseModel):
    id: str
    label: str
    filename: str = ""
    start: float = Field(default=0.0, ge=0.0)
    duration: float = Field(default=5.0, ge=0.2)
    bg_color: str = "#161b26"


class VideoMetadata(BaseModel):
    duration: float = Field(default=0.0, ge=0.0)
    width: int = Field(default=1920, ge=0)
    height: int = Field(default=1080, ge=0)
    fps: float = Field(default=30.0, ge=0.0)
    has_audio: bool = True
    codec: str = "h264"


class Project(BaseModel):
    id: str
    name: str
    created_at: str
    updated_at: str
    source_filename: str
    active_filename: str
    trim_start: float = Field(default=0.0, ge=0.0)
    trim_end: float = Field(default=0.0, ge=0.0)
    normalize_audio: bool = True
    language: Literal["auto", "bn", "en"] = "auto"
    metadata: VideoMetadata = Field(default_factory=VideoMetadata)
    subtitle_style: SubtitleStyle = Field(default_factory=SubtitleStyle)
    transition: TransitionConfig = Field(default_factory=TransitionConfig)
    canvas_transform: CanvasTransform = Field(default_factory=CanvasTransform)
    captions: list[CaptionSegment] = Field(default_factory=list)
    clips: list[VideoClipItem] = Field(default_factory=list)
    voiceovers: list[VoiceoverTrackItem] = Field(default_factory=list)
    music_tracks: list[MusicTrackItem] = Field(default_factory=list)
    elements: list[ShapeElementItem] = Field(default_factory=list)
    overlays: list[OverlayItem] = Field(default_factory=list)
    draw_strokes: list[DrawStrokeItem] = Field(default_factory=list)
    watermark_removals: list[WatermarkRemovalRegion] = Field(default_factory=list)
    brand_watermark: BrandWatermarkConfig = Field(default_factory=BrandWatermarkConfig)
    last_export_filename: Optional[str] = None
    silence_removed: bool = False
    is_demo: bool = False


class ProjectSummary(BaseModel):
    id: str
    name: str
    updated_at: str
    duration: float
    caption_count: int
    silence_removed: bool
    is_demo: bool = False


class ProjectPatch(BaseModel):
    name: Optional[str] = None
    trim_start: Optional[float] = Field(default=None, ge=0.0)
    trim_end: Optional[float] = Field(default=None, ge=0.0)
    normalize_audio: Optional[bool] = None
    language: Optional[Literal["auto", "bn", "en"]] = None
    subtitle_style: Optional[SubtitleStyle] = None
    transition: Optional[TransitionConfig] = None
    canvas_transform: Optional[CanvasTransform] = None
    captions: Optional[list[CaptionSegment]] = None
    clips: Optional[list[VideoClipItem]] = None
    voiceovers: Optional[list[VoiceoverTrackItem]] = None
    music_tracks: Optional[list[MusicTrackItem]] = None
    elements: Optional[list[ShapeElementItem]] = None
    overlays: Optional[list[OverlayItem]] = None
    draw_strokes: Optional[list[DrawStrokeItem]] = None
    watermark_removals: Optional[list[WatermarkRemovalRegion]] = None
    brand_watermark: Optional[BrandWatermarkConfig] = None


class TranscribeRequest(BaseModel):
    language: Literal["auto", "bn", "en"] = "auto"
    model_size: Literal["tiny", "base", "small", "medium"] = "small"


class SilenceRemovalRequest(BaseModel):
    threshold: float = Field(default=0.04, ge=0.005, le=0.5)
    margin_seconds: float = Field(default=0.2, ge=0.0, le=2.0)


class VoiceoverGenerateRequest(BaseModel):
    voice_id: str
    text: str = Field(min_length=1, max_length=2000)
    start: float = Field(default=0.0, ge=0.0)
    speed: float = Field(default=1.0, ge=0.6, le=1.8)
    pitch_st: float = Field(default=0.0, ge=-6.0, le=6.0)
    volume: float = Field(default=1.0, ge=0.1, le=2.0)


class ExportRequest(BaseModel):
    burn_subtitles: bool = True
    normalize_audio: Optional[bool] = None
    include_srt: bool = True


class ImportSrtRequest(BaseModel):
    srt_content: str


class BlankProjectRequest(BaseModel):
    name: str = "Untitled Project"
    width: int = Field(default=1920, ge=320, le=3840)
    height: int = Field(default=1080, ge=320, le=3840)


class CapabilitiesResponse(BaseModel):
    ffmpeg: Optional[str]
    ffprobe: Optional[str]
    auto_editor: Optional[str]
    faster_whisper: bool
    local_tts: str
    bengali_fonts: list[dict[str, str]]
    platform: str
