"""Persistence operations for account, project, media, and history records."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError

from app.config import (
    DEFAULT_STORAGE_LIMIT_BYTES,
    allow_first_admin_claim,
    get_admin_emails,
)
from app.database import session_scope
from app.db_models import (
    MediaAssetRecordDB,
    ProjectHistoryRecord,
    ProjectRecord,
    UserRecord,
    UserSessionRecord,
)
from app.models import (
    MediaAssetRecord,
    Project,
    ProjectHistoryEntry,
    ProjectSummary,
    UserProfile,
)


def _iso(value: Optional[datetime]) -> str:
    if value is None:
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def _profile(user: UserRecord) -> UserProfile:
    return UserProfile(
        id=user.id,
        email=user.email,
        role=user.role,
        storage_used_bytes=user.storage_used_bytes,
        storage_limit_bytes=user.storage_limit_bytes,
        is_banned=user.is_banned,
        created_at=_iso(user.created_at),
    )


def _asset(asset: MediaAssetRecordDB) -> MediaAssetRecord:
    return MediaAssetRecord(
        id=asset.id,
        user_id=asset.user_id,
        r2_key=asset.r2_key,
        original_name=asset.original_name,
        file_size_bytes=asset.file_size_bytes,
        mime_type=asset.mime_type,
        created_at=_iso(asset.created_at),
    )


def _admin_role(session, email: str, *, google_verified: bool = False) -> str:
    normalized_email = email.strip().lower()
    if google_verified and normalized_email in get_admin_emails():
        return "admin"
    if allow_first_admin_claim() and session.scalar(
        select(UserRecord.id).where(UserRecord.role == "admin").limit(1)
    ) is None:
        return "admin"
    return "user"


def create_password_user(email: str, password_hash: str) -> UserProfile:
    normalized_email = email.strip().lower()
    try:
        with session_scope() as session:
            if session.scalar(select(UserRecord.id).where(UserRecord.email == normalized_email)):
                raise ValueError("An account with this email already exists.")
            user = UserRecord(
                id=str(uuid4()),
                email=normalized_email,
                password_hash=password_hash,
                role=_admin_role(session, normalized_email),
                storage_limit_bytes=DEFAULT_STORAGE_LIMIT_BYTES,
            )
            session.add(user)
            session.flush()
            return _profile(user)
    except IntegrityError as exc:
        raise ValueError("An account with this email already exists.") from exc


def get_password_login(email: str) -> tuple[UserProfile, Optional[str]] | None:
    with session_scope() as session:
        user = session.scalar(
            select(UserRecord).where(UserRecord.email == email.strip().lower())
        )
        if user is None:
            return None
        return _profile(user), user.password_hash


def get_or_create_google_user(google_sub: str, email: str) -> UserProfile:
    normalized_email = email.strip().lower()
    with session_scope() as session:
        user = session.scalar(
            select(UserRecord).where(UserRecord.google_sub == google_sub)
        )
        if user is None:
            user = session.scalar(
                select(UserRecord).where(UserRecord.email == normalized_email)
            )
            if user is not None and user.google_sub not in (None, google_sub):
                raise ValueError("This email is already linked to another Google account.")
            if user is None:
                user = UserRecord(
                    id=str(uuid4()),
                    email=normalized_email,
                    google_sub=google_sub,
                    role=_admin_role(session, normalized_email, google_verified=True),
                    storage_limit_bytes=DEFAULT_STORAGE_LIMIT_BYTES,
                )
                session.add(user)
            else:
                user.google_sub = google_sub
                if normalized_email in get_admin_emails():
                    user.role = "admin"
        session.flush()
        return _profile(user)


def get_profile(user_id: str) -> Optional[UserProfile]:
    with session_scope() as session:
        user = session.get(UserRecord, user_id)
        return _profile(user) if user else None


def has_google_identity(user_id: str) -> bool:
    with session_scope() as session:
        return (
            session.scalar(
                select(UserRecord.id)
                .where(UserRecord.id == user_id, UserRecord.google_sub.is_not(None))
                .limit(1)
            )
            is not None
        )


def get_user_by_session_hash(token_hash: str) -> Optional[UserProfile]:
    now = datetime.now(timezone.utc)
    with session_scope() as session:
        auth_session = session.get(UserSessionRecord, token_hash)
        if auth_session is None:
            return None
        expires_at = auth_session.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now:
            session.delete(auth_session)
            return None
        user = session.get(UserRecord, auth_session.user_id)
        return _profile(user) if user else None


def create_user_session(token_hash: str, user_id: str, expires_at: datetime) -> None:
    with session_scope() as session:
        if session.get(UserRecord, user_id) is None:
            raise FileNotFoundError(f"User {user_id!r} not found")
        session.add(
            UserSessionRecord(
                token_hash=token_hash,
                user_id=user_id,
                expires_at=expires_at,
            )
        )


def delete_user_session(token_hash: str) -> None:
    with session_scope() as session:
        session.execute(
            delete(UserSessionRecord).where(UserSessionRecord.token_hash == token_hash)
        )


def delete_user_account(user_id: str) -> None:
    with session_scope() as session:
        session.execute(delete(UserRecord).where(UserRecord.id == user_id))


def list_profiles() -> list[UserProfile]:
    with session_scope() as session:
        users = session.scalars(
            select(UserRecord).order_by(UserRecord.created_at.desc())
        ).all()
        return [_profile(user) for user in users]


def update_profile(
    user_id: str,
    *,
    role: Optional[str] = None,
    is_banned: Optional[bool] = None,
    storage_limit_bytes: Optional[int] = None,
) -> UserProfile:
    with session_scope() as session:
        user = session.get(UserRecord, user_id)
        if user is None:
            raise FileNotFoundError(f"Profile {user_id!r} not found")
        if role is not None:
            user.role = role
        if is_banned is not None:
            user.is_banned = is_banned
        if storage_limit_bytes is not None:
            user.storage_limit_bytes = storage_limit_bytes
        session.flush()
        return _profile(user)


def adjust_profile_storage(user_id: str, delta_bytes: int) -> int:
    with session_scope() as session:
        user = session.get(UserRecord, user_id)
        if user is None:
            raise FileNotFoundError(f"Profile {user_id!r} not found")
        user.storage_used_bytes = max(0, user.storage_used_bytes + delta_bytes)
        session.flush()
        return user.storage_used_bytes


def list_user_projects(user_id: str) -> list[ProjectSummary]:
    with session_scope() as session:
        rows = session.scalars(
            select(ProjectRecord)
            .where(ProjectRecord.user_id == user_id)
            .order_by(ProjectRecord.updated_at.desc())
        ).all()
        summaries: list[ProjectSummary] = []
        for row in rows:
            project = Project.model_validate(
                {**(row.timeline_data or {}), "id": row.id, "name": row.title}
            )
            summaries.append(
                ProjectSummary(
                    id=project.id,
                    name=project.name,
                    updated_at=_iso(row.updated_at),
                    duration=project.metadata.duration,
                    caption_count=len(project.captions),
                    silence_removed=project.silence_removed,
                    is_demo=project.is_demo,
                )
            )
        return summaries


def count_all_projects() -> int:
    with session_scope() as session:
        return len(session.scalars(select(ProjectRecord.id)).all())


def upsert_user_project(project: Project, user_id: str) -> Project:
    with session_scope() as session:
        row = session.get(ProjectRecord, project.id)
        if row is not None and row.user_id != user_id:
            raise PermissionError("Project belongs to another account.")
        if row is None:
            row = ProjectRecord(
                id=project.id,
                user_id=user_id,
                title=project.name,
                timeline_data=project.model_dump(mode="json"),
            )
            session.add(row)
        else:
            row.title = project.name
            row.timeline_data = project.model_dump(mode="json")
            row.updated_at = datetime.now(timezone.utc)
        session.flush()
        return project


def record_project_history(project: Project, user_id: str) -> None:
    snapshot = project.model_dump(mode="json")
    cutoff = datetime.now(timezone.utc) - timedelta(days=183)
    with session_scope() as session:
        latest = session.scalar(
            select(ProjectHistoryRecord)
            .where(
                ProjectHistoryRecord.user_id == user_id,
                ProjectHistoryRecord.project_id == project.id,
            )
            .order_by(ProjectHistoryRecord.created_at.desc())
            .limit(1)
        )
        if latest and latest.timeline_data == snapshot:
            return
        session.add(
            ProjectHistoryRecord(
                id=str(uuid4()),
                project_id=project.id,
                user_id=user_id,
                project_title=project.name,
                timeline_data=snapshot,
            )
        )
        session.execute(
            delete(ProjectHistoryRecord).where(
                ProjectHistoryRecord.user_id == user_id,
                ProjectHistoryRecord.created_at < cutoff,
            ).execution_options(synchronize_session=False)
        )


def list_user_project_history(user_id: str) -> list[ProjectHistoryEntry]:
    cutoff = datetime.now(timezone.utc) - timedelta(days=183)
    with session_scope() as session:
        rows = session.scalars(
            select(ProjectHistoryRecord)
            .where(
                ProjectHistoryRecord.user_id == user_id,
                ProjectHistoryRecord.created_at >= cutoff,
            )
            .order_by(ProjectHistoryRecord.created_at.desc())
        ).all()
        return [
            ProjectHistoryEntry(
                id=row.id,
                project_id=row.project_id,
                project_title=row.project_title,
                created_at=_iso(row.created_at),
            )
            for row in rows
        ]


def restore_user_project_history(revision_id: str, user_id: str) -> Optional[Project]:
    with session_scope() as session:
        revision = session.scalar(
            select(ProjectHistoryRecord).where(
                ProjectHistoryRecord.id == revision_id,
                ProjectHistoryRecord.user_id == user_id,
            )
        )
        if revision is None:
            return None
        project = Project.model_validate(revision.timeline_data)
        if project.id != revision.project_id:
            raise ValueError("History snapshot project ID does not match its record.")
        current = session.get(ProjectRecord, project.id)
        if current is None or current.user_id != user_id:
            return None
        current.title = project.name
        current.timeline_data = project.model_dump(mode="json")
        current.updated_at = datetime.now(timezone.utc)
        session.add(
            ProjectHistoryRecord(
                id=str(uuid4()),
                project_id=project.id,
                user_id=user_id,
                project_title=project.name,
                timeline_data=project.model_dump(mode="json"),
            )
        )
        return project


def list_user_project_files(user_id: str) -> set[str]:
    with session_scope() as session:
        projects = session.scalars(
            select(ProjectRecord).where(ProjectRecord.user_id == user_id)
        ).all()
        assets = session.scalars(
            select(MediaAssetRecordDB.r2_key).where(MediaAssetRecordDB.user_id == user_id)
        ).all()

    filenames: set[str] = {Path(key).name for key in assets}
    for row in projects:
        if row.id:
            filenames.add(f"{row.id}_export.srt")
        data = row.timeline_data or {}
        for field in ("source_filename", "active_filename", "last_export_filename"):
            value = data.get(field)
            if isinstance(value, str) and value:
                filenames.add(Path(value).name)
        for field in ("clips", "voiceovers", "music_tracks", "overlays"):
            for item in data.get(field) or []:
                value = item.get("filename") if isinstance(item, dict) else None
                if isinstance(value, str) and value:
                    filenames.add(Path(value).name)
    return filenames


def get_user_project(project_id: str, user_id: str) -> Optional[Project]:
    with session_scope() as session:
        row = session.scalar(
            select(ProjectRecord).where(
                ProjectRecord.id == project_id,
                ProjectRecord.user_id == user_id,
            )
        )
        if row is None:
            return None
        return Project.model_validate(
            {**(row.timeline_data or {}), "id": row.id, "name": row.title}
        )


def delete_user_project(project_id: str, user_id: str) -> None:
    with session_scope() as session:
        session.execute(
            delete(ProjectRecord).where(
                ProjectRecord.id == project_id,
                ProjectRecord.user_id == user_id,
            )
        )


def delete_user_projects(user_id: str) -> None:
    with session_scope() as session:
        session.execute(delete(ProjectRecord).where(ProjectRecord.user_id == user_id))


def record_media_asset(
    user_id: str,
    r2_key: str,
    file_size_bytes: int,
    mime_type: str,
    original_name: str = "",
) -> MediaAssetRecord:
    with session_scope() as session:
        existing = session.scalar(
            select(MediaAssetRecordDB).where(MediaAssetRecordDB.r2_key == r2_key)
        )
        if existing is not None:
            raise ValueError("This media asset is already registered.")
        reservation = session.execute(
            update(UserRecord)
            .where(
                UserRecord.id == user_id,
                UserRecord.storage_used_bytes + file_size_bytes
                <= UserRecord.storage_limit_bytes,
            )
            .values(storage_used_bytes=UserRecord.storage_used_bytes + file_size_bytes)
        )
        if reservation.rowcount == 0:
            if session.get(UserRecord, user_id) is None:
                raise FileNotFoundError(f"Profile {user_id!r} not found")
            raise ValueError("Storage quota exceeded.")
        asset = MediaAssetRecordDB(
            id=str(uuid4()),
            user_id=user_id,
            r2_key=r2_key,
            original_name=original_name,
            file_size_bytes=file_size_bytes,
            mime_type=mime_type,
        )
        session.add(asset)
        session.flush()
        return _asset(asset)


def list_media_assets(user_id: Optional[str] = None) -> list[MediaAssetRecord]:
    with session_scope() as session:
        query = select(MediaAssetRecordDB).order_by(MediaAssetRecordDB.created_at.desc())
        if user_id:
            query = query.where(MediaAssetRecordDB.user_id == user_id)
        return [_asset(asset) for asset in session.scalars(query).all()]


def delete_media_asset(asset_id: str) -> Optional[MediaAssetRecord]:
    with session_scope() as session:
        asset = session.get(MediaAssetRecordDB, asset_id)
        if asset is None:
            return None
        row = _asset(asset)
        user = session.get(UserRecord, asset.user_id)
        if user is not None:
            user.storage_used_bytes = max(0, user.storage_used_bytes - asset.file_size_bytes)
        session.delete(asset)
        return row


def delete_user_media_assets(user_id: str) -> None:
    with session_scope() as session:
        assets = session.scalars(
            select(MediaAssetRecordDB).where(MediaAssetRecordDB.user_id == user_id)
        ).all()
        user = session.get(UserRecord, user_id)
        if user is not None:
            user.storage_used_bytes = max(
                0, user.storage_used_bytes - sum(asset.file_size_bytes for asset in assets)
            )
        session.execute(
            delete(MediaAssetRecordDB).where(MediaAssetRecordDB.user_id == user_id)
        )
