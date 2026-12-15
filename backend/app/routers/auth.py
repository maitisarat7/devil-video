"""Authentication status and current user profile endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from app.config import (
    allow_first_admin_claim,
    auth_required_strict,
    get_admin_emails,
    r2_configured,
    supabase_configured,
)
from app.dependencies.auth import get_current_user, get_optional_user
from app.models import AuthSessionStatusResponse, UserProfile
from app.services import supabase_service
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


@router.post("/claim-admin", response_model=UserProfile)
def api_claim_admin(user: UserProfile = Depends(get_current_user)):
    """
    Promote the currently signed-in Supabase user to admin ONLY when:
    - Their email is in DV_ADMIN_EMAILS, OR
    - No admin exists in profiles yet and DV_ALLOW_FIRST_ADMIN_CLAIM=true.
    """
    if user.role == "admin":
        return user
    if not supabase_configured():
        raise HTTPException(
            status_code=503,
            detail="Supabase backend credentials are required to persist cloud admin role.",
        )

    is_allowlisted = bool(user.email and user.email.strip().lower() in get_admin_emails())
    if not is_allowlisted:
        if not allow_first_admin_claim():
            raise HTTPException(status_code=403, detail="Admin claim is disabled.")
        existing_admins = [u for u in supabase_service.list_profiles() if u.role == "admin"]
        if len(existing_admins) > 0:
            raise HTTPException(
                status_code=403,
                detail="An administrator already exists. Ask an existing admin to promote your account.",
            )

    return supabase_service.update_profile(user.id, role="admin")
