"""Authentication, database persistence, quota, R2, and admin guard tests."""

from __future__ import annotations

import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import auth_required_strict
from app import database
from app.dependencies.auth import check_storage_quota, require_admin
from app.models import FeatureFlagsPatch, OverlayItem, Project, UserProfile, VideoClipItem
from app.routers.admin import R2_GLOBAL_QUOTA_BYTES
from app.routers import auth as auth_router_module
from app.routers import stock_videos as stock_videos_router_module
from app.routers.auth import router as auth_router
from app.routers.projects import router as projects_router
from app.routers.stock_videos import router as stock_videos_router
from app.services import feature_flags
from app.services.r2_service import build_r2_key


@pytest.fixture
def auth_client(tmp_path, monkeypatch):
    previous_url = database.engine.url.render_as_string(hide_password=False)
    test_url = f"sqlite:///{(tmp_path / 'test-auth.sqlite3').as_posix()}"
    database.configure_database(test_url)
    database.initialize_database()
    monkeypatch.setenv("DV_ADMIN_EMAILS", "")
    monkeypatch.setenv("DV_ALLOW_FIRST_ADMIN_CLAIM", "false")
    app = FastAPI()
    app.include_router(auth_router)
    app.include_router(projects_router)
    app.include_router(stock_videos_router)
    with TestClient(app) as client:
        yield client
    database.configure_database(previous_url)


def test_build_r2_key_uses_user_scoped_prefix():
    assert build_r2_key("user-123", "../clip.mp4") == "users/user-123/clip.mp4"


def test_r2_global_quota_is_10gb():
    assert R2_GLOBAL_QUOTA_BYTES == 10 * 1024 * 1024 * 1024


def test_feature_flags_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(feature_flags, "FLAGS_FILE", tmp_path / "flags.json")
    initial = feature_flags.get_feature_flags()
    assert initial.free_user_server_export_enabled is False

    updated = feature_flags.update_feature_flags(
        FeatureFlagsPatch(free_user_whisper_enabled=False, free_user_server_export_enabled=True)
    )
    assert updated.free_user_whisper_enabled is False
    assert updated.free_user_server_export_enabled is True
    assert feature_flags.get_feature_flags().free_user_whisper_enabled is False


def test_auth_is_required_when_no_session_is_provided():
    assert auth_required_strict()
    from app.dependencies.auth import get_current_user

    with pytest.raises(HTTPException) as exc:
        get_current_user(None)
    assert exc.value.status_code == 401


def test_email_password_auth_uses_persistent_database_session(auth_client):
    registered = auth_client.post(
        "/api/auth/register",
        json={"email": "PERSON@example.com", "password": "valid-password-123"},
    )
    assert registered.status_code == 201
    assert registered.json()["email"] == "person@example.com"
    assert "httponly" in registered.headers["set-cookie"].lower()

    status = auth_client.get("/api/auth/me")
    assert status.status_code == 200
    assert status.json()["authenticated"] is True
    assert status.json()["profile"]["email"] == "person@example.com"

    assert auth_client.post("/api/auth/logout").status_code == 200
    assert auth_client.get("/api/auth/me").json()["authenticated"] is False
    assert auth_client.post(
        "/api/auth/login",
        json={"email": "person@example.com", "password": "valid-password-123"},
    ).status_code == 200


def test_password_auth_rejects_duplicate_registration_and_wrong_password(auth_client):
    credentials = {"email": "person@example.com", "password": "valid-password-123"}
    assert auth_client.post("/api/auth/register", json=credentials).status_code == 201
    assert auth_client.post("/api/auth/register", json=credentials).status_code == 409
    auth_client.post("/api/auth/logout")
    response = auth_client.post(
        "/api/auth/login",
        json={"email": credentials["email"], "password": "incorrect-password"},
    )
    assert response.status_code == 401


def test_email_allowlist_does_not_grant_admin_without_verified_google_login(
    auth_client, monkeypatch
):
    monkeypatch.setenv("DV_ADMIN_EMAILS", "person@example.com")
    response = auth_client.post(
        "/api/auth/register",
        json={"email": "person@example.com", "password": "valid-password-123"},
    )
    assert response.status_code == 201
    assert response.json()["role"] == "user"
    assert auth_client.post("/api/auth/claim-admin").status_code == 403


