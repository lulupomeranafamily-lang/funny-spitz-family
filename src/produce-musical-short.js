import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import ffprobePath from "ffprobe-static";
import sharp from "sharp";
import { synthesizeSpeech } from "./tts.js";
import { renderLipSyncSceneClip } from "./lip-sync-animator.js";
import { generateCocomelonInstrumentalMp3 } from "./cocomelon-music-studio.js";

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getDurationSec(filePath) {
  const res = spawnSync(
    ffprobePath.path,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf-8" }
  );
  const val = parseFloat((res.stdout || "").trim());
  return Number.isFinite(val) && val > 0 ? val : 4.0;
}

function wrapLines(text, maxChars = 24) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length <= maxChars) {
      cur = (cur + " " + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Builds a vibrant, joyful Cocomelon-inspired nursery rhyme Karaoke SVG overlay (1080x1920):
 * - Sunny rainbow musical header pill with floating musical notes & stars
 * - Colorful pastel character badge
 * - Big, bubbly, high-contrast toddler-friendly karaoke lyric card
 */
function buildCocomelonOverlaySvg({ scene, songTitle, lang }) {
  const paletteByChar = {
    RAVEN: { badge: "#FF4D8D", border: "#FF85B3", accent: "#FFE169" },
    VLAD: { badge: "#2D9CDB", border: "#56CCF2", accent: "#FFE169" },
    LUNA: { badge: "#BB6BD9", border: "#E09EFF", accent: "#FFE169" },
    THEO: { badge: "#F2994A", border: "#FFD166", accent: "#56CCF2" },
    JONNY: { badge: "#27AE60", border: "#6FCF97", accent: "#FFE169" },
    FAMILIA: { badge: "#FF5E5B", border: "#FFD166", accent: "#56CCF2" }
  };
  const pal = paletteByChar[scene.character] || paletteByChar.FAMILIA;
  const charLabels = {
    RAVEN: lang === "pt" ? "Mamãe Raven" : "Mommy Raven",
    VLAD: lang === "pt" ? "Papai Vlad" : "Daddy Vlad",
    LUNA: "Luna",
    THEO: "Theo",
    JONNY: "Jonny",
    FAMILIA: lang === "pt" ? "Família Spitz" : "Spitz Family"
  };
  const speakerLabel = charLabels[scene.character] || scene.character;
  const lines = wrapLines(scene.text[lang], 26);

  const lineTspans = lines
    .map((line, i) => {
      const yPos = 1590 + i * 62;
      const fillCol = i === 0 ? "#FF4D8D" : i === 1 ? "#1D3557" : "#2D9CDB";
      return `
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, Arial Rounded MT Bold, sans-serif" font-size="48" font-weight="900" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round">${escapeXml(line)}</text>
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, Arial Rounded MT Bold, sans-serif" font-size="48" font-weight="900" fill="${fillCol}">${escapeXml(line)}</text>
      `;
    })
    .join("\n");

  const ctaBadge = scene.isFinale
    ? `
      <rect x="290" y="1355" width="500" height="84" rx="42" fill="#FF3B30" stroke="#FFFFFF" stroke-width="6"/>
      <text x="540" y="1410" text-anchor="middle" font-family="Arial Rounded MT Bold, Trebuchet MS, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">
        ${lang === "pt" ? "▶ INSCREVA-SE E CANTE!" : "▶ SUBSCRIBE &amp; SING!"}
      </text>
    `
    : "";

  const svg = `
  <svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="topPill" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#FF5E5B"/>
        <stop offset="35%" stop-color="#FFCA3A"/>
        <stop offset="70%" stop-color="#8AC926"/>
        <stop offset="100%" stop-color="#1982C4"/>
      </linearGradient>
      <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.28"/>
      </filter>
    </defs>

    <!-- Cocomelon-style Sunny Rainbow Musical Top Header -->
    <g filter="url(#softShadow)">
      <rect x="85" y="64" width="910" height="106" rx="53" fill="url(#topPill)" stroke="#FFFFFF" stroke-width="7"/>
      <rect x="97" y="75" width="886" height="84" rx="42" fill="#FFFFFF" fill-opacity="0.93"/>
      <text x="540" y="131" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="40" font-weight="900" fill="#FF4D8D">
        ♪ ${escapeXml(songTitle)} ♫
      </text>
    </g>

    <!-- Playful Floating Musical Notes & Stars -->
    <text x="92" y="275" font-size="68" fill="#FFCA3A" stroke="#FFFFFF" stroke-width="3" font-weight="900">♪</text>
    <text x="935" y="295" font-size="74" fill="#56CCF2" stroke="#FFFFFF" stroke-width="3" font-weight="900">♫</text>
    <text x="115" y="1335" font-size="56" fill="#FF85B3" stroke="#FFFFFF" stroke-width="3" font-weight="900">★</text>
    <text x="920" y="1340" font-size="60" fill="#8AC926" stroke="#FFFFFF" stroke-width="3" font-weight="900">♪</text>

    ${ctaBadge}

    <!-- Big Bubbly Karaoke Lyric Card -->
    <g filter="url(#softShadow)">
      <rect x="65" y="1495" width="950" height="275" rx="54" fill="#FFFDF5" fill-opacity="0.96" stroke="${pal.border}" stroke-width="10"/>
      <!-- Character Pill Badge -->
      <rect x="130" y="1456" width="380" height="66" rx="33" fill="${pal.badge}" stroke="#FFFFFF" stroke-width="6"/>
      <text x="320" y="1501" text-anchor="middle" font-family="Trebuchet MS, Arial Rounded MT Bold, sans-serif" font-size="33" font-weight="900" fill="#FFFFFF">
        ♪ ${escapeXml(speakerLabel)}
      </text>
      ${lineTspans}
    </g>
  </svg>
  `;
  return Buffer.from(svg);
}

export async function produceMusicalShort({ episodeData, episodeDir, lang = "pt" }) {
  const workDir = path.join(episodeDir, "work_musical", lang);
  const outDir = path.join(episodeDir, "output");
  const clipsDir = path.join(episodeDir, "clips");
  const imagesDir = path.join(episodeDir, "images");
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const songTitle = episodeData.songTitle[lang];
  const segmentPaths = [];
  let totalDur = 0;

  for (const scene of episodeData.scenes) {
    console.log(`🎵 [Musical ${lang.toUpperCase()}] Cena ${scene.id} (${scene.character})...`);

    // 1. Generate energetic rhythmic character vocal
    const rawVoice = path.join(workDir, `scene_${scene.id}_voice.mp3`);
    await synthesizeSpeech({
      characterKey: scene.character,
      text: scene.text[lang],
      lang,
      outPath: rawVoice
    });

    // Slight upbeat musical tempo (+6% energetic sing-along bounce, keeping Vlad's velvety tone!)
    const paddedVoice = path.join(workDir, `scene_${scene.id}_vocal_upbeat.m4a`);
    const tempoVal = scene.character === "VLAD" ? 1.03 : 1.07;
    const rawDur = getDurationSec(rawVoice);
    const sceneDur = Math.max(4.5, rawDur / tempoVal + 0.55);
    totalDur += sceneDur;

    spawnSync(ffmpegPath, [
      "-y",
      "-i", rawVoice,
      "-af", `atempo=${tempoVal.toFixed(2)},adelay=200|200,apad=pad_dur=0.45`,
      "-t", sceneDur.toFixed(2),
      "-c:a", "aac",
      "-b:a", "192k",
      "-ar", "44100",
      "-ac", "2",
      paddedVoice
    ]);

    // 2. Render Smooth Lip-Sync 30fps on top of the Wan 2.2 14B real full-body motion clip!
    const realClip = path.join(clipsDir, `scene_${scene.id}.mp4`);
    const fallbackImg = path.join(imagesDir, scene.imageFile);
    const bgSource = fs.existsSync(realClip) ? realClip : fallbackImg;

    const lipClip = path.join(workDir, `scene_${scene.id}_lipsync.mp4`);
    await renderLipSyncSceneClip({
      character: scene.character,
      sceneIndex: Number(scene.id) || 0,
      backgroundPath: bgSource,
      voiceAudioPath: paddedVoice,
      outputClipPath: lipClip,
      durationSec: sceneDur,
      fps: 30,
      width: 1080,
      height: 1920
    });

    // 3. Build Cocomelon Karaoke Overlay PNG
    const overlayPng = path.join(workDir, `scene_${scene.id}_karaoke.png`);
    await sharp(buildCocomelonOverlaySvg({ scene, songTitle, lang })).png().toFile(overlayPng);

    // 4. Composite Lip-Sync video + Karaoke Overlay + Vocal
    const segMp4 = path.join(workDir, `scene_${scene.id}_seg.mp4`);
    const ffSeg = spawnSync(ffmpegPath, [
      "-y",
      "-i", lipClip,
      "-loop", "1",
      "-i", overlayPng,
      "-i", paddedVoice,
      "-filter_complex",
      "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]",
      "-map", "[v]",
      "-map", "2:a",
      "-t", sceneDur.toFixed(2),
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "18",
      "-c:a", "aac",
      "-b:a", "192k",
      "-ar", "44100",
      "-ac", "2",
      segMp4
    ]);
    if (ffSeg.status !== 0) {
      throw new Error(`Erro no segmento ${scene.id}: ${ffSeg.stderr?.toString()}`);
    }
    segmentPaths.push(segMp4);
  }

  // 5. Concat all musical scenes
  const concatList = path.join(workDir, "concat.txt");
  fs.writeFileSync(
    concatList,
    segmentPaths.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"),
    "utf-8"
  );
  const concatMp4 = path.join(workDir, "concat_vocals.mp4");
  spawnSync(ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", concatMp4]);

  // 6. Generate 100% original 120 BPM Cocomelon-style multi-instrument music track matching exact duration!
  const musicMp3 = path.join(workDir, `cocomelon_120bpm_${lang}.mp3`);
  generateCocomelonInstrumentalMp3({
    outPath: musicMp3,
    durationSec: Math.ceil(totalDur + 1),
    bpm: 120,
    themeVariant: 0
  });

  // 7. Mix bright Cocomelon music bed (louder & livelier than regular bg music, ducked cleanly under vocals!)
  const finalMp4 = path.join(outDir, `Preview_Musical_Cocomelon_${lang.toUpperCase()}_9x16.mp4`);
  const ffMix = spawnSync(ffmpegPath, [
    "-y",
    "-i", concatMp4,
    "-i", musicMp3,
    "-filter_complex",
    "[0:a]volume=1.35[vox];[1:a]volume=0.38,afade=t=in:st=0:d=0.4,afade=t=out:st=" +
      Math.max(1, totalDur - 1.2).toFixed(2) +
      ":d=1.2[mus];[vox][mus]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=9[aout]",
    "-map", "0:v",
    "-map", "[aout]",
    "-c:v", "copy",
    "-c:a", "aac",
    "-b:a", "192k",
    "-movflags", "+faststart",
    finalMp4
  ]);
  if (ffMix.status !== 0) {
    throw new Error(`Erro no mix musical final: ${ffMix.stderr?.toString()}`);
  }

  console.log(`✅ Short Musical Cocomelon-Style (${lang.toUpperCase()}) finalizado: ${finalMp4} (${totalDur.toFixed(1)}s)`);
  return { videoPath: finalMp4, durationSec: totalDur };
}
