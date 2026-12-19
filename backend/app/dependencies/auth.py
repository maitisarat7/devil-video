"""Database-backed persistent sessions, account guards, and storage quotas."""

from __future__ import annotations

import hashlib
from typing import Optional

from fastapi import Depends, HTTPException, Request

from app.config import get_auth_cookie_settings
from app.models import UserProfile
from app.services import database_service


def _session_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def get_optional_user(request: Request) -> Optional[UserProfile]:
    cookie_name = str(get_auth_cookie_settings()["name"])
    token = request.cookies.get(cookie_name)
    if not token:
        return None

    profile = database_service.get_user_by_session_hash(_session_hash(token))
    if profile is not None and profile.is_banned:
        raise HTTPException(
            status_code=403,
            detail="Your account has been suspended by an administrator.",
        )
    return profile


def get_current_user(
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> UserProfile:
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


def require_admin(
    user: UserProfile = Depends(get_current_user),
) -> UserProfile:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role required.")
    return user


def check_storage_quota(user: Optional[UserProfile], incoming_bytes: int) -> None:
    """Enforce the per-user storage limit before accepting an upload."""
    if user is None:
        return
    if user.storage_used_bytes + incoming_bytes > user.storage_limit_bytes:
        limit_mb = round(user.storage_limit_bytes / (1024 * 1024), 1)
        used_mb = round(user.storage_used_bytes / (1024 * 1024), 1)
        raise HTTPException(
            status_code=413,
            detail=f"Storage quota exceeded ({used_mb} MB / {limit_mb} MB used). Contact admin or delete old assets.",
        )
