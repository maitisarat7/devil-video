/**
 * 100% local in-browser canvas image processing utilities:
 * - Upscale Image (2x resolution + 3x3 unsharp sharpen kernel)
 * - Cutout (edge-sampled chroma & luminance background removal with soft alpha)
 * - Colorize B&W Image (multi-tone luminance palette mapping)
 */

async function loadCorsImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  if (!src.startsWith("data:") && !src.startsWith("blob:")) {
    img.crossOrigin = "anonymous";
  }
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not load image for processing."));
    img.src = src;
  });
  return img;
}

export async function upscaleImageDataUrl(
  src: string,
  scale = 2
): Promise<string> {
  const img = await loadCorsImage(src);
  const w = Math.min(2560, Math.max(64, Math.round(img.naturalWidth * scale)));
  const h = Math.min(2560, Math.max(64, Math.round(img.naturalHeight * scale)));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  // Subtle 3x3 sharpen convolution pass for crisp upscaled details
  const imgData = ctx.getImageData(0, 0, w, h);
  const srcPx = new Uint8ClampedArray(imgData.data);
  const dstPx = imgData.data;
  const rowStride = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * rowStride + x * 4;
      for (let c = 0; c < 3; c++) {
        const val =
          srcPx[i + c] * 5 -
          srcPx[i - 4 + c] -
          srcPx[i + 4 + c] -
          srcPx[i - rowStride + c] -
          srcPx[i + rowStride + c];
        dstPx[i + c] = Math.max(0, Math.min(255, val * 0.45 + srcPx[i + c] * 0.55));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function cutoutImageBackgroundDataUrl(
  src: string,
  tolerance = 46
): Promise<string> {
  const img = await loadCorsImage(src);
  const w = Math.min(1280, Math.max(32, img.naturalWidth));
  const h = Math.min(1280, Math.max(32, img.naturalHeight));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample 4 corners to estimate dominant backdrop color
  const sampleOffsets = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const off of sampleOffsets) {
    rSum += d[off];
    gSum += d[off + 1];
    bSum += d[off + 2];
  }
  const bgR = rSum / sampleOffsets.length;
  const bgG = gSum / sampleOffsets.length;
  const bgB = bSum / sampleOffsets.length;

  const softRange = Math.max(12, tolerance * 0.45);
  for (let i = 0; i < d.length; i += 4) {
    const dr = d[i] - bgR;
    const dg = d[i + 1] - bgG;
    const db = d[i + 2] - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist < tolerance) {
      d[i + 3] = 0;
    } else if (dist < tolerance + softRange) {
      const alphaRatio = (dist - tolerance) / softRange;
      d[i + 3] = Math.round(d[i + 3] * alphaRatio);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}

export type ColorizePreset = "natural" | "oceanic" | "cinema" | "vibrant";

export async function colorizeBwImageDataUrl(
  src: string,
  preset: ColorizePreset = "natural"
): Promise<string> {
  const img = await loadCorsImage(src);
  const w = Math.min(1280, Math.max(32, img.naturalWidth));
  const h = Math.min(1280, Math.max(32, img.naturalHeight));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const palettes: Record<
    ColorizePreset,
    { shadow: [number, number, number]; mid: [number, number, number]; high: [number, number, number] }
  > = {
    natural: { shadow: [28, 42, 68], mid: [185, 132, 92], high: [255, 240, 210] },
    oceanic: { shadow: [14, 38, 66], mid: [44, 148, 168], high: [224, 246, 255] },
    cinema: { shadow: [22, 34, 52], mid: [212, 142, 74], high: [255, 238, 198] },
    vibrant: { shadow: [42, 24, 72], mid: [218, 110, 128], high: [252, 242, 195] },
  };
  const pal = palettes[preset];

  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    let tr: number;
    let tg: number;
    let tb: number;
    if (lum < 0.5) {
      const t = lum * 2;
      tr = pal.shadow[0] * (1 - t) + pal.mid[0] * t;
      tg = pal.shadow[1] * (1 - t) + pal.mid[1] * t;
      tb = pal.shadow[2] * (1 - t) + pal.mid[2] * t;
    } else {
      const t = (lum - 0.5) * 2;
      tr = pal.mid[0] * (1 - t) + pal.high[0] * t;
      tg = pal.mid[1] * (1 - t) + pal.high[1] * t;
      tb = pal.mid[2] * (1 - t) + pal.high[2] * t;
    }
    // Preserve luminance fidelity while adding natural chromatic warmth
    const gray = lum * 255;
    d[i] = Math.max(0, Math.min(255, Math.round(gray * 0.42 + tr * 0.58)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(gray * 0.42 + tg * 0.58)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(gray * 0.42 + tb * 0.58)));
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}
