import { FONT_WEIGHT_VARIANTS } from "../data/catalog";
import type { Project, ShapeElementItem } from "../types/studio";
import { buildSrtContent, hexToRgba } from "./time";

export interface ClientExportOutput {
  videoUrl: string;
  videoFilename: string;
  srtUrl: string | null;
  srtFilename: string | null;
  mimeType: string;
}

async function seekVideoFrame(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const clamped = Math.max(0, Math.min(video.duration || targetSec, targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.02 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    video.addEventListener("seeked", finish, { once: true });
    video.currentTime = clamped;
    window.setTimeout(finish, 180);
  });
}

function drawShapeOnCtx(
  ctx: CanvasRenderingContext2D,
  shape: ShapeElementItem["shape"],
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (shape === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (shape === "pill") {
    const r = Math.min(w, h) / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  } else if (shape === "triangle") {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === "star") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const outerR = Math.min(w, h) / 2;
    const innerR = outerR * 0.44;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === "line") {
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineWidth = Math.max(4, h * 0.25);
    ctx.stroke();
  } else if (shape === "arrow") {
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.35);
    ctx.lineTo(x + w * 0.6, y + h * 0.35);
    ctx.lineTo(x + w * 0.6, y + h * 0.12);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w * 0.6, y + h * 0.88);
    ctx.lineTo(x + w * 0.6, y + h * 0.65);
    ctx.lineTo(x, y + h * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(12, w * 0.12));
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Render the exact edited project (every clip & slide in project.clips, zoom/pan,
 * watermark removal, shape patterns, badge/image/vignette overlays, drawings,
 * brand watermark, and styled/rotated/weighted Bengali & English subtitles)
 * in-browser via Canvas + MediaRecorder.
 */
