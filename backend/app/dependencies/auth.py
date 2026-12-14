"""FastAPI Supabase JWT authentication, ban checks, storage quota, and admin guards."""

from __future__ import annotations

from typing import Optional

from fastapi import Depends, Header, HTTPException

from app.config import auth_required_strict, get_supabase_settings, supabase_configured
from app.models import UserProfile
from app.services import supabase_service


def verify_supabase_jwt(token: str) -> dict:
    """Verify a Supabase Auth Bearer JWT using SUPABASE_JWT_SECRET (HS256)."""
    cfg = get_supabase_settings()
    if not cfg["jwt_secret"]:
        raise HTTPException(
            status_code=503,
            detail="Supabase JWT secret is not configured on the server.",
        )
    try:
        import jwt
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail="PyJWT package is required on backend (pip install PyJWT).",
        ) from exc

    try:
        payload = jwt.decode(
            token,
            cfg["jwt_secret"],
            algorithms=["HS256"],
            audience="authenticated",
        )
        return payload
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid authentication token.") from exc


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[UserProfile]:
    """
    Hybrid auth dependency:
    - Returns UserProfile if a valid Supabase Bearer JWT is present.
    - Returns None in local/guest mode unless DV_REQUIRE_AUTH=true.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        if auth_required_strict():
            raise HTTPException(status_code=401, detail="Authentication required.")
        return None

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        if auth_required_strict():
            raise HTTPException(status_code=401, detail="Missing Bearer token.")
        return None

    claims = verify_supabase_jwt(token)
    user_id = str(claims.get("sub") or "")
    email = str(claims.get("email") or "")
    if not user_id:
        raise HTTPException(status_code=401, detail="Token missing subject claim.")

    if not supabase_configured():
        # JWT verified cleanly even if REST keys are partial
        return UserProfile(id=user_id, email=email, role="user")

    profile = supabase_service.get_or_create_profile(user_id, email)
    if profile.is_banned:
        raise HTTPException(status_code=403, detail="Your account has been suspended by an administrator.")
    return profile


def get_current_user(
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> UserProfile:
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in with Supabase to access this endpoint.")
    return user


def require_admin(
    user: UserProfile = Depends(get_current_user),
) -> UserProfile:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role required.")
    return user


def check_storage_quota(user: Optional[UserProfile], incoming_bytes: int) -> None:
    """Enforce per-user 500 MB (or admin-configured) storage limit on uploads."""
    if user is None:
        return
    if user.storage_used_bytes + incoming_bytes > user.storage_limit_bytes:
        limit_mb = round(user.storage_limit_bytes / (1024 * 1024), 1)
        used_mb = round(user.storage_used_bytes / (1024 * 1024), 1)
        raise HTTPException(
            status_code=413,
            detail=f"Storage quota exceeded ({used_mb} MB / {limit_mb} MB used). Contact admin or delete old assets.",
        )
