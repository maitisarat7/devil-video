"""Configuration and Windows-friendly binary/font discovery for Devil Video."""

from __future__ import annotations

import importlib.util
import os
import shutil
import sys
from pathlib import Path
from typing import Optional

# Resolve project root: .../devil-video (or executable directory when frozen as .exe)
IS_FROZEN = getattr(sys, "frozen", False)
if IS_FROZEN:
    BACKEND_DIR = Path(sys.executable).resolve().parent
    ROOT_DIR = BACKEND_DIR
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", BACKEND_DIR))
else:
    BACKEND_DIR = Path(__file__).resolve().parent.parent
    ROOT_DIR = BACKEND_DIR.parent
    BUNDLE_DIR = ROOT_DIR

try:
    from dotenv import load_dotenv

    load_dotenv(ROOT_DIR / ".env")
    load_dotenv(BACKEND_DIR / ".env")
except Exception:
    pass

DEFAULT_STORAGE_LIMIT_BYTES = 524_288_000  # 500 MB free quota

UPLOADS_DIR = Path(os.environ.get("DV_UPLOADS_DIR", ROOT_DIR / "uploads"))
OUTPUTS_DIR = Path(os.environ.get("DV_OUTPUTS_DIR", ROOT_DIR / "outputs"))
PROJECTS_DIR = Path(os.environ.get("DV_PROJECTS_DIR", ROOT_DIR / "projects"))

IS_WINDOWS = os.name == "nt"


