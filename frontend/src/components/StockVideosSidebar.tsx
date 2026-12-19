import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Loader2,
  Play,
  Plus,
  Search,
  X,
} from "lucide-react";
import { fetchStockVideos } from "../api/client";
import type { StockVideoItem } from "../types/studio";

interface StockVideosSidebarProps {
  onAddVideo: (video: StockVideoItem) => void;
}

const PAGE_SIZE = 12;

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export const StockVideosSidebar: React.FC<StockVideosSidebarProps> = ({ onAddVideo }) => {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [videos, setVideos] = useState<StockVideoItem[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      void fetchStockVideos(query.trim(), page, PAGE_SIZE)
        .then((response) => {
          if (!active) return;
          setVideos(response.videos);
          setTotalHits(response.total_hits);
          setPreviewId(null);
        })
        .catch((cause) => {
          if (!active) return;
          setVideos([]);
          setTotalHits(0);
          setPreviewId(null);
          setError((cause as Error).message || "Could not load stock videos.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [page, query, retry]);

  const totalPages = Math.max(1, Math.ceil(totalHits / PAGE_SIZE));

  return (
    <div data-testid="stock-videos-panel" className="p-3 space-y-3">
      <div className="space-y-1">
        <div className="text-xs font-semibold text-white">Free Stock Videos</div>
        <p className="text-[10px] leading-relaxed text-zinc-400">
          Public-domain &amp; CC0 clips via{" "}
          <a
            href="https://archive.org/details/movies"
            target="_blank"
            rel="noreferrer"
            className="text-[#06B6D4] hover:text-white"
          >
            Internet Archive <ExternalLink className="inline h-2.5 w-2.5" />
          </a>{" "}
          (no API key needed)
        </p>
      </div>

      <label className="bg-[#11111d] border border-[#282842] rounded-lg px-2.5 py-2 flex items-center gap-1.5 focus-within:border-[#6c5ce7]">
        <Search className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
        <input
          data-testid="stock-video-search"
          type="search"
          value={query}
          maxLength={100}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="Search videos..."
          className="w-full bg-transparent text-xs text-zinc-200 placeholder:text-zinc-500 outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setPage(1);
            }}
            className="text-zinc-500 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </label>

      {error && (
        <div
          data-testid="stock-video-error"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[10px] text-rose-200"
        >
          <div className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="ml-5 mt-1 text-rose-100 underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Searching Free Stock Library...
        </div>
      ) : !error && videos.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-500">
          No stock videos found. Try another search.
        </div>
      ) : (
        <div className="space-y-2.5">
          {videos.map((video) => {
            const isPreviewing = previewId === video.id;
            return (
              <article
                key={video.id}
                data-testid={`stock-video-${video.id}`}
                className="overflow-hidden rounded-xl border border-[#2c2c48] bg-[#171726]"
              >
                <div
                  onMouseEnter={() => setHoverId(video.id)}
                  onMouseLeave={() => setHoverId((cur) => (cur === video.id ? null : cur))}
                  className="relative aspect-video bg-[#0f1019]"
                >
                  {isPreviewing || hoverId === video.id ? (
                    <video
                      key={`${video.video_url}-${isPreviewing ? "full" : "hover"}`}
                      src={video.video_url}
                      poster={video.thumbnail_url || undefined}
                      controls={isPreviewing}
                      autoPlay
                      loop={!isPreviewing}
                      muted
                      playsInline
                      onLoadedMetadata={(e) => {
                        if (!isPreviewing) e.currentTarget.playbackRate = 3.5;
                      }}
                      className="h-full w-full object-contain"
                      onError={() => setError("This stock clip could not stream in your browser. Try another clip.")}
                    />
                  ) : video.thumbnail_url ? (
                    <img
                      src={video.thumbnail_url}
                      alt={video.tags}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-zinc-500">
                      <Film className="h-8 w-8" />
                    </div>
                  )}
                  {!isPreviewing && (
                    <button
                      type="button"
                      aria-label={`Preview ${video.tags}`}
                      onClick={() => {
                        setError(null);
                        setPreviewId(video.id);
                      }}
                      className="absolute inset-0 flex items-center justify-center bg-black/15 text-white transition hover:bg-black/35"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/65">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                    </button>
                  )}
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-mono text-white">
                    {formatDuration(video.duration)}
                  </span>
                </div>
                <div className="space-y-2 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[10px] font-medium text-zinc-200">
                        {video.tags || "Free stock video"}
                      </div>
                      <div className="truncate text-[9px] text-zinc-500">by {video.user}</div>
                    </div>
                    <a
                      href={video.page_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open stock clip source"
                      className="shrink-0 text-zinc-500 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                  <button
                    type="button"
                    data-testid={`stock-video-add-${video.id}`}
                    onClick={() => onAddVideo(video)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#6c5ce7] px-2 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#5f4de0]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to timeline
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && totalHits > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-[#25253d] pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="flex items-center gap-1 rounded px-2 py-1 text-[10px] text-zinc-300 hover:bg-white/5 disabled:opacity-40"
          >
            <ChevronLeft className="h-3 w-3" />
            Previous
          </button>
          <span className="text-[9px] text-zinc-500">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            className="flex items-center gap-1 rounded px-2 py-1 text-[10px] text-zinc-300 hover:bg-white/5 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
};
