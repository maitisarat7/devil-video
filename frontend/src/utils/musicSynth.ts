export interface LocalMusicPreset {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  duration: number;
  pixabayQuery: string;
  notesHz: number[];
}

export const LOCAL_MUSIC_PRESETS: LocalMusicPreset[] = [
  {
    id: "mus_2min_lofi",
    title: "Lo-Fi Study Groove",
    genre: "2 Min Loop • Chill",
    bpm: 84,
    duration: 120,
    pixabayQuery: "lofi chill study beat 2 minutes",
    notesHz: [261.63, 329.63, 392.0, 493.88, 349.23, 440.0],
  },
  {
    id: "mus_2min_ambient",
    title: "Deep Cinematic Ambient",
    genre: "2 Min Loop • Documentary",
    bpm: 74,
    duration: 120,
    pixabayQuery: "cinematic ambient 2 minutes",
    notesHz: [220.0, 261.63, 329.63, 392.0, 440.0],
  },
  {
    id: "mus_lofi",
    title: "Lo-Fi Study Chill",
    genre: "Lo-Fi / Ambient",
    bpm: 84,
    duration: 12,
    pixabayQuery: "lofi chill study beat",
    notesHz: [261.63, 329.63, 392.0, 493.88],
  },
  {
    id: "mus_tech",
    title: "Upbeat Tech Explainer",
    genre: "Corporate / Tech",
    bpm: 118,
    duration: 12,
    pixabayQuery: "upbeat tech corporate",
    notesHz: [293.66, 369.99, 440.0, 587.33],
  },
  {
    id: "mus_cinema",
    title: "Cinematic Warm Pad",
    genre: "Documentary / Film",
    bpm: 72,
    duration: 12,
    pixabayQuery: "cinematic ambient documentary",
    notesHz: [220.0, 261.63, 329.63, 440.0],
  },
  {
    id: "mus_bengali",
    title: "Bengal Folk Acoustic",
    genre: "Folk / Storytelling",
    bpm: 96,
    duration: 12,
    pixabayQuery: "indian acoustic folk flute",
    notesHz: [246.94, 311.13, 369.99, 493.88],
  },
  {
    id: "mus_trailer",
    title: "Epic Trailer Pulse",
    genre: "Action / Promo",
    bpm: 128,
    duration: 12,
    pixabayQuery: "epic cinematic trailer",
    notesHz: [146.83, 220.0, 293.66, 349.23],
  },
  {
    id: "mus_piano",
    title: "Soft Vlog Piano",
    genre: "Lifestyle / Tutorial",
    bpm: 92,
    duration: 12,
    pixabayQuery: "soft piano vlog",
    notesHz: [261.63, 349.23, 440.0, 523.25],
  },
];

