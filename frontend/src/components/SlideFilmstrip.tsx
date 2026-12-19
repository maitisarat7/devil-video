import React, { useEffect, useState } from "react";
import type { VideoClipItem } from "../types/studio";
import { drawAnimatedSampleScene } from "../utils/sampleMediaGen";

const filmstripCache = new Map<string, string[]>();

interface SlideFilmstripProps {
  clip: VideoClipItem;
  dispDur: number;
  dispOffset: number;
}

/**
 * Generates Canva-style miniature filmstrip frames inside each timeline slide
 * (for uploaded/URL videos, built-in sample scenes, and image slides).
 */
export const SlideFilmstrip: React.FC<SlideFilmstripProps> = ({
  clip,
  dispDur,
  dispOffset,
}) => {
  const videoSrc =
    clip.source_url ||
    clip.localUrl ||
    (clip.filename ? `/api/media/uploads/${encodeURIComponent(clip.filename)}` : "");
  const cacheKey = clip.sample_scene
    ? `sample:${clip.sample_scene}:${dispOffset.toFixed(1)}:${dispDur.toFixed(1)}`
    : videoSrc
    ? `vid:${videoSrc}:${dispOffset.toFixed(1)}:${dispDur.toFixed(1)}`
    : "";

  const [frames, setFrames] = useState<string[]>(() =>
    cacheKey && filmstripCache.has(cacheKey) ? filmstripCache.get(cacheKey)! : []
  );

  useEffect(() => {
    if (!cacheKey) {
      setFrames([]);
      return;
    }
    const cached = filmstripCache.get(cacheKey);
    if (cached && cached.length > 0) {
      setFrames(cached);
      return;
    }

    let cancelled = false;

    if (clip.sample_scene) {
      const cvs = document.createElement("canvas");
      cvs.width = 96;
      cvs.height = 54;
      const ctx = cvs.getContext("2d");
      if (ctx) {
        const list: string[] = [];
        const count = 4;
        const span = Math.max(0.5, dispDur);
        for (let i = 0; i < count; i++) {
          const t = dispOffset + (span * (i + 0.5)) / count;
          drawAnimatedSampleScene(ctx, clip.sample_scene, t, cvs.width, cvs.height);
          list.push(cvs.toDataURL("image/jpeg", 0.72));
        }
        filmstripCache.set(cacheKey, list);
        if (!cancelled) setFrames(list);
      }
      return () => {
        cancelled = true;
      };
    }

    if (!videoSrc) return;

    const vid = document.createElement("video");
    vid.muted = true;
    vid.playsInline = true;
    vid.crossOrigin = "anonymous";
    vid.preload = "auto";
    vid.src = videoSrc;

    const extract = async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("timeout")), 4500);
          vid.onloadedmetadata = () => {
            window.clearTimeout(timer);
            resolve();
          };
          vid.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error("video error"));
          };
        });
        if (cancelled) return;
        const nativeDur =
          Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : dispDur;
        const cvs = document.createElement("canvas");
        cvs.width = 96;
        cvs.height = 54;
        const ctx = cvs.getContext("2d");
        if (!ctx) return;

        const list: string[] = [];
        const count = 4;
        const maxWin = Math.max(0.2, Math.min(dispDur, nativeDur - dispOffset));
        for (let i = 0; i < count; i++) {
          if (cancelled) return;
          const targetT = Math.min(
            Math.max(0, nativeDur - 0.05),
            dispOffset + (maxWin * (i + 0.25)) / count
          );
          await new Promise<void>((resolve) => {
            const to = window.setTimeout(resolve, 900);
            vid.onseeked = () => {
              window.clearTimeout(to);
              resolve();
            };
            try {
              vid.currentTime = targetT;
            } catch {
              window.clearTimeout(to);
              resolve();
            }
          });
          if (vid.readyState >= 2) {
            ctx.drawImage(vid, 0, 0, cvs.width, cvs.height);
            try {
              list.push(cvs.toDataURL("image/jpeg", 0.68));
            } catch {
              // Tainted cross-origin frame; skip cache
            }
          }
        }
        if (list.length > 0 && !cancelled) {
          filmstripCache.set(cacheKey, list);
          setFrames(list);
        }
      } catch {
        // Fallback gradient renders smoothly when video metadata isn't decodable
      } finally {
        vid.src = "";
      }
    };

    void extract();
    return () => {
      cancelled = true;
    };
  }, [cacheKey, clip.sample_scene, dispDur, dispOffset, videoSrc]);

  if (clip.image_url) {
    return (
      <div
        data-testid="slide-filmstrip-image"
        style={{
          backgroundImage: `url("${clip.image_url}")`,
          backgroundRepeat: "repeat-x",
          backgroundSize: "auto 100%",
          backgroundPosition: "left center",
        }}
        className="absolute inset-0 pointer-events-none opacity-85"
      />
    );
  }

  if (frames.length > 0) {
    return (
      <div
        data-testid="slide-filmstrip-frames"
        className="absolute inset-0 pointer-events-none flex overflow-hidden"
      >
        {frames.map((src, i) => (
          <img
            key={i}
            src={src}
            alt=""
            draggable={false}
            className="h-full flex-1 min-w-0 object-cover border-r border-black/25 last:border-r-0"
          />
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${clip.bg_color || "#1c2233"} 0%, #141724 100%)`,
      }}
      className="absolute inset-0 pointer-events-none opacity-95"
    />
  );
};
