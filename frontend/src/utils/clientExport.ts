import { FONT_WEIGHT_VARIANTS } from "../data/catalog";
import type { Project, ShapeElementItem } from "../types/studio";
import { drawAnimatedSampleScene } from "./sampleMediaGen";
import { buildSrtContent, hexToRgba } from "./time";
import {
  evaluateOverlayKeyframes,
  getClipSourceTime,
  getClipSpeedAt,
} from "./timelineAnimation";

export interface ClientExportOutput {
  videoUrl: string;
  videoFilename: string;
  srtUrl: string | null;
  srtFilename: string | null;
  mimeType: string;
}

export interface ProjectRendererHandle {
  width: number;
  height: number;
  trimStart: number;
  trimEnd: number;
  totalDur: number;
  drawFrame: (
    targetCtx: CanvasRenderingContext2D,
    relSec: number,
    allowContinuousPlay?: boolean
  ) => Promise<void>;
  dispose: () => void;
}

async function seekVideoFrame(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const clamped = Math.max(0, Math.min(video.duration || targetSec, targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.03 && video.readyState >= 2) {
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
    window.setTimeout(finish, 140);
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
 * Preloads project media and creates a reusable frame renderer shared by
 * both Pre-Export Preview and final browser export so both match pixel-for-pixel.
 */
export async function createProjectRenderer(
  project: Project,
  localVideoUrl: string | null,
  options: {
    burn_subtitles: boolean;
    maxDim?: number;
  }
): Promise<ProjectRendererHandle> {
  const maxDim = options.maxDim || 1280;
  const rawW = project.metadata.width || 1280;
  const rawH = project.metadata.height || 720;
  const scaleDown = Math.min(1, maxDim / Math.max(rawW, rawH));
  const width = Math.max(360, Math.round((rawW * scaleDown) / 2) * 2);
  const height = Math.max(360, Math.round((rawH * scaleDown) / 2) * 2);

  const patchCanvas = document.createElement("canvas");
  patchCanvas.width = width;
  patchCanvas.height = height;
  const patchCtx = patchCanvas.getContext("2d");

  const trimStart = Math.max(0, project.trim_start || 0);
  const rawDur = project.metadata.duration || 5;
  const trimEnd =
    project.trim_end > trimStart ? Math.min(rawDur, project.trim_end) : rawDur;
  const totalDur = Math.max(0.5, trimEnd - trimStart);

  // Preload <video> elements and image slides per clip in project.clips
  const clipVideos = new Map<string, HTMLVideoElement>();
  const clipImages = new Map<string, HTMLImageElement>();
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
      if (clip.image_url) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = clip.image_url!;
        });
        if (img.complete && img.naturalWidth > 0) {
          clipImages.set(clip.id, img);
        }
        return;
      }
      const src =
        clip.source_url ||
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

  // Preload image and video overlays
  const overlayImages = new Map<string, HTMLImageElement>();
  const overlayVideos = new Map<string, HTMLVideoElement>();
  await Promise.all(
    project.overlays.map(async (ov) => {
      if (ov.kind !== "image" && ov.kind !== "video") return;
      const src =
        ov.localUrl ||
        (ov.filename ? `/api/media/uploads/${encodeURIComponent(ov.filename)}` : "");
      if (!src) return;
      if (ov.kind === "video") {
        const video = document.createElement("video");
        video.src = src;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.crossOrigin = "anonymous";
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          video.onloadeddata = done;
          video.onerror = done;
          window.setTimeout(done, 2500);
        });
        if (video.readyState >= 2) overlayVideos.set(ov.id, video);
        return;
      }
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

  const drawFrame = async (
    ctx: CanvasRenderingContext2D,
    relSec: number,
    allowContinuousPlay = false
  ) => {
    const t = trimStart + relSec;

    // 1. Seek or pace active clip video strictly within clip's cropped window BEFORE touching canvas pixels
    const activeClip =
      clipsToLoad.find((c) => t >= c.start && t < c.start + c.duration) ??
      clipsToLoad[clipsToLoad.length - 1] ??
      null;
    const activeVideo = activeClip ? clipVideos.get(activeClip.id) : undefined;
    const clipTimelineSec = activeClip ? Math.max(0, t - activeClip.start) : t;
    const clipLocalSec = activeClip
      ? getClipSourceTime(activeClip, clipTimelineSec)
      : t;
    const clipStillWithinWindow = activeClip
      ? clipTimelineSec < Math.max(0.05, activeClip.duration) - 0.015
      : true;
    const vidDur =
      activeVideo && Number.isFinite(activeVideo.duration) && activeVideo.duration > 0
        ? activeVideo.duration
        : activeClip?.source_duration ?? Infinity;
    const videoStillActive = Boolean(
      activeClip && clipStillWithinWindow && clipLocalSec < Math.max(0.05, vidDur) - 0.04
    );

    if (activeVideo && activeClip && videoStillActive) {
      activeVideo.playbackRate = getClipSpeedAt(activeClip, clipTimelineSec);
      if (allowContinuousPlay && !(activeClip.speed_curve?.length)) {
        if (activeVideo.paused) {
          await seekVideoFrame(activeVideo, clipLocalSec);
          activeVideo.play().catch(() => {});
        } else if (Math.abs(activeVideo.currentTime - clipLocalSec) > 0.08) {
          await seekVideoFrame(activeVideo, clipLocalSec);
        }
      } else {
        if (!activeVideo.paused) activeVideo.pause();
        await seekVideoFrame(activeVideo, clipLocalSec);
      }
    } else if (activeVideo && !activeVideo.paused) {
      activeVideo.pause();
    }
    clipVideos.forEach((vid, id) => {
      if (activeClip?.id !== id && !vid.paused) {
        vid.pause();
      }
    });
    for (const overlay of project.overlays) {
      if (overlay.kind !== "video") continue;
      const video = overlayVideos.get(overlay.id);
      if (!video) continue;
      if (t < overlay.start || t > overlay.end) {
        video.pause();
        continue;
      }
      const overlayTime = t - overlay.start;
      if (allowContinuousPlay) {
        if (video.paused) {
          await seekVideoFrame(video, overlayTime);
          video.play().catch(() => undefined);
        } else if (Math.abs(video.currentTime - overlayTime) > 0.1) {
          await seekVideoFrame(video, overlayTime);
        }
      } else {
        video.pause();
        await seekVideoFrame(video, overlayTime);
      }
    }

    // 2. Compose full frame onto target canvas (use clip bg_color as canvas background when video has ended)
    ctx.save();
    ctx.fillStyle = activeClip?.bg_color || "#0b0d12";
    ctx.fillRect(0, 0, width, height);

    // Compute active transition alpha/offset if inside intro, outro, or between-slide cut window
    let stageAlpha = 1;
    let stageSlideX = 0;
    const txDur = Math.max(0.15, project.transition.duration || 0.6);
    if (
      project.transition.intro_transition !== "none" &&
      t >= trimStart &&
      t <= trimStart + txDur
    ) {
      const p = Math.min(1, Math.max(0, (t - trimStart) / txDur));
      stageAlpha = p;
      if (project.transition.intro_transition.includes("slide") || project.transition.intro_transition.includes("wipe")) {
        stageSlideX = (1 - p) * width * 0.15;
      }
    } else if (
      project.transition.outro_transition !== "none" &&
      t >= trimEnd - txDur &&
      t <= trimEnd
    ) {
      const p = Math.min(1, Math.max(0, (trimEnd - t) / txDur));
      stageAlpha = p;
    } else if (activeClip && activeClip.transition && activeClip.transition !== "none") {
      const cTxDur = Math.max(0.15, activeClip.transition_duration || txDur);
      if (clipTimelineSec <= cTxDur) {
        const p = Math.min(1, Math.max(0, clipTimelineSec / cTxDur));
        stageAlpha = p;
        if (activeClip.transition.includes("slide") || activeClip.transition.includes("wipe")) {
          stageSlideX = (1 - p) * width * 0.18;
        }
      }
    }

    // Apply zoom, pan & active transition transform
    const z = project.canvas_transform.zoom || 1;
    const px = ((project.canvas_transform.pan_x || 0) / 100) * width + stageSlideX;
    const py = ((project.canvas_transform.pan_y || 0) / 100) * height;

    ctx.save();
    ctx.globalAlpha = stageAlpha;
    ctx.translate(width / 2 + px, height / 2 + py);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);

    const vfx = project.video_effect;
    const fxFilters: string[] = [];
    if (vfx && vfx.effect_id !== "none") {
      ctx.globalAlpha = stageAlpha * (vfx.opacity ?? 1);
      if (vfx.effect_id === "blur") fxFilters.push("blur(4px)");
      else if (vfx.effect_id === "bw") fxFilters.push("grayscale(1) contrast(1.18)");
      else if (vfx.effect_id === "sepia") fxFilters.push("sepia(0.88)");
      else if (vfx.effect_id === "vintage") fxFilters.push("sepia(0.45) contrast(1.12) saturate(1.15)");
      else if (vfx.effect_id === "dreamy") fxFilters.push("blur(1.5px) brightness(1.12) saturate(1.28)");
      else if (vfx.effect_id === "light_leak") fxFilters.push("brightness(1.08) saturate(1.25)");
    }
    const vf = project.video_filter;
    if (vf) {
      if (vf.brightness !== undefined && vf.brightness !== 100) fxFilters.push(`brightness(${vf.brightness}%)`);
      if (vf.contrast !== undefined && vf.contrast !== 100) fxFilters.push(`contrast(${vf.contrast}%)`);
      if (vf.saturation !== undefined && vf.saturation !== 100) fxFilters.push(`saturate(${vf.saturation}%)`);
      if (vf.hue !== undefined && vf.hue !== 0) fxFilters.push(`hue-rotate(${vf.hue}deg)`);
    }
    if (fxFilters.length > 0) {
      ctx.filter = fxFilters.join(" ");
    }

    // Background-pinned cover images/videos (aspect-preserving cover fill behind foreground content)
    for (const ov of project.overlays) {
      if (!ov.is_background || (ov.kind !== "image" && ov.kind !== "video")) continue;
      if (t < ov.start || t > ov.end) continue;
      const bgImg = overlayImages.get(ov.id);
      const bgVid = overlayVideos.get(ov.id);
      const mediaW = ov.kind === "image" ? bgImg?.naturalWidth || 0 : bgVid?.videoWidth || 0;
      const mediaH = ov.kind === "image" ? bgImg?.naturalHeight || 0 : bgVid?.videoHeight || 0;
      const srcEl = ov.kind === "image" ? bgImg : bgVid;
      if (srcEl && mediaW > 0 && mediaH > 0) {
        ctx.save();
        ctx.globalAlpha = stageAlpha * ov.opacity;
        const coverRatio = Math.max(width / mediaW, height / mediaH);
        const dw = mediaW * coverRatio;
        const dh = mediaH * coverRatio;
        ctx.drawImage(srcEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.restore();
      }
    }

    const clipCrop = activeClip?.crop;
    const hasClipCrop =
      Boolean(clipCrop && (clipCrop.top || clipCrop.right || clipCrop.bottom || clipCrop.left));
    if (hasClipCrop && clipCrop) {
      ctx.save();
      const cx0 = (clipCrop.left / 100) * width;
      const cy0 = (clipCrop.top / 100) * height;
      const cw = Math.max(4, width - cx0 - (clipCrop.right / 100) * width);
      const ch = Math.max(4, height - cy0 - (clipCrop.bottom / 100) * height);
      ctx.beginPath();
      ctx.rect(cx0, cy0, cw, ch);
      ctx.clip();
    }

    const clipImg = activeClip ? clipImages.get(activeClip.id) : undefined;
    if (activeVideo && activeClip && videoStillActive) {
      // Fit contain preserving aspect ratio inside canvas (never stretched)
      const vw = activeVideo.videoWidth || width;
      const vh = activeVideo.videoHeight || height;
      const ratio = Math.min(width / vw, height / vh);
      const dw = vw * ratio;
      const dh = vh * ratio;
      ctx.drawImage(activeVideo, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else if (clipImg && activeClip) {
      const ratio = Math.min(
        width / Math.max(1, clipImg.naturalWidth),
        height / Math.max(1, clipImg.naturalHeight)
      );
      const dw = clipImg.naturalWidth * ratio;
      const dh = clipImg.naturalHeight * ratio;
      ctx.drawImage(clipImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else if (activeClip?.sample_scene && videoStillActive) {
      // Built-in real animated sample video scenes during source_duration
      drawAnimatedSampleScene(ctx, activeClip.sample_scene, clipLocalSec, width, height);
    } else if (activeClip && !activeVideo && !clipImg && !activeClip.sample_scene) {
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
    if (hasClipCrop) {
      ctx.restore();
    }

    // Watermark removal patches (real video-frame pixel blur / mosaic / fill inside video transform)
    for (const wm of project.watermark_removals) {
      if (!wm.enabled) continue;
      const wx = (wm.x / 100) * width;
      const wy = (wm.y / 100) * height;
      const ww = Math.max(4, (wm.width / 100) * width);
      const wh = Math.max(4, (wm.height / 100) * height);
      ctx.save();
      if (wm.mode === "fill") {
        ctx.fillStyle = "rgba(0,0,0,0.92)";
        ctx.fillRect(wx, wy, ww, wh);
      } else if (wm.mode === "mosaic" && patchCtx) {
        const blockScale = Math.max(4, Math.min(24, Math.round(wm.blur_strength * 0.7)));
        const sw = Math.max(2, Math.floor(ww / blockScale));
        const sh = Math.max(2, Math.floor(wh / blockScale));
        patchCtx.clearRect(0, 0, width, height);
        patchCtx.drawImage(ctx.canvas, wx, wy, ww, wh, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(patchCanvas, 0, 0, sw, sh, wx, wy, ww, wh);
        ctx.imageSmoothingEnabled = true;
      } else if (patchCtx) {
        patchCtx.clearRect(0, 0, width, height);
        patchCtx.drawImage(ctx.canvas, 0, 0);
        ctx.beginPath();
        ctx.rect(wx, wy, ww, wh);
        ctx.clip();
        ctx.filter = `blur(${Math.max(4, wm.blur_strength)}px)`;
        ctx.drawImage(patchCanvas, 0, 0);
        ctx.filter = "none";
      }
      ctx.restore();
    }
    ctx.restore();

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

    // Foreground canvas overlays (skip is_background already rendered behind main content)
    for (const rawOverlay of project.overlays) {
      if (rawOverlay.is_background) continue;
      const ov = {
        ...rawOverlay,
        ...evaluateOverlayKeyframes(rawOverlay, t - rawOverlay.start),
      };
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
        const overlayVideo = overlayVideos.get(ov.id);
        if (ov.kind === "image" && img) {
          const iw = (ov.width / 100) * width;
          const ih = iw * (img.naturalHeight / Math.max(1, img.naturalWidth));
          const imgFilters = [
            ov.brightness !== undefined && ov.brightness !== 100 ? `brightness(${ov.brightness}%)` : "",
            ov.contrast !== undefined && ov.contrast !== 100 ? `contrast(${ov.contrast}%)` : "",
            ov.saturation !== undefined && ov.saturation !== 100 ? `saturate(${ov.saturation}%)` : "",
            ov.blur ? `blur(${ov.blur}px)` : "",
            ov.grayscale ? "grayscale(1)" : "",
          ].filter(Boolean);
          if (imgFilters.length > 0) ctx.filter = imgFilters.join(" ");
          if (ov.flip_h || ov.flip_v) {
            ctx.scale(ov.flip_h ? -1 : 1, ov.flip_v ? -1 : 1);
          }
          if (ov.crop && (ov.crop.top || ov.crop.right || ov.crop.bottom || ov.crop.left)) {
            const cTop = (ov.crop.top / 100) * ih;
            const cRight = (ov.crop.right / 100) * iw;
            const cBottom = (ov.crop.bottom / 100) * ih;
            const cLeft = (ov.crop.left / 100) * iw;
            ctx.beginPath();
            ctx.rect(-iw / 2 + cLeft, -ih / 2 + cTop, Math.max(2, iw - cLeft - cRight), Math.max(2, ih - cTop - cBottom));
            ctx.clip();
          }
          if (ov.border_radius && ov.border_radius > 0) {
            ctx.beginPath();
            ctx.roundRect(-iw / 2, -ih / 2, iw, ih, Math.min(iw, ih) * (ov.border_radius / 100));
            ctx.clip();
          }
          ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
        } else if (ov.kind === "video" && overlayVideo) {
          const vw = (ov.width / 100) * width;
          const vh = vw * (overlayVideo.videoHeight / Math.max(1, overlayVideo.videoWidth));
          ctx.drawImage(overlayVideo, -vw / 2, -vh / 2, vw, vh);
        } else {
          const fs = Math.max(12, Math.round((ov.font_size ? ov.font_size * 0.85 : (ov.width / 18) * 16)));
          const weight = ov.bold === false ? "400" : "700";
          const italic = ov.italic ? "italic " : "";
          ctx.font = `${italic}${weight} ${fs}px "${ov.font_family || "Inter"}", "Nirmala UI", sans-serif`;
          if (ov.shadow_enabled !== false) {
            ctx.shadowColor = ov.shadow_color || "rgba(0,0,0,0.85)";
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 2;
          }
          const metrics = ctx.measureText(ov.label);
          const bw = metrics.width + 24;
          const bh = fs + 16;
          if (ov.bg_enabled !== false) {
            ctx.fillStyle = ov.bg_color;
            ctx.beginPath();
            ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
            ctx.fill();
          }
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
        ctx.textBaseline = "middle";

        const hasPerCap =
          cap.pos_x != null && cap.pos_y != null && (cap.position ?? "custom") === "custom";
        const effPos = hasPerCap ? "custom" : cap.position ?? style.position;
        const capX = hasPerCap ? cap.pos_x! : style.pos_x;
        const capY = hasPerCap ? cap.pos_y! : style.pos_y;
        const capRot = cap.rotation ?? style.rotation ?? 0;

        // Word-wrap without mid-word breaks inside 74% max width
        const maxBoxWidth = width * 0.74;
        const paragraphs = cap.text.split("\n");
        const lines: string[] = [];
        for (const para of paragraphs) {
          const words = para.trim().split(/\s+/).filter(Boolean);
          if (words.length === 0) continue;
          let cur = words[0];
          for (let w = 1; w < words.length; w++) {
            const candidate = `${cur} ${words[w]}`;
            if (ctx.measureText(candidate).width <= maxBoxWidth) {
              cur = candidate;
            } else {
              lines.push(cur);
              cur = words[w];
            }
          }
          lines.push(cur);
        }
        if (lines.length === 0) lines.push(cap.text);

        const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const lineHeight = fontSize * 1.32;
        const totalTextH = lines.length * lineHeight;

        const alignMode =
          effPos === "custom"
            ? capX >= 66
              ? "right"
              : capX <= 34
              ? "left"
              : "center"
            : "center";
        ctx.textAlign = alignMode;

        const rawCx = effPos === "custom" ? (capX / 100) * width : width / 2;
        const cx =
          alignMode === "right"
            ? Math.min(width - 24, rawCx + (1 - capX / 100) * maxLineW)
            : alignMode === "left"
            ? Math.max(24, rawCx - (capX / 100) * maxLineW)
            : rawCx;
        const baseCy =
          effPos === "custom"
            ? (capY / 100) * height
            : effPos === "top"
            ? style.margin_v + totalTextH / 2 + idx * (totalTextH + 14)
            : effPos === "center"
            ? height / 2 + idx * (totalTextH + 14)
            : height - style.margin_v - totalTextH / 2 - idx * (totalTextH + 14);

        ctx.translate(cx, baseCy);
        ctx.rotate((capRot * Math.PI) / 180);

        const boxLeft =
          alignMode === "right"
            ? -maxLineW - 14
            : alignMode === "left"
            ? -14
            : -maxLineW / 2 - 14;
        if (style.bg_opacity > 0.02) {
          ctx.fillStyle = hexToRgba(style.bg_color, style.bg_opacity);
          ctx.beginPath();
          ctx.roundRect(
            boxLeft,
            -totalTextH / 2 - 6,
            maxLineW + 28,
            totalTextH + 12,
            6
          );
          ctx.fill();
        }
        lines.forEach((line, lIdx) => {
          const ly = -totalTextH / 2 + lineHeight * (lIdx + 0.5);
          if (style.outline_width > 0 && style.bg_opacity <= 0.02) {
            ctx.strokeStyle = style.outline_color;
            ctx.lineWidth = style.outline_width * 1.8;
            ctx.strokeText(line, 0, ly);
          }
          ctx.fillStyle = style.text_color;
          ctx.fillText(line, 0, ly);
        });
        ctx.restore();
      });
    }

    ctx.restore();
  };

  const dispose = () => {
    clipVideos.forEach((v) => {
      v.pause();
      v.src = "";
    });
    overlayVideos.forEach((v) => {
      v.pause();
      v.src = "";
    });
  };

  return { width, height, trimStart, trimEnd, totalDur, drawFrame, dispose };
}

/**
 * Render the exact edited project (every clip & slide in project.clips, zoom/pan,
 * watermark removal, shape patterns, badge/image/video/vignette overlays, drawings,
 * brand watermark, audio tracks, and styled/rotated/weighted Bengali & English subtitles)
 * in-browser via Canvas + WebAudio + MediaRecorder.
 */
export async function exportProjectInBrowser(
  project: Project,
  localVideoUrl: string | null,
  options: {
    burn_subtitles: boolean;
    include_srt: boolean;
    format?: "MP4" | "WebM";
    fps?: number;
    quality?: string;
  },
  onProgress?: (pct: number) => void
): Promise<ClientExportOutput> {
  const renderer = await createProjectRenderer(project, localVideoUrl, {
    burn_subtitles: options.burn_subtitles,
    maxDim: 1280,
  });
  const { width, height, trimStart, trimEnd, totalDur, drawFrame } = renderer;

  const streamCanvas = document.createElement("canvas");
  streamCanvas.width = width;
  streamCanvas.height = height;
  const streamCtx = streamCanvas.getContext("2d");
  if (!streamCtx) {
    renderer.dispose();
    throw new Error("Canvas 2D context is not available in this browser.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    renderer.dispose();
    throw new Error("Offscreen Canvas 2D context is not available in this browser.");
  }

  const wantWebm = options.format === "WebM";
  const candidateMimes = wantWebm
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm;codecs=vp9", "video/webm"]
    : [
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4;codecs=avc1",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp9",
        "video/webm",
      ];
  const supportedMimes =
    typeof MediaRecorder !== "undefined"
      ? candidateMimes.filter((m) => MediaRecorder.isTypeSupported(m))
      : [];

  if (supportedMimes.length === 0 || typeof streamCanvas.captureStream !== "function") {
    renderer.dispose();
    throw new Error(
      "Browser MediaRecorder is unavailable. Start the FastAPI + FFmpeg backend for MP4 rendering."
    );
  }

  const fpsNum = Math.max(24, Math.min(60, options.fps || 30));
  const videoBitsPerSecond =
    options.quality === "Ultra"
      ? 6_000_000
      : options.quality === "Medium"
      ? 2_000_000
      : 3_800_000;

  // Decode project audio clips (music, voiceovers, unmuted videos) into WebAudio for clean muxing
  type DecodedAudioEntry = {
    buffer: AudioBuffer;
    timelineStart: number;
    sourceOffset: number;
    duration: number;
    volume: number;
  };
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const decodedAudio: DecodedAudioEntry[] = [];

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      audioDest = audioCtx.createMediaStreamDestination();
      const audioCandidates: Array<{
        url: string;
        timelineStart: number;
        sourceOffset: number;
        duration: number;
        volume: number;
      }> = [];

      for (const m of project.music_tracks) {
        const src = m.audioUrl || (m.filename ? `/api/media/uploads/${encodeURIComponent(m.filename)}` : "");
        if (src && m.duration > 0) {
          audioCandidates.push({
            url: src,
            timelineStart: m.start,
            sourceOffset: 0,
            duration: m.duration,
            volume: m.volume ?? 0.55,
          });
        }
      }
      for (const vo of project.voiceovers) {
        const src = vo.filename ? `/api/media/uploads/${encodeURIComponent(vo.filename)}` : "";
        if (src) {
          audioCandidates.push({
            url: src,
            timelineStart: vo.start,
            sourceOffset: 0,
            duration: vo.duration || 4,
            volume: 0.9,
          });
        }
      }
      for (const c of project.clips) {
        if (c.image_url || c.sample_scene) continue;
        const src =
          c.source_url ||
          c.localUrl ||
          (c.filename ? `/api/media/uploads/${encodeURIComponent(c.filename)}` : "");
        if (src) {
          audioCandidates.push({
            url: src,
            timelineStart: c.start,
            sourceOffset: c.source_offset || 0,
            duration: c.duration,
            volume: 0.95,
          });
        }
      }

      await Promise.all(
        audioCandidates.map(async (item) => {
          try {
            const resp = await fetch(item.url);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            if (!audioCtx || arr.byteLength < 64) return;
            const buf = await audioCtx.decodeAudioData(arr);
            decodedAudio.push({
              buffer: buf,
              timelineStart: item.timelineStart,
              sourceOffset: item.sourceOffset,
              duration: item.duration,
              volume: item.volume,
            });
          } catch {
            // Silently ignore silent video tracks or CORS-blocked audio so video export still succeeds
          }
        })
      );
    }
  } catch {
    // WebAudio unavailable; proceed with video-only export cleanly
  }

  const recordPass = async (chosenMime: string): Promise<Blob> => {
    await drawFrame(ctx, 0, false);
    streamCtx.drawImage(canvas, 0, 0);
    const videoStream = streamCanvas.captureStream(fpsNum);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioDest && decodedAudio.length > 0) {
      tracks.push(...audioDest.stream.getAudioTracks());
    }
    const combinedStream = new MediaStream(tracks);
    const videoTrack = tracks[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, {
        mimeType: chosenMime,
        videoBitsPerSecond,
      });
    } catch {
      recorder = new MediaRecorder(videoStream, {
        mimeType: chosenMime,
        videoBitsPerSecond,
      });
    }

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const scheduledNodes: AudioBufferSourceNode[] = [];
    if (audioCtx && audioDest && decodedAudio.length > 0) {
      if (audioCtx.state === "suspended") {
        await audioCtx.resume().catch(() => {});
      }
      const baseAudioT = audioCtx.currentTime + 0.04;
      for (const entry of decodedAudio) {
        const winStart = Math.max(trimStart, entry.timelineStart);
        const winEnd = Math.min(trimEnd, entry.timelineStart + entry.duration);
        if (winEnd <= winStart) continue;
        const when = baseAudioT + (winStart - trimStart);
        const offset = Math.max(0, entry.sourceOffset + (winStart - entry.timelineStart));
        const dur = Math.max(0.05, Math.min(winEnd - winStart, Math.max(0, entry.buffer.duration - offset)));
        if (dur <= 0.05) continue;
        const srcNode = audioCtx.createBufferSource();
        srcNode.buffer = entry.buffer;
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = entry.volume;
        srcNode.connect(gainNode);
        if (project.audio_denoise) {
          const strength = project.audio_denoise_strength ?? 0.65;
          const hp = audioCtx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = 60 + strength * 70;
          const lp = audioCtx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = 11000 - strength * 3500;
          gainNode.connect(hp);
          hp.connect(lp);
          lp.connect(audioDest);
        } else {
          gainNode.connect(audioDest);
        }
        srcNode.start(when, offset, dur);
        scheduledNodes.push(srcNode);
      }
    }

    const framePeriodMs = 1000 / fpsNum;
    const totalSteps = Math.max(fpsNum, Math.round(totalDur * fpsNum));

    recorder.start(100);
    try {
      const startPerf = performance.now();
      for (let i = 0; i <= totalSteps; i++) {
        const rel = Math.min(totalDur, i / fpsNum);
        await drawFrame(ctx, rel, true);
        const waitMs = startPerf + i * framePeriodMs - performance.now();
        if (waitMs > 2) {
          await new Promise((r) => window.setTimeout(r, waitMs));
        }
        streamCtx.drawImage(canvas, 0, 0);
        try {
          videoTrack?.requestFrame?.();
        } catch {
          // ignore
        }
        if (i % 3 === 0 || i === totalSteps) {
          onProgress?.(Math.min(96, Math.round((i / totalSteps) * 95)));
        }
      }
    } finally {
      scheduledNodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // ignore
        }
      });
    }

    const blob = await new Promise<Blob>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(chunks, { type: chosenMime }));
      };
      recorder.onstop = done;
      recorder.onerror = done;
      window.setTimeout(done, 2500);
      if (recorder.state === "recording") {
        try {
          recorder.requestData();
        } catch {
          // ignore
        }
        recorder.stop();
      } else {
        done();
      }
    });
    videoStream.getTracks().forEach((tr) => tr.stop());
    return blob;
  };

  try {
    let mimeType = supportedMimes[0];
    let videoBlob = await recordPass(mimeType);
    if (videoBlob.size < 256) {
      const webmFallback = supportedMimes.find((m) => m.includes("webm") && m !== mimeType);
      if (webmFallback) {
        mimeType = webmFallback;
        videoBlob = await recordPass(mimeType);
      }
    }
    if (videoBlob.size === 0) {
      throw new Error("Export produced an empty recording. Try WebM format or shorten the clip.");
    }
    onProgress?.(100);

    const ext = mimeType.includes("mp4") ? "mp4" : "webm";
    const videoUrl = URL.createObjectURL(videoBlob);
    const safeBase = project.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "video_studio";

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
  } finally {
    renderer.dispose();
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
  }
}
