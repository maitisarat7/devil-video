import type { Project } from "../types/studio";
import { buildSrtContent, hexToRgba } from "./time";

export interface ClientExportOutput {
  videoUrl: string;
  videoFilename: string;
  srtUrl: string | null;
  srtFilename: string | null;
  mimeType: string;
}

/**
 * Render the trimmed project (video/demo canvas + zoom/pan + watermark cuts +
 * elements + overlays + drawings + styled Bengali/English captions) in-browser
 * via HTMLCanvasElement + MediaRecorder when the local Python/FFmpeg backend
 * is offline or running in Demo Mode.
 */
export async function exportProjectInBrowser(
  project: Project,
  localVideoUrl: string | null,
  options: { burn_subtitles: boolean; include_srt: boolean },
  onProgress?: (pct: number) => void
): Promise<ClientExportOutput> {
  const width = Math.min(1280, Math.max(640, project.metadata.width || 1280));
  const height = Math.min(720, Math.max(360, project.metadata.height || 720));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is not available in this browser.");
  }

  const trimStart = Math.max(0, project.trim_start || 0);
  const rawDur = project.metadata.duration || 12;
  const trimEnd =
    project.trim_end > trimStart ? Math.min(rawDur, project.trim_end) : rawDur;
  const totalDur = Math.max(0.5, trimEnd - trimStart);

  // Optional HTMLVideoElement if a real video source is loaded
  let videoEl: HTMLVideoElement | null = null;
  const videoSrc =
    localVideoUrl ||
    (project.active_filename
      ? `/api/media/uploads/${encodeURIComponent(project.active_filename)}`
      : null);

  if (videoSrc) {
    videoEl = document.createElement("video");
    videoEl.src = videoSrc;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.crossOrigin = "anonymous";
    await new Promise<void>((resolve) => {
      if (!videoEl) return resolve();
      const done = () => resolve();
      videoEl.onloadeddata = done;
      videoEl.onerror = () => {
        videoEl = null;
        resolve();
      };
      window.setTimeout(done, 2500);
    });
  }

  const preferredMimes = [
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const mimeType =
    typeof MediaRecorder !== "undefined"
      ? preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || ""
      : "";

  if (!mimeType || typeof canvas.captureStream !== "function") {
    throw new Error(
      "Browser MediaRecorder is unavailable. Start the FastAPI + FFmpeg backend for MP4 rendering."
    );
  }

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const ext = mimeType.includes("mp4") ? "mp4" : "webm";

  const drawFrame = (relSec: number) => {
    const t = trimStart + relSec;
    ctx.save();
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, width, height);

    // Zoom & pan
    const z = project.canvas_transform.zoom || 1;
    const px = ((project.canvas_transform.pan_x || 0) / 100) * width;
    const py = ((project.canvas_transform.pan_y || 0) / 100) * height;
    ctx.save();
    ctx.translate(width / 2 + px, height / 2 + py);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);

    if (videoEl && videoEl.readyState >= 2) {
      ctx.drawImage(videoEl, 0, 0, width, height);
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#1b1f29");
      grad.addColorStop(0.55, "#12151c");
      grad.addColorStop(1, "#0c1424");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#e4e4e7";
      ctx.font = '600 28px "Inter", "Nirmala UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(project.name, width / 2, height / 2 - 18);

      ctx.fillStyle = "#3b93ff";
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(`${t.toFixed(1)}s / ${trimEnd.toFixed(1)}s`, width / 2, height / 2 + 22);
    }
    ctx.restore();

    // Watermark removal patches
    for (const wm of project.watermark_removals) {
      if (!wm.enabled) continue;
      const wx = (wm.x / 100) * width;
      const wy = (wm.y / 100) * height;
      const ww = (wm.width / 100) * width;
      const wh = (wm.height / 100) * height;
      ctx.fillStyle = wm.mode === "fill" ? "rgba(0,0,0,0.92)" : "rgba(24,24,27,0.8)";
      ctx.fillRect(wx, wy, ww, wh);
    }

    // Elements (shapes)
    for (const el of project.elements) {
      if (t < el.start || t > el.end) continue;
      const cx = (el.x / 100) * width;
      const cy = (el.y / 100) * height;
      const ew = (el.width / 100) * width;
      const eh = (el.height / 100) * height;
      ctx.save();
      ctx.globalAlpha = el.opacity;
      ctx.translate(cx, cy);
      ctx.rotate((el.rotation * Math.PI) / 180);
      ctx.fillStyle = el.fill_color;
      ctx.strokeStyle = el.stroke_color;
      ctx.lineWidth = 3;
      if (el.shape === "circle") {
        ctx.beginPath();
        ctx.ellipse(0, 0, ew / 2, eh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(-ew / 2, -eh / 2, ew, eh);
        ctx.strokeRect(-ew / 2, -eh / 2, ew, eh);
      }
      ctx.restore();
    }

    // Overlays (badges/vignettes)
    for (const ov of project.overlays) {
      if (t < ov.start || t > ov.end) continue;
      if (ov.kind === "vignette") {
        const vig = ctx.createRadialGradient(
          width / 2,
          height / 2,
          width * 0.2,
          width / 2,
          height / 2,
          width * 0.65
        );
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, `rgba(0,0,0,${ov.opacity * 0.85})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
      } else {
        const ox = (ov.x / 100) * width;
        const oy = (ov.y / 100) * height;
        ctx.save();
        ctx.globalAlpha = ov.opacity;
        ctx.font = '700 18px "Inter", "Nirmala UI", sans-serif';
        const metrics = ctx.measureText(ov.label);
        const bw = metrics.width + 24;
        const bh = 32;
        ctx.fillStyle = ov.bg_color;
        ctx.fillRect(ox - bw / 2, oy - bh / 2, bw, bh);
        ctx.fillStyle = ov.text_color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ov.label, ox, oy);
        ctx.restore();
      }
    }

    // Draw strokes
    for (const st of project.draw_strokes) {
      if (t < st.start || t > st.end || st.points.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = st.opacity;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.size;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo((st.points[0][0] / 100) * width, (st.points[0][1] / 100) * height);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo((st.points[i][0] / 100) * width, (st.points[i][1] / 100) * height);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Styled Captions
    if (options.burn_subtitles) {
      const style = project.subtitle_style;
      const active = project.captions.filter((c) => t >= c.start && t <= c.end);
      active.forEach((cap, idx) => {
        const fontSize = Math.round((style.font_size || 30) * (height / (project.metadata.height || 720)));
        const weight = style.bold ? "700" : "500";
        const fontStyle = style.italic ? "italic " : "";
        ctx.font = `${fontStyle}${weight} ${fontSize}px "${style.font_family}", "Nirmala UI", "Noto Sans Bengali", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const cx = style.position === "custom" ? (style.pos_x / 100) * width : width / 2;
        const baseCy =
          style.position === "custom"
            ? (style.pos_y / 100) * height
            : style.position === "top"
            ? style.margin_v + fontSize
            : style.position === "center"
            ? height / 2
            : height - style.margin_v - fontSize / 2;
        const cy = baseCy - idx * (fontSize + 18);

        const textW = ctx.measureText(cap.text).width;
        if (style.bg_opacity > 0.02) {
          ctx.fillStyle = hexToRgba(style.bg_color, style.bg_opacity);
          ctx.fillRect(cx - textW / 2 - 14, cy - fontSize * 0.72, textW + 28, fontSize * 1.44);
        }
        if (style.outline_width > 0) {
          ctx.strokeStyle = style.outline_color;
          ctx.lineWidth = style.outline_width * 1.5;
          ctx.strokeText(cap.text, cx, cy);
        }
        ctx.fillStyle = style.text_color;
        ctx.fillText(cap.text, cx, cy);
      });
    }

    ctx.restore();
  };

  // Render at ~20 fps accelerated step so a 12s demo exports cleanly in ~2-3s!
  const stepMs = 50;
  const totalSteps = Math.max(10, Math.ceil((totalDur * 1000) / stepMs));
  const realIntervalMs = Math.min(35, Math.max(16, Math.floor(2200 / totalSteps)));

  recorder.start(100);
  for (let i = 0; i <= totalSteps; i++) {
    const rel = (i / totalSteps) * totalDur;
    if (videoEl) {
      videoEl.currentTime = trimStart + rel;
    }
    drawFrame(rel);
    onProgress?.(Math.round((i / totalSteps) * 100));
    await new Promise((r) => window.setTimeout(r, realIntervalMs));
  }

  const videoBlob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });

  const videoUrl = URL.createObjectURL(videoBlob);
  const safeBase = project.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "devil_video";

  let srtUrl: string | null = null;
  let srtFilename: string | null = null;
  if (options.include_srt && project.captions.length > 0) {
    const srt = buildSrtContent(project.captions, trimStart, trimEnd);
    srtUrl = URL.createObjectURL(new Blob([srt], { type: "text/plain;charset=utf-8" }));
    srtFilename = `${safeBase}.srt`;
  }

  return {
    videoUrl,
    videoFilename: `${safeBase}_export.${ext}`,
    srtUrl,
    srtFilename,
    mimeType,
  };
}
