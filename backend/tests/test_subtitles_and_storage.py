"""Unit and API tests for Devil Video subtitle formatting, FFmpeg path escaping, and storage."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

# Ensure backend/ is importable
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.catalog import (  # noqa: E402
    CAPTION_ANIMATIONS,
    FONT_CATALOG,
    FONT_WEIGHT_VARIANTS,
    VIDEO_TRANSITIONS,
    VOICE_CATALOG,
)
from app.main import app  # noqa: E402
from app.models import CaptionSegment, SubtitleStyle  # noqa: E402
from app.services.ffmpeg_service import escape_ffmpeg_filter_path  # noqa: E402
from app.services.subtitle_service import (  # noqa: E402
    build_ass_animation_tags,
    generate_ass,
    generate_srt,
    hex_to_ass_color,
    parse_srt,
)


def test_catalog_counts():
    assert len(VOICE_CATALOG) == 30
    assert len(FONT_CATALOG) == 29
    assert len(FONT_WEIGHT_VARIANTS) == 7
    assert len(VIDEO_TRANSITIONS) == 18
    assert len(CAPTION_ANIMATIONS) == 20


def test_hex_to_ass_color():
    assert hex_to_ass_color("#FFFFFF", 1.0) == "&H00FFFFFF"
    assert hex_to_ass_color("#FF0000", 1.0) == "&H000000FF"
    assert hex_to_ass_color("#000000", 0.0) == "&HFF000000"


def test_generate_and_parse_srt_with_bengali_and_trim():
    captions = [
        CaptionSegment(id="1", start=1.0, end=3.5, text="স্বাগতম Devil Video!"),
        CaptionSegment(id="2", start=4.0, end=8.0, text="Second English line"),
    ]
    srt = generate_srt(captions, trim_start=2.0, trim_end=6.0, shift_to_trim=True)
    parsed = parse_srt(srt)
    assert len(parsed) == 2
    assert parsed[0].start == 0.0
    assert parsed[0].end == 1.5
    assert parsed[0].text == "স্বাগতম Devil Video!"
    assert parsed[1].start == 2.0
    assert parsed[1].end == 4.0


def test_generate_ass_bengali_font_and_position():
    captions = [CaptionSegment(id="1", start=0.5, end=2.5, text="বাংলা সাবটাইটেল")]
    style = SubtitleStyle(
        font_family="Nirmala UI",
        font_weight="extrabold",
        font_size=32,
        position="top",
        animation="pop_scale",
    )
    ass = generate_ass(captions, style, video_width=1280, video_height=720)
    assert "Nirmala UI,32" in ass
    assert ",8,32,32," in ass  # Alignment=8 (top-center)
    assert r"\b800" in ass
    assert r"\t(" in ass
    assert "বাংলা সাবটাইটেল" in ass


def test_all_20_ass_animations_render_tags():
    style = SubtitleStyle(position="custom", pos_x=30.0, pos_y=40.0, animation_duration=0.8)
    for anim in CAPTION_ANIMATIONS:
        tags = build_ass_animation_tags(anim["id"], style, 1280, 720)
        if anim["id"] != "none":
            assert tags.startswith("{") and tags.endswith("}")
            if not anim["id"].startswith("slide_") and anim["id"] != "drop_bounce":
                assert r"\pos(" in tags


def test_escape_ffmpeg_filter_path():
    escaped = escape_ffmpeg_filter_path(Path("subtitles.ass"))
    assert "\\" not in escaped.replace(r"\:", "")


def test_api_health_capabilities_and_demo_crud(tmp_path, monkeypatch):
    import app.config as cfg
    import app.services.storage as st

    monkeypatch.setattr(cfg, "PROJECTS_DIR", tmp_path / "projects")
    monkeypatch.setattr(st, "PROJECTS_DIR", tmp_path / "projects")
    monkeypatch.setattr(cfg, "UPLOADS_DIR", tmp_path / "uploads")
    monkeypatch.setattr(cfg, "OUTPUTS_DIR", tmp_path / "outputs")
    cfg.ensure_directories()

    client = TestClient(app)
    res_health = client.get("/api/health")
    assert res_health.status_code == 200
    assert res_health.json()["app"] == "devil-video"

    res_caps = client.get("/api/capabilities")
    assert res_caps.status_code == 200
    assert "bengali_fonts" in res_caps.json()

    res_demo = client.post("/api/projects/demo")
    assert res_demo.status_code == 200
    proj = res_demo.json()
    assert len(proj["captions"]) >= 2
    assert len(proj["clips"]) == 1

    res_patch = client.patch(
        f"/api/projects/{proj['id']}",
        json={"name": "Updated DV Clip", "trim_start": 0.5, "trim_end": 10.0},
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["name"] == "Updated DV Clip"

    res_srt = client.get(f"/api/projects/{proj['id']}/subtitles.srt")
    assert res_srt.status_code == 200
    assert "Devil Video" in res_srt.text
