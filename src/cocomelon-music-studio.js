import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

const SR = 44100;

// MIDI note to frequency (Hz)
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Adds a warm woody Marimba / Xylophone note (Cocomelon's signature lead instrument!)
 * with fundamental + 4th harmonic (classic rosewood bar overtone) + soft mallet knock.
 */
function addMarimbaNote(bufL, bufR, startSample, midi, durSec, vel = 0.35, pan = 0.0) {
  const f1 = midiToFreq(midi);
  const f2 = f1 * 4.0; // Classic marimba/xylophone bar overtone
  const len = Math.floor(durSec * SR);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx >= bufL.length) break;
    const t = i / SR;
    const env1 = Math.exp(-t * 7.5) * (1 - Math.exp(-t * 420));
    const env2 = Math.exp(-t * 28.0) * (1 - Math.exp(-t * 600));
    const mallet = t < 0.006 ? Math.sin(t * 2 * Math.PI * 1800) * Math.exp(-t * 500) * 0.25 : 0;
    const sig = (Math.sin(2 * Math.PI * f1 * t) * env1 + Math.sin(2 * Math.PI * f2 * t) * 0.28 * env2 + mallet) * vel;
    bufL[idx] += sig * gL;
    bufR[idx] += sig * gR;
  }
}

/**
 * Adds a sparkling Glockenspiel / Toy Bell note (bright, magical Cocomelon sparkle!)
 */
function addGlockenspielNote(bufL, bufR, startSample, midi, durSec, vel = 0.16, pan = 0.3) {
  const f1 = midiToFreq(midi);
  const f2 = f1 * 2.756; // Metal bar overtone
  const len = Math.floor(durSec * SR);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx >= bufL.length) break;
    const t = i / SR;
    const env1 = Math.exp(-t * 5.2) * (1 - Math.exp(-t * 900));
    const env2 = Math.exp(-t * 16.0);
    const sig = (Math.sin(2 * Math.PI * f1 * t) * env1 + Math.sin(2 * Math.PI * f2 * t) * 0.22 * env2) * vel;
    bufL[idx] += sig * gL;
    bufR[idx] += sig * gR;
  }
}

/**
 * Adds a realistic plucked Ukulele chord strum (4 strings staggered by 14ms each)
 */
function addUkuleleStrum(bufL, bufR, startSample, midiNotes, durSec = 0.45, vel = 0.14, pan = -0.25) {
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  midiNotes.forEach((midi, sIdx) => {
    const offset = startSample + Math.floor(sIdx * 0.014 * SR);
    const f = midiToFreq(midi);
    const len = Math.floor(durSec * SR);
    for (let i = 0; i < len; i++) {
      const idx = offset + i;
      if (idx >= bufL.length) break;
      const t = i / SR;
      const env = Math.exp(-t * 8.5) * (1 - Math.exp(-t * 500));
      const h2 = Math.exp(-t * 15.0) * 0.45;
      const h3 = Math.exp(-t * 24.0) * 0.22;
      const sig =
        (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 2 * t) * h2 + Math.sin(2 * Math.PI * f * 3 * t) * h3) *
        env *
        vel *
        0.55;
      bufL[idx] += sig * gL;
      bufR[idx] += sig * gR;
    }
  });
}

/**
 * Adds a warm bouncy Pizzicato / Upright Acoustic Bass note
 */
function addBouncyBass(bufL, bufR, startSample, midi, durSec = 0.42, vel = 0.34) {
  const f = midiToFreq(midi);
  const len = Math.floor(durSec * SR);
  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx >= bufL.length) break;
    const t = i / SR;
    const env = Math.exp(-t * 6.5) * (1 - Math.exp(-t * 220));
    const sig = (Math.sin(2 * Math.PI * f * t) * 0.85 + Math.sin(2 * Math.PI * f * 2 * t) * 0.25 * Math.exp(-t * 12)) * env * vel;
    bufL[idx] += sig * 0.72;
    bufR[idx] += sig * 0.72;
  }
}

/**
 * Adds a soft bouncy Kick Drum (warm toddler-friendly pop kick)
 */
