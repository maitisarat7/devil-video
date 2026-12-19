"""Password and Google authentication with persistent database-backed sessions."""

from __future__ import annotations

import base64
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import urlencode

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse

from app.config import (
    OUTPUTS_DIR,
    UPLOADS_DIR,
    allow_first_admin_claim,
    get_admin_emails,
    get_auth_cookie_settings,
    get_google_oauth_settings,
    google_oauth_configured,
    r2_configured,
)
from app.dependencies.auth import get_current_user, get_optional_user
from app.models import (
    AuthSessionStatusResponse,
    MediaAssetRecord,
    PasswordAuthRequest,
    Project,
    ProjectHistoryEntry,
    UserProfile,
)
from app.services import database_service, r2_service
from app.services.feature_flags import get_feature_flags

router = APIRouter(prefix="/api/auth", tags=["auth"])
password_hasher = PasswordHasher()
GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _set_session_cookie(response: Response, user: UserProfile) -> None:
    settings = get_auth_cookie_settings()
    token = secrets.token_urlsafe(48)
    max_age = int(settings["max_age"])
    database_service.create_user_session(
        _token_hash(token),
        user.id,
        datetime.now(timezone.utc) + timedelta(seconds=max_age),
    )
    response.set_cookie(
        key=str(settings["name"]),
        value=token,
        max_age=max_age,
        httponly=True,
        secure=bool(settings["secure"]),
        samesite=str(settings["same_site"]),
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    settings = get_auth_cookie_settings()
    response.delete_cookie(
        key=str(settings["name"]),
        path="/",
        httponly=True,
        secure=bool(settings["secure"]),
        samesite=str(settings["same_site"]),
    )


def _oauth_redirect(error: Optional[str] = None) -> RedirectResponse:
    settings = get_google_oauth_settings()
    suffix = f"?auth_error={error}" if error else "?auth_success=google"
    response = RedirectResponse(f"{settings['frontend_url']}/{suffix}", status_code=303)
    response.delete_cookie("dv_google_state", path="/api/auth/google")
    response.delete_cookie("dv_google_verifier", path="/api/auth/google")
    return response


@router.get("/me", response_model=AuthSessionStatusResponse)
def api_auth_me(user: Optional[UserProfile] = Depends(get_optional_user)):
    return AuthSessionStatusResponse(
        authenticated=user is not None,
        database_configured=True,
        r2_configured=r2_configured(),
        require_auth=True,
        profile=user,
        feature_flags=get_feature_flags(),
    )


@router.post("/register", response_model=UserProfile, status_code=201)
def api_register(
    credentials: PasswordAuthRequest,
    response: Response,
):
    try:
        user = database_service.create_password_user(
            credentials.email,
            password_hasher.hash(credentials.password),
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    _set_session_cookie(response, user)
    return user


@router.post("/login", response_model=UserProfile)
def api_login(credentials: PasswordAuthRequest, response: Response):
    result = database_service.get_password_login(credentials.email)
    if result is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    user, password_hash = result
    if user.is_banned:
        raise HTTPException(status_code=403, detail="This account is disabled.")
    try:
        valid_password = bool(password_hash and password_hasher.verify(password_hash, credentials.password))
    except (VerifyMismatchError, VerificationError):
        valid_password = False
    if not valid_password:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    _set_session_cookie(response, user)
    return user


@router.post("/logout")
def api_logout(request: Request, response: Response):
    settings = get_auth_cookie_settings()
    token = request.cookies.get(str(settings["name"]))
    if token:
        database_service.delete_user_session(_token_hash(token))
    _clear_session_cookie(response)
    return {"logged_out": True}


@router.get("/google/login")
def api_google_login():
    if not google_oauth_configured():
        return _oauth_redirect("unconfigured")
    settings = get_google_oauth_settings()
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge_encoded = base64.urlsafe_b64encode(challenge).rstrip(b"=").decode("ascii")
    query = urlencode(
        {
            "client_id": settings["client_id"],
            "redirect_uri": settings["redirect_uri"],
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "code_challenge": challenge_encoded,
            "code_challenge_method": "S256",
            "access_type": "online",
        }
    )
    response = RedirectResponse(f"{GOOGLE_AUTHORIZE_URL}?{query}", status_code=302)
    cookie_settings = get_auth_cookie_settings()
    cookie_args = {
        "max_age": 600,
        "httponly": True,
        "secure": bool(cookie_settings["secure"]),
        "samesite": "lax",
        "path": "/api/auth/google",
    }
    response.set_cookie("dv_google_state", state, **cookie_args)
    response.set_cookie("dv_google_verifier", verifier, **cookie_args)
    return response


@router.get("/google/callback")
def api_google_callback(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
):
    if error or not code or not state:
        return _oauth_redirect("google")
    expected_state = request.cookies.get("dv_google_state", "")
    verifier = request.cookies.get("dv_google_verifier", "")
    if not expected_state or not secrets.compare_digest(expected_state, state) or not verifier:
        return _oauth_redirect("state")

    settings = get_google_oauth_settings()
    try:
        with httpx.Client(timeout=12.0) as client:
            token_response = client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": settings["client_id"],
                    "client_secret": settings["client_secret"],
                    "redirect_uri": settings["redirect_uri"],
                    "grant_type": "authorization_code",
                    "code_verifier": verifier,
                },
            )
            token_response.raise_for_status()
            token_data = token_response.json()
            if not isinstance(token_data, dict):
                return _oauth_redirect("google")
            access_token = token_data.get("access_token")
            if not isinstance(access_token, str) or not access_token:
                return _oauth_redirect("google")
            userinfo_response = client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            userinfo_response.raise_for_status()
            identity = userinfo_response.json()
    except (httpx.HTTPError, ValueError):
        return _oauth_redirect("google")

    if not isinstance(identity, dict):
        return _oauth_redirect("google")
    google_sub = identity.get("sub")
    email = identity.get("email")
    if (
        not isinstance(google_sub, str)
        or not google_sub
        or not isinstance(email, str)
        or identity.get("email_verified") is not True
    ):
        return _oauth_redirect("google")
    try:
        user = database_service.get_or_create_google_user(google_sub, email)
    except ValueError:
        return _oauth_redirect("google")
    if user.is_banned:
        return _oauth_redirect("google")
    response = _oauth_redirect()
    _set_session_cookie(response, user)
    return response


