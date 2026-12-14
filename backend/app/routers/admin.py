"""Admin dashboard endpoints: user management, ban/unban, storage quotas, and R2 media cleanup."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from app.config import supabase_configured
from app.dependencies.auth import require_admin
from app.models import (
    AdminOverviewResponse,
    AdminUserPatch,
    FeatureFlagsConfig,
    FeatureFlagsPatch,
    MediaAssetRecord,
    UserProfile,
)
from app.services import feature_flags, r2_service, supabase_service

router = APIRouter(prefix="/api/admin", tags=["admin"])
R2_GLOBAL_QUOTA_BYTES = 10 * 1024 * 1024 * 1024  # 10 GB


def _ensure_cloud_ready():
    if not supabase_configured():
        raise HTTPException(
            status_code=503,
            detail="Supabase credentials are not configured on the backend.",
        )


@router.get("/overview", response_model=AdminOverviewResponse)
def api_admin_overview(_admin: UserProfile = Depends(require_admin)):
    _ensure_cloud_ready()
    users = supabase_service.list_profiles()
    assets = supabase_service.list_media_assets()
    total_projects = supabase_service.count_all_projects()
    total_storage = sum(u.storage_used_bytes for u in users)
    return AdminOverviewResponse(
        total_users=len(users),
        total_projects=total_projects,
        total_assets=len(assets),
        total_storage_used_bytes=total_storage,
        r2_global_quota_bytes=R2_GLOBAL_QUOTA_BYTES,
        feature_flags=feature_flags.get_feature_flags(),
        users=users,
    )


@router.patch("/users/{user_id}", response_model=UserProfile)
def api_admin_update_user(
    user_id: str,
    payload: AdminUserPatch,
    _admin: UserProfile = Depends(require_admin),
):
    _ensure_cloud_ready()
    try:
        return supabase_service.update_profile(
            user_id,
            role=payload.role,
            is_banned=payload.is_banned,
            storage_limit_bytes=payload.storage_limit_bytes,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/assets", response_model=list[MediaAssetRecord])
def api_admin_list_assets(
    sort_by: Literal["size_desc", "newest"] = "size_desc",
    _admin: UserProfile = Depends(require_admin),
):
    _ensure_cloud_ready()
    assets = supabase_service.list_media_assets()
    if sort_by == "size_desc":
        assets.sort(key=lambda a: a.file_size_bytes, reverse=True)
    return assets


@router.post("/assets/cleanup-orphans")
def api_admin_cleanup_orphans(_admin: UserProfile = Depends(require_admin)):
    """Delete R2 objects & DB records belonging to banned users or missing profiles."""
    _ensure_cloud_ready()
    users = supabase_service.list_profiles()
    valid_active_ids = {u.id for u in users if not u.is_banned}
    assets = supabase_service.list_media_assets()

    deleted_ids: list[str] = []
    freed_bytes = 0
    for asset in assets:
        if asset.user_id not in valid_active_ids:
            deleted = supabase_service.delete_media_asset(asset.id)
            if deleted is not None:
                r2_service.delete_object_from_r2(deleted.r2_key)
                deleted_ids.append(asset.id)
                freed_bytes += deleted.file_size_bytes

    return {"deleted_count": len(deleted_ids), "freed_bytes": freed_bytes, "deleted_ids": deleted_ids}


@router.delete("/assets/{asset_id}")
def api_admin_delete_asset(
    asset_id: str,
    _admin: UserProfile = Depends(require_admin),
):
    _ensure_cloud_ready()
    deleted = supabase_service.delete_media_asset(asset_id)
    if deleted is None:
        raise HTTPException(status_code=404, detail="Media asset not found.")
    r2_deleted = r2_service.delete_object_from_r2(deleted.r2_key)
    return {"deleted": asset_id, "r2_key": deleted.r2_key, "r2_deleted": r2_deleted}


@router.get("/feature-flags", response_model=FeatureFlagsConfig)
def api_admin_get_feature_flags(_admin: UserProfile = Depends(require_admin)):
    return feature_flags.get_feature_flags()


@router.patch("/feature-flags", response_model=FeatureFlagsConfig)
def api_admin_update_feature_flags(
    payload: FeatureFlagsPatch,
    _admin: UserProfile = Depends(require_admin),
):
    return feature_flags.update_feature_flags(payload)