function addSoftKick(bufL, bufR, startSample, vel = 0.38) {
  const len = Math.floor(0.16 * SR);
  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx >= bufL.length) break;
    const t = i / SR;
    const freq = 54 + 95 * Math.exp(-t * 36);
    const env = Math.exp(-t * 20) * (1 - Math.exp(-t * 800));
    const sig = Math.sin(2 * Math.PI * freq * t) * env * vel;
    bufL[idx] += sig * 0.72;
    bufR[idx] += sig * 0.72;
  }
}

/**
 * Adds a cheerful Hand Clap + Shaker on beats 2 and 4 (classic nursery rhyme bounce!)
 */
function addHandClap(bufL, bufR, startSample, vel = 0.22) {
  const len = Math.floor(0.11 * SR);
  let seed = (startSample * 1664525 + 1013904223) >>> 0;
  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx >= bufL.length) break;
    const t = i / SR;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 4294967296) * 2 - 1;
    // Multi-burst clap envelope (3 quick micro-claps + soft tail)
    const burst =
      Math.exp(-Math.pow((t - 0.008) / 0.006, 2)) +
      Math.exp(-Math.pow((t - 0.019) / 0.006, 2)) +
      Math.exp(-t * 32) * 0.85;
    const sig = noise * burst * vel * 0.35;
    bufL[idx] += sig * 0.76;
    bufR[idx] += sig * 0.68;
  }
}

/**
 * Generates a 100% original, ultra-catchy Cocomelon-inspired nursery rhyme instrumental track
 * at 120 BPM in C Major (C - G - Am - F - C - G - C) with joyful marimba lead, ukulele strums,
 * glockenspiel sparkles, bouncy upright bass, soft kick, and rhythmic hand claps!
 */
