import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import ffprobePath from "ffprobe-static";
import sharp from "sharp";
import { google } from "googleapis";
import { renderLipSyncSceneClip } from "./src/lip-sync-animator.js";
import { uploadVideoToYouTube } from "./src/youtube-upload.js";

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
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 10000) return outPath;
  const url = `https://storage.googleapis.com/storage/v1/b/${BUCKET_NAME}/o/${encodeURIComponent(objectName)}?alt=media`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GCS download failed for ${objectName} (${res.status})`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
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
  return Number.isFinite(val) && val > 0 ? val : 34.0;
}

function escapeXml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildOverlay9x16Svg({ songTitle, speakerLabel, lines, accentColor, borderColor, isFinale, lang, isChristmas }) {
  const lineTspans = lines
    .map((line, i) => {
      const yPos = 1595 + i * 64;
      const fillCol = i === 0 ? (isChristmas ? "#D62828" : "#FF4D8D") : "#1D3557";
      return `
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="43" font-weight="900" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round">${escapeXml(line)}</text>
        <text x="540" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="43" font-weight="900" fill="${fillCol}">${escapeXml(line)}</text>
      `;
    })
    .join("\n");

  const ctaBadge = isFinale
    ? `
      <rect x="275" y="1355" width="530" height="84" rx="42" fill="#E63946" stroke="#FFFFFF" stroke-width="6"/>
      <text x="540" y="1410" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">
        ${lang === "pt" ? "▶ INSCREVA-SE E CANTE!" : "▶ SUBSCRIBE &amp; SING!"}
      </text>
    `
    : "";

  return Buffer.from(`
  <svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="topPill" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${isChristmas ? "#D62828" : "#FF5E5B"}"/>
        <stop offset="50%" stop-color="${isChristmas ? "#F77F00" : "#FFCA3A"}"/>
        <stop offset="100%" stop-color="${isChristmas ? "#2A9D8F" : "#1982C4"}"/>
      </linearGradient>
      <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.28"/>
      </filter>
    </defs>

    <g filter="url(#softShadow)">
      <rect x="65" y="64" width="950" height="106" rx="53" fill="url(#topPill)" stroke="#FFFFFF" stroke-width="7"/>
      <rect x="77" y="75" width="926" height="84" rx="42" fill="#FFFFFF" fill-opacity="0.95"/>
      <text x="540" y="131" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="36" font-weight="900" fill="${isChristmas ? "#C1121F" : "#FF4D8D"}">
        ${isChristmas ? "🎄" : "🌈"} ${escapeXml(songTitle)} ${isChristmas ? "🎶" : "♫"}
      </text>
    </g>

    <text x="86" y="275" font-size="68" fill="#FFCA3A" stroke="#FFFFFF" stroke-width="3" font-weight="900">${isChristmas ? "★" : "♪"}</text>
    <text x="935" y="295" font-size="74" fill="${isChristmas ? "#E63946" : "#56CCF2"}" stroke="#FFFFFF" stroke-width="3" font-weight="900">♫</text>

    ${ctaBadge}

    <g filter="url(#softShadow)">
      <rect x="65" y="1495" width="950" height="275" rx="54" fill="#FFFDF5" fill-opacity="0.96" stroke="${borderColor}" stroke-width="10"/>
      <rect x="125" y="1456" width="420" height="66" rx="33" fill="${accentColor}" stroke="#FFFFFF" stroke-width="6"/>
      <text x="335" y="1501" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="32" font-weight="900" fill="#FFFFFF">
        ♪ ${escapeXml(speakerLabel)}
      </text>
      ${lineTspans}
    </g>
  </svg>
  `);
}

function buildOverlay16x9Svg({ songTitle, speakerLabel, lines, accentColor, borderColor, isFinale, lang }) {
  const lineTspans = lines
    .map((line, i) => {
      const yPos = 928 + i * 56;
      const fillCol = i === 0 ? "#FF4D8D" : "#1D3557";
      return `
        <text x="960" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="42" font-weight="900" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round">${escapeXml(line)}</text>
        <text x="960" y="${yPos}" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="42" font-weight="900" fill="${fillCol}">${escapeXml(line)}</text>
      `;
    })
    .join("\n");

  const ctaBadge = isFinale
    ? `
      <rect x="1390" y="750" width="470" height="76" rx="38" fill="#FF3B30" stroke="#FFFFFF" stroke-width="6"/>
      <text x="1625" y="800" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="33" font-weight="900" fill="#FFFFFF">
        ${lang === "pt" ? "▶ INSCREVA-SE E CANTE!" : "▶ SUBSCRIBE &amp; SING!"}
      </text>
    `
    : "";

  return Buffer.from(`
  <svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="topPillW" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#FF5E5B"/>
        <stop offset="35%" stop-color="#FFCA3A"/>
        <stop offset="70%" stop-color="#8AC926"/>
        <stop offset="100%" stop-color="#1982C4"/>
      </linearGradient>
      <filter id="softShadowW" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000000" flood-opacity="0.28"/>
      </filter>
    </defs>

    <g filter="url(#softShadowW)">
      <rect x="460" y="28" width="1000" height="76" rx="38" fill="url(#topPillW)" stroke="#FFFFFF" stroke-width="6"/>
      <rect x="470" y="36" width="980" height="60" rx="30" fill="#FFFFFF" fill-opacity="0.95"/>
      <text x="960" y="78" text-anchor="middle" font-family="Comic Sans MS, Trebuchet MS, sans-serif" font-size="34" font-weight="900" fill="#FF4D8D">
        🌈 ${escapeXml(songTitle)} ♫
      </text>
    </g>

    <text x="58" y="135" font-size="60" fill="#FFCA3A" stroke="#FFFFFF" stroke-width="3" font-weight="900">♪</text>
    <text x="1810" y="140" font-size="64" fill="#56CCF2" stroke="#FFFFFF" stroke-width="3" font-weight="900">♫</text>

    ${ctaBadge}

    <g filter="url(#softShadowW)">
      <rect x="260" y="845" width="1400" height="196" rx="46" fill="#FFFDF5" fill-opacity="0.95" stroke="${borderColor}" stroke-width="8"/>
      <rect x="315" y="810" width="380" height="58" rx="29" fill="${accentColor}" stroke="#FFFFFF" stroke-width="5"/>
      <text x="505" y="849" text-anchor="middle" font-family="Trebuchet MS, sans-serif" font-size="30" font-weight="900" fill="#FFFFFF">
        ♪ ${escapeXml(speakerLabel)}
      </text>
      ${lineTspans}
    </g>
  </svg>
  `);
}

async function renderMusicalVideo({ workDir, outMp4, songPath, width, height, segments, songTitle, lang, isChristmas }) {
  fs.mkdirSync(workDir, { recursive: true });
  const segPaths = [];

  for (let i = 0; i < segments.length; i++) {
    const sc = segments[i];
    const audioSlice = path.join(workDir, `audio_${i}.m4a`);
    spawnSync(ffmpegPath, [
      "-y",
      "-ss", sc.start.toFixed(2),
      "-t", sc.dur.toFixed(2),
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
      durationSec: sc.dur,
      fps: 30,
      width,
      height
    });

    const overlayPng = path.join(workDir, `overlay_${i}.png`);
    const svgBuf =
      width === 1080
        ? buildOverlay9x16Svg({
            songTitle,
            speakerLabel: sc.speakerLabel,
            lines: sc.lines,
            accentColor: sc.accentColor,
            borderColor: sc.borderColor,
            isFinale: sc.isFinale,
            lang,
            isChristmas
          })
        : buildOverlay16x9Svg({
            songTitle,
            speakerLabel: sc.speakerLabel,
            lines: sc.lines,
            accentColor: sc.accentColor,
            borderColor: sc.borderColor,
            isFinale: sc.isFinale,
            lang
          });
    await sharp(svgBuf).png().toFile(overlayPng);

    const segMp4 = path.join(workDir, `seg_${i}.mp4`);
    const ff = spawnSync(ffmpegPath, [
      "-y",
      "-i", lipClip,
      "-loop", "1",
      "-i", overlayPng,
      "-filter_complex",
      `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]`,
      "-map", "[v]",
      "-t", sc.dur.toFixed(2),
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "18",
      segMp4
    ]);
    if (ff.status !== 0) throw new Error(`Segment ${i} failed: ${ff.stderr?.toString()}`);
    segPaths.push(segMp4);
  }

  const concatTxt = path.join(workDir, "concat.txt");
  fs.writeFileSync(concatTxt, segPaths.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"), "utf-8");
  const silentVideo = path.join(workDir, "video_only.mp4");
  spawnSync(ffmpegPath, ["-y", "-f", "concat", "-safe", "0", "-i", concatTxt, "-c", "copy", silentVideo]);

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
  return outMp4;
}

async function main() {
  const token = await getGcsToken();

  // 1) Download Ep. 18 songs + 5 brand-new Rainbow Colors clips
  const shortDir = path.resolve("episodes/ep18_short");
  const longDir = path.resolve("episodes/ep18_long");
  const shortPtMp3 = await downloadFileFromGcs(token, "outputs/ep18_short_musical/ep18_short_pt.mp3", path.join(shortDir, "audio/ep18_short_pt.mp3"));
  const shortEnMp3 = await downloadFileFromGcs(token, "outputs/ep18_short_musical/ep18_short_en.mp3", path.join(shortDir, "audio/ep18_short_en.mp3"));
  const longPtMp3 = await downloadFileFromGcs(token, "outputs/ep18_long_musical/ep18_long_pt.mp3", path.join(longDir, "audio/ep18_long_pt.mp3"));
  const longEnMp3 = await downloadFileFromGcs(token, "outputs/ep18_long_musical/ep18_long_en.mp3", path.join(longDir, "audio/ep18_long_en.mp3"));
  const ep18Clips = [];
  for (let i = 1; i <= 5; i++) {
    ep18Clips.push(await downloadFileFromGcs(token, `outputs/ep18_long_musical/cena_00${i}.mp4`, path.join(longDir, `clips/cena_00${i}.mp4`)));
  }

  // 2) Download Natal #19 songs + 4 brand-new Christmas Lights clips
  const natalDir = path.resolve("episodes/natal_ep19");
  const natalPtMp3 = await downloadFileFromGcs(token, "outputs/natal19_musical/natal19_pt.mp3", path.join(natalDir, "audio/natal19_pt.mp3"));
  const natalEnMp3 = await downloadFileFromGcs(token, "outputs/natal19_musical/natal19_en.mp3", path.join(natalDir, "audio/natal19_en.mp3"));
  const natalClips = [];
  for (let i = 1; i <= 4; i++) {
    natalClips.push(await downloadFileFromGcs(token, `outputs/natal19_musical/cena_00${i}.mp4`, path.join(natalDir, `clips/cena_00${i}.mp4`)));
  }

  // 3) Render Ep. 18 Short (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? shortPtMp3 : shortEnMp3;
    const totalDur = getDurationSec(songPath);
    const segDur = totalDur / 4;
    const segs = [
      {
        character: "RAVEN",
        clipPath: ep18Clips[0],
        start: 0,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Mamãe Raven" : "Mommy Raven",
        accentColor: "#FF4D8D",
        borderColor: "#FFCA3A",
        lines: lang === "pt" ? ["Vermelho e amarelo no salão,", "Azul e verde no meu coração!"] : ["Red and yellow, jump up high,", "Blue and green beneath the sky!"],
        isFinale: false
      },
      {
        character: "VLAD",
        clipPath: ep18Clips[1],
        start: segDur,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Papai Vlad" : "Daddy Vlad",
        accentColor: "#2D9CDB",
        borderColor: "#27AE60",
        lines: lang === "pt" ? ["Rosa e roxo pra pular,", "Laranja lindo pra dançar!"] : ["Pink and purple, spin around,", "Orange bouncing on the ground!"],
        isFinale: false
      },
      {
        character: "THEO",
        clipPath: ep18Clips[3],
        start: segDur * 2,
        dur: segDur,
        speakerLabel: "Theo",
        accentColor: "#F2994A",
        borderColor: "#F2C94C",
        lines: lang === "pt" ? ["Arco-íris vem brilhar,", "Pula na cor sem parar!"] : ["Rainbow colors shine so bright,", "Dance and sing in sunny light!"],
        isFinale: false
      },
      {
        character: "FAMILIA",
        clipPath: ep18Clips[4],
        start: segDur * 3,
        dur: totalDur - segDur * 3,
        speakerLabel: lang === "pt" ? "Família Spitz" : "Spitz Family",
        accentColor: "#FF5E5B",
        borderColor: "#FFD166",
        lines: lang === "pt" ? ["Canta alegre com você,", "Cores lindas pra aprender!"] : ["Clap your paws and come and play,", "Learn the rainbow every day!"],
        isFinale: true
      }
    ];
    const outPath = path.join(shortDir, "output", `Ep18_Short_Musical_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(shortDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1080,
      height: 1920,
      segments: segs,
      songTitle: lang === "pt" ? "CORES DO ARCO-ÍRIS! — FAMÍLIA SPITZ" : "RAINBOW COLORS! — SPITZ FAMILY",
      lang,
      isChristmas: false
    });
    console.log(`✅ Ep. 18 Short (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 4) Render Natal #19 (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? natalPtMp3 : natalEnMp3;
    const totalDur = getDurationSec(songPath);
    const segDur = totalDur / 4;
    const segs = [
      {
        character: "VLAD",
        clipPath: natalClips[0],
        start: 0,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Papai Vlad" : "Daddy Vlad",
        accentColor: "#D62828",
        borderColor: "#F77F00",
        lines: lang === "pt" ? ["Pisca, pisca sem parar,", "Luzes lindas a brilhar!"] : ["Twinkle, twinkle, rainbow bright,", "Christmas lights glow in the night!"],
        isFinale: false
      },
      {
        character: "RAVEN",
        clipPath: natalClips[1],
        start: segDur,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Mamãe Raven" : "Mommy Raven",
        accentColor: "#2A9D8F",
        borderColor: "#E9C46A",
        lines: lang === "pt" ? ["Verde, ouro, azul e cor,", "Noite cheia de amor!"] : ["Red and gold and green and blue,", "Sparkling on the tree for you!"],
        isFinale: false
      },
      {
        character: "JONNY",
        clipPath: natalClips[2],
        start: segDur * 2,
        dur: segDur,
        speakerLabel: "Jonny",
        accentColor: "#E63946",
        borderColor: "#F4A261",
        lines: lang === "pt" ? ["Bate a patinha no Natal,", "Nosso pinheiro é sensacional!"] : ["Clap your paws on Christmas day,", "Dance beneath the lights and play!"],
        isFinale: false
      },
      {
        character: "FAMILIA",
        clipPath: natalClips[3],
        start: segDur * 3,
        dur: totalDur - segDur * 3,
        speakerLabel: lang === "pt" ? "Família Spitz" : "Spitz Family",
        accentColor: "#C1121F",
        borderColor: "#FFD166",
        lines: lang === "pt" ? ["Canta alegre com você,", "Feliz Natal pra valer!"] : ["Sing along and shout hooray,", "Merry Christmas comes our way!"],
        isFinale: true
      }
    ];
    const outPath = path.join(natalDir, "output", `Natal19_Musical_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(natalDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1080,
      height: 1920,
      segments: segs,
      songTitle: lang === "pt" ? "NATAL MUSICAL #19 — LUZES COLORIDAS" : "CHRISTMAS LIGHTS #19 — SPITZ FAMILY",
      lang,
      isChristmas: true
    });
    console.log(`✅ Natal #19 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 5) Render Ep. 18 Long 16:9 (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? longPtMp3 : longEnMp3;
    const totalDur = getDurationSec(songPath);
    const numSegs = 10;
    const segDur = totalDur / numSegs;

    const ptLines = [
      ["Vermelho brilha como o amor,", "Amarelo é o sol em flor!"],
      ["Bate a patinha sem parar,", "Todas as cores vão dançar!"],
      ["Arco-íris vem brilhar,", "Pula na cor sem parar!"],
      ["Canta alegre com você,", "Cores lindas pra aprender!"],
      ["Azul da cor do céu de verão,", "Verde na grama do jardim tão bom!"],
      ["Gira, gira no quintal,", "Nossa festa é sensacional!"],
      ["Rosa e roxo no salão,", "Laranja alegre no coração!"],
      ["Uma, duas, três no ar,", "Todo mundo vai brincar!"],
      ["Arco-íris vem brilhar,", "Pula na cor sem parar!"],
      ["Canta alegre com você,", "Cores lindas pra aprender!"]
    ];
    const enLines = [
      ["Red is bright like berries sweet,", "Yellow sun shines at our feet!"],
      ["Clap your paws and jump up high,", "Paint the colors in the sky!"],
      ["Rainbow colors shine so bright,", "Dance and sing in sunny light!"],
      ["Clap your paws and come and play,", "Learn the rainbow every day!"],
      ["Blue is sparkling in the sky,", "Green is where the flowers lie!"],
      ["Hop across the sunny lawn,", "Dancing from the morning dawn!"],
      ["Pink and purple ribbons fly,", "Orange hoops roll right on by!"],
      ["One, two, three, let's shout hooray,", "Rainbow magic every day!"],
      ["Rainbow colors shine so bright,", "Dance and sing in sunny light!"],
      ["Clap your paws and come and play,", "Learn the rainbow every day!"]
    ];

    const castCycle = [
      { character: "RAVEN", clipIdx: 0, pt: "Mamãe Raven", en: "Mommy Raven", accent: "#FF4D8D", border: "#FFCA3A" },
      { character: "RAVEN", clipIdx: 0, pt: "Mamãe Raven", en: "Mommy Raven", accent: "#FF4D8D", border: "#FFCA3A" },
      { character: "FAMILIA", clipIdx: 4, pt: "Família Spitz", en: "Spitz Family", accent: "#FF5E5B", border: "#FFD166" },
      { character: "LUNA", clipIdx: 2, pt: "Luna", en: "Luna", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "VLAD", clipIdx: 1, pt: "Papai Vlad", en: "Daddy Vlad", accent: "#2D9CDB", border: "#27AE60" },
      { character: "VLAD", clipIdx: 1, pt: "Papai Vlad", en: "Daddy Vlad", accent: "#2D9CDB", border: "#27AE60" },
      { character: "LUNA", clipIdx: 2, pt: "Luna", en: "Luna", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "THEO", clipIdx: 3, pt: "Theo", en: "Theo", accent: "#F2994A", border: "#F2C94C" },
      { character: "THEO", clipIdx: 3, pt: "Theo", en: "Theo", accent: "#F2994A", border: "#F2C94C" },
      { character: "FAMILIA", clipIdx: 4, pt: "Família Spitz", en: "Spitz Family", accent: "#FF5E5B", border: "#FFD166" }
    ];

    const segs = castCycle.map((c, idx) => ({
      character: c.character,
      clipPath: ep18Clips[c.clipIdx],
      start: idx * segDur,
      dur: idx === numSegs - 1 ? totalDur - idx * segDur : segDur,
      speakerLabel: lang === "pt" ? c.pt : c.en,
      accentColor: c.accent,
      borderColor: c.border,
      lines: (lang === "pt" ? ptLines : enLines)[idx],
      isFinale: idx === numSegs - 1
    }));

    const outPath = path.join(longDir, "output", `Ep18_Long_Musical_16x9_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(longDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1920,
      height: 1080,
      segments: segs,
      songTitle: lang === "pt" ? "CORES DO ARCO-ÍRIS! — O MUSICAL DA FAMÍLIA SPITZ" : "RAINBOW COLORS! — THE SPITZ FAMILY MUSICAL",
      lang,
      isChristmas: false
    });
    console.log(`✅ Ep. 18 Longo 16:9 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 6) Publicar / Agendar os 6 vídeos de hoje (08/12/2026) nos horários oficiais (já inclui nas playlists oficiais!)
  const uploads = [
    {
      videoPath: path.join(shortDir, "output/Ep18_Short_Musical_PT.mp4"),
      title: "🌈 Cores do Arco-Íris! Pula na Cor com a Família Spitz 🐾🎶 | Ep. 18 #Shorts",
      description:
        "🌈 Vermelho, amarelo, azul, verde, rosa, roxo e laranja! Vem aprender as cores cantando e dançando com a Mamãe Raven, o Papai Vlad, a Luna, o Theo e o Jonny na Casa Azul!\n\n" +
        "Música infantil educativa 100% original para cantar e brincar em família! 🐾✨\n\n" +
        "👉 Inscreva-se no canal @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #CoresDoArcoIris #MusicaInfantil #AprenderAsCores #SpitzAlemao #Shorts",
      tags: ["Funny Spitz Family", "cores do arco-íris", "aprender as cores", "música infantil", "Spitz Alemão", "Lulu da Pomerânia", "Shorts"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-08T07:00:00-03:00"
    },
    {
      videoPath: path.join(natalDir, "output/Natal19_Musical_PT.mp4"),
      title: "🎄 Luzes Coloridas de Natal! Pisca-Pisca da Família Spitz 🐾🎶 | Especial de Natal #19 #Shorts",
      description:
        "🎄 Pisca, pisca sem parar! O Papai Vlad, a Mamãe Raven, o Jonny, a Luna e o Theo acenderam as luzes arco-íris de Natal na Casa Azul para cantar e dançar com você!\n\n" +
        "Música natalina infantil 100% original! 🎅🐾✨\n\n" +
        "👉 Inscreva-se no canal @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #EspecialDeNatal #LuzesDeNatal #MusicaDeNatal #SpitzAlemao #Shorts",
      tags: ["Funny Spitz Family", "Especial de Natal", "luzes de Natal", "música de Natal infantil", "Spitz Alemão", "Shorts"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-08T12:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep18_Long_Musical_16x9_PT.mp4"),
      title: "🌈 Cores do Arco-Íris! O Grande Musical das Cores da Família Spitz 🐾🎶 | Ep. 18",
      description:
        "🌈 Vamos aprender todas as cores do arco-íris cantando e dançando na Casa Azul! Mamãe Raven no vermelho e amarelo, Papai Vlad no azul e verde, Luna no rosa e roxo, Theo no laranja e toda a Família Spitz debaixo do arco de balões!\n\n" +
        "Canção educativa infantil 100% original para crianças e famílias! 🐾✨\n\n" +
        "👉 Inscreva-se no @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #CoresDoArcoIris #AprenderAsCores #MusicaInfantil #SpitzAlemao #LuluDaPomerania",
      tags: ["Funny Spitz Family", "cores do arco-íris", "aprender as cores", "música infantil", "cantiga infantil", "Spitz Alemão"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-08T17:00:00-03:00"
    },
    {
      videoPath: path.join(shortDir, "output/Ep18_Short_Musical_EN.mp4"),
      title: "🌈 Rainbow Colors Dance! Jump on the Color with Funny Spitz Family 🐾🎶 | Ep. 18 #Shorts",
      description:
        "🌈 Red, yellow, blue, green, pink, purple, and orange! Sing, jump, and learn rainbow colors with Mommy Raven, Daddy Vlad, Luna, Theo, and Jonny at the Blue House!\n\n" +
        "100% original kids color-learning song & dance! 🐾✨\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #RainbowColors #LearnColors #KidsSongs #NurseryRhymes #Pomeranian #Shorts",
      tags: ["Funny Spitz Family", "rainbow colors song", "learn colors", "kids songs", "nursery rhymes", "Pomeranian", "Shorts"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-08T18:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep18_Long_Musical_16x9_EN.mp4"),
      title: "🌈 Rainbow Colors Dance! The Big Funny Spitz Family Colors Musical (Original Kids Song) 🐾🎶 | Ep. 18",
      description:
        "🌈 Learn all the rainbow colors by singing and dancing with the Funny Spitz Family! Mommy Raven with red & yellow, Daddy Vlad with blue & green, Luna with pink & purple, Theo with orange hoops, and the whole family under a giant rainbow balloon arch!\n\n" +
        "100% original kids song & nursery rhyme musical! 🐾✨\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #RainbowColors #LearnColors #KidsSongs #NurseryRhymes #Pomeranian #DancingDogs",
      tags: ["Funny Spitz Family", "rainbow colors song", "learn colors", "kids songs", "nursery rhymes", "Pomeranian", "dancing dogs"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-08T19:00:00-03:00"
    },
    {
      videoPath: path.join(natalDir, "output/Natal19_Musical_EN.mp4"),
      title: "🎄 Twinkle Rainbow Christmas Lights! Funny Spitz Family Dance 🐾🎶 | Christmas Special #19 #Shorts",
      description:
        "🎄 Twinkle, twinkle, rainbow bright! Daddy Vlad, Mommy Raven, Jonny, Luna, and Theo are dancing under glowing rainbow Christmas lights at the Blue House!\n\n" +
        "100% original Christmas kids song to sing and dance along! 🎅🐾🎶\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #ChristmasSpecial #ChristmasLights #ChristmasKidsSong #Pomeranian #Shorts",
      tags: ["Funny Spitz Family", "Christmas Special", "Christmas lights song", "Christmas kids song", "Pomeranian", "Shorts"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-08T20:00:00-03:00"
    }
  ];

  const results = [];
  for (const u of uploads) {
    const effectivePublishAt =
      u.publishAtIso && new Date(u.publishAtIso).getTime() > Date.now() + 15 * 60 * 1000
        ? u.publishAtIso
        : null;
    const res = await uploadVideoToYouTube({
      videoPath: u.videoPath,
      title: u.title,
      description: u.description,
      tags: u.tags,
      defaultLanguage: u.defaultLanguage,
      publishAtIso: effectivePublishAt,
      madeForKids: true
    });
    results.push({ title: u.title, lang: u.defaultLanguage, publishAt: effectivePublishAt || "IMEDIATO", ...res });
    console.log("📺 Publicado/Agendado:", res);
  }

  // 7) Atualiza históricos oficiais
  const histPath = path.resolve("config/history.json");
  const hist = JSON.parse(fs.readFileSync(histPath, "utf-8"));
  if (hist.lastEpisodeNumber < 18) {
    hist.lastEpisodeNumber = 18;
    hist.publishedThemes.push("Episódio 18: Cores do Arco-Íris! Pula na Cor com a Família Spitz (Musical Educativo)");
    fs.writeFileSync(histPath, JSON.stringify(hist, null, 2), "utf-8");
  }

  const xmasPath = path.resolve("config/christmas_history.json");
  const xmas = JSON.parse(fs.readFileSync(xmasPath, "utf-8"));
  if (xmas.lastChristmasEpisode < 19) {
    xmas.lastChristmasEpisode = 19;
    xmas.publishedEpisodes.push("Especial de Natal #19: Luzes Coloridas de Natal! Pisca-Pisca da Família Spitz");
    fs.writeFileSync(xmasPath, JSON.stringify(xmas, null, 2), "utf-8");
  }

  console.log("🎉 TODOS OS 6 VÍDEOS DE 08/12/2026 PUBLICADOS/AGENDADOS COM SUCESSO!", JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
