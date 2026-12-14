"""Project CRUD, video upload, demo workspace, and HTTP Range media streaming."""

from __future__ import annotations

import mimetypes
import shutil
import uuid
from pathlib import Path
from typing import Iterator, Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from app.config import (
    UPLOADS_DIR,
    detect_bengali_fonts,
    ensure_directories,
    r2_configured,
    supabase_configured,
)
from app.dependencies.auth import check_storage_quota, get_optional_user
from app.models import (
    BlankProjectRequest,
    CaptionSegment,
    Project,
    ProjectPatch,
    ProjectSummary,
    SubtitleStyle,
    UserProfile,
    VideoClipItem,
    VideoMetadata,
)
from app.services import r2_service, supabase_service
from app.services.ffmpeg_service import generate_sample_clip, probe_video
from app.services.storage import (
    delete_project,
    get_project,
    list_projects,
    resolve_media_path,
    sanitize_filename,
    save_project,
    utc_now_iso,
)

router = APIRouter(prefix="/api", tags=["projects"])


def _default_font_family() -> str:
    fonts = detect_bengali_fonts()
    return fonts[0]["family"] if fonts else "Nirmala UI"


def _persist_project(project: Project, user: Optional[UserProfile]) -> Project:
    if user is not None and supabase_configured():
        return supabase_service.upsert_user_project(project, user.id)
    return save_project(project)


def _new_project_id(user: Optional[UserProfile], prefix: str = "proj") -> str:
    if user is not None and supabase_configured():
        return str(uuid.uuid4())
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


@router.get("/projects", response_model=list[ProjectSummary])
def api_list_projects(user: Optional[UserProfile] = Depends(get_optional_user)):
    if user is not None and supabase_configured():
        return supabase_service.list_user_projects(user.id)
    return list_projects()


