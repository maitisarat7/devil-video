"""Subtitle (.srt) import/download and MP4 subtitle burn-in export endpoints."""

from __future__ import annotations

import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from app.config import OUTPUTS_DIR, ensure_directories
from app.dependencies.auth import get_current_user
from app.models import ExportRequest, ImportSrtRequest, Project, UserProfile
from app.services.feature_flags import get_feature_flags
from app.services.ffmpeg_service import export_video
from app.services import database_service
from app.services.storage import resolve_media_path
from app.services.subtitle_service import generate_ass, generate_srt, parse_srt

router = APIRouter(
    prefix="/api/projects",
    tags=["export"],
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


@router.get("/{project_id}/subtitles.srt")
def api_download_srt(
    project_id: str,
    shift_to_trim: bool = True,
    user: UserProfile = Depends(get_current_user),
):
    project = _get_user_project(project_id, user)

    srt_text = generate_srt(
        project.captions,
        trim_start=project.trim_start,
        trim_end=project.trim_end or project.metadata.duration,
        shift_to_trim=shift_to_trim,
    )
    filename = f"{project.id}_subtitles.srt"
    return Response(
        content=srt_text.encode("utf-8"),
        media_type="application/x-subrip; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{project_id}/subtitles/import-srt", response_model=Project)
def api_import_srt(
    project_id: str,
    payload: ImportSrtRequest,
    user: UserProfile = Depends(get_current_user),
):
    project = _get_user_project(project_id, user)

    parsed = parse_srt(payload.srt_content)
    if not parsed:
        raise HTTPException(status_code=422, detail="Could not parse any valid SRT caption blocks.")

    project.captions = parsed
    return _persist_project(project, user)


@router.post("/{project_id}/export")
def api_export_mp4(
    project_id: str,
    payload: ExportRequest,
    user: UserProfile = Depends(get_current_user),
):
    flags = get_feature_flags()
    if user is not None and user.role != "admin" and not flags.free_user_server_export_enabled:
        raise HTTPException(
            status_code=403,
            detail="Server FFmpeg export is restricted for free users. Use Browser Canvas Export.",
        )
    ensure_directories()
    project = _get_user_project(project_id, user)

    if not project.active_filename:
        raise HTTPException(status_code=400, detail="Project has no video media to export.")

    input_path = resolve_media_path("uploads", project.active_filename)
    if not input_path.is_file():
        raise HTTPException(status_code=404, detail="Active video file not found.")

    trim_start = max(0.0, project.trim_start)
    trim_end = project.trim_end if project.trim_end > trim_start else project.metadata.duration
    normalize = (
        payload.normalize_audio
        if payload.normalize_audio is not None
        else project.normalize_audio
    )

    export_mp4_name = f"{project.id}_export.mp4"
    export_mp4_path = OUTPUTS_DIR / export_mp4_name

    srt_name: str | None = None
    if payload.include_srt and project.captions:
        srt_name = f"{project.id}_export.srt"
        srt_text = generate_srt(
            project.captions,
            trim_start=trim_start,
            trim_end=trim_end,
            shift_to_trim=True,
        )
        (OUTPUTS_DIR / srt_name).write_text(srt_text, encoding="utf-8")

    try:
        if payload.burn_subtitles and project.captions:
            with tempfile.TemporaryDirectory(prefix="dv_ass_") as tmp_dir:
                ass_path = Path(tmp_dir) / "subtitles.ass"
                ass_content = generate_ass(
                    project.captions,
                    project.subtitle_style,
                    video_width=project.metadata.width,
                    video_height=project.metadata.height,
                    trim_start=trim_start,
                    trim_end=trim_end,
                    shift_to_trim=True,
                )
                ass_path.write_text(ass_content, encoding="utf-8")
                export_video(
                    input_video=input_path,
                    output_video=export_mp4_path,
                    trim_start=trim_start,
                    trim_end=trim_end,
                    metadata=project.metadata,
                    normalize_audio=normalize,
                    ass_subtitle_path=ass_path,
                    transition=project.transition,
                    canvas_transform=project.canvas_transform,
                    clips=project.clips,
                    voiceovers=project.voiceovers,
                    music_tracks=project.music_tracks,
                    overlays=project.overlays,
                    watermark_removals=project.watermark_removals,
                    brand_watermark=project.brand_watermark,
                )
        else:
            export_video(
                input_video=input_path,
                output_video=export_mp4_path,
                trim_start=trim_start,
                trim_end=trim_end,
                metadata=project.metadata,
                normalize_audio=normalize,
                ass_subtitle_path=None,
                transition=project.transition,
                canvas_transform=project.canvas_transform,
                clips=project.clips,
                voiceovers=project.voiceovers,
                music_tracks=project.music_tracks,
                overlays=project.overlays,
                watermark_removals=project.watermark_removals,
                brand_watermark=project.brand_watermark,
            )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    project.last_export_filename = export_mp4_name
    _persist_project(project, user)

    return {
        "project_id": project.id,
        "mp4_filename": export_mp4_name,
        "mp4_url": f"/api/media/outputs/{export_mp4_name}",
        "srt_filename": srt_name,
        "srt_url": f"/api/media/outputs/{srt_name}" if srt_name else None,
    }