export function generateCocomelonInstrumentalMp3({ outPath, durationSec = 36, bpm = 120, themeVariant = 0 }) {
  const totalSamples = Math.ceil((durationSec + 1.5) * SR);
  const bufL = new Float32Array(totalSamples);
  const bufR = new Float32Array(totalSamples);

  const beatSec = 60 / bpm; // 0.50s at 120 BPM
  const totalBeats = Math.ceil(durationSec / beatSec);

  // Cheerful C Major chord progression (8-bar loop = 32 beats)
  // C -> C -> G -> G -> Am -> F -> G -> C
  const chords = [
    { bass: 48, uke: [60, 64, 67, 72] }, // C
    { bass: 48, uke: [60, 64, 67, 72] }, // C
    { bass: 43, uke: [59, 62, 67, 71] }, // G
    { bass: 43, uke: [59, 62, 67, 71] }, // G
    { bass: 45, uke: [60, 64, 69, 72] }, // Am
    { bass: 41, uke: [60, 65, 69, 72] }, // F
    { bass: 43, uke: [59, 62, 67, 71] }, // G
    { bass: 48, uke: [60, 64, 67, 72] }  // C
  ];

  // Catchy, joyful, 100% original nursery rhyme melody (in eighth-note steps, 64 steps = 8 bars)
  const melodyPatterns = [
    [
      // Bar 1 (C): C5 E5 G5 G5 | A5 G5 E5 -
      72, 76, 79, 79, 81, 79, 76, 0,
      // Bar 2 (C): G5 G5 E5 C5 | D5 E5 G5 -
      79, 79, 76, 72, 74, 76, 79, 0,
      // Bar 3 (G): D5 F5 G5 G5 | B5 A5 G5 -
      74, 77, 79, 79, 83, 81, 79, 0,
      // Bar 4 (G): G5 F5 E5 D5 | G5 - - -
      79, 77, 76, 74, 79, 0, 74, 0,
      // Bar 5 (Am): A5 A5 C6 A5 | G5 E5 C5 -
      81, 81, 84, 81, 79, 76, 72, 0,
      // Bar 6 (F): F5 A5 C6 A5 | G5 F5 E5 -
      77, 81, 84, 81, 79, 77, 76, 0,
      // Bar 7 (G): D5 E5 F5 G5 | A5 B5 A5 G5
      74, 76, 77, 79, 81, 83, 81, 79,
      // Bar 8 (C): C6 - G5 E5 | C6 - - -
      84, 0, 79, 76, 84, 0, 0, 0
    ]
  ];
  const melody = melodyPatterns[themeVariant % melodyPatterns.length];

  // Render beat-by-beat rhythm section (Bass, Ukulele, Kick, Hand Claps)
  for (let b = 0; b < totalBeats; b++) {
    const tBeat = b * beatSec;
    const sBeat = Math.floor(tBeat * SR);
    const barIdx = Math.floor(b / 4) % chords.length;
    const beatInBar = b % 4;
    const chord = chords[barIdx];

    // Bouncy bass on beats 1 and 3 (root on 1, fifth on 3)
    if (beatInBar === 0) {
      addBouncyBass(bufL, bufR, sBeat, chord.bass, 0.42, 0.34);
      addSoftKick(bufL, bufR, sBeat, 0.36);
    } else if (beatInBar === 2) {
      addBouncyBass(bufL, bufR, sBeat, chord.bass + 7, 0.38, 0.28);
      addSoftKick(bufL, bufR, sBeat, 0.30);
    }

    // Cheerful hand claps on beats 2 and 4
    if (beatInBar === 1 || beatInBar === 3) {
      addHandClap(bufL, bufR, sBeat, 0.26);
    }

    // Playful ukulele strums on every beat + upbeat bounce on the "and" of 2 and 4
    addUkuleleStrum(bufL, bufR, sBeat, chord.uke, 0.38, beatInBar % 2 === 0 ? 0.14 : 0.11, -0.28);
    if (beatInBar === 1 || beatInBar === 3) {
      const sAnd = Math.floor((tBeat + beatSec * 0.5) * SR);
      addUkuleleStrum(bufL, bufR, sAnd, chord.uke, 0.24, 0.09, -0.22);
    }
  }

  // Render bright Marimba + Glockenspiel melody on eighth-note grid
  const eighthSec = beatSec * 0.5;
  const totalEighths = Math.ceil(durationSec / eighthSec);
  for (let e = 0; e < totalEighths; e++) {
    const midi = melody[e % melody.length];
    if (!midi) continue;
    const sStep = Math.floor(e * eighthSec * SR);
    addMarimbaNote(bufL, bufR, sStep, midi, 0.34, 0.30, 0.15);
    // Double accent notes with sparkling glockenspiel one octave up!
    if (e % 2 === 0) {
      addGlockenspielNote(bufL, bufR, sStep, midi + 12, 0.45, 0.12, 0.32);
    }
  }

  // Normalize & soft-clip to 16-bit stereo PCM
  let peak = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const aL = Math.abs(bufL[i]);
    const aR = Math.abs(bufR[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  const gain = 0.88 / peak;
  const pcm = Buffer.alloc(totalSamples * 4);
  for (let i = 0; i < totalSamples; i++) {
    const sL = Math.max(-1, Math.min(1, Math.tanh(bufL[i] * gain)));
    const sR = Math.max(-1, Math.min(1, Math.tanh(bufR[i] * gain)));
    pcm.writeInt16LE(Math.round(sL * 32767), i * 4);
    pcm.writeInt16LE(Math.round(sR * 32767), i * 4 + 2);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const rawPath = outPath + ".pcm";
  fs.writeFileSync(rawPath, pcm);

  const ff = spawnSync(ffmpegPath, [
    "-y",
    "-f", "s16le",
    "-ar", String(SR),
    "-ac", "2",
    "-i", rawPath,
    "-t", String(durationSec),
    "-c:a", "libmp3lame",
    "-b:a", "192k",
    outPath
  ]);
  try { fs.unlinkSync(rawPath); } catch {}
  if (ff.status !== 0) {
    throw new Error(`FFmpeg Cocomelon music encode failed: ${ff.stderr?.toString()}`);
  }
  console.log(`🎵 Trilha Musical Infantil Original (120 BPM Cocomelon-style) gerada -> ${outPath}`);
  return outPath;
}