@router.post("/projects/upload", response_model=Project)
async def api_upload_project(
    file: UploadFile = File(...),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    ensure_directories()
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename in upload.")

    project_id = _new_project_id(user, "proj")
    safe_name = sanitize_filename(file.filename)
    stored_filename = f"{project_id}_{safe_name}"
    dest_path = UPLOADS_DIR / stored_filename
    mime_type = file.content_type or mimetypes.guess_type(safe_name)[0] or "video/mp4"

    with dest_path.open("wb") as out_file:
        shutil.copyfileobj(file.file, out_file)

    file_size = dest_path.stat().st_size
    try:
        check_storage_quota(user, file_size)
    except HTTPException:
        dest_path.unlink(missing_ok=True)
        raise

    if user is not None and supabase_configured():
        r2_key = r2_service.build_r2_key(user.id, stored_filename)
        if r2_configured():
            r2_service.upload_file_to_r2(dest_path, r2_key, mime_type=mime_type)
        supabase_service.record_media_asset(
            user_id=user.id,
            r2_key=r2_key,
            file_size_bytes=file_size,
            mime_type=mime_type,
        )

    try:
        metadata = probe_video(dest_path)
    except RuntimeError:
        # Allow upload persistence even before FFmpeg is installed; client video element can still preview
        metadata = VideoMetadata(duration=0.0, width=1920, height=1080, fps=30.0, has_audio=True, codec="unknown")

    now = utc_now_iso()
    project = Project(
        id=project_id,
        name=Path(safe_name).stem,
        created_at=now,
        updated_at=now,
        source_filename=stored_filename,
        active_filename=stored_filename,
        trim_start=0.0,
        trim_end=metadata.duration,
        normalize_audio=True,
        language="auto",
        metadata=metadata,
        subtitle_style=SubtitleStyle(font_family=_default_font_family()),
        captions=[],
        clips=[
            VideoClipItem(
                id="clip-1",
                label=Path(safe_name).stem,
                filename=stored_filename,
                start=0.0,
                duration=metadata.duration or 5.0,
            )
        ],
    )
    return _persist_project(project, user)


@router.post("/projects/blank", response_model=Project)
def api_create_blank_project(
    payload: BlankProjectRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Create a completely blank timeline project with the chosen canvas size."""
    ensure_directories()
    project_id = _new_project_id(user, "proj")
    now = utc_now_iso()
    project = Project(
        id=project_id,
        name=payload.name.strip() or "Untitled Project",
        created_at=now,
        updated_at=now,
        source_filename="",
        active_filename="",
        trim_start=0.0,
        trim_end=0.0,
        normalize_audio=True,
        language="auto",
        metadata=VideoMetadata(
            duration=0.0,
            width=payload.width,
            height=payload.height,
            fps=30.0,
            has_audio=False,
            codec="h264",
        ),
        subtitle_style=SubtitleStyle(font_family=_default_font_family()),
        captions=[],
        clips=[],
        is_demo=False,
    )
    return _persist_project(project, user)


@router.post("/projects/demo", response_model=Project)
def api_create_demo_project(user: Optional[UserProfile] = Depends(get_optional_user)):
    """Create a bilingual (Bengali + English) demo project with 5s default slide."""
    ensure_directories()
    project_id = _new_project_id(user, "demo")
    clip_filename = f"{project_id}_sample.mp4"
    clip_path = UPLOADS_DIR / clip_filename
    generated = generate_sample_clip(clip_path, duration=5.0)

    metadata = (
        probe_video(clip_path)
        if generated
        else VideoMetadata(duration=5.0, width=1280, height=720, fps=30.0, has_audio=True, codec="h264")
    )

    now = utc_now_iso()
    demo_captions = [
        CaptionSegment(
            id="cap-1",
            start=0.2,
            end=2.4,
            text="স্বাগতম Devil Video স্টুডিওতে!",
            language="bn",
        ),
        CaptionSegment(
            id="cap-2",
            start=2.6,
            end=4.8,
            text="100% local AI captions for Bengali & English.",
            language="en",
        ),
    ]

    project = Project(
        id=project_id,
        name="Devil Video Demo (BN + EN)",
        created_at=now,
        updated_at=now,
        source_filename=clip_filename if generated else "",
        active_filename=clip_filename if generated else "",
        trim_start=0.0,
        trim_end=metadata.duration or 5.0,
        normalize_audio=True,
        language="auto",
        metadata=metadata,
        subtitle_style=SubtitleStyle(font_family=_default_font_family()),
        captions=demo_captions,
        clips=[
            VideoClipItem(
                id="clip-1",
                label="Slide 1 (5s)",
                filename=clip_filename if generated else "",
                start=0.0,
                duration=metadata.duration or 5.0,
            )
        ],
        is_demo=not generated,
    )
    return _persist_project(project, user)


@router.get("/projects/{project_id}", response_model=Project)
def api_get_project(
    project_id: str,
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    if user is not None and supabase_configured():
        found = supabase_service.get_user_project(project_id, user.id)
        if found is None:
            raise HTTPException(status_code=404, detail=f"Project {project_id!r} not found")
        return found
    try:
        return get_project(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.patch("/projects/{project_id}", response_model=Project)
def api_patch_project(
    project_id: str,
    patch: ProjectPatch,
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    if user is not None and supabase_configured():
        project = supabase_service.get_user_project(project_id, user.id)
        if project is None:
            raise HTTPException(status_code=404, detail=f"Project {project_id!r} not found")
    else:
        try:
            project = get_project(project_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    if patch.name is not None:
        project.name = patch.name.strip() or project.name
    if patch.trim_start is not None:
        project.trim_start = patch.trim_start
    if patch.trim_end is not None:
        project.trim_end = patch.trim_end
    if patch.normalize_audio is not None:
        project.normalize_audio = patch.normalize_audio
    if patch.language is not None:
        project.language = patch.language
    if patch.subtitle_style is not None:
        project.subtitle_style = patch.subtitle_style
    if patch.transition is not None:
        project.transition = patch.transition
    if patch.video_effect is not None:
        project.video_effect = patch.video_effect
    if patch.canvas_transform is not None:
        project.canvas_transform = patch.canvas_transform
    if patch.captions is not None:
        project.captions = sorted(patch.captions, key=lambda c: c.start)
    if patch.clips is not None:
        project.clips = sorted(patch.clips, key=lambda cl: cl.start)
        total_dur = sum(cl.duration for cl in project.clips)
        if total_dur > 0:
            project.metadata.duration = round(total_dur, 3)
    if patch.voiceovers is not None:
        project.voiceovers = sorted(patch.voiceovers, key=lambda v: v.start)
    if patch.music_tracks is not None:
        project.music_tracks = sorted(patch.music_tracks, key=lambda m: m.start)
    if patch.elements is not None:
        project.elements = patch.elements
    if patch.overlays is not None:
        project.overlays = patch.overlays
    if patch.draw_strokes is not None:
        project.draw_strokes = patch.draw_strokes
    if patch.watermark_removals is not None:
        project.watermark_removals = patch.watermark_removals
    if patch.brand_watermark is not None:
        project.brand_watermark = patch.brand_watermark

    if project.trim_end > 0 and project.trim_start >= project.trim_end:
        raise HTTPException(status_code=422, detail="trim_start must be less than trim_end.")

    return _persist_project(project, user)


@router.post("/projects/{project_id}/revert-source", response_model=Project)
def api_revert_source(project_id: str):
    """Revert active clip back to the original uploaded video (undo silence cut)."""
    try:
        project = get_project(project_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if not project.source_filename:
        raise HTTPException(status_code=400, detail="Project has no source media file.")

    source_path = resolve_media_path("uploads", project.source_filename)
    if not source_path.is_file():
        raise HTTPException(status_code=404, detail="Original source file missing.")

    project.active_filename = project.source_filename
    project.silence_removed = False
    try:
        project.metadata = probe_video(source_path)
        project.trim_start = 0.0
        project.trim_end = project.metadata.duration
    except RuntimeError:
        pass
    return save_project(project)


@router.post("/projects/{project_id}/asset")
async def api_upload_asset(
    project_id: str,
    file: UploadFile = File(...),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Upload a local music MP3/WAV or overlay PNG/JPG asset into uploads/ (or R2 + Supabase quota)."""
    ensure_directories()
    if user is not None and supabase_configured():
        if supabase_service.get_user_project(project_id, user.id) is None:
            raise HTTPException(status_code=404, detail=f"Project {project_id!r} not found")
    else:
        try:
            get_project(project_id)
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")
    safe_name = sanitize_filename(file.filename)
    stored_filename = f"{project_id}_{uuid.uuid4().hex[:6]}_{safe_name}"
    dest = UPLOADS_DIR / stored_filename
    mime_type = file.content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    with dest.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    file_size = dest.stat().st_size
    try:
        check_storage_quota(user, file_size)
    except HTTPException:
        dest.unlink(missing_ok=True)
        raise

    public_url = f"/api/media/uploads/{stored_filename}"
    if user is not None and supabase_configured():
        r2_key = r2_service.build_r2_key(user.id, stored_filename)
        if r2_configured():
            uploaded_url = r2_service.upload_file_to_r2(dest, r2_key, mime_type=mime_type)
            if uploaded_url:
                public_url = uploaded_url
        supabase_service.record_media_asset(
            user_id=user.id,
            r2_key=r2_key,
            file_size_bytes=file_size,
            mime_type=mime_type,
        )

    duration = 0.0
    try:
        meta = probe_video(dest)
        duration = meta.duration
    except Exception:
        pass
    return {
        "filename": stored_filename,
        "url": public_url,
        "duration": duration,
    }


@router.delete("/projects/{project_id}")
def api_delete_project(
    project_id: str,
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    if user is not None and supabase_configured():
        supabase_service.delete_user_project(project_id, user.id)
        return {"deleted": project_id}
    try:
        delete_project(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"deleted": project_id}


def _iter_file_range(path: Path, start: int, end: int, chunk_size: int = 1024 * 512) -> Iterator[bytes]:
    with path.open("rb") as f:
        f.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            data = f.read(min(chunk_size, remaining))
            if not data:
                break
            remaining -= len(data)
            yield data


@router.get("/media/{folder}/{filename}")
def api_stream_media(folder: Literal["uploads", "outputs"], filename: str, request: Request):
    """Stream local video/output files with HTTP 206 byte-range support for HTML5 seeking."""
    try:
        file_path = resolve_media_path(folder, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")

    file_size = file_path.stat().st_size
    media_type, _ = mimetypes.guess_type(str(file_path))
    media_type = media_type or "application/octet-stream"

    range_header = request.headers.get("range")
    if range_header and range_header.startswith("bytes="):
        spec = range_header.replace("bytes=", "", 1).split(",")[0].strip()
        start_str, _, end_str = spec.partition("-")
        try:
            start = int(start_str) if start_str else 0
            end = int(end_str) if end_str else file_size - 1
        except ValueError as exc:
            raise HTTPException(status_code=416, detail="Invalid Range header.") from exc

        start = max(0, start)
        end = min(file_size - 1, end)
        if start > end or start >= file_size:
            raise HTTPException(status_code=416, detail="Requested range not satisfiable.")

        headers = {
            "Content-Range": f"bytes {start}-{end}/{file_size}",
            "Accept-Ranges": "bytes",
            "Content-Length": str(end - start + 1),
        }
        return StreamingResponse(
            _iter_file_range(file_path, start, end),
            status_code=206,
            media_type=media_type,
            headers=headers,
        )

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(file_size),
    }
    return StreamingResponse(
        _iter_file_range(file_path, 0, max(0, file_size - 1)),
        status_code=200,
        media_type=media_type,
        headers=headers,
    )
