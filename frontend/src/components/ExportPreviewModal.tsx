import React, { useEffect, useRef, useState } from "react";
import {
  Eye,
  Film,
  Loader2,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  X,
} from "lucide-react";
import type { Project } from "../types/studio";
import {
  createProjectRenderer,
  type ProjectRendererHandle,
} from "../utils/clientExport";
import { formatTimecode } from "../utils/time";

interface ExportPreviewModalProps {
  isOpen: boolean;
  project: Project;
  localVideoUrl: string | null;
  burnSubtitles: boolean;
  format: "MP4" | "WebM";
  fps: string;
  quality: string;
  onClose: () => void;
  onConfirmExport: () => void;
}

export const ExportPreviewModal: React.FC<ExportPreviewModalProps> = ({
  isOpen,
  project,
  localVideoUrl,
  burnSubtitles,
  format,
  fps,
  quality,
  onClose,
  onConfirmExport,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ProjectRendererHandle | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [relSec, setRelSec] = useState(0);
  const [totalDur, setTotalDur] = useState(() =>
    Math.max(
      0.5,
      (project.trim_end > project.trim_start
        ? project.trim_end
        : project.metadata.duration || 5) - (project.trim_start || 0)
    )
  );
  const relRef = useRef(0);
  relRef.current = relSec;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setPlaying(false);
    setRelSec(0);
    relRef.current = 0;

    void createProjectRenderer(project, localVideoUrl, {
      burn_subtitles: burnSubtitles,
      maxDim: 960,
    }).then(async (handle) => {
      if (cancelled) {
        handle.dispose();
        return;
      }
      rendererRef.current = handle;
      setTotalDur(handle.totalDur);
      const cvs = canvasRef.current;
      if (cvs) {
        cvs.width = handle.width;
        cvs.height = handle.height;
        const ctx = cvs.getContext("2d");
        if (ctx) {
          await handle.drawFrame(ctx, 0, false);
        }
      }
      if (!cancelled) {
        setLoading(false);
        setPlaying(true);
      }
    });

    return () => {
      cancelled = true;
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
    };
  }, [isOpen, project, localVideoUrl, burnSubtitles]);

  useEffect(() => {
    if (!isOpen || !playing || loading) return;
    let rafId = 0;
    let cancelled = false;
    let lastPerf = performance.now();
    let drawing = false;

    const tick = async (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastPerf) / 1000));
      lastPerf = now;
      const handle = rendererRef.current;
      const cvs = canvasRef.current;
      const ctx = cvs?.getContext("2d");
      if (!handle || !ctx) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      let next = relRef.current + dt;
      if (next >= handle.totalDur) {
        next = handle.totalDur;
        relRef.current = next;
        setRelSec(next);
        await handle.drawFrame(ctx, next, false);
        if (!cancelled) setPlaying(false);
        return;
      }
      relRef.current = next;
      setRelSec(next);
      if (!drawing) {
        drawing = true;
        try {
          await handle.drawFrame(ctx, next, true);
        } finally {
          drawing = false;
        }
      }
      if (!cancelled) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isOpen, playing, loading]);

  if (!isOpen) return null;

  const seekTo = async (sec: number) => {
    const clamped = Math.max(0, Math.min(totalDur, sec));
    relRef.current = clamped;
    setRelSec(clamped);
    const handle = rendererRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (handle && ctx) {
      await handle.drawFrame(ctx, clamped, false);
    }
  };

  return (
    <div
      data-testid="export-preview-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-[#2d2d4a] bg-[#141422] shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3 border-b border-[#25253d] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#6c5ce7]/25 border border-[#6c5ce7]/50 flex items-center justify-center shrink-0">
              <Eye className="w-3.5 h-3.5 text-[#a29bfe]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
                Pre-Export Final Preview — {project.name}
              </h2>
              <p className="text-[10px] text-zinc-400 truncate">
                Verify cropped clips, overlays, captions, and timing before exporting
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="export-preview-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 space-y-3">
          {/* Composite Export Canvas Preview */}
          <div className="relative rounded-xl bg-[#090a10] border border-white/10 overflow-hidden flex items-center justify-center min-h-[220px] sm:min-h-[320px] max-h-[52dvh]">
            <canvas
              ref={canvasRef}
              data-testid="export-preview-canvas"
              className="max-w-full max-h-[50dvh] object-contain"
            />
            {loading && (
              <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-2 text-xs text-zinc-200">
                <Loader2 className="w-5 h-5 animate-spin text-[#a29bfe]" />
                <span>Preparing pre-export composite preview…</span>
              </div>
            )}
          </div>

          {/* Scrubber + Playback Controls */}
          <div className="space-y-2">
            <input
              type="range"
              data-testid="export-preview-scrubber"
              min={0}
              max={totalDur}
              step={0.05}
              value={Math.min(totalDur, relSec)}
              onChange={(e) => {
                setPlaying(false);
                void seekTo(parseFloat(e.target.value));
              }}
              className="w-full accent-[#6c5ce7] cursor-pointer h-1.5"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="export-preview-play-btn"
                  disabled={loading}
                  onClick={async () => {
                    if (!playing && relRef.current >= totalDur - 0.04) {
                      await seekTo(0);
                    }
                    setPlaying((p) => !p);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 transition"
                >
                  {playing ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play Preview</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="export-preview-restart-btn"
                  disabled={loading}
                  onClick={async () => {
                    await seekTo(0);
                    setPlaying(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#252540] border border-[#2c2c48] text-xs text-zinc-200 flex items-center gap-1 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
              </div>

              <span
                data-testid="export-preview-timecode"
                className="font-mono text-xs text-zinc-300 tabular-nums"
              >
                {formatTimecode(relSec)} / {formatTimecode(totalDur)}
              </span>
            </div>
          </div>

          {/* Export Specs Summary & Confirm Export CTA */}
          <div className="rounded-xl bg-[#1a1a2c] border border-[#292942] p-3 flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 text-zinc-300">
              <span className="px-2 py-0.5 rounded bg-[#252540] font-mono text-[#a29bfe] flex items-center gap-1">
                <Film className="w-3 h-3" /> {format}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#252540] font-mono">
                {project.metadata.width}×{project.metadata.height}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#252540] font-mono">{fps}</span>
              <span className="px-2 py-0.5 rounded bg-[#252540]">{quality}</span>
              <span className="px-2 py-0.5 rounded bg-[#252540]">
                Subtitles: {burnSubtitles ? "Burned" : "Off"}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-[#23233a] hover:bg-[#2d2d4a] text-xs text-zinc-200 transition"
              >
                Back to Edit
              </button>
              <button
                type="button"
                data-testid="confirm-export-from-preview-btn"
                onClick={() => {
                  onClose();
                  onConfirmExport();
                }}
                className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#6c5ce7] to-[#7c3aed] hover:from-[#7c6cf0] hover:to-[#8b5cf6] text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-indigo-950/60 transition"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Confirm &amp; Export Video</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
