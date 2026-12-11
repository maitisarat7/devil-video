import type { VoicePreset } from "../data/catalog";

let activeAudioCtx: AudioContext | null = null;
let stopCurrentPreview: (() => void) | null = null;

function getVoiceBaseHz(voice: VoicePreset): number {
  if (voice.id === "fx_atlas" || voice.id === "en_us_titan" || voice.id === "bn_in_rudra") {
    return 92;
  }
  if (voice.id === "fx_spark") return 260;
  if (voice.id === "fx_echo_synth") return 145;
  const genderBase = voice.gender === "Female" ? 210 : voice.gender === "Male" ? 118 : 165;
  return Math.max(75, Math.min(310, genderBase * Math.pow(2, voice.pitch_st / 12)));
}

export function stopVoicePreview(): void {
  if (stopCurrentPreview) {
    stopCurrentPreview();
    stopCurrentPreview = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function previewVoiceWithVariety(
  voice: VoicePreset,
  text: string,
  speedOverride = 1.0,
  pitchOverrideSt = 0.0,
  mode: "hybrid" | "synth" | "speech" = "hybrid",
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): { usedVoiceName: string; stop: () => void } {
  stopVoicePreview();

  const effectiveRate = Math.max(0.65, Math.min(1.65, voice.rate * speedOverride));
  const totalPitchSt = Math.max(-8, Math.min(8, voice.pitch_st + pitchOverrideSt));
  const baseHz = Math.max(
    75,
    Math.min(320, getVoiceBaseHz(voice) * Math.pow(2, pitchOverrideSt / 12))
  );

  let usedVoiceName = `${voice.name} (Formant Synth)`;
  let ended = false;
  let synthEndTimer: number | null = null;
  let speechTimer: number | null = null;

  const finish = () => {
    if (ended) return;
    ended = true;
    if (synthEndTimer) window.clearTimeout(synthEndTimer);
    if (speechTimer) window.clearTimeout(speechTimer);
    callbacks?.onEnd?.();
  };

  callbacks?.onStart?.();

  let synthDurationMs = 0;
  if (mode !== "speech" && typeof window !== "undefined") {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        if (!activeAudioCtx) activeAudioCtx = new Ctx();
        if (activeAudioCtx.state === "suspended") {
          activeAudioCtx.resume().catch(() => undefined);
        }
        const ctx = activeAudioCtx;
        const now = ctx.currentTime;
        const syllables =
          mode === "synth"
            ? Math.min(8, Math.max(3, text.trim().split(/\s+/).length))
            : 3;
        const stepDur = 0.16 / effectiveRate;

        const osc = ctx.createOscillator();
        const modOsc = ctx.createOscillator();
        const modGain = ctx.createGain();
        const formant = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type =
          voice.gender === "Female"
            ? "triangle"
            : voice.id === "fx_echo_synth"
            ? "square"
            : "sawtooth";
        formant.type = "bandpass";
        formant.frequency.value = voice.gender === "Female" ? 1350 : 720;
        formant.Q.value = voice.id === "fx_echo_synth" ? 5.5 : 2.2;

        modOsc.frequency.value = voice.id === "fx_echo_synth" ? 18 : 5.2;
        modGain.gain.value = voice.id === "fx_echo_synth" ? 14 : 4;
        modOsc.connect(modGain);
        modGain.connect(osc.frequency);

        gain.gain.setValueAtTime(0.0001, now);
        for (let i = 0; i < syllables; i++) {
          const t0 = now + i * stepDur;
          const contour = i === syllables - 1 ? 0.92 : 1 + ((i % 3) - 1) * 0.08;
          osc.frequency.setValueAtTime(baseHz * contour, t0);
          gain.gain.linearRampToValueAtTime(mode === "synth" ? 0.16 : 0.09, t0 + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.008, t0 + stepDur * 0.88);
        }

        const totalDur = syllables * stepDur + 0.06;
        synthDurationMs = Math.round(totalDur * 1000);
        osc.connect(formant);
        formant.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        modOsc.start(now);
        osc.stop(now + totalDur);
        modOsc.stop(now + totalDur);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  let hasSpeech = false;
  if (mode !== "synth" && typeof window !== "undefined" && "speechSynthesis" in window) {
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const langPrefix = voice.lang.split("-")[0].toLowerCase();

    const localeMatches = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(langPrefix)
    );
    const pool = localeMatches.length > 0 ? localeMatches : voices;

    const femaleHints = [
      "female",
      "zira",
      "aria",
      "jenny",
      "hazel",
      "susan",
      "samantha",
      "karen",
      "heera",
      "tanisha",
      "google uk english female",
    ];
    const maleHints = [
      "male",
      "david",
      "mark",
      "george",
      "daniel",
      "ryan",
      "rishi",
      "guy",
      "google uk english male",
    ];
    const hints = voice.gender === "Female" ? femaleHints : maleHints;

    let picked = pool.find((v) =>
      hints.some((h) => v.name.toLowerCase().includes(h))
    );
    if (!picked && pool.length > 1) {
      const hash = voice.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      picked = pool[hash % pool.length];
    } else if (!picked && pool.length === 1) {
      picked = pool[0];
    }

    if (picked) {
      utter.voice = picked;
      usedVoiceName = `${picked.name} (${voice.style})`;
      hasSpeech = true;
    } else if (voices.length > 0) {
      hasSpeech = true;
    }

    utter.lang = voice.lang;
    utter.rate = effectiveRate;
    utter.pitch = Math.max(0.5, Math.min(1.85, 1.0 + totalPitchSt * 0.11));
    utter.onend = () => finish();
    utter.onerror = () => finish();

    const delayMs = mode === "hybrid" ? 240 : 0;
    speechTimer = window.setTimeout(() => {
      window.speechSynthesis.speak(utter);
    }, delayMs);

    // Fallback safety timeout if browser speechSynthesis never fires onend
    synthEndTimer = window.setTimeout(finish, Math.max(1200, synthDurationMs + 4500));
  } else {
    synthEndTimer = window.setTimeout(finish, Math.max(600, synthDurationMs || 900));
  }

  if (!hasSpeech && mode !== "synth") {
    synthEndTimer = window.setTimeout(finish, Math.max(750, synthDurationMs || 900));
  }

  const stop = () => {
    finish();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };
  stopCurrentPreview = stop;

  return { usedVoiceName, stop };
}
