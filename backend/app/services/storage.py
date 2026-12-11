"""Local JSON project persistence and safe file storage helpers."""

from __future__ import annotations

import json
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from app.config import OUTPUTS_DIR, PROJECTS_DIR, UPLOADS_DIR, ensure_directories
from app.models import Project, ProjectSummary

SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate_project_id(project_id: str) -> str:
    if not SAFE_ID_RE.match(project_id):
        raise ValueError(f"Invalid project id: {project_id!r}")
    return project_id


def sanitize_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", base).strip("._")
    return cleaned or "video.mp4"


def project_file_path(project_id: str) -> Path:
    safe_id = validate_project_id(project_id)
    return PROJECTS_DIR / f"{safe_id}.json"


def save_project(project: Project) -> Project:
    ensure_directories()
    project.updated_at = utc_now_iso()
    target = project_file_path(project.id)
    payload = project.model_dump_json(indent=2)
    # Atomic write so a crash never leaves a half-written JSON project file
    fd, tmp_name = tempfile.mkstemp(dir=str(PROJECTS_DIR), prefix=f".{project.id}_", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(payload)
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise
    return project


def get_project(project_id: str) -> Project:
    target = project_file_path(project_id)
    if not target.is_file():
        raise FileNotFoundError(f"Project {project_id!r} not found")
    data = json.loads(target.read_text(encoding="utf-8"))
    return Project.model_validate(data)


def list_projects() -> list[ProjectSummary]:
    ensure_directories()
    summaries: list[ProjectSummary] = []
    for path in PROJECTS_DIR.glob("*.json"):
        try:
            proj = Project.model_validate_json(path.read_text(encoding="utf-8"))
            summaries.append(
                ProjectSummary(
                    id=proj.id,
                    name=proj.name,
                    updated_at=proj.updated_at,
                    duration=proj.metadata.duration,
                    caption_count=len(proj.captions),
                    silence_removed=proj.silence_removed,
                    is_demo=proj.is_demo,
                )
            )
        except Exception:
            continue
    summaries.sort(key=lambda item: item.updated_at, reverse=True)
    return summaries


def delete_project(project_id: str) -> None:
    target = project_file_path(project_id)
    if not target.is_file():
        raise FileNotFoundError(f"Project {project_id!r} not found")
    target.unlink()


def resolve_media_path(folder: Literal["uploads", "outputs"], filename: str) -> Path:
    base_dir = UPLOADS_DIR if folder == "uploads" else OUTPUTS_DIR
    safe_name = Path(filename).name
    if safe_name != filename or safe_name in ("", ".", ".."):
        raise ValueError(f"Invalid filename: {filename!r}")
    resolved = (base_dir / safe_name).resolve()
    if resolved.parent != base_dir.resolve():
        raise ValueError("Path escapes media directory")
    return resolved
