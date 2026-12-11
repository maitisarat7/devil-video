"""Automatic silence removal powered by auto-editor."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from app.config import find_auto_editor, find_ffmpeg, subprocess_kwargs


def remove_silence(
    input_video: Path,
    output_video: Path,
    threshold: float = 0.04,
    margin_seconds: float = 0.2,
) -> Path:
    """Run local auto-editor CLI to strip silent segments from a video."""
    auto_editor_bin = find_auto_editor()
    ffmpeg_bin = find_ffmpeg()

    if not auto_editor_bin:
        # Fallback check: python -m auto_editor
        cmd_prefix = [sys.executable, "-m", "auto_editor"]
    else:
        cmd_prefix = [auto_editor_bin]

    cmd = [
        *cmd_prefix,
        str(input_video),
        "-o",
        str(output_video),
        "--margin",
        f"{margin_seconds:.2f}sec",
        "--edit",
        f"audio:threshold={threshold:.3f}",
        "--no-open",
    ]
    if ffmpeg_bin:
        cmd.extend(["--ffmpeg-location", ffmpeg_bin])

    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        **subprocess_kwargs(),
    )
    if result.returncode != 0 or not output_video.is_file():
        stderr = result.stderr.strip() or result.stdout.strip()
        if "No module named auto_editor" in stderr:
            raise RuntimeError(
                "auto-editor is not installed. Run `pip install auto-editor` to enable silence removal."
            )
        raise RuntimeError(f"auto-editor failed: {stderr or 'unknown error'}")
    return output_video
