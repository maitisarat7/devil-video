"""Cloudflare R2 S3-compatible object storage helper."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

from app.config import get_r2_settings, r2_configured


def build_r2_key(user_id: str, filename: str) -> str:
    clean_name = Path(filename).name
    return f"users/{user_id}/{clean_name}"


def _create_s3_client():
    import boto3
    from botocore.config import Config

    cfg = get_r2_settings()
    endpoint = f"https://{cfg['account_id']}.r2.cloudflarestorage.com"
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=cfg["access_key_id"],
        aws_secret_access_key=cfg["secret_access_key"],
        config=Config(signature_version="s3v4"),
        region_name="auto",
    )


def upload_file_to_r2(local_path: Path, r2_key: str, mime_type: str = "application/octet-stream") -> Optional[str]:
    if not r2_configured():
        return None
    cfg = get_r2_settings()
    client = _create_s3_client()
    client.upload_file(
        str(local_path),
        cfg["bucket_name"],
        r2_key,
        ExtraArgs={"ContentType": mime_type},
    )
    if cfg["public_url"]:
        return f"{cfg['public_url']}/{r2_key}"
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": cfg["bucket_name"], "Key": r2_key},
        ExpiresIn=3600,
    )


def delete_object_from_r2(r2_key: str) -> bool:
    if not r2_configured():
        return False
    cfg = get_r2_settings()
    client = _create_s3_client()
    client.delete_object(Bucket=cfg["bucket_name"], Key=r2_key)
    return True
