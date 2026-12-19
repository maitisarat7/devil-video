"""Authenticated search proxy for Pixabay stock videos."""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from app.dependencies.auth import get_current_user
from app.models import StockVideoItem, StockVideosResponse

PIXABAY_VIDEO_API = "https://pixabay.com/api/videos/"
PIXABAY_CDN_HOST = "cdn.pixabay.com"

router = APIRouter(
    prefix="/api",
    tags=["stock-videos"],
    dependencies=[Depends(get_current_user)],
)


def _video_item(hit: dict[str, Any]) -> StockVideoItem | None:
    renditions = hit.get("videos")
    if not isinstance(renditions, dict):
        return None

    for quality in ("medium", "large", "small", "tiny"):
        rendition = renditions.get(quality)
        if not isinstance(rendition, dict):
            continue
        video_url = rendition.get("url")
        if not _is_pixabay_url(video_url, PIXABAY_CDN_HOST):
            continue
        video_id = hit.get("id")
        duration = hit.get("duration")
        if not isinstance(video_id, int) or not isinstance(duration, (int, float)):
            return None
        thumbnail_url = rendition.get("thumbnail")
        page_url = hit.get("pageURL")
        tags = hit.get("tags")
        user = hit.get("user")
        return StockVideoItem(
            id=video_id,
            tags=tags if isinstance(tags, str) else "Stock video",
            duration=max(0.2, float(duration)),
            thumbnail_url=(
                thumbnail_url if _is_pixabay_url(thumbnail_url, PIXABAY_CDN_HOST) else ""
            ),
            video_url=video_url,
            page_url=(
                page_url if _is_pixabay_url(page_url, "pixabay.com") else "https://pixabay.com/videos/"
            ),
            user=user if isinstance(user, str) else "Pixabay creator",
            width=_dimension(rendition.get("width")),
            height=_dimension(rendition.get("height")),
        )
    return None


def _is_pixabay_url(value: Any, hostname: str) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and parsed.hostname == hostname


def _dimension(value: Any) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else 0


@router.get("/stock-videos", response_model=StockVideosResponse)
def search_stock_videos(
    q: str = Query(default="", max_length=100),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=12, ge=3, le=50),
):
    api_key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Stock video search is unavailable because PIXABAY_API_KEY is not configured.",
        )

    try:
        response = httpx.get(
            PIXABAY_VIDEO_API,
            params={
                "key": api_key,
                "q": q.strip(),
                "page": page,
                "per_page": per_page,
                "safesearch": "true",
            },
            timeout=12.0,
        )
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        status_code = 503 if exc.response.status_code == 429 or exc.response.status_code >= 500 else 502
        raise HTTPException(
            status_code=status_code,
            detail="Pixabay could not complete the stock-video search.",
        ) from exc
    except (httpx.RequestError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Pixabay stock-video search is temporarily unavailable.",
        ) from exc

    if not isinstance(payload, dict) or not isinstance(payload.get("hits"), list):
        raise HTTPException(status_code=502, detail="Pixabay returned an invalid search response.")

    videos = [
        item
        for hit in payload["hits"]
        if isinstance(hit, dict)
        if (item := _video_item(hit)) is not None
    ]
    total = payload.get("total")
    total_hits = payload.get("totalHits")
    return StockVideosResponse(
        total=total if isinstance(total, int) else 0,
        total_hits=total_hits if isinstance(total_hits, int) else 0,
        page=page,
        per_page=per_page,
        videos=videos,
    )
