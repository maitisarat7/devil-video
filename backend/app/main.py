"""FastAPI application entrypoint for Devil Video (DV)."""

from __future__ import annotations

import platform
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.catalog import (
    CAPTION_ANIMATIONS,
    FONT_CATALOG,
    FONT_WEIGHT_VARIANTS,
    VIDEO_TRANSITIONS,
    VOICE_CATALOG,
)
from app.config import (
    BUNDLE_DIR,
    IS_FROZEN,
    ROOT_DIR,
    detect_bengali_fonts,
    ensure_directories,
    find_auto_editor,
    find_ffmpeg,
    find_ffprobe,
    get_google_oauth_settings,
    has_faster_whisper,
)
from app.database import initialize_database
from app.models import CapabilitiesResponse
from app.routers import admin, ai, auth, export, projects, stock_videos
from app.services.feature_flags import get_feature_flags
from app.services.tts_service import detect_local_tts_engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_directories()
    initialize_database()
    yield


app = FastAPI(
    title="Devil Video (DV) API",
    description="100% local-first AI video editor backend (FastAPI + FFmpeg + faster-whisper + auto-editor).",
    version="0.2.0",
    lifespan=lifespan,
)

frontend_url = urlparse(get_google_oauth_settings()["frontend_url"])
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
if frontend_url.scheme and frontend_url.netloc:
    allowed_origins.append(f"{frontend_url.scheme}://{frontend_url.netloc}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(projects.router)
app.include_router(ai.router)
app.include_router(export.router)
app.include_router(stock_videos.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "devil-video"}


@app.get("/api/capabilities", response_model=CapabilitiesResponse)
def capabilities():
    return CapabilitiesResponse(
        ffmpeg=find_ffmpeg(),
        ffprobe=find_ffprobe(),
        auto_editor=find_auto_editor(),
        faster_whisper=has_faster_whisper(),
        local_tts=detect_local_tts_engine(),
        bengali_fonts=detect_bengali_fonts(),
        platform=platform.system(),
        feature_flags=get_feature_flags(),
    )


@app.get("/api/catalog")
def catalog():
    return {
        "voices": VOICE_CATALOG,
        "fonts": FONT_CATALOG,
        "font_weights": FONT_WEIGHT_VARIANTS,
        "transitions": VIDEO_TRANSITIONS,
        "animations": CAPTION_ANIMATIONS,
    }


def _resolve_windows_exe() -> Path | None:
    candidates = [
        ROOT_DIR / "releases" / "VideoStudio-Windows.exe",
        ROOT_DIR / "VideoStudio-Windows.exe",
        BUNDLE_DIR / "releases" / "VideoStudio-Windows.exe",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


@app.get("/api/downloads/status")
def windows_exe_status():
    exe_path = _resolve_windows_exe()
    return {
        "available": exe_path is not None,
        "filename": "VideoStudio-Windows.exe",
        "size_bytes": exe_path.stat().st_size if exe_path else 0,
    }


@app.get("/api/downloads/windows-exe")
def download_windows_exe():
    exe_path = _resolve_windows_exe()
    if not exe_path:
        raise HTTPException(
            status_code=404,
            detail="Windows .exe package has not been built yet.",
        )
    return FileResponse(
        path=exe_path,
        media_type="application/vnd.microsoft.portable-executable",
        filename="VideoStudio-Windows.exe",
    )


def _resolve_frontend_dist() -> Path | None:
    candidates = (
        [BUNDLE_DIR / "frontend_dist", ROOT_DIR / "frontend_dist"]
        if IS_FROZEN
        else [ROOT_DIR / "frontend" / "dist"]
    )
    for cand in candidates:
        if (cand / "index.html").is_file():
            return cand
    return None


_FRONTEND_DIST = _resolve_frontend_dist()
if _FRONTEND_DIST is not None and (_FRONTEND_DIST / "assets").is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=str(_FRONTEND_DIST / "assets")),
        name="frontend-assets",
    )


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")
    dist_dir = _resolve_frontend_dist()
    if dist_dir is None:
        raise HTTPException(status_code=404, detail="Frontend bundle not built")
    candidate = (dist_dir / full_path).resolve()
    if (
        full_path
        and candidate.is_file()
        and str(candidate).startswith(str(dist_dir.resolve()))
    ):
        return FileResponse(candidate)
    return FileResponse(dist_dir / "index.html")
