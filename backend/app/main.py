"""FastAPI application entrypoint for Devil Video (DV)."""

from __future__ import annotations

import platform
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.catalog import (
    CAPTION_ANIMATIONS,
    FONT_CATALOG,
    FONT_WEIGHT_VARIANTS,
    VIDEO_TRANSITIONS,
    VOICE_CATALOG,
)
from app.config import (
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
