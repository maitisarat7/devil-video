"""Local AI endpoints: faster-whisper transcription, auto-editor silence removal, and 30-voice TTS."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

from app.config import UPLOADS_DIR, ensure_directories
from app.dependencies.auth import get_current_user
from app.models import (
    Project,
    SilenceRemovalRequest,
    TranscribeRequest,
    VoiceoverGenerateRequest,
    VoiceoverTrackItem,
    UserProfile,
)
from app.services.feature_flags import get_feature_flags
from app.services.ffmpeg_service import probe_video
from app.services.silence_service import remove_silence
from app.services import database_service
from app.services.storage import resolve_media_path
from app.services.tts_service import generate_voiceover_wav
from app.services.whisper_service import transcribe_video

router = APIRouter(
    prefix="/api/projects",
    tags=["ai"],
    dependencies=[Depends(get_current_user)],
)


def _get_user_project(project_id: str, user: UserProfile) -> Project:
    project = database_service.get_user_project(project_id, user.id)
    if project is None:
        raise HTTPException(status_code=404, detail=f"Project {project_id!r} not found")
    return project


def _persist_project(project: Project, user: UserProfile) -> Project:
    persisted = database_service.upsert_user_project(project, user.id)
    database_service.record_project_history(persisted, user.id)
    return persisted


@router.post("/{project_id}/transcribe", response_model=Project)
def api_transcribe_project(
    project_id: str,
    payload: TranscribeRequest,
    user: UserProfile = Depends(get_current_user),
):
    flags = get_feature_flags()
    if user is not None and user.role != "admin" and not flags.free_user_whisper_enabled:
        raise HTTPException(
            status_code=403,
            detail="Cloud Whisper Auto-Captions is disabled for free users by Admin.",
        )
    project = _get_user_project(project_id, user)

    if not project.active_filename:
        raise HTTPException(status_code=400, detail="Project has no video media to transcribe.")

    video_path = resolve_media_path("uploads", project.active_filename)
    if not video_path.is_file():
        raise HTTPException(status_code=404, detail="Active video file not found.")

    try:
        captions, _detected_lang = transcribe_video(
            video_path,
            language=payload.language,
            model_size=payload.model_size,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    project.captions = captions
    project.language = payload.language
    return _persist_project(project, user)

@router.post("/{project_id}/remove-silence", response_model=Project)
def api_remove_silence(
    project_id: str,
    payload: SilenceRemovalRequest,
    user: UserProfile = Depends(get_current_user),
):
    project = _get_user_project(project_id, user)

    if not project.source_filename:
        raise HTTPException(status_code=400, detail="Project has no source video file.")

    input_path = resolve_media_path("uploads", project.source_filename)
    if not input_path.is_file():
        raise HTTPException(status_code=404, detail="Source video file not found.")

    stem = Path(project.source_filename).stem
    cut_filename = f"{stem}_nosilence.mp4"
    output_path = UPLOADS_DIR / cut_filename

    try:
        remove_silence(
            input_path,
            output_path,
            threshold=payload.threshold,
            margin_seconds=payload.margin_seconds,
        )
        metadata = probe_video(output_path)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    project.active_filename = cut_filename
    project.silence_removed = True
    project.metadata = metadata
    project.trim_start = 0.0
    project.trim_end = metadata.duration
    project.captions = [
        cap for cap in project.captions if cap.start < metadata.duration
    ]
    return _persist_project(project, user)


@router.post("/{project_id}/voiceover", response_model=Project)
def api_generate_voiceover(
    project_id: str,
    payload: VoiceoverGenerateRequest,
    user: UserProfile = Depends(get_current_user),
):
    flags = get_feature_flags()
    if user is not None and user.role != "admin" and not flags.free_user_tts_enabled:
        raise HTTPException(
            status_code=403,
            detail="Cloud Voiceover TTS is disabled for free users by Admin.",
        )
    ensure_directories()
    project = _get_user_project(project_id, user)

    vo_id = f"vo_{uuid.uuid4().hex[:8]}"
    vo_filename = f"{project.id}_{vo_id}.wav"
    vo_path = UPLOADS_DIR / vo_filename

    try:
        preset, duration = generate_voiceover_wav(
            voice_id=payload.voice_id,
            text=payload.text.strip(),
            output_wav=vo_path,
            speed=payload.speed,
            pitch_st=payload.pitch_st,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    item = VoiceoverTrackItem(
        id=vo_id,
        voice_id=preset["id"],
        voice_name=preset["name"],
        text=payload.text.strip(),
        filename=vo_filename,
        start=round(payload.start, 2),
        duration=duration,
        speed=payload.speed,
        pitch_st=payload.pitch_st,
        volume=payload.volume,
    )
    project.voiceovers = sorted([*project.voiceovers, item], key=lambda v: v.start)
    return _persist_project(project, user)

@router.delete("/{project_id}/voiceover/{vo_id}", response_model=Project)
def api_delete_voiceover(
    project_id: str,
    vo_id: str,
    user: UserProfile = Depends(get_current_user),
):
    project = _get_user_project(project_id, user)

    remaining: list[VoiceoverTrackItem] = []
    for item in project.voiceovers:
        if item.id == vo_id:
            try:
                wav_path = resolve_media_path("uploads", item.filename)
                if wav_path.is_file():
                    wav_path.unlink()
            except Exception:
                pass
        else:
            remaining.append(item)

    project.voiceovers = remaining
    return _persist_project(project, user)
