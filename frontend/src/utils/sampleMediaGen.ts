import {
  LOCAL_MUSIC_PRESETS,
  POPULAR_SFX_PRESETS,
  synthesizeLocalMusicBlobUrl,
  synthesizeSfxBlobUrl,
} from "./musicSynth";
import type { MediaLibraryItem } from "../types/studio";

export type SampleSceneId = "mountain" | "beach" | "city" | "forest" | "sunset";

const photoCache = new Map<string, string>();
const thumbCache = new Map<string, string>();

/**
 * Draw deterministic, rich 60fps animated scene frames onto any CanvasRenderingContext2D
 * (used identically by Media thumbnails, VideoPreview live playback, and Browser MP4 Export).
 */
export function drawAnimatedSampleScene(
  ctx: CanvasRenderingContext2D,
  scene: SampleSceneId | string,
  tSec: number,
  w: number,
  h: number
): void {
  ctx.save();
  if (scene === "mountain") {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, "#0f172a");
    sky.addColorStop(0.55, "#1d4ed8");
    sky.addColorStop(1, "#38bdf8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunY = h * (0.28 + Math.sin(tSec * 0.25) * 0.04);
    const sunGrad = ctx.createRadialGradient(w * 0.74, sunY, 4, w * 0.74, sunY, w * 0.14);
    sunGrad.addColorStop(0, "#fef08a");
    sunGrad.addColorStop(0.4, "rgba(253,224,71,0.55)");
    sunGrad.addColorStop(1, "rgba(253,224,71,0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(w * 0.74, sunY, w * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Drifting clouds
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    for (let i = 0; i < 4; i++) {
      const cx = (((i * 0.28 + tSec * 0.025) % 1.2) - 0.1) * w;
      const cy = h * (0.16 + (i % 2) * 0.08);
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.09, h * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Back & front mountains
    const drawPeak = (fill: string, base: number, shift: number, peaks: number[]) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, h);
      peaks.forEach((p, idx) => {
        const px = (idx / (peaks.length - 1)) * w + shift;
        ctx.lineTo(px, h * p);
      });
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      void base;
    };
    drawPeak("#1e293b", h, Math.sin(tSec * 0.2) * 8, [0.68, 0.42, 0.58, 0.34, 0.56, 0.44, 0.68]);
    drawPeak("#0f172a", h, -Math.sin(tSec * 0.2) * 10, [0.76, 0.55, 0.69, 0.48, 0.72, 0.57, 0.78]);

    // Lake shimmer
    const lake = ctx.createLinearGradient(0, h * 0.72, 0, h);
    lake.addColorStop(0, "#0284c7");
    lake.addColorStop(1, "#082f49");
    ctx.fillStyle = lake;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    for (let i = 0; i < 6; i++) {
      const rx = w * (0.15 + ((i * 0.14 + tSec * 0.03) % 0.75));
      ctx.fillRect(rx, h * (0.76 + i * 0.035), w * 0.12, 2);
    }
  } else if (scene === "beach") {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
    sky.addColorStop(0, "#0284c7");
    sky.addColorStop(1, "#67e8f9");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Ocean + rolling waves
    ctx.fillStyle = "#0891b2";
    ctx.fillRect(0, h * 0.52, w, h * 0.28);
    for (let layer = 0; layer < 4; layer++) {
      ctx.fillStyle = layer % 2 === 0 ? "rgba(165,243,252,0.38)" : "rgba(6,182,212,0.55)";
      ctx.beginPath();
      const baseY = h * (0.58 + layer * 0.055);
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += Math.max(12, w / 28)) {
        const y = baseY + Math.sin(x * 0.02 + tSec * (2.1 + layer * 0.4) + layer) * (h * 0.018);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    // Warm sand
    const sand = ctx.createLinearGradient(0, h * 0.78, 0, h);
    sand.addColorStop(0, "#fde68a");
    sand.addColorStop(1, "#d97706");
    ctx.fillStyle = sand;
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
  } else if (scene === "city") {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#090d1e");
    sky.addColorStop(0.65, "#312e81");
    sky.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 97) % 100) * 0.01 * w;
      const sy = ((i * 53) % 45) * 0.01 * h;
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 2 + i));
      ctx.globalAlpha = alpha;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;

    // Skyline silhouettes + lit animated windows
    const heights = [0.46, 0.32, 0.55, 0.28, 0.48, 0.36, 0.6, 0.34, 0.5];
    const bw = w / heights.length;
    heights.forEach((hf, idx) => {
      const bx = idx * bw;
      const by = h * hf;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(bx + 2, by, bw - 4, h - by);
      for (let wy = by + 10; wy < h - 18; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 12) {
          const lit = ((wx + wy + Math.floor(tSec * 1.4)) % 5) !== 0;
          ctx.fillStyle = lit ? (idx % 2 === 0 ? "#fde047" : "#38bdf8") : "#1e293b";
          ctx.fillRect(wx, wy, 6, 8);
        }
      }
    });
    // Traffic light streaks
    const streakX = ((tSec * 0.32) % 1.2) * w - w * 0.1;
    ctx.fillStyle = "rgba(244,63,94,0.8)";
    ctx.fillRect(streakX, h * 0.91, w * 0.14, 3);
    ctx.fillStyle = "rgba(56,189,248,0.85)";
    ctx.fillRect(w - streakX, h * 0.94, w * 0.12, 3);
  } else if (scene === "forest") {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#052e16");
    bg.addColorStop(0.55, "#14532d");
    bg.addColorStop(1, "#022c22");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sunbeams
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = "rgba(187,247,208,0.08)";
      ctx.beginPath();
      const x = w * (0.15 + i * 0.18 + Math.sin(tSec * 0.4 + i) * 0.02);
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w * 0.08, 0);
      ctx.lineTo(x + w * 0.22, h);
      ctx.lineTo(x + w * 0.04, h);
      ctx.closePath();
      ctx.fill();
    }
    // Pine trees
    for (let i = 0; i < 9; i++) {
      const tx = (i / 8) * w;
      const sway = Math.sin(tSec * 1.5 + i) * 4;
      const th = h * (0.45 + (i % 3) * 0.12);
      ctx.fillStyle = i % 2 === 0 ? "#064e3b" : "#065f46";
      ctx.beginPath();
      ctx.moveTo(tx + sway, h - th);
      ctx.lineTo(tx + w * 0.09, h);
      ctx.lineTo(tx - w * 0.09, h);
      ctx.closePath();
      ctx.fill();
    }
    // Glowing fireflies
    ctx.fillStyle = "#bef264";
    for (let f = 0; f < 14; f++) {
      const fx = ((Math.sin(tSec * 0.8 + f * 2.1) * 0.45 + 0.5) * w);
      const fy = ((Math.cos(tSec * 0.6 + f * 1.7) * 0.35 + 0.55) * h);
      ctx.beginPath();
      ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Sunset scene
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
    sky.addColorStop(0, "#4c1d95");
    sky.addColorStop(0.5, "#db2777");
    sky.addColorStop(1, "#f59e0b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunR = Math.min(w, h) * 0.18;
    const sunY = h * (0.52 + Math.sin(tSec * 0.3) * 0.04);
    const sun = ctx.createRadialGradient(w * 0.5, sunY, 5, w * 0.5, sunY, sunR * 1.4);
    sun.addColorStop(0, "#fef9c3");
    sun.addColorStop(0.6, "#fb923c");
    sun.addColorStop(1, "rgba(251,146,60,0)");
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(w * 0.5, sunY, sunR * 1.4, 0, Math.PI * 2);
    ctx.fill();

    const water = ctx.createLinearGradient(0, h * 0.66, 0, h);
    water.addColorStop(0, "#7c2d12");
    water.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = water;
    ctx.fillRect(0, h * 0.66, w, h * 0.34);

    // Animated golden sun reflection ripples
    for (let r = 0; r < 8; r++) {
      const rw = w * (0.28 - r * 0.025 + Math.sin(tSec * 3 + r) * 0.03);
      ctx.fillStyle = "rgba(253,224,71,0.55)";
      ctx.fillRect(w / 2 - rw / 2, h * (0.69 + r * 0.036), rw, 3);
    }
  }
  ctx.restore();
}

