import type { VideoClipItem } from "../types/studio";

/**
 * BeatsClips engine: analyzes audio energy peaks from an AudioBuffer or
 * falls back cleanly to a musical BPM beat grid, then aligns/cuts timeline
 * slides to musical beats.
 */
export async function detectAudioBeats(
  audioUrl: string | undefined,
  totalDuration: number,
  fallbackBpm = 120
): Promise<{ beats: number[]; bpm: number }> {
  const safeDur = Math.max(2, totalDuration || 10);
  const stepSec = 60 / Math.max(60, Math.min(180, fallbackBpm));

  if (audioUrl && typeof window !== "undefined") {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const resp = await fetch(audioUrl);
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          const ctx = new AudioCtx();
          try {
            const audioBuf = await ctx.decodeAudioData(buf);
            const data = audioBuf.getChannelData(0);
            const sr = audioBuf.sampleRate;
            const winSamples = Math.max(256, Math.floor(sr * 0.05));
            const energies: number[] = [];
            for (let i = 0; i < data.length; i += winSamples) {
              let sum = 0;
              const end = Math.min(data.length, i + winSamples);
              for (let j = i; j < end; j++) {
                sum += data[j] * data[j];
              }
              energies.push(Math.sqrt(sum / Math.max(1, end - i)));
            }
            const avg =
              energies.reduce((a, b) => a + b, 0) / Math.max(1, energies.length);
            const beats: number[] = [];
            let lastBeat = -0.35;
            for (let k = 1; k < energies.length - 1; k++) {
              const t = (k * winSamples) / sr;
              if (t > safeDur) break;
              if (
                energies[k] > avg * 1.32 &&
                energies[k] >= energies[k - 1] &&
                energies[k] >= energies[k + 1] &&
                t - lastBeat >= 0.35
              ) {
                beats.push(Number(t.toFixed(2)));
                lastBeat = t;
              }
            }
            if (beats.length >= 2) {
              const intervals: number[] = [];
              for (let i = 1; i < beats.length; i++) {
                intervals.push(beats[i] - beats[i - 1]);
              }
              const avgInt =
                intervals.reduce((a, b) => a + b, 0) / intervals.length;
              const estBpm = Math.max(
                60,
                Math.min(180, Math.round(60 / Math.max(0.25, avgInt)))
              );
              return { beats, bpm: estBpm };
            }
          } finally {
            void ctx.close().catch(() => {});
          }
        }
      }
    } catch {
      // Fall back cleanly to BPM grid
    }
  }

  const beats: number[] = [];
  for (let t = stepSec; t <= safeDur + 0.01; t += stepSec) {
    beats.push(Number(t.toFixed(2)));
  }
  return { beats, bpm: fallbackBpm };
}

export function syncClipsToBeats(
  clips: VideoClipItem[],
  beats: number[],
  beatsPerSlide = 2
): VideoClipItem[] {
  if (clips.length === 0 || beats.length === 0) return clips;
  const interval =
    beats.length >= 2
      ? Math.max(0.35, beats[1] - beats[0])
      : Math.max(0.4, beats[0]);
  // Keep multi-beat step comfortable so slides stay readable and never crush together
  const effectiveBeatsPerSlide =
    interval < 0.7 ? Math.max(beatsPerSlide, 4) : beatsPerSlide;
  const targetStep = Number(
    Math.max(1.5, interval * effectiveBeatsPerSlide).toFixed(2)
  );

  let cursor = 0;
  return clips.map((c, idx) => {
    const maxAvail = c.source_duration ?? Math.max(c.duration, targetStep);
    const alignedDur = Math.max(1.0, Math.min(maxAvail, targetStep));
    const out: VideoClipItem = {
      ...c,
      start: Number(cursor.toFixed(2)),
      duration: Number(alignedDur.toFixed(2)),
      transition:
        idx > 0 && (!c.transition || c.transition === "none")
          ? "fade"
          : c.transition,
      transition_duration: idx > 0 ? 0.25 : c.transition_duration,
    };
    cursor += out.duration;
    return out;
  });
}
