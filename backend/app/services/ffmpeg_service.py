"""FFmpeg / ffprobe media probing, xfade transitions, delogo watermark removal, zoom/pan, voiceover/music mixing, and burn-in export."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Optional

from app.catalog import VIDEO_TRANSITIONS
from app.config import (
    UPLOADS_DIR,
    find_ffmpeg,
    find_ffprobe,
    get_fonts_dir,
    subprocess_kwargs,
)
from app.models import (
    BrandWatermarkConfig,
    CanvasTransform,
    MusicTrackItem,
    OverlayItem,
    TransitionConfig,
    VideoClipItem,
    VideoMetadata,
    VoiceoverTrackItem,
    WatermarkRemovalRegion,
)

VALID_XFADE_NAMES = {t["xfade"] for t in VIDEO_TRANSITIONS}


def escape_ffmpeg_filter_path(path: Path) -> str:
    """Escape a filesystem path for FFmpeg libavfilter options on Windows and POSIX."""
    posix = path.resolve().as_posix()
    posix = posix.replace("\\", "/")
    posix = posix.replace(":", r"\:")
    posix = posix.replace("'", r"\'")
    return posix


def _parse_fps(rate_str: str) -> float:
    if not rate_str or rate_str == "0/0":
        return 30.0
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        try:
            den_val = float(den)
            return round(float(num) / den_val, 3) if den_val else 30.0
        except ValueError:
            return 30.0
    try:
        return round(float(rate_str), 3)
    except ValueError:
        return 30.0


def probe_video(video_path: Path) -> VideoMetadata:
    """Extract duration, resolution, fps, codec, and audio presence using ffprobe."""
    ffprobe = find_ffprobe()
    if not ffprobe:
        raise RuntimeError(
            "ffprobe executable was not found. Install FFmpeg or set FFPROBE_PATH."
        )

    cmd = [
        ffprobe,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        **subprocess_kwargs(),
    )
    if result.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {result.stderr.strip() or 'unknown error'}")

    payload = json.loads(result.stdout or "{}")
    streams = payload.get("streams", [])
    fmt = payload.get("format", {})

    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    duration = float(fmt.get("duration") or (video_stream or {}).get("duration") or 0.0)
    width = int((video_stream or {}).get("width") or 1920)
    height = int((video_stream or {}).get("height") or 1080)
    fps = _parse_fps((video_stream or {}).get("r_frame_rate") or "30/1")
    codec = str((video_stream or {}).get("codec_name") or "h264")

    return VideoMetadata(
        duration=round(duration, 3),
        width=width,
        height=height,
        fps=fps,
        has_audio=audio_stream is not None,
        codec=codec,
    )


def extract_audio_wav(video_path: Path, output_wav: Path) -> Path:
    """Extract 16kHz mono PCM WAV audio for faster-whisper transcription."""
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError(
            "ffmpeg executable was not found. Install FFmpeg or set FFMPEG_PATH."
        )

    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(output_wav),
    ]
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        **subprocess_kwargs(),
    )
    if result.returncode != 0:
        raise RuntimeError(f"Audio extraction failed: {result.stderr.strip()}")
    return output_wav


def export_video(
    input_video: Path,
    output_video: Path,
    trim_start: float,
    trim_end: float,
    metadata: VideoMetadata,
    normalize_audio: bool,
    ass_subtitle_path: Optional[Path] = None,
    transition: Optional[TransitionConfig] = None,
    canvas_transform: Optional[CanvasTransform] = None,
    clips: Optional[list[VideoClipItem]] = None,
    voiceovers: Optional[list[VoiceoverTrackItem]] = None,
    music_tracks: Optional[list[MusicTrackItem]] = None,
    overlays: Optional[list[OverlayItem]] = None,
    watermark_removals: Optional[list[WatermarkRemovalRegion]] = None,
    brand_watermark: Optional[BrandWatermarkConfig] = None,
) -> Path:
    """Trim, stitch multi-clips/slides, crop/zoom, remove watermarks (delogo), apply xfade transitions, composite overlays, mix audio, and burn ASS subtitles."""
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError(
            "ffmpeg executable was not found. Install FFmpeg or set FFMPEG_PATH."
        )

    duration = max(0.2, trim_end - trim_start)
    w = max(320, metadata.width or 1280)
    h = max(240, metadata.height or 720)
    fps = max(15.0, min(60.0, metadata.fps or 30.0))

    # If project has multiple clips/slides, stitch them sequentially via FFmpeg concat first
    import tempfile

    stitched_tmp_dir: Optional[tempfile.TemporaryDirectory] = None
    effective_input = input_video
    if clips and len(clips) > 1:
        stitched_tmp_dir = tempfile.TemporaryDirectory(prefix="dv_concat_")
        concat_inputs: list[str] = []
        concat_filters: list[str] = []
        seg_idx = 0
        for cl in clips:
            cl_path = UPLOADS_DIR / Path(cl.filename).name if cl.filename else None
            if cl_path and cl_path.is_file():
                concat_inputs.extend(["-i", str(cl_path)])
                concat_filters.append(
                    f"[{seg_idx}:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
                    f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps:.2f}[cv{seg_idx}]"
                )
            else:
                bg_hex = (cl.bg_color or "#161d2b").lstrip("#")
                concat_inputs.extend(
                    ["-f", "lavfi", "-i", f"color=c=0x{bg_hex}:s={w}x{h}:d={cl.duration:.2f}:r={fps:.2f}"]
                )
                concat_filters.append(f"[{seg_idx}:v]setsar=1[cv{seg_idx}]")
            seg_idx += 1

        if seg_idx > 1:
            v_concat = "".join(f"[cv{i}]" for i in range(seg_idx))
            concat_filters.append(f"{v_concat}concat=n={seg_idx}:v=1:a=0[v_stitched]")
            stitched_path = Path(stitched_tmp_dir.name) / "stitched.mp4"
            stitch_cmd = [
                ffmpeg,
                "-y",
                *concat_inputs,
                "-filter_complex",
                ";".join(concat_filters),
                "-map",
                "[v_stitched]",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                str(stitched_path),
            ]
            stitch_res = subprocess.run(
                stitch_cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                **subprocess_kwargs(),
            )
            if stitch_res.returncode == 0 and stitched_path.is_file():
                effective_input = stitched_path

    cmd: list[str] = [ffmpeg, "-y"]
    if trim_start > 0.0:
        cmd.extend(["-ss", f"{trim_start:.3f}"])
    cmd.extend(["-i", str(effective_input)])
    if trim_end > trim_start:
        cmd.extend(["-t", f"{duration:.3f}"])

    next_input_idx = 1

    # Audio inputs: voiceovers + local music files
    audio_inputs: list[tuple[int, float, float, float]] = []
    for vo in voiceovers or []:
        vo_path = UPLOADS_DIR / Path(vo.filename).name
        if vo.filename and vo_path.is_file():
            cmd.extend(["-i", str(vo_path)])
            audio_inputs.append((next_input_idx, vo.start - trim_start, vo.volume, 0.0))
            next_input_idx += 1

    for mus in music_tracks or []:
        mus_path = UPLOADS_DIR / Path(mus.filename).name
        if mus.filename and mus_path.is_file():
            cmd.extend(["-i", str(mus_path)])
            audio_inputs.append((next_input_idx, mus.start - trim_start, mus.volume, mus.duration))
            next_input_idx += 1

    # Image and video canvas overlays
    media_overlays: list[tuple[int, OverlayItem, bool]] = []
    for ov in overlays or []:
        if ov.kind in ("image", "video") and ov.filename:
            ov_path = UPLOADS_DIR / Path(ov.filename).name
            if ov_path.is_file():
                if ov.kind == "video":
                    cmd.extend(["-stream_loop", "-1"])
                cmd.extend(["-i", str(ov_path)])
                media_overlays.append((next_input_idx, ov, ov.kind == "video"))
                next_input_idx += 1

    filter_parts: list[str] = []
    v_label = "0:v"

    # 1. Video zoom & pan crop/scale
    if canvas_transform and canvas_transform.zoom > 1.02:
        z = min(3.0, max(1.0, canvas_transform.zoom))
        cw = max(64, int(round(w / z)))
        ch = max(64, int(round(h / z)))
        max_ox = max(0, w - cw)
        max_oy = max(0, h - ch)
        ox = int(round(max_ox * (0.5 - canvas_transform.pan_x / 100.0)))
        oy = int(round(max_oy * (0.5 - canvas_transform.pan_y / 100.0)))
        ox = max(0, min(max_ox, ox))
        oy = max(0, min(max_oy, oy))
        filter_parts.append(f"[{v_label}]crop={cw}:{ch}:{ox}:{oy},scale={w}:{h}[v_zoom]")
        v_label = "v_zoom"

    # 2. Watermark Removal (delogo / fill box)
    for idx, wm in enumerate(watermark_removals or []):
        if not wm.enabled:
            continue
        wx = max(1, min(w - 4, int(round((wm.x / 100.0) * w))))
        wy = max(1, min(h - 4, int(round((wm.y / 100.0) * h))))
        ww = max(4, min(w - wx - 1, int(round((wm.width / 100.0) * w))))
        wh = max(4, min(h - wy - 1, int(round((wm.height / 100.0) * h))))
        out_tag = f"v_wm_{idx}"
        if wm.mode == "fill":
            filter_parts.append(f"[{v_label}]drawbox=x={wx}:y={wy}:w={ww}:h={wh}:color=black@0.92:t=fill[{out_tag}]")
        else:
            filter_parts.append(f"[{v_label}]delogo=x={wx}:y={wy}:w={ww}:h={wh}[{out_tag}]")
        v_label = out_tag

    # 3. Intro / Outro xfade Transitions
    intro_tx = (
        transition.intro_transition
        if transition and transition.intro_transition in VALID_XFADE_NAMES
        else "none"
    )
    outro_tx = (
        transition.outro_transition
        if transition and transition.outro_transition in VALID_XFADE_NAMES
        else "none"
    )
    tx_dur = min(duration * 0.4, transition.duration if transition else 0.6)
    if (intro_tx != "none" or outro_tx != "none") and duration > 0.8:
        if intro_tx != "none":
            filter_parts.append(f"color=c=black:s={w}x{h}:d={tx_dur:.2f}:r={fps:.2f}[black_in]")
            filter_parts.append(
                f"[black_in][{v_label}]xfade=transition={intro_tx}:duration={tx_dur:.2f}:offset=0[v_in]"
            )
            v_label = "v_in"
        if outro_tx != "none":
            out_offset = max(0.1, duration - tx_dur)
            filter_parts.append(f"color=c=black:s={w}x{h}:d={tx_dur:.2f}:r={fps:.2f}[black_out]")
            filter_parts.append(
                f"[{v_label}][black_out]xfade=transition={outro_tx}:duration={tx_dur:.2f}:offset={out_offset:.2f}[v_out]"
            )
            v_label = "v_out"

    # 4. Image and video overlays
    for idx, (inp_idx, ov, is_video) in enumerate(media_overlays):
        ow = max(16, int(round((ov.width / 100.0) * w)))
        ox = max(0, int(round((ov.x / 100.0) * w - ow / 2)))
        oy = f"(H*{ov.y / 100.0:.4f}-h/2)"
        s_t = max(0.0, ov.start - trim_start)
        e_t = max(s_t + 0.1, ov.end - trim_start)
        scaled_tag = f"ov_s_{idx}"
        out_tag = f"v_ov_{idx}"
        input_filter = (
            f"[{inp_idx}:v]setpts=PTS-STARTPTS+{s_t:.3f}/TB,scale={ow}:-2,format=rgba,"
            f"colorchannelmixer=aa={ov.opacity:.3f}[{scaled_tag}]"
            if is_video
            else f"[{inp_idx}:v]scale={ow}:-1,format=rgba,"
            f"colorchannelmixer=aa={ov.opacity:.3f}[{scaled_tag}]"
        )
        filter_parts.append(input_filter)
        filter_parts.append(
            f"[{v_label}][{scaled_tag}]overlay=x={ox}:y={oy}:enable='between(t,{s_t:.2f},{e_t:.2f})'[{out_tag}]"
        )
        v_label = out_tag

    # 5. Optional Brand Watermark text
    if brand_watermark and brand_watermark.enabled and brand_watermark.text.strip():
        safe_txt = brand_watermark.text.strip().replace("'", r"\'").replace(":", r"\:")
        bx = f"(w*{brand_watermark.x / 100.0:.2f}-tw/2)"
        by = f"(h*{brand_watermark.y / 100.0:.2f}-th/2)"
        filter_parts.append(
            f"[{v_label}]drawtext=text='{safe_txt}':fontsize=24:fontcolor=white@{brand_watermark.opacity:.2f}:x={bx}:y={by}[v_brand]"
        )
        v_label = "v_brand"

    # 6. Subtitles (.ass) burn-in
    if ass_subtitle_path is not None:
        escaped_ass = escape_ffmpeg_filter_path(ass_subtitle_path)
        fonts_dir = get_fonts_dir()
        ass_filter = (
            f"ass='{escaped_ass}':fontsdir='{escape_ffmpeg_filter_path(fonts_dir)}'"
            if fonts_dir is not None
            else f"ass='{escaped_ass}'"
        )
        filter_parts.append(f"[{v_label}]{ass_filter}[v_sub]")
        v_label = "v_sub"

    # 7. Audio mix (base + voiceovers + music + loudnorm)
    a_label: Optional[str] = "0:a" if metadata.has_audio else None
    if audio_inputs:
        mix_inputs: list[str] = []
        if a_label:
            base_tag = "a_base"
            if normalize_audio:
                filter_parts.append(f"[{a_label}]loudnorm=I=-16:TP=-1.5:LRA=11[{base_tag}]")
            else:
                filter_parts.append(f"[{a_label}]anull[{base_tag}]")
            mix_inputs.append(f"[{base_tag}]")

        for idx, (inp_idx, rel_start, vol, max_dur) in enumerate(audio_inputs, start=1):
            delay_ms = max(0, int(round(rel_start * 1000)))
            a_tag = f"amix_in_{idx}"
            trim_expr = f"atrim=duration={max_dur:.2f}," if max_dur > 0 else ""
            filter_parts.append(
                f"[{inp_idx}:a]{trim_expr}adelay={delay_ms}|{delay_ms},volume={vol:.2f}[{a_tag}]"
            )
            mix_inputs.append(f"[{a_tag}]")

        filter_parts.append(
            f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=longest:dropout_transition=2[a_mix]"
        )
        a_label = "a_mix"
    elif a_label and normalize_audio:
        filter_parts.append(f"[{a_label}]loudnorm=I=-16:TP=-1.5:LRA=11[a_norm]")
        a_label = "a_norm"

    if filter_parts:
        cmd.extend(["-filter_complex", ";".join(filter_parts)])
        cmd.extend(["-map", f"[{v_label}]" if v_label != "0:v" else "0:v"])
        if a_label:
            cmd.extend(["-map", f"[{a_label}]" if a_label != "0:a" else "0:a"])

    cmd.extend(
        [
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
        ]
    )
    if a_label:
        cmd.extend(["-c:a", "aac", "-b:a", "192k"])
    else:
        cmd.append("-an")

    cmd.extend(["-movflags", "+faststart", str(output_video)])

    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        **subprocess_kwargs(),
    )
    if stitched_tmp_dir is not None:
        stitched_tmp_dir.cleanup()
    if result.returncode != 0:
        raise RuntimeError(f"FFmpeg export failed: {result.stderr.strip()}")
    return output_video


def generate_sample_clip(output_video: Path, duration: float = 8.0) -> bool:
    """If FFmpeg is available, generate a small synthetic MP4 sample clip for instant local testing."""
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        return False

    cmd = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"testsrc2=size=1280x720:rate=30:duration={duration}",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:sample_rate=44100:duration={duration}",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        str(output_video),
    ]
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        **subprocess_kwargs(),
    )
    return result.returncode == 0 and output_video.is_file()