export function getSampleSceneThumbnailUrl(scene: SampleSceneId): string {
  const existing = thumbCache.get(scene);
  if (existing) return existing;
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    drawAnimatedSampleScene(ctx, scene, 1.8, canvas.width, canvas.height);
  }
  const url = canvas.toDataURL("image/png");
  thumbCache.set(scene, url);
  return url;
}

export function getSamplePhotoDataUrl(
  photoId: "flower" | "mountain_photo" | "sunset_photo" | "neon_photo"
): string {
  const existing = photoCache.get(photoId);
  if (existing) return existing;
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const w = canvas.width;
  const h = canvas.height;
  if (photoId === "flower") {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, "#be185d");
    bg.addColorStop(0.5, "#831843");
    bg.addColorStop(1, "#1f122b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Botanical flower petals artwork
    ctx.save();
    ctx.translate(w / 2, h / 2);
    for (let ring = 0; ring < 2; ring++) {
      const petals = ring === 0 ? 10 : 8;
      const rad = ring === 0 ? 155 : 105;
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / petals + ring * 0.25);
        const pg = ctx.createLinearGradient(0, -rad, 0, 0);
        pg.addColorStop(0, ring === 0 ? "#fbcfe8" : "#fdf2f8");
        pg.addColorStop(1, "#ec4899");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, -rad * 0.65, rad * 0.28, rad * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (photoId === "mountain_photo") {
    drawAnimatedSampleScene(ctx, "mountain", 2.4, w, h);
  } else if (photoId === "sunset_photo") {
    drawAnimatedSampleScene(ctx, "sunset", 3.1, w, h);
  } else {
    drawAnimatedSampleScene(ctx, "city", 4.2, w, h);
  }

  const url = canvas.toDataURL("image/png");
  photoCache.set(photoId, url);
  return url;
}

export function buildRealDefaultMediaLibrary(): MediaLibraryItem[] {
  const twoMinPreset =
    LOCAL_MUSIC_PRESETS.find((m) => m.duration >= 120) ?? LOCAL_MUSIC_PRESETS[0];
  const twoMinChillUrl =
    typeof window !== "undefined" ? synthesizeLocalMusicBlobUrl(twoMinPreset) : undefined;
  const twoMinAmbientPreset =
    LOCAL_MUSIC_PRESETS.find((m) => m.id === "mus_2min_ambient") ?? LOCAL_MUSIC_PRESETS[2];
  const twoMinAmbientUrl =
    typeof window !== "undefined" ? synthesizeLocalMusicBlobUrl(twoMinAmbientPreset) : undefined;

  const sfxItems: MediaLibraryItem[] = POPULAR_SFX_PRESETS.map((sfx) => ({
    id: `lib_${sfx.id}`,
    kind: "audio",
    category: "sfx",
    sfx_id: sfx.id,
    name: `${sfx.name}.wav`,
    duration: sfx.duration,
    url: typeof window !== "undefined" ? synthesizeSfxBlobUrl(sfx) : undefined,
    bg_color: sfx.color,
    gradient: sfx.gradient,
  }));

  return [
    // Real Animated Videos (10s each)
    {
      id: "lib_mountain",
      kind: "video",
      category: "video",
      sample_scene: "mountain",
      name: "Mountain.mp4",
      duration: 10,
      source_duration: 10,
      thumbnailUrl: getSampleSceneThumbnailUrl("mountain"),
      bg_color: "#0b192c",
      gradient: "from-sky-700 via-blue-900 to-slate-900",
    },
    {
      id: "lib_beach",
      kind: "video",
      category: "video",
      sample_scene: "beach",
      name: "Beach.mp4",
      duration: 10,
      source_duration: 10,
      thumbnailUrl: getSampleSceneThumbnailUrl("beach"),
      bg_color: "#083344",
      gradient: "from-cyan-600 via-teal-800 to-slate-900",
    },
    {
      id: "lib_city",
      kind: "video",
      category: "video",
      sample_scene: "city",
      name: "City.mp4",
      duration: 10,
      source_duration: 10,
      thumbnailUrl: getSampleSceneThumbnailUrl("city"),
      bg_color: "#1e1b4b",
      gradient: "from-indigo-600 via-slate-800 to-zinc-900",
    },
    {
      id: "lib_sunset",
      kind: "video",
      category: "video",
      sample_scene: "sunset",
      name: "Sunset.mp4",
      duration: 10,
      source_duration: 10,
      thumbnailUrl: getSampleSceneThumbnailUrl("sunset"),
      bg_color: "#4c1d95",
      gradient: "from-amber-500 via-pink-800 to-slate-900",
    },

    // Real High-Res Photos
    {
      id: "lib_flower",
      kind: "image",
      category: "photo",
      name: "Flower.jpg",
      duration: 6,
      url: getSamplePhotoDataUrl("flower"),
      thumbnailUrl: getSamplePhotoDataUrl("flower"),
      bg_color: "#7c2d5c",
      gradient: "from-pink-600 via-rose-800 to-slate-900",
    },
    {
      id: "lib_mountain_photo",
      kind: "image",
      category: "photo",
      name: "Alpine_Peak.jpg",
      duration: 6,
      url: getSamplePhotoDataUrl("mountain_photo"),
      thumbnailUrl: getSamplePhotoDataUrl("mountain_photo"),
      bg_color: "#0f172a",
      gradient: "from-sky-600 via-indigo-800 to-slate-900",
    },
    {
      id: "lib_sunset_photo",
      kind: "image",
      category: "photo",
      name: "Golden_Horizon.jpg",
      duration: 6,
      url: getSamplePhotoDataUrl("sunset_photo"),
      thumbnailUrl: getSamplePhotoDataUrl("sunset_photo"),
      bg_color: "#7c2d12",
      gradient: "from-orange-500 via-rose-800 to-slate-900",
    },

    // Real 2-Minute (120s) Background Music Tracks
    {
      id: "lib_music_2min_chill",
      kind: "audio",
      category: "music",
      music_id: twoMinPreset.id,
      name: `${twoMinPreset.title} (2m).wav`,
      duration: 120,
      url: twoMinChillUrl,
      bg_color: "#1e1b4b",
      gradient: "from-indigo-700 via-violet-900 to-slate-950",
    },
    {
      id: "lib_music_2min_ambient",
      kind: "audio",
      category: "music",
      music_id: twoMinAmbientPreset.id,
      name: `${twoMinAmbientPreset.title} (2m).wav`,
      duration: 120,
      url: twoMinAmbientUrl,
      bg_color: "#0f172a",
      gradient: "from-emerald-700 via-teal-900 to-slate-950",
    },

    // Popular Sound Effects (Real WAV)
    ...sfxItems,
  ];
}
