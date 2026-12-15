"""Supabase PostgreSQL PostgREST client for profiles, projects, and media_assets."""

from __future__ import annotations

from typing import Any, Optional

import httpx

from app.config import (
    DEFAULT_STORAGE_LIMIT_BYTES,
    allow_first_admin_claim,
    get_admin_emails,
    get_supabase_settings,
)
from app.models import MediaAssetRecord, Project, ProjectSummary, UserProfile


def _rest_headers() -> dict[str, str]:
    cfg = get_supabase_settings()
    key = cfg["service_role_key"]
    return {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def _rest_url(path: str) -> str:
    cfg = get_supabase_settings()
    return f"{cfg['url']}/rest/v1/{path.lstrip('/')}"


def get_or_create_profile(user_id: str, email: str) -> UserProfile:
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("profiles"),
            headers=_rest_headers(),
            params={"id": f"eq.{user_id}", "select": "*"},
        )
        resp.raise_for_status()
        rows = resp.json()
        if rows:
            return UserProfile.model_validate(rows[0])

        initial_role = "user"
        if email and email.strip().lower() in get_admin_emails():
            initial_role = "admin"
        elif allow_first_admin_claim():
            try:
                existing_admins = [u for u in list_profiles() if u.role == "admin"]
                if len(existing_admins) == 0:
                    initial_role = "admin"
            except Exception:
                pass

        create_resp = client.post(
            _rest_url("profiles"),
            headers=_rest_headers(),
            json={
                "id": user_id,
                "email": email,
                "role": initial_role,
                "storage_used_bytes": 0,
                "storage_limit_bytes": DEFAULT_STORAGE_LIMIT_BYTES,
                "is_banned": False,
            },
        )
        create_resp.raise_for_status()
        created = create_resp.json()
        row = created[0] if isinstance(created, list) and created else created
        return UserProfile.model_validate(row)


def list_profiles() -> list[UserProfile]:
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("profiles"),
            headers=_rest_headers(),
            params={"select": "*", "order": "created_at.desc"},
        )
        resp.raise_for_status()
        return [UserProfile.model_validate(r) for r in resp.json()]


def update_profile(
    user_id: str,
    *,
    role: Optional[str] = None,
    is_banned: Optional[bool] = None,
    storage_limit_bytes: Optional[int] = None,
) -> UserProfile:
    payload: dict[str, Any] = {}
    if role is not None:
        payload["role"] = role
    if is_banned is not None:
        payload["is_banned"] = is_banned
    if storage_limit_bytes is not None:
        payload["storage_limit_bytes"] = storage_limit_bytes

    with httpx.Client(timeout=10.0) as client:
        resp = client.patch(
            _rest_url("profiles"),
            headers=_rest_headers(),
            params={"id": f"eq.{user_id}"},
            json=payload,
        )
        resp.raise_for_status()
        rows = resp.json()
        if not rows:
            raise FileNotFoundError(f"Profile {user_id!r} not found")
        return UserProfile.model_validate(rows[0])


def adjust_profile_storage(user_id: str, delta_bytes: int) -> int:
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            _rest_url("rpc/adjust_profile_storage"),
            headers=_rest_headers(),
            json={"p_user_id": user_id, "p_delta": delta_bytes},
        )
        if resp.is_success:
            val = resp.json()
            return int(val or 0)

        # Fallback read-modify-write if RPC is not deployed yet
        prof = get_or_create_profile(user_id, "")
        next_used = max(0, prof.storage_used_bytes + delta_bytes)
        patch = client.patch(
            _rest_url("profiles"),
            headers=_rest_headers(),
            params={"id": f"eq.{user_id}"},
            json={"storage_used_bytes": next_used},
        )
        patch.raise_for_status()
        return next_used


def list_user_projects(user_id: str) -> list[ProjectSummary]:
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("projects"),
            headers=_rest_headers(),
            params={
                "user_id": f"eq.{user_id}",
                "select": "id,title,timeline_data,updated_at",
                "order": "updated_at.desc",
            },
        )
        resp.raise_for_status()
        out: list[ProjectSummary] = []
        for row in resp.json():
            tdata = row.get("timeline_data") or {}
            try:
                proj = Project.model_validate({**tdata, "id": row["id"], "name": row["title"]})
                out.append(
                    ProjectSummary(
                        id=proj.id,
                        name=proj.name,
                        updated_at=row.get("updated_at") or proj.updated_at,
                        duration=proj.metadata.duration,
                        caption_count=len(proj.captions),
                        silence_removed=proj.silence_removed,
                        is_demo=proj.is_demo,
                    )
                )
            except Exception:
                continue
        return out


def count_all_projects() -> int:
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("projects"),
            headers={**_rest_headers(), "Prefer": "count=exact"},
            params={"select": "id", "limit": "1"},
        )
        resp.raise_for_status()
        content_range = resp.headers.get("content-range", "")
        if "/" in content_range:
            try:
                return int(content_range.split("/")[-1])
            except ValueError:
                pass
        return len(resp.json())


def upsert_user_project(project: Project, user_id: str) -> Project:
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            _rest_url("projects"),
            headers={**_rest_headers(), "Prefer": "resolution=merge-duplicates,return=representation"},
            json={
                "id": project.id,
                "user_id": user_id,
                "title": project.name,
                "timeline_data": project.model_dump(),
            },
        )
        resp.raise_for_status()
        return project


def get_user_project(project_id: str, user_id: str) -> Optional[Project]:
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("projects"),
            headers=_rest_headers(),
            params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}", "select": "*"},
        )
        resp.raise_for_status()
        rows = resp.json()
        if not rows:
            return None
        row = rows[0]
        return Project.model_validate({**(row.get("timeline_data") or {}), "id": row["id"], "name": row["title"]})


def delete_user_project(project_id: str, user_id: str) -> None:
    with httpx.Client(timeout=10.0) as client:
        resp = client.delete(
            _rest_url("projects"),
            headers=_rest_headers(),
            params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}"},
        )
        resp.raise_for_status()


def record_media_asset(
    user_id: str,
    r2_key: str,
    file_size_bytes: int,
    mime_type: str,
) -> MediaAssetRecord:
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(
            _rest_url("media_assets"),
            headers={**_rest_headers(), "Prefer": "resolution=merge-duplicates,return=representation"},
            json={
                "user_id": user_id,
                "r2_key": r2_key,
                "file_size_bytes": file_size_bytes,
                "mime_type": mime_type,
            },
        )
        resp.raise_for_status()
        rows = resp.json()
        row = rows[0] if isinstance(rows, list) and rows else rows
        adjust_profile_storage(user_id, file_size_bytes)
        return MediaAssetRecord.model_validate(row)


def list_media_assets(user_id: Optional[str] = None) -> list[MediaAssetRecord]:
    params: dict[str, str] = {"select": "*", "order": "created_at.desc"}
    if user_id:
        params["user_id"] = f"eq.{user_id}"
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(
            _rest_url("media_assets"),
            headers=_rest_headers(),
            params=params,
        )
        resp.raise_for_status()
        return [MediaAssetRecord.model_validate(r) for r in resp.json()]


def delete_media_asset(asset_id: str) -> Optional[MediaAssetRecord]:
    with httpx.Client(timeout=10.0) as client:
        resp = client.delete(
            _rest_url("media_assets"),
            headers=_rest_headers(),
            params={"id": f"eq.{asset_id}"},
        )
        resp.raise_for_status()
        rows = resp.json()
        if not rows:
            return None
        asset = MediaAssetRecord.model_validate(rows[0])
        adjust_profile_storage(asset.user_id, -asset.file_size_bytes)
        return asset
