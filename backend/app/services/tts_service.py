"""Local offline voiceover synthesis using Windows SAPI / espeak + FFmpeg formant/EQ/pitch DSP."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

from app.catalog import VOICE_CATALOG
from app.config import IS_WINDOWS, find_ffmpeg, subprocess_kwargs


def find_voice_preset(voice_id: str) -> dict:
    for voice in VOICE_CATALOG:
        if voice["id"] == voice_id:
            return voice
    return VOICE_CATALOG[0]


def detect_local_tts_engine() -> str:
    if shutil.which("piper"):
        return "piper"
    if IS_WINDOWS:
        return "windows-sapi"
    if shutil.which("espeak-ng") or shutil.which("espeak"):
        return "espeak"
    return "unavailable"


def _read_wav_duration(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate() or 44100
        return round(frames / float(rate), 3)


def _synthesize_raw_wav(text: str, gender: str, rate: float, out_wav: Path) -> None:
    if IS_WINDOWS:
        sapi_rate = max(-10, min(10, int(round((rate - 1.0) * 8))))
        voice_hint = "Female" if gender == "Female" else "Male"
        ps_script = (
            "Add-Type -AssemblyName System.Speech; "
            "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"$synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::{voice_hint}); "
            f"$synth.Rate = {sapi_rate}; "
            f"$synth.SetOutputToWaveFile('{str(out_wav).replace(chr(39), chr(39)*2)}'); "
            "$text = [Console]::In.ReadToEnd(); "
            "$synth.Speak($text); "
            "$synth.Dispose();"
        )
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            input=text,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            **subprocess_kwargs(),
        )
        if res.returncode == 0 and out_wav.is_file() and out_wav.stat().st_size > 44:
            return
        raise RuntimeError(f"Windows SAPI TTS failed: {res.stderr.strip()}")

    espeak = shutil.which("espeak-ng") or shutil.which("espeak")
    if espeak:
        res = subprocess.run(
            [espeak, "-w", str(out_wav), text],
            capture_output=True,
            text=True,
            **subprocess_kwargs(),
        )
        if res.returncode == 0 and out_wav.is_file():
            return
    raise RuntimeError("No local TTS synthesizer available (Windows SAPI or espeak-ng).")


def _voice_character_eq(preset: dict) -> list[str]:
    """Return distinct FFmpeg EQ/echo/filter chains for audible voice variety."""
    style = preset.get("style", "")
    vid = preset.get("id", "")
    filters: list[str] = []
    if "Bass" in style or "Documentary" in style or vid == "fx_atlas":
        filters.append("equalizer=f=140:width_type=o:width=1.5:g=5")
        filters.append("equalizer=f=3200:width_type=o:width=1.2:g=2")
    elif "Radio" in style or "News" in style:
        filters.append("highpass=f=220,lowpass=f=4800")
        filters.append("equalizer=f=2400:width_type=o:width=1.5:g=4")
    elif "Whisper" in style or "Storytelling" in style:
        filters.append("lowpass=f=5200,equalizer=f=240:width_type=o:width=1.5:g=3")
    elif vid == "fx_echo_synth":
        filters.append("aecho=0.8:0.75:35:0.35")
        filters.append("flanger=delay=4:depth=3")
    elif "Promo" in style or "Viral" in style:
        filters.append("equalizer=f=4200:width_type=o:width=1.5:g=4")
    return filters


def generate_voiceover_wav(
    voice_id: str,
    text: str,
    output_wav: Path,
    speed: float = 1.0,
    pitch_st: float = 0.0,
) -> tuple[dict, float]:
    """Synthesize a local voiceover WAV shaped with preset pitch/rate + character EQ DSP."""
    preset = find_voice_preset(voice_id)
    effective_rate = max(0.6, min(1.8, preset["rate"] * speed))
    effective_pitch_st = max(-8.0, min(8.0, preset["pitch_st"] + pitch_st))

    with tempfile.TemporaryDirectory(prefix="dv_tts_") as tmp_dir:
        raw_wav = Path(tmp_dir) / "raw.wav"
        _synthesize_raw_wav(text, preset["gender"], effective_rate, raw_wav)

        ffmpeg = find_ffmpeg()
        if ffmpeg:
            af_chain: list[str] = []
            if abs(effective_pitch_st) > 0.05:
                pitch_factor = 2 ** (effective_pitch_st / 12.0)
                tempo_comp = max(0.5, min(2.0, 1.0 / pitch_factor))
                af_chain.append(
                    f"asetrate=44100*{pitch_factor:.5f},aresample=44100,atempo={tempo_comp:.5f}"
                )
            af_chain.extend(_voice_character_eq(preset))
            if af_chain:
                res = subprocess.run(
                    [
                        ffmpeg,
                        "-y",
                        "-i",
                        str(raw_wav),
                        "-af",
                        ",".join(af_chain),
                        "-ar",
                        "44100",
                        "-ac",
                        "2",
                        str(output_wav),
                    ],
                    capture_output=True,
                    text=True,
                    **subprocess_kwargs(),
                )
                if res.returncode == 0 and output_wav.is_file():
                    return preset, _read_wav_duration(output_wav)

        shutil.copy2(raw_wav, output_wav)
        return preset, _read_wav_duration(output_wav)
