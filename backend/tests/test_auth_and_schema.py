"""Unit tests for Supabase PyJWT auth, 500 MB storage quota, R2 keys, and admin guards."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi import HTTPException

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.dependencies.auth import check_storage_quota, get_optional_user, require_admin
from app.models import UserProfile
from app.services.r2_service import build_r2_key


def test_build_r2_key_uses_user_scoped_prefix():
    assert build_r2_key("user-123", "../clip.mp4") == "users/user-123/clip.mp4"


def test_hybrid_guest_mode_allows_unauthenticated_when_not_strict(monkeypatch):
    monkeypatch.delenv("DV_REQUIRE_AUTH", raising=False)
    assert get_optional_user(None) is None


def test_strict_auth_mode_blocks_unauthenticated(monkeypatch):
    monkeypatch.setenv("DV_REQUIRE_AUTH", "true")
    with pytest.raises(HTTPException) as exc:
        get_optional_user(None)
    assert exc.value.status_code == 401


def test_storage_quota_enforcement():
    user = UserProfile(
        id="u-1",
        email="user@example.com",
        role="user",
        storage_used_bytes=520_000_000,
        storage_limit_bytes=524_288_000,  # 500 MB
        is_banned=False,
    )
    # 1 MB fits
    check_storage_quota(user, 1_000_000)
    # 10 MB exceeds 500 MB quota
    with pytest.raises(HTTPException) as exc:
        check_storage_quota(user, 10_000_000)
    assert exc.value.status_code == 413


def test_require_admin_guard():
    regular = UserProfile(id="u-1", email="u@test.com", role="user")
    admin = UserProfile(id="a-1", email="a@test.com", role="admin")
    with pytest.raises(HTTPException) as exc:
        require_admin(regular)
    assert exc.value.status_code == 403
    assert require_admin(admin).role == "admin"
