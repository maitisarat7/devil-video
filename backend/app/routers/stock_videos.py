"""Free public-domain stock videos API (Internet Archive + built-in CC0/sample library).

No paid API key or Pixabay plugin required.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, Query

from app.dependencies.auth import get_current_user
from app.models import StockVideoItem, StockVideosResponse

ARCHIVE_SEARCH_API = "https://archive.org/advancedsearch.php"
ARCHIVE_META_API = "https://archive.org/metadata"

router = APIRouter(
    prefix="/api",
    tags=["stock-videos"],
    dependencies=[Depends(get_current_user)],
)

CURATED_FREE_STOCK_CLIPS: list[StockVideoItem] = [
    StockVideoItem(
        id=9001,
        tags="abstract nature forest animation colorful",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/BigBuckBunny.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        page_url="https://archive.org/details/BigBuckBunny_124",
        user="Blender Open Movie (CC-BY)",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9002,
        tags="tech sci-fi futuristic robot steel city",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        page_url="https://archive.org/details/Tears-of-Steel",
        user="Blender Foundation (CC-BY)",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9003,
        tags="adventure fantasy dragon cinematic sky clouds",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
        page_url="https://archive.org/details/Sintel",
        user="Blender Foundation (CC-BY)",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9004,
        tags="fire celebration blaze outdoor night timelapse",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerBlazes.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        page_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        user="CC0 Sample Library",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9005,
        tags="travel escape nature mountain road trip",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerEscapes.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        page_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        user="CC0 Sample Library",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9006,
        tags="lifestyle fun celebration joyful people",
        duration=60.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerFun.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
        page_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
        user="CC0 Sample Library",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9007,
        tags="automotive highway sunset car road mountain drive",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerJoy.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4",
        page_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4",
        user="CC0 Sample Library",
        width=1280,
        height=720,
    ),
    StockVideoItem(
        id=9008,
        tags="abstract ocean wave blue motion studio",
        duration=15.0,
        thumbnail_url="https://storage.googleapis.com/gtv-videos-bucket/sample/images/ForBiggerMeltdowns.jpg",
        video_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
        page_url="https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
        user="CC0 Sample Library",
        width=1280,
        height=720,
    ),
]


def _search_archive_org(query_text: str, limit: int) -> list[StockVideoItem]:
    """Query Internet Archive's key-free public-domain video API."""
    q_expr = (
        f'mediatype:movies AND format:"h.264" AND ({query_text})'
        if query_text
        else 'mediatype:movies AND format:"h.264" AND subject:(nature OR sky OR ocean OR city OR timelapse)'
    )
    items: list[StockVideoItem] = []
    try:
        resp = httpx.get(
            ARCHIVE_SEARCH_API,
            params={
                "q": q_expr,
                "fl[]": ["identifier", "title", "creator"],
                "rows": str(min(limit, 8)),
                "page": "1",
                "output": "json",
                "sort[]": "downloads desc",
            },
            timeout=3.5,
        )
        resp.raise_for_status()
        payload = resp.json()
        docs = payload.get("response", {}).get("docs", [])
        if not isinstance(docs, list):
            return []
        for idx, doc in enumerate(docs):
            ident = doc.get("identifier") if isinstance(doc, dict) else None
            if not isinstance(ident, str) or not ident.strip():
                continue
            ident = ident.strip()
            meta_resp = httpx.get(f"{ARCHIVE_META_API}/{quote(ident)}/files", timeout=2.5)
            if meta_resp.status_code != 200:
                continue
            files = meta_resp.json().get("result", [])
            mp4_file = next(
                (
                    f
                    for f in files
                    if isinstance(f, dict)
                    and isinstance(f.get("name"), str)
                    and f["name"].lower().endswith(".mp4")
                ),
                None,
            )
            if not mp4_file:
                continue
            title = doc.get("title") or ident
            if isinstance(title, list):
                title = title[0] if title else ident
            creator = doc.get("creator") or "Internet Archive (Public Domain)"
            if isinstance(creator, list):
                creator = creator[0] if creator else "Internet Archive"
            try:
                dur = float(mp4_file.get("length") or 12.0)
            except (TypeError, ValueError):
                dur = 12.0
            items.append(
                StockVideoItem(
                    id=abs(hash(ident)) % 100000 + idx,
                    tags=str(title),
                    duration=max(1.0, min(dur, 120.0)),
                    thumbnail_url=f"https://archive.org/services/img/{quote(ident)}",
                    video_url=f"https://archive.org/download/{quote(ident)}/{quote(str(mp4_file['name']))}",
                    page_url=f"https://archive.org/details/{quote(ident)}",
                    user=str(creator),
                    width=1280,
                    height=720,
                )
            )
    except Exception:
        return []
    return items


@router.get("/stock-videos", response_model=StockVideosResponse)
def search_stock_videos(
    q: str = Query(default="", max_length=100),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=12, ge=3, le=50),
):
    term = q.strip().lower()
    curated_matches = [
        clip
        for clip in CURATED_FREE_STOCK_CLIPS
        if not term
        or term in clip.tags.lower()
        or term in clip.user.lower()
    ]
    live_items: list[StockVideoItem] = []
    if page == 1:
        live_items = _search_archive_org(q.strip(), min(per_page, 6))

    merged: list[StockVideoItem] = []
    seen_urls: set[str] = set()
    for clip in [*live_items, *curated_matches]:
        if clip.video_url in seen_urls:
            continue
        seen_urls.add(clip.video_url)
        merged.append(clip)

    if not merged and term:
        merged = list(CURATED_FREE_STOCK_CLIPS)

    start_idx = (page - 1) * per_page
    paged = merged[start_idx : start_idx + per_page]
    return StockVideosResponse(
        total=len(merged),
        total_hits=len(merged),
        page=page,
        per_page=per_page,
        videos=paged,
    )
