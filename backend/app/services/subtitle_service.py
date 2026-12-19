"""SRT and ASS subtitle generation/parsing with 29-font weights, Bengali shaping, and 20 ASS animations."""

from __future__ import annotations

import re
from typing import Optional

from app.catalog import CAPTION_ANIMATIONS, FONT_WEIGHT_VARIANTS
from app.models import CaptionSegment, SubtitleStyle

SRT_TIMESTAMP_RE = re.compile(
    r"(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})"
)

VALID_ANIMATION_IDS = {item["id"] for item in CAPTION_ANIMATIONS}
WEIGHT_MAP = {item["id"]: item for item in FONT_WEIGHT_VARIANTS}


def format_srt_time(seconds: float) -> str:
    total_ms = max(0, int(round(seconds * 1000)))
    hours, rem = divmod(total_ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, ms = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def format_ass_time(seconds: float) -> str:
    total_cs = max(0, int(round(seconds * 100)))
    hours, rem = divmod(total_cs, 360_000)
    minutes, rem = divmod(rem, 6_000)
    secs, cs = divmod(rem, 100)
    return f"{hours}:{minutes:02d}:{secs:02d}.{cs:02d}"


def hex_to_ass_color(hex_color: str, opacity: float = 1.0) -> str:
    """Convert #RRGGBB and opacity [0..1] into ASS &HAABBGGRR (00=opaque, FF=transparent)."""
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(ch * 2 for ch in cleaned)
    if len(cleaned) != 6:
        cleaned = "FFFFFF"
    r = cleaned[0:2].upper()
    g = cleaned[2:4].upper()
    b = cleaned[4:6].upper()
    clamped_opacity = max(0.0, min(1.0, opacity))
    alpha_byte = int(round((1.0 - clamped_opacity) * 255))
    return f"&H{alpha_byte:02X}{b}{g}{r}"


def _clip_caption_to_trim(
    cap: CaptionSegment,
    trim_start: float,
    trim_end: Optional[float],
    shift_to_trim: bool,
) -> Optional[tuple[float, float, str]]:
    text = cap.text.strip()
    if not text:
        return None
    end_limit = trim_end if trim_end and trim_end > trim_start else None
    start = max(cap.start, trim_start)
    end = min(cap.end, end_limit) if end_limit is not None else cap.end
    if end <= start + 0.02:
        return None
    if shift_to_trim:
        start -= trim_start
        end -= trim_start
    return start, end, text


def generate_srt(
    captions: list[CaptionSegment],
    trim_start: float = 0.0,
    trim_end: Optional[float] = None,
    shift_to_trim: bool = True,
) -> str:
    """Generate UTF-8 SubRip (.srt) text from captions, optionally clipped to trim range."""
    blocks: list[str] = []
    idx = 1
    for cap in sorted(captions, key=lambda c: c.start):
        clipped = _clip_caption_to_trim(cap, trim_start, trim_end, shift_to_trim)
        if not clipped:
            continue
        start, end, text = clipped
        blocks.append(f"{idx}\n{format_srt_time(start)} --> {format_srt_time(end)}\n{text}")
        idx += 1
    return "\n\n".join(blocks) + ("\n" if blocks else "")


def parse_srt(srt_content: str) -> list[CaptionSegment]:
    """Parse an SRT file string into CaptionSegment objects."""
    normalized = srt_content.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return []

    segments: list[CaptionSegment] = []
    for index, raw_block in enumerate(re.split(r"\n\s*\n", normalized), start=1):
        lines = [line.strip() for line in raw_block.split("\n") if line.strip()]
        if not lines:
            continue
        time_line_idx = 0
        if not SRT_TIMESTAMP_RE.search(lines[0]) and len(lines) > 1:
            time_line_idx = 1
        match = SRT_TIMESTAMP_RE.search(lines[time_line_idx])
        if not match:
            continue
        sh, sm, ss, sms, eh, em, es, ems = (int(g) for g in match.groups())
        start = sh * 3600 + sm * 60 + ss + sms / 1000.0
        end = eh * 3600 + em * 60 + es + ems / 1000.0
        text = "\n".join(lines[time_line_idx + 1 :]).strip()
        if text and end > start:
            segments.append(
                CaptionSegment(
                    id=f"srt-{index}",
                    start=round(start, 3),
                    end=round(end, 3),
                    text=text,
                )
            )
    return segments


def _ass_escape_text(text: str) -> str:
    return text.replace("\\", r"\\").replace("{", r"\{").replace("}", r"\}").replace("\n", r"\N")


def _anchor_xy(
    style: SubtitleStyle,
    width: int,
    height: int,
    cap: Optional[CaptionSegment] = None,
) -> tuple[int, int, str]:
    has_per_cap = cap is not None and cap.pos_x is not None and cap.pos_y is not None and (cap.position or "custom") == "custom"
    eff_pos = "custom" if has_per_cap else ((cap.position if cap and cap.position else None) or style.position)
    if eff_pos == "custom":
        px = cap.pos_x if (cap is not None and cap.pos_x is not None) else style.pos_x
        py = cap.pos_y if (cap is not None and cap.pos_y is not None) else style.pos_y
        cx = int(round((px / 100.0) * width))
        cy = int(round((py / 100.0) * height))
        return max(20, min(width - 20, cx)), max(20, min(height - 20, cy)), eff_pos
    cx = width // 2
    if eff_pos == "top":
        cy = max(24, style.margin_v + style.font_size // 2)
    elif eff_pos == "center":
        cy = height // 2
    else:
        cy = max(24, height - style.margin_v - style.font_size // 2)
    return cx, cy, eff_pos


def build_ass_animation_tags(
    animation_id: str,
    style: SubtitleStyle,
    video_width: int,
    video_height: int,
    cap: Optional[CaptionSegment] = None,
) -> str:
    """Return ASS override tags (\\t, \\move, \\fad, \\pos) scaled to animation_duration."""
    anim = animation_id if animation_id in VALID_ANIMATION_IDS else "none"
    cx, cy, eff_pos = _anchor_xy(style, video_width, video_height, cap=cap)
    primary_ass = hex_to_ass_color(style.text_color, 1.0)
    weight_info = WEIGHT_MAP.get(style.font_weight, WEIGHT_MAP["medium"])
    css_weight = 700 if style.bold else weight_info["css_weight"]
    weight_tag = f"\\b{css_weight}" if css_weight not in (400, 700) else ""
    italic_tag = "\\i1" if (style.italic or style.font_weight == "italic") else ""

    dur_ms = max(120, min(2500, int(round((style.animation_duration or 0.35) * 1000))))
    half_ms = max(60, dur_ms // 2)
    fade_out_ms = max(80, int(round(dur_ms * 0.55)))
    cap_rot = cap.rotation if (cap is not None and cap.rotation is not None) else style.rotation
    rot_tag = rf"\frz{-cap_rot:.1f}" if abs(cap_rot or 0.0) > 0.1 else ""
    align_tag = ""
    pos_tag = ""
    if eff_pos == "custom":
        px = cap.pos_x if (cap is not None and cap.pos_x is not None) else style.pos_x
        if px >= 66:
            align_tag = r"\an6"
        elif px <= 34:
            align_tag = r"\an4"
        else:
            align_tag = r"\an5"
        pos_tag = rf"{align_tag}\pos({cx},{cy})"

    anim_map = {
        "none": pos_tag,
        "fade_in_out": rf"{pos_tag}\fad({dur_ms},{fade_out_ms})",
        "pop_scale": rf"{pos_tag}\fscx85\fscy85\t(0,{half_ms},\fscx114\fscy114)\t({half_ms},{dur_ms},\fscx100\fscy100)",
        "bounce_in": rf"{pos_tag}\fscx65\fscy65\t(0,{half_ms},\fscx116\fscy116)\t({half_ms},{dur_ms},\fscx100\fscy100)",
        "slide_up": rf"\move({cx},{cy + 40},{cx},{cy},0,{dur_ms})\fad({half_ms},{fade_out_ms})",
        "slide_down": rf"\move({cx},{cy - 40},{cx},{cy},0,{dur_ms})\fad({half_ms},{fade_out_ms})",
        "slide_left": rf"\move({cx + 70},{cy},{cx},{cy},0,{dur_ms})\fad({half_ms},{fade_out_ms})",
        "slide_right": rf"\move({cx - 70},{cy},{cx},{cy},0,{dur_ms})\fad({half_ms},{fade_out_ms})",
        "zoom_in": rf"{pos_tag}\fscx75\fscy75\t(0,{dur_ms},\fscx100\fscy100)\fad({half_ms},{fade_out_ms})",
        "zoom_out": rf"{pos_tag}\fscx130\fscy130\t(0,{dur_ms},\fscx100\fscy100)\fad({half_ms},{fade_out_ms})",
        "blur_reveal": rf"{pos_tag}\blur8\t(0,{dur_ms},\blur0)\fad({half_ms},{fade_out_ms})",
        "glow_pulse": rf"{pos_tag}\t(0,{half_ms},\bord4)\t({half_ms},{dur_ms},\bord2)",
        "stretch_x": rf"{pos_tag}\fscx135\fscy85\t(0,{dur_ms},\fscx100\fscy100)",
        "squash_y": rf"{pos_tag}\fscx85\fscy130\t(0,{dur_ms},\fscx100\fscy100)",
        "tilt_in": rf"{pos_tag}\frz-6\t(0,{dur_ms},\frz0)\fad({half_ms},{fade_out_ms})",
        "flip_up": rf"{pos_tag}\frx75\t(0,{dur_ms},\frx0)\fad({half_ms},{fade_out_ms})",
        "typewriter_fade": rf"{pos_tag}\fad({dur_ms},{fade_out_ms})\fscx96\t(0,{dur_ms},\fscx100)",
        "letter_expand": rf"{pos_tag}\fsp8\t(0,{dur_ms},\fsp0)\fad({half_ms},{fade_out_ms})",
        "flash_highlight": rf"{pos_tag}\t(0,{half_ms},\1c&H00FFFF&)\t({half_ms},{dur_ms},\1c{primary_ass})",
        "drop_bounce": rf"\move({cx},{cy - 50},{cx},{cy},0,{half_ms})\t({half_ms},{dur_ms},\fscy92)\t({dur_ms},{dur_ms + 110},\fscy100)",
    }
    combined = f"{weight_tag}{italic_tag}{rot_tag}{anim_map.get(anim, pos_tag)}"
    return f"{{{combined}}}" if combined else ""


def generate_ass(
    captions: list[CaptionSegment],
    style: SubtitleStyle,
    video_width: int = 1920,
    video_height: int = 1080,
    trim_start: float = 0.0,
    trim_end: Optional[float] = None,
    shift_to_trim: bool = True,
) -> str:
    """Generate ASS subtitle script with 29-font weight variants, Bengali shaping, and 20 animations."""
    play_res_x = max(320, video_width or 1920)
    play_res_y = max(240, video_height or 1080)

    alignment_map = {"bottom": 2, "center": 5, "top": 8, "custom": 5}
    alignment = alignment_map.get(style.position, 2)

    primary_color = hex_to_ass_color(style.text_color, 1.0)
    use_box = style.bg_opacity > 0.02
    if use_box:
        border_style = 3
        outline_color = hex_to_ass_color(style.bg_color, style.bg_opacity)
        back_color = hex_to_ass_color(style.bg_color, style.bg_opacity)
        outline_size = max(6.0, style.outline_width * 3.0)
        shadow_size = 0
    else:
        border_style = 1
        outline_color = hex_to_ass_color(style.outline_color, 1.0)
        back_color = hex_to_ass_color(style.outline_color, 0.5)
        outline_size = style.outline_width
        shadow_size = 1

    weight_info = WEIGHT_MAP.get(style.font_weight, WEIGHT_MAP["medium"])
    is_bold = style.bold or weight_info["css_weight"] >= 700
    is_italic = style.italic or style.font_weight == "italic"
    bold_flag = -1 if is_bold else 0
    italic_flag = -1 if is_italic else 0
    margin_v = 0 if style.position == "center" else style.margin_v

    header = "\n".join(
        [
            "[Script Info]",
            "ScriptType: v4.00+",
            f"PlayResX: {play_res_x}",
            f"PlayResY: {play_res_y}",
            "ScaledBorderAndShadow: yes",
            "WrapStyle: 0",
            "",
            "[V4+ Styles]",
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
            "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
            "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
            f"Style: Default,{style.font_family},{style.font_size},{primary_color},{primary_color},"
            f"{outline_color},{back_color},{bold_flag},{italic_flag},0,0,100,100,0,0,{border_style},"
            f"{outline_size:.1f},{shadow_size},{alignment},32,32,{margin_v},1",
            "",
            "[Events]",
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        ]
    )

    events: list[str] = []
    for cap in sorted(captions, key=lambda c: c.start):
        clipped = _clip_caption_to_trim(cap, trim_start, trim_end, shift_to_trim)
        if not clipped:
            continue
        start, end, text = clipped
        override_prefix = build_ass_animation_tags(
            style.animation, style, play_res_x, play_res_y, cap=cap
        )
        events.append(
            f"Dialogue: 0,{format_ass_time(start)},{format_ass_time(end)},Default,,0,0,0,,{override_prefix}{_ass_escape_text(text)}"
        )

    return header + "\n" + "\n".join(events) + "\n"