def test_google_oauth_requires_state_and_verified_google_email(auth_client, monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-client")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "test-secret")
    monkeypatch.setenv(
        "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback"
    )
    monkeypatch.setenv("FRONTEND_URL", "http://localhost:5173")
    monkeypatch.setenv("DV_ADMIN_EMAILS", "google@example.com")

    class MockResponse:
        def __init__(self, payload):
            self.payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self.payload

    class MockGoogleClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def post(self, _url, data):
            assert data["code_verifier"]
            return MockResponse({"access_token": "google-access-token"})

        def get(self, _url, headers):
            assert headers["Authorization"] == "Bearer google-access-token"
            return MockResponse(
                {
                    "sub": "google-subject",
                    "email": "google@example.com",
                    "email_verified": True,
                }
            )

    monkeypatch.setattr(auth_router_module.httpx, "Client", MockGoogleClient)
    start = auth_client.get("/api/auth/google/login", follow_redirects=False)
    assert start.status_code == 302
    query = parse_qs(urlparse(start.headers["location"]).query)
    assert query["code_challenge_method"] == ["S256"]
    assert "httponly" in start.headers["set-cookie"].lower()

    callback = auth_client.get(
        "/api/auth/google/callback",
        params={"code": "authorization-code", "state": query["state"][0]},
        follow_redirects=False,
    )
    assert callback.status_code == 303
    assert "auth_success=google" in callback.headers["location"]
    profile = auth_client.get("/api/auth/me").json()["profile"]
    assert profile["email"] == "google@example.com"
    assert profile["role"] == "admin"


def test_projects_and_history_are_private_to_the_signed_in_user(auth_client):
    first_user = {"email": "first@example.com", "password": "valid-password-123"}
    second_user = {"email": "second@example.com", "password": "valid-password-456"}
    assert auth_client.post("/api/auth/register", json=first_user).status_code == 201
    created = auth_client.post("/api/projects/blank", json={"name": "Private edit"})
    assert created.status_code == 200
    project_id = created.json()["id"]
    assert auth_client.get(f"/api/projects/{project_id}").status_code == 200
    history = auth_client.get("/api/auth/history")
    assert history.status_code == 200
    assert len(history.json()) == 1
    initial_revision = history.json()[0]["id"]

    updated = auth_client.patch(
        f"/api/projects/{project_id}",
        json={
            "name": "Changed edit",
            "clips": [
                {
                    "id": "pixabay-clip",
                    "label": "Stock footage",
                    "filename": "",
                    "source_url": "https://cdn.pixabay.com/video/sample.mp4",
                    "start": 0,
                    "duration": 5,
                    "source_duration": 5,
                }
            ],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["clips"][0]["source_url"] == "https://cdn.pixabay.com/video/sample.mp4"
    assert auth_client.get(f"/api/projects/{project_id}").json()["clips"][0]["source_url"] == (
        "https://cdn.pixabay.com/video/sample.mp4"
    )
    assert len(auth_client.get("/api/auth/history").json()) == 2
    restored = auth_client.post(f"/api/auth/history/{initial_revision}/restore")
    assert restored.status_code == 200
    assert restored.json()["name"] == "Private edit"

    auth_client.post("/api/auth/logout")
    assert auth_client.post("/api/auth/register", json=second_user).status_code == 201
    assert auth_client.get(f"/api/projects/{project_id}").status_code == 404
    assert auth_client.get("/api/auth/history").json() == []


def test_pixabay_stock_video_search_is_server_side_and_safesearch_enabled(
    auth_client, monkeypatch
):
    monkeypatch.setenv("PIXABAY_API_KEY", "server-only-test-key")
    assert auth_client.post(
        "/api/auth/register",
        json={"email": "stock@example.com", "password": "valid-password-123"},
    ).status_code == 201
    requested = {}

    class MockResponse:
        status_code = 200

        def raise_for_status(self):
            return None

        def json(self):
            return {
                "total": 1,
                "totalHits": 1,
                "hits": [
                    {
                        "id": 123,
                        "tags": "ocean, waves",
                        "duration": 8,
                        "pageURL": "https://pixabay.com/videos/ocean-123/",
                        "user": "creator",
                        "videos": {
                            "medium": {
                                "url": "https://cdn.pixabay.com/video/ocean.mp4",
                                "thumbnail": "https://cdn.pixabay.com/video/ocean.jpg",
                                "width": 1280,
                                "height": 720,
                            }
                        },
                    }
                ],
            }

    def fake_get(url, *, params, timeout):
        requested.update(url=url, params=params, timeout=timeout)
        return MockResponse()

    monkeypatch.setattr(stock_videos_router_module.httpx, "get", fake_get)
    response = auth_client.get("/api/stock-videos", params={"q": "ocean", "page": 2})
    assert response.status_code == 200
    assert requested["url"] == stock_videos_router_module.PIXABAY_VIDEO_API
    assert requested["params"]["key"] == "server-only-test-key"
    assert requested["params"]["safesearch"] == "true"
    assert requested["params"]["page"] == 2
    assert response.json()["videos"][0]["video_url"] == (
        "https://cdn.pixabay.com/video/ocean.mp4"
    )
    assert "server-only-test-key" not in response.text


def test_pixabay_stock_search_requires_configuration_and_authentication(
    auth_client, monkeypatch
):
    monkeypatch.setenv("PIXABAY_API_KEY", "")
    assert auth_client.get("/api/stock-videos").status_code == 401
    assert auth_client.post(
        "/api/auth/register",
        json={"email": "stock@example.com", "password": "valid-password-123"},
    ).status_code == 201
    response = auth_client.get("/api/stock-videos")
    assert response.status_code == 503
    assert "PIXABAY_API_KEY" in response.json()["detail"]


def test_video_overlays_are_valid_project_media():
    overlay = OverlayItem(
        id="overlay-video",
        kind="video",
        label="Background video",
        filename="background.mp4",
    )
    assert overlay.kind == "video"


def test_timeline_speed_curves_and_overlay_keyframes_persist_in_project_schema():
    clip = VideoClipItem(
        id="clip-1",
        label="Clip",
        duration=4,
        speed_curve=[
            {"position": 0, "speed": 0.5},
            {"position": 1, "speed": 2},
        ],
    )
    overlay = OverlayItem(
        id="overlay-1",
        keyframes=[
            {"time": 0, "x": 20, "y": 30, "width": 40, "opacity": 1, "rotation": 0},
            {"time": 2, "x": 80, "y": 60, "width": 60, "opacity": 0.5, "rotation": 30},
        ],
    )
    project = Project(
        id="project-1",
        name="Timeline controls",
        created_at="2025-01-01T00:00:00Z",
        updated_at="2025-01-01T00:00:00Z",
        source_filename="",
        active_filename="",
        clips=[clip],
        overlays=[overlay],
    )

    snapshot = project.model_dump(mode="json")
    assert snapshot["clips"][0]["speed_curve"][1]["speed"] == 2
    assert snapshot["overlays"][0]["keyframes"][1]["rotation"] == 30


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