export async function exportProjectInBrowser(
  project: Project,
  localVideoUrl: string | null,
  options: { burn_subtitles: boolean; include_srt: boolean },
  onProgress?: (pct: number) => void
): Promise<ClientExportOutput> {
  // Scale export canvas matching project aspect ratio (up to 1280px max dimension)
  const rawW = project.metadata.width || 1280;
  const rawH = project.metadata.height || 720;
  const scaleDown = Math.min(1, 1280 / Math.max(rawW, rawH));
  const width = Math.max(360, Math.round((rawW * scaleDown) / 2) * 2);
  const height = Math.max(360, Math.round((rawH * scaleDown) / 2) * 2);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is not available in this browser.");
  }

  const trimStart = Math.max(0, project.trim_start || 0);
  const rawDur = project.metadata.duration || 5;
  const trimEnd =
    project.trim_end > trimStart ? Math.min(rawDur, project.trim_end) : rawDur;
  const totalDur = Math.max(0.5, trimEnd - trimStart);

  // Preload <video> elements per clip in project.clips
  const clipVideos = new Map<string, HTMLVideoElement>();
  const clipsToLoad =
    project.clips && project.clips.length > 0
      ? project.clips
      : localVideoUrl || project.active_filename
      ? [
          {
            id: "fallback-clip",
            label: project.name,
            filename: project.active_filename,
            localUrl: localVideoUrl || undefined,
            start: 0,
            duration: rawDur,
          },
        ]
      : [];

  await Promise.all(
    clipsToLoad.map(async (clip) => {
      const src =
        clip.localUrl ||
        (clip.filename ? `/api/media/uploads/${encodeURIComponent(clip.filename)}` : "");
      if (!src) return;
      const vid = document.createElement("video");
      vid.src = src;
      vid.muted = true;
      vid.playsInline = true;
      vid.crossOrigin = "anonymous";
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        vid.onloadeddata = done;
        vid.onerror = () => resolve();
        window.setTimeout(done, 2500);
      });
      if (vid.readyState >= 2) {
        clipVideos.set(clip.id, vid);
      }
    })
  );

  // Preload image overlays
  const overlayImages = new Map<string, HTMLImageElement>();
  await Promise.all(
    project.overlays.map(async (ov) => {
      if (ov.kind !== "image") return;
      const src =
        ov.localUrl ||
        (ov.filename ? `/api/media/uploads/${encodeURIComponent(ov.filename)}` : "");
      if (!src) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = src;
      });
      if (img.complete && img.naturalWidth > 0) {
        overlayImages.set(ov.id, img);
      }
    })
  );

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
    videoBitsPerSecond: 3_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const ext = mimeType.includes("mp4") ? "mp4" : "webm";

  const drawFrame = async (relSec: number) => {
    const t = trimStart + relSec;
    ctx.save();
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, width, height);

    // Find active clip at t
    const activeClip =
      clipsToLoad.find((c) => t >= c.start && t < c.start + c.duration) ??
      clipsToLoad[clipsToLoad.length - 1] ??
      null;

    // Apply zoom & pan
    const z = project.canvas_transform.zoom || 1;
    const px = ((project.canvas_transform.pan_x || 0) / 100) * width;
    const py = ((project.canvas_transform.pan_y || 0) / 100) * height;

    ctx.save();
    ctx.translate(width / 2 + px, height / 2 + py);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);

    const activeVideo = activeClip ? clipVideos.get(activeClip.id) : undefined;
    if (activeVideo && activeClip) {
      await seekVideoFrame(activeVideo, t - activeClip.start);
      // Fit contain preserving aspect ratio inside canvas
      const vw = activeVideo.videoWidth || width;
      const vh = activeVideo.videoHeight || height;
      const ratio = Math.min(width / vw, height / vh);
      const dw = vw * ratio;
      const dh = vh * ratio;
      ctx.drawImage(activeVideo, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else if (activeClip) {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, activeClip.bg_color || "#161d2b");
      grad.addColorStop(0.55, "#12151c");
      grad.addColorStop(1, "#0c1424");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#e4e4e7";
      ctx.font = `600 ${Math.round(height * 0.038)}px "Inter", "Nirmala UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(
        `${project.name} • ${activeClip.label}`,
        width / 2,
        height / 2 - 16
      );

      ctx.fillStyle = "#3b93ff";
      ctx.font = `600 ${Math.round(height * 0.03)}px "JetBrains Mono", monospace`;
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
      ctx.save();
      if (wm.mode === "fill") {
        ctx.fillStyle = "rgba(0,0,0,0.92)";
        ctx.fillRect(wx, wy, ww, wh);
      } else {
        ctx.beginPath();
        ctx.rect(wx, wy, ww, wh);
        ctx.clip();
        ctx.filter = `blur(${Math.max(4, wm.blur_strength)}px)`;
        ctx.fillStyle = "rgba(24,24,27,0.72)";
        ctx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
      }
      ctx.restore();
    }

    // Elements & Shape Patterns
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

      if (el.pattern === "frame") {
        ctx.strokeStyle = el.fill_color;
        ctx.lineWidth = 5;
        ctx.strokeRect(-ew / 2, -eh / 2, ew, eh);
      } else if (el.pattern === "stripes") {
        const sw = ew / 6;
        for (let i = 0; i < 5; i++) {
          ctx.fillRect(-ew / 2 + i * sw * 1.2, -eh / 2, sw * 0.7, eh);
        }
      } else {
        const cols =
          el.pattern === "grid_3x3" || el.pattern === "dots"
            ? 3
            : el.pattern === "grid_2x2"
            ? 2
            : 1;
        const cellW = ew / cols;
        const cellH = eh / cols;
        const pad = cols > 1 ? Math.min(cellW, cellH) * 0.12 : 0;
        for (let r = 0; r < cols; r++) {
          for (let c = 0; c < cols; c++) {
            const bx = -ew / 2 + c * cellW + pad;
            const by = -eh / 2 + r * cellH + pad;
            const bw = cellW - pad * 2;
            const bh = cellH - pad * 2;
            drawShapeOnCtx(
              ctx,
              el.pattern === "dots" ? "circle" : el.shape,
              bx,
              by,
              bw,
              bh
            );
          }
        }
      }
      ctx.restore();
    }

    // Overlays (vignette, image, badge)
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
        ctx.translate(ox, oy);
        ctx.rotate(((ov.rotation || 0) * Math.PI) / 180);
        const img = overlayImages.get(ov.id);
        if (ov.kind === "image" && img) {
          const iw = (ov.width / 100) * width;
          const ih = iw * (img.naturalHeight / Math.max(1, img.naturalWidth));
          ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
        } else {
          const fs = Math.max(12, Math.round((ov.width / 18) * 16));
          ctx.font = `700 ${fs}px "Inter", "Nirmala UI", sans-serif`;
          const metrics = ctx.measureText(ov.label);
          const bw = metrics.width + 24;
          const bh = fs + 16;
          ctx.fillStyle = ov.bg_color;
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
          ctx.fill();
          ctx.fillStyle = ov.text_color;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ov.label, 0, 0);
        }
        ctx.restore();
      }
    }

    // Draw strokes (pen, highlighter, rect, arrow)
    for (const st of project.draw_strokes) {
      if (t < st.start || t > st.end || st.points.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = st.opacity;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.size * (st.tool === "highlighter" ? 1.8 : 1);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const [x0, y0] = [
        (st.points[0][0] / 100) * width,
        (st.points[0][1] / 100) * height,
      ];
      const [x1, y1] = [
        (st.points[st.points.length - 1][0] / 100) * width,
        (st.points[st.points.length - 1][1] / 100) * height,
      ];
      if (st.tool === "rect") {
        ctx.strokeRect(
          Math.min(x0, x1),
          Math.min(y0, y1),
          Math.abs(x1 - x0),
          Math.abs(y1 - y0)
        );
      } else if (st.tool === "arrow") {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        const angle = Math.atan2(y1 - y0, x1 - x0);
        const head = 14;
        ctx.beginPath();
        ctx.moveTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo((st.points[i][0] / 100) * width, (st.points[i][1] / 100) * height);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Optional Brand Watermark
    if (project.brand_watermark.enabled && project.brand_watermark.text) {
      ctx.save();
      ctx.globalAlpha = project.brand_watermark.opacity;
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `600 ${Math.round(height * 0.028)}px "Inter", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        project.brand_watermark.text,
        (project.brand_watermark.x / 100) * width,
        (project.brand_watermark.y / 100) * height
      );
      ctx.restore();
    }

    // Styled, Weighted & Rotated Bengali/English Captions
    if (options.burn_subtitles) {
      const style = project.subtitle_style;
      const active = project.captions.filter((c) => t >= c.start && t <= c.end);
      const weightMeta =
        FONT_WEIGHT_VARIANTS.find((w) => w.id === style.font_weight) ??
        FONT_WEIGHT_VARIANTS[1];
      const weightNum = style.bold
        ? Math.max(700, weightMeta.cssWeight)
        : weightMeta.cssWeight;
      const isItalic = style.italic || weightMeta.cssStyle === "italic";
      const fontSize = Math.round(
        (style.font_size || 30) * (height / (project.metadata.height || 720))
      );

      active.forEach((cap, idx) => {
        ctx.save();
        ctx.font = `${isItalic ? "italic " : ""}${weightNum} ${fontSize}px "${style.font_family}", "Nirmala UI", "Noto Sans Bengali", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const cx =
          style.position === "custom" ? (style.pos_x / 100) * width : width / 2;
        const baseCy =
          style.position === "custom"
            ? (style.pos_y / 100) * height
            : style.position === "top"
            ? style.margin_v + fontSize
            : style.position === "center"
            ? height / 2
            : height - style.margin_v - fontSize / 2;
        const cy = baseCy - idx * (fontSize + 18);

        ctx.translate(cx, cy);
        ctx.rotate(((style.rotation || 0) * Math.PI) / 180);

        const textW = ctx.measureText(cap.text).width;
        if (style.bg_opacity > 0.02) {
          ctx.fillStyle = hexToRgba(style.bg_color, style.bg_opacity);
          ctx.beginPath();
          ctx.roundRect(
            -textW / 2 - 14,
            -fontSize * 0.72,
            textW + 28,
            fontSize * 1.44,
            6
          );
          ctx.fill();
        }
        if (style.outline_width > 0 && style.bg_opacity <= 0.02) {
          ctx.strokeStyle = style.outline_color;
          ctx.lineWidth = style.outline_width * 1.8;
          ctx.strokeText(cap.text, 0, 0);
        }
        ctx.fillStyle = style.text_color;
        ctx.fillText(cap.text, 0, 0);
        ctx.restore();
      });
    }

    ctx.restore();
  };

  // Render frames cleanly with synced seeks
  const stepMs = 50;
  const totalSteps = Math.max(10, Math.ceil((totalDur * 1000) / stepMs));
  const frameIntervalMs = Math.min(40, Math.max(20, Math.floor(2500 / totalSteps)));

  recorder.start(100);
  for (let i = 0; i <= totalSteps; i++) {
    const rel = (i / totalSteps) * totalDur;
    await drawFrame(rel);
    onProgress?.(Math.round((i / totalSteps) * 100));
    await new Promise((r) => window.setTimeout(r, frameIntervalMs));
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