function encodeWavFromFloat32(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export interface SfxPreset {
  id: string;
  name: string;
  tag: string;
  duration: number;
  color: string;
  gradient: string;
}

export const POPULAR_SFX_PRESETS: SfxPreset[] = [
  {
    id: "sfx_whoosh",
    name: "Transition Whoosh",
    tag: "Transition",
    duration: 1.0,
    color: "#1e3a5f",
    gradient: "from-sky-600 via-blue-800 to-slate-900",
  },
  {
    id: "sfx_pop",
    name: "UI Pop Click",
    tag: "Button / UI",
    duration: 0.4,
    color: "#3b0764",
    gradient: "from-fuchsia-600 via-purple-800 to-slate-900",
  },
  {
    id: "sfx_chime",
    name: "Success Chime",
    tag: "Positive",
    duration: 1.2,
    color: "#064e3b",
    gradient: "from-emerald-500 via-teal-800 to-slate-900",
  },
  {
    id: "sfx_boom",
    name: "Cinematic Boom",
    tag: "Impact",
    duration: 1.8,
    color: "#7f1d1d",
    gradient: "from-rose-600 via-red-900 to-slate-950",
  },
  {
    id: "sfx_ding",
    name: "Bell Notification",
    tag: "Alert",
    duration: 1.0,
    color: "#78350f",
    gradient: "from-amber-500 via-orange-800 to-slate-900",
  },
  {
    id: "sfx_shutter",
    name: "Camera Shutter",
    tag: "Photo / Cut",
    duration: 0.5,
    color: "#312e81",
    gradient: "from-indigo-500 via-slate-800 to-zinc-900",
  },
];

const audioBlobCache = new Map<string, string>();

export function synthesizeLocalMusicBlobUrl(preset: LocalMusicPreset): string {
  const cached = audioBlobCache.get(preset.id);
  if (cached) return cached;
  const sampleRate = preset.duration >= 60 ? 16000 : 22050;
  const totalSamples = Math.floor(sampleRate * preset.duration);
  const samples = new Float32Array(totalSamples);
  const beatSec = 60 / preset.bpm;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const beatIdx = Math.floor(t / beatSec);
    const beatPos = (t % beatSec) / beatSec;
    const barIdx = Math.floor(beatIdx / 4);
    const noteHz = preset.notesHz[(beatIdx + barIdx) % preset.notesHz.length];
    const padHz = preset.notesHz[barIdx % preset.notesHz.length] * 0.5;

    const env = Math.exp(-beatPos * 3.2);
    const melody = Math.sin(2 * Math.PI * noteHz * t) * 0.2 * env;
    const harmony = Math.sin(2 * Math.PI * padHz * t) * 0.14;
    const pulse =
      beatIdx % 2 === 0
        ? Math.sin(2 * Math.PI * 68 * t) * Math.exp(-beatPos * 14) * 0.2
        : 0;

    // Gentle fade-in & fade-out on long tracks
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, Math.max(0, (preset.duration - t) / 2.0));
    samples[i] = (melody + harmony + pulse) * fadeIn * fadeOut;
  }

  const blob = encodeWavFromFloat32(samples, sampleRate);
  const url = URL.createObjectURL(blob);
  audioBlobCache.set(preset.id, url);
  return url;
}

export function synthesizeSfxBlobUrl(sfx: SfxPreset): string {
  const cached = audioBlobCache.get(sfx.id);
  if (cached) return cached;
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * sfx.duration);
  const samples = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const progress = t / sfx.duration;
    let val = 0;
    if (sfx.id === "sfx_whoosh") {
      const noise = Math.sin(i * 12.9898) * 0.5 + Math.cos(i * 4.31) * 0.5;
      const env = Math.sin(Math.PI * progress) ** 1.4;
      const sweep = Math.sin(2 * Math.PI * (180 + progress * 900) * t) * 0.25;
      val = (noise * 0.35 + sweep) * env;
    } else if (sfx.id === "sfx_pop") {
      const freq = 320 + Math.exp(-progress * 10) * 520;
      val = Math.sin(2 * Math.PI * freq * t) * Math.exp(-progress * 12) * 0.65;
    } else if (sfx.id === "sfx_chime") {
      const e1 = Math.exp(-t * 3.5);
      const e2 = Math.exp(-Math.max(0, t - 0.14) * 3.8);
      val =
        Math.sin(2 * Math.PI * 587.33 * t) * e1 * 0.35 +
        (t > 0.14 ? Math.sin(2 * Math.PI * 880 * t) * e2 * 0.38 : 0);
    } else if (sfx.id === "sfx_boom") {
      const pitch = 95 * Math.exp(-t * 2.2) + 32;
      const sub = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t * 2.4) * 0.72;
      const punch = Math.sin(i * 19.3) * Math.exp(-t * 14) * 0.22;
      val = sub + punch;
    } else if (sfx.id === "sfx_ding") {
      val =
        (Math.sin(2 * Math.PI * 1046.5 * t) * 0.4 +
          Math.sin(2 * Math.PI * 2093 * t) * 0.18) *
        Math.exp(-t * 4.2);
    } else {
      // Camera shutter double-click transient
      const c1 = t < 0.06 ? Math.sin(i * 33.7) * Math.exp(-t * 45) * 0.6 : 0;
      const c2 =
        t > 0.11 && t < 0.19
          ? Math.sin(i * 27.1) * Math.exp(-(t - 0.11) * 45) * 0.5
          : 0;
      val = c1 + c2;
    }
    samples[i] = val;
  }

  const blob = encodeWavFromFloat32(samples, sampleRate);
  const url = URL.createObjectURL(blob);
  audioBlobCache.set(sfx.id, url);
  return url;
}
