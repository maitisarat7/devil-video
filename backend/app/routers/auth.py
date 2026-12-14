"""Authentication status and current user profile endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends

from app.config import auth_required_strict, r2_configured, supabase_configured
from app.dependencies.auth import get_optional_user
from app.models import AuthSessionStatusResponse, UserProfile
from app.services.feature_flags import get_feature_flags

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/me", response_model=AuthSessionStatusResponse)
def api_auth_me(user: Optional[UserProfile] = Depends(get_optional_user)):
    """Return active user profile + quota + cloud configuration flags."""
    return AuthSessionStatusResponse(
        authenticated=user is not None,
        cloud_configured=supabase_configured(),
        r2_configured=r2_configured(),
        require_auth=auth_required_strict(),
        profile=user,
        feature_flags=get_feature_flags(),
    )
