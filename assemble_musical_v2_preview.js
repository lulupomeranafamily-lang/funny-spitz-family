import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import ffprobePath from "ffprobe-static";
import sharp from "sharp";
import { google } from "googleapis";
import { renderLipSyncSceneClip } from "./src/lip-sync-animator.js";

const SA_PATH = "C:/Users/vinic/Downloads/feisty-return-418113-ab24e70468a6.json";
const BUCKET_NAME = "vinny_dark_channel-video-factory";
const DRIVE_DIR = "G:/Meu Drive/Funny Spitz Family";

async function getGcsToken() {
  const auth = new google.auth.GoogleAuth({
    keyFile: SA_PATH,
    scopes: ["https://www.googleapis.com/auth/devstorage.read_only"]
  });
  const client = await auth.getClient();
  return (await client.getAccessToken()).token;
}

async function downloadFileFromGcs(token, objectName, outPath) {
  const url = `https://storage.googleapis.com/storage/v1/b/${BUCKET_NAME}/o/${encodeURIComponent(objectName)}?alt=media`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GCS download failed for ${objectName} (${res.status})`);
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  return outPath;
}

function getDurationSec(filePath) {
  const res = spawnSync(
    ffprobePath.path,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf-8" }
  );
  const val = parseFloat((res.stdout || "").trim());
  return Number.isFinite(val) && val > 0 ? val : 32.0;
}

function escapeXml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildKaraokeOverlaySvg({ songTitle, character, lines, lang, isFinale }) {
  const paletteByChar = {
    RAVEN: { badge: "#FF4D8D", border: "#FF85B3" },
    VLAD: { badge: "#2D9CDB", border: "#56CCF2" },
    JONNY: { badge: "#27AE60", border: "#6FCF97" },
    FAMILIA: { badge: "#FF5E5B", border: "#FFD166" }
  };
  const pal = paletteByChar[character] || paletteByChar.FAMILIA;
  const charLabels = {
    RAVEN: lang === "pt" ? "Mamãe Raven" : "Mommy Raven",
    VLAD: lang === "pt" ? "Papai Vlad" : "Daddy Vlad",
    JONNY: "Jonny",
    FAMILIA: lang === "pt" ? "Família Spitz" : "Spitz Family"
  };
  const speakerLabel = charLabels[character] || character;

  const lineTspans = lines
    .map((line, i) => {
      const yPos = 1595 + i * 64;
      const fillCol = i === 0 ? "#FF4D8D" : i === 1 ? "#1D3557" : "#2D9CDB";
      return `
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="44" font-weight="900" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round">${escapeXml(line)}</text>
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="44" font-weight="900" fill="${fillCol}">${escapeXml(line)}</text>
      `;
    })
    .join("\n");

  const ctaBadge = isFinale
    ? `
      <rect x="275" y="1355" width="530" height="84" rx="42" fill="#FF3B30" stroke="#FFFFFF" stroke-width="6"/>
      <text x="540" y="1410" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">
        ${lang === "pt" ? "▶ INSCREVA-SE E CANTE!" : "▶ SUBSCRIBE &amp; SING!"}
      </text>
    `
    : "";

  return Buffer.from(`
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

    <g filter="url(#softShadow)">
      <rect x="75" y="64" width="930" height="106" rx="53" fill="url(#topPill)" stroke="#FFFFFF" stroke-width="7"/>
      <rect x="87" y="75" width="906" height="84" rx="42" fill="#FFFFFF" fill-opacity="0.94"/>
      <text x="540" y="131" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="38" font-weight="900" fill="#FF4D8D">
        ♪ ${escapeXml(songTitle)} ♫
      </text>
    </g>

    <text x="86" y="275" font-size="68" fill="#FFCA3A" stroke="#FFFFFF" stroke-width="3" font-weight="900">♪</text>
    <text x="935" y="295" font-size="74" fill="#56CCF2" stroke="#FFFFFF" stroke-width="3" font-weight="900">♫</text>
    <text x="112" y="1335" font-size="56" fill="#FF85B3" stroke="#FFFFFF" stroke-width="3" font-weight="900">★</text>
    <text x="920" y="1340" font-size="60" fill="#8AC926" stroke="#FFFFFF" stroke-width="3" font-weight="900">♪</text>

    ${ctaBadge}

    <g filter="url(#softShadow)">
      <rect x="65" y="1495" width="950" height="275" rx="54" fill="#FFFDF5" fill-opacity="0.96" stroke="${pal.border}" stroke-width="10"/>
      <rect x="130" y="1456" width="380" height="66" rx="33" fill="${pal.badge}" stroke="#FFFFFF" stroke-width="6"/>
      <text x="320" y="1501" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="33" font-weight="900" fill="#FFFFFF">
        ♪ ${escapeXml(speakerLabel)}
      </text>
      ${lineTspans}
    </g>
  </svg>
  `);
}

async function assembleLanguage({ epDir, lang, songPath, songTitle, scenes }) {
  const workDir = path.join(epDir, "work", lang);
  fs.mkdirSync(workDir, { recursive: true });
  const totalDur = getDurationSec(songPath);
  const segDur = totalDur / scenes.length;
  const segPaths = [];

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const startSec = i * segDur;
    const audioSlice = path.join(workDir, `audio_${i}.m4a`);
    spawnSync(ffmpegPath, [
      "-y",
      "-ss", startSec.toFixed(2),
      "-t", segDur.toFixed(2),
      "-i", songPath,
      "-c:a", "aac",
      "-b:a", "192k",
      audioSlice
    ]);

    const lipClip = path.join(workDir, `scene_${i}_lipsync.mp4`);
    await renderLipSyncSceneClip({
      character: sc.character,
      sceneIndex: i,
      backgroundPath: sc.clipPath,
      voiceAudioPath: audioSlice,
      outputClipPath: lipClip,
      durationSec: segDur,
      fps: 30,
      width: 1080,
      height: 1920
    });

    const overlayPng = path.join(workDir, `overlay_${i}.png`);
    await sharp(
      buildKaraokeOverlaySvg({
        songTitle,
        character: sc.character,
        lines: sc.lines[lang],
        lang,
        isFinale: i === scenes.length - 1
      })
    )
      .png()
      .toFile(overlayPng);

    const segMp4 = path.join(workDir, `seg_${i}.mp4`);
    const ff = spawnSync(ffmpegPath, [
      "-y",
      "-i", lipClip,
      "-loop", "1",
      "-i", overlayPng,
      "-filter_complex",
      "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]",
      "-map", "[v]",
      "-t", segDur.toFixed(2),
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "18",
      segMp4
    ]);
    if (ff.status !== 0) throw new Error(`Seg ${i} failed: ${ff.stderr?.toString()}`);
    segPaths.push(segMp4);
  }

  const concatTxt = path.join(workDir, "concat.txt");
  fs.writeFileSync(concatTxt, segPaths.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"), "utf-8");
  const silentVideo = path.join(workDir, "video_only.mp4");
  spawnSync(ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", concatTxt, "-c", "copy", silentVideo]);

  const outMp4 = path.join(epDir, "output", `PREVIEW_MUSICAL_CANTADO_DANCANDO_${lang.toUpperCase()}.mp4`);
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  const ffFinal = spawnSync(ffmpegPath, [
    "-y",
    "-i", silentVideo,
    "-i", songPath,
    "-map", "0:v",
    "-map", "1:a",
    "-c:v", "copy",
    "-c:a", "aac",
    "-b:a", "192k",
    "-shortest",
    "-movflags", "+faststart",
    outMp4
  ]);
  if (ffFinal.status !== 0) throw new Error(`Final mux failed: ${ffFinal.stderr?.toString()}`);

  if (fs.existsSync(DRIVE_DIR)) {
    fs.copyFileSync(outMp4, path.join(DRIVE_DIR, path.basename(outMp4)));
  }
  console.log(`✅ Preview Musical Cantado + Dançando (${lang.toUpperCase()}) salvo em: ${outMp4}`);
  return outMp4;
}

async function main() {
  const token = await getGcsToken();
  const epDir = path.resolve("episodes/preview_musical_v2");
  const clipsDir = path.join(epDir, "clips");
  const audioDir = path.join(epDir, "audio");
  fs.mkdirSync(clipsDir, { recursive: true });
  fs.mkdirSync(audioDir, { recursive: true });

  const songPt = path.join(audioDir, "musica_pt.mp3");
  const songEn = path.join(audioDir, "musica_en.mp3");
  await downloadFileFromGcs(token, "outputs/preview_musical_v2/musica_pt.mp3", songPt);
  await downloadFileFromGcs(token, "outputs/preview_musical_v2/musica_en.mp3", songEn);

  const clipPaths = [];
  for (let i = 1; i <= 4; i++) {
    const cp = path.join(clipsDir, `cena_00${i}.mp4`);
    await downloadFileFromGcs(token, `outputs/preview_musical_v2/cena_00${i}.mp4`, cp);
    clipPaths.push(cp);
  }

  const scenes = [
    {
      character: "RAVEN",
      clipPath: clipPaths[0],
      lines: {
        pt: ["Bate a patinha, um, dois, três!", "Vem dançar com a mamãe outra vez!"],
        en: ["Clap your little paws, one, two, three!", "Come and dance in the kitchen with me!"]
      }
    },
    {
      character: "VLAD",
      clipPath: clipPaths[1],
      lines: {
        pt: ["Mexe a orelhinha, gira no quintal,", "Com o Papai Vlad a festa é sensacional!"],
        en: ["Wiggle your ears and spin around slow,", "Out in the garden with Daddy we go!"]
      }
    },
    {
      character: "JONNY",
      clipPath: clipPaths[2],
      lines: {
        pt: ["Pula, pula alto, dá um sorrisão!", "Bate a patinha e bate a mão!"],
        en: ["Jump up high and give a big smile!", "Clap your paws and dance in style!"]
      }
    },
    {
      character: "FAMILIA",
      clipPath: clipPaths[3],
      lines: {
        pt: ["A Família Spitz canta com você,", "Música e alegria para valer!"],
        en: ["The Funny Spitz Family sings all day,", "Come bounce and sing and dance and play!"]
      }
    }
  ];

  await assembleLanguage({
    epDir,
    lang: "pt",
    songPath: songPt,
    songTitle: "BATE A PATINHA! — FAMÍLIA SPITZ",
    scenes
  });

  await assembleLanguage({
    epDir,
    lang: "en",
    songPath: songEn,
    songTitle: "CLAP YOUR PAWS! — SPITZ FAMILY",
    scenes
  });
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