def ensure_directories() -> None:
    """Ensure local storage folders exist."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)


def _windows_candidate_dirs() -> list[Path]:
    """Common installation locations for FFmpeg and CLI tools on Windows."""
    if not IS_WINDOWS:
        return []
    candidates: list[Path] = [
        Path(r"C:\ffmpeg\bin"),
        Path(r"C:\Program Files\ffmpeg\bin"),
        Path(r"C:\ProgramData\chocolatey\bin"),
        Path.home() / "scoop" / "shims",
    ]
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        winget_dir = Path(local_app_data) / "Microsoft" / "WinGet" / "Packages"
        if winget_dir.exists():
            for pkg_dir in winget_dir.glob("*FFmpeg*"):
                for bin_dir in pkg_dir.glob("**/bin"):
                    candidates.append(bin_dir)
    return candidates


def find_binary(name: str, env_var: str) -> Optional[str]:
    """Locate an executable via env var, PATH, or common Windows directories."""
    explicit = os.environ.get(env_var)
    if explicit and Path(explicit).is_file():
        return str(Path(explicit).resolve())

    on_path = shutil.which(name)
    if on_path:
        return on_path

    exe_name = f"{name}.exe" if IS_WINDOWS and not name.endswith(".exe") else name
    for directory in _windows_candidate_dirs():
        candidate = directory / exe_name
        if candidate.is_file():
            return str(candidate)
    return None


def find_ffmpeg() -> Optional[str]:
    return find_binary("ffmpeg", "FFMPEG_PATH")


def find_ffprobe() -> Optional[str]:
    return find_binary("ffprobe", "FFPROBE_PATH")


def find_auto_editor() -> Optional[str]:
    explicit = os.environ.get("AUTO_EDITOR_PATH")
    if explicit and Path(explicit).is_file():
        return str(Path(explicit).resolve())
    on_path = shutil.which("auto-editor")
    if on_path:
        return on_path
    # Check inside the active Python environment's Scripts/bin folder
    scripts_dir = Path(sys.executable).parent
    exe_name = "auto-editor.exe" if IS_WINDOWS else "auto-editor"
    candidate = scripts_dir / exe_name
    if candidate.is_file():
        return str(candidate)
    return None


def has_faster_whisper() -> bool:
    return importlib.util.find_spec("faster_whisper") is not None


def get_fonts_dir() -> Optional[Path]:
    """Return the system fonts directory containing Bengali-capable fonts."""
    if IS_WINDOWS:
        win_fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
        if win_fonts.exists():
            return win_fonts
    for linux_dir in (Path("/usr/share/fonts"), Path.home() / ".local" / "share" / "fonts"):
        if linux_dir.exists():
            return linux_dir
    return None


def detect_bengali_fonts() -> list[dict[str, str]]:
    """Detect available Bengali-capable fonts for preview & FFmpeg libass burn-in."""
    fonts_dir = get_fonts_dir()
    known = [
        ("Nirmala UI", ["Nirmala.ttc", "NirmalaB.ttf", "NirmalaS.ttf"]),
        ("Noto Sans Bengali", ["NotoSansBengali-Regular.ttf", "NotoSansBengali-Bold.ttf"]),
        ("Kalpurush", ["kalpurush.ttf", "Kalpurush.ttf"]),
        ("SolaimanLipi", ["SolaimanLipi.ttf"]),
        ("Vrinda", ["vrinda.ttf", "Vrinda.ttf"]),
    ]
    available: list[dict[str, str]] = []
    if fonts_dir and fonts_dir.exists():
        for family, filenames in known:
            matched = next((fonts_dir / fn for fn in filenames if (fonts_dir / fn).exists()), None)
            if matched:
                available.append({"family": family, "path": str(matched), "bengali_ready": "true"})

    if not available:
        available.append({"family": "Nirmala UI" if IS_WINDOWS else "Noto Sans Bengali", "path": "", "bengali_ready": "fallback"})

    # Add general fallback fonts for English/universal subtitles
    for universal in ("Segoe UI", "Arial", "Inter"):
        if not any(f["family"] == universal for f in available):
            available.append({"family": universal, "path": "", "bengali_ready": "false"})
    return available


def subprocess_kwargs() -> dict:
    """Return Windows-safe subprocess options (suppress console popups, UTF-8)."""
    kwargs: dict = {}
    if IS_WINDOWS and hasattr(os, "name"):
        import subprocess

        create_no_window = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        if create_no_window:
            kwargs["creationflags"] = create_no_window
    return kwargs


def get_google_oauth_settings() -> dict[str, str]:
    api_url = os.environ.get("PUBLIC_API_URL", "http://localhost:8000").strip().rstrip("/")
    return {
        "client_id": os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
        "client_secret": os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(),
        "redirect_uri": os.environ.get(
            "GOOGLE_REDIRECT_URI",
            f"{api_url}/api/auth/google/callback",
        ).strip(),
        "frontend_url": os.environ.get("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/"),
    }


def google_oauth_configured() -> bool:
    cfg = get_google_oauth_settings()
    return bool(cfg["client_id"] and cfg["client_secret"] and cfg["redirect_uri"])


def get_auth_cookie_settings() -> dict[str, str | int | bool]:
    production = os.environ.get("ENVIRONMENT", "development").strip().lower() == "production"
    try:
        max_age = max(60, int(os.environ.get("AUTH_SESSION_MAX_AGE_SECONDS", str(10 * 365 * 24 * 60 * 60))))
    except ValueError as exc:
        raise ValueError("AUTH_SESSION_MAX_AGE_SECONDS must be an integer.") from exc
    secure_value = os.environ.get("AUTH_COOKIE_SECURE", "true" if production else "false").strip().lower()
    if secure_value not in ("1", "true", "yes", "0", "false", "no"):
        raise ValueError("AUTH_COOKIE_SECURE must be a boolean value.")
    same_site = os.environ.get("AUTH_COOKIE_SAMESITE", "lax").strip().lower()
    if same_site not in ("lax", "strict", "none"):
        raise ValueError("AUTH_COOKIE_SAMESITE must be 'lax', 'strict', or 'none'.")
    secure = secure_value in ("1", "true", "yes")
    if same_site == "none" and not secure:
        raise ValueError("AUTH_COOKIE_SAMESITE='none' requires AUTH_COOKIE_SECURE=true.")
    return {
        "name": os.environ.get("AUTH_COOKIE_NAME", "dv_session").strip() or "dv_session",
        "max_age": max_age,
        "secure": secure,
        "same_site": same_site,
    }


def get_r2_settings() -> dict[str, str]:
    return {
        "account_id": os.environ.get("R2_ACCOUNT_ID", "").strip(),
        "access_key_id": os.environ.get("R2_ACCESS_KEY_ID", "").strip(),
        "secret_access_key": os.environ.get("R2_SECRET_ACCESS_KEY", "").strip(),
        "bucket_name": os.environ.get("R2_BUCKET_NAME", "devil-video-media").strip(),
        "public_url": os.environ.get("R2_PUBLIC_URL", "").strip().rstrip("/"),
    }


def r2_configured() -> bool:
    cfg = get_r2_settings()
    return bool(cfg["account_id"] and cfg["access_key_id"] and cfg["secret_access_key"] and cfg["bucket_name"])


def auth_required_strict() -> bool:
    return True


def get_admin_emails() -> set[str]:
    raw = os.environ.get("DV_ADMIN_EMAILS", "")
    return {e.strip().lower() for e in raw.split(",") if e.strip()}


def allow_first_admin_claim() -> bool:
    return os.environ.get("DV_ALLOW_FIRST_ADMIN_CLAIM", "false").strip().lower() in ("1", "true", "yes")