@router.get("/media", response_model=list[MediaAssetRecord])
def api_list_my_media(user: UserProfile = Depends(get_current_user)):
    return database_service.list_media_assets(user.id)


@router.get("/history", response_model=list[ProjectHistoryEntry])
def api_list_my_history(user: UserProfile = Depends(get_current_user)):
    return database_service.list_user_project_history(user.id)


@router.post("/history/{revision_id}/restore", response_model=Project)
def api_restore_my_history(
    revision_id: str,
    user: UserProfile = Depends(get_current_user),
):
    try:
        restored = database_service.restore_user_project_history(revision_id, user.id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if restored is None:
        raise HTTPException(status_code=404, detail="History revision not found.")
    return restored


@router.delete("/me")
def api_delete_my_account(
    response: Response,
    user: UserProfile = Depends(get_current_user),
):
    assets = database_service.list_media_assets(user.id)
    project_files = database_service.list_user_project_files(user.id)
    for asset in assets:
        if r2_configured():
            r2_service.delete_object_from_r2(asset.r2_key)
        project_files.add(Path(asset.r2_key).name)
    for root in (UPLOADS_DIR.resolve(), OUTPUTS_DIR.resolve()):
        for filename in project_files:
            local_path = (root / filename).resolve()
            if local_path.parent == root and local_path.is_file():
                local_path.unlink()
    database_service.delete_user_account(user.id)
    _clear_session_cookie(response)
    return {"deleted": True}


@router.post("/claim-admin", response_model=UserProfile)
def api_claim_admin(user: UserProfile = Depends(get_current_user)):
    if user.role == "admin":
        return user
    is_allowlisted = bool(user.email and user.email.strip().lower() in get_admin_emails())
    has_verified_admin_identity = is_allowlisted and database_service.has_google_identity(user.id)
    if not has_verified_admin_identity:
        if not allow_first_admin_claim():
            raise HTTPException(status_code=403, detail="Admin claim is disabled.")
        existing_admins = [profile for profile in database_service.list_profiles() if profile.role == "admin"]
        if existing_admins:
            raise HTTPException(
                status_code=403,
                detail="An administrator already exists. Ask an existing admin to promote your account.",
            )
    return database_service.update_profile(user.id, role="admin")
