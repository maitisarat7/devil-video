"""Local AI speech-to-text transcription using faster-whisper (Bengali & English)."""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any, Literal

from app.config import has_faster_whisper
from app.models import CaptionSegment
from app.services.ffmpeg_service import extract_audio_wav

_MODEL_CACHE: dict[str, Any] = {}


def _get_whisper_model(model_size: str):
    if not has_faster_whisper():
        raise RuntimeError(
            "faster-whisper is not installed in the Python environment. "
            "Run `pip install faster-whisper` to enable local AI captions."
        )
    if model_size not in _MODEL_CACHE:
        from faster_whisper import WhisperModel

        _MODEL_CACHE[model_size] = WhisperModel(
            model_size,
            device="cpu",
            compute_type="int8",
        )
    return _MODEL_CACHE[model_size]


def transcribe_video(
    video_path: Path,
    language: Literal["auto", "bn", "en"] = "auto",
    model_size: Literal["tiny", "base", "small", "medium"] = "small",
) -> tuple[list[CaptionSegment], str]:
    """Extract audio and transcribe locally with faster-whisper."""
    model = _get_whisper_model(model_size)

    with tempfile.TemporaryDirectory(prefix="dv_whisper_") as tmp_dir:
        wav_path = Path(tmp_dir) / "audio.wav"
        extract_audio_wav(video_path, wav_path)

        whisper_lang = None if language == "auto" else language
        segments_iter, info = model.transcribe(
            str(wav_path),
            language=whisper_lang,
            vad_filter=True,
            beam_size=5,
        )
        detected_lang = getattr(info, "language", None) or (
            language if language != "auto" else "en"
        )
        captions: list[CaptionSegment] = []
        for idx, seg in enumerate(segments_iter, start=1):
            text = (seg.text or "").strip()
            if not text:
                continue
            captions.append(
                CaptionSegment(
                    id=f"cap-{idx}",
                    start=round(float(seg.start), 3),
                    end=round(float(seg.end), 3),
                    text=text,
                    language=detected_lang,
                )
            )
    return captions, detected_lang
