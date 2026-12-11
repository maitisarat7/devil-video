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

export function synthesizeLocalMusicBlobUrl(preset: LocalMusicPreset): string {
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * preset.duration);
  const samples = new Float32Array(totalSamples);
  const beatSec = 60 / preset.bpm;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const beatIdx = Math.floor(t / beatSec);
    const beatPos = (t % beatSec) / beatSec;
    const noteHz = preset.notesHz[beatIdx % preset.notesHz.length];
    const padHz = preset.notesHz[0] * 0.5;

    const env = Math.exp(-beatPos * 3.5);
    const melody = Math.sin(2 * Math.PI * noteHz * t) * 0.22 * env;
    const harmony = Math.sin(2 * Math.PI * padHz * t) * 0.14;
    const pulse = beatIdx % 2 === 0 ? Math.sin(2 * Math.PI * 70 * t) * Math.exp(-beatPos * 14) * 0.22 : 0;

    samples[i] = melody + harmony + pulse;
  }

  const blob = encodeWavFromFloat32(samples, sampleRate);
  return URL.createObjectURL(blob);
}
