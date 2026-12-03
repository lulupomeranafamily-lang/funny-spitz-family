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
  return Number.isFinite(val) && val > 0 ? val : 36.0;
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
        ${isChristmas ? "🎄" : "♪"} ${escapeXml(songTitle)} ${isChristmas ? "🎶" : "♫"}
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
        ♪ ${escapeXml(songTitle)} ♫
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

  // 1) Download Natal #17 assets
  const natalDir = path.resolve("episodes/natal_ep17");
  const natalPtMp3 = await downloadFileFromGcs(token, "outputs/natal17_musical/natal17_pt.mp3", path.join(natalDir, "audio/natal17_pt.mp3"));
  const natalEnMp3 = await downloadFileFromGcs(token, "outputs/natal17_musical/natal17_en.mp3", path.join(natalDir, "audio/natal17_en.mp3"));
  const natalClips = [];
  for (let i = 1; i <= 4; i++) {
    natalClips.push(
      await downloadFileFromGcs(token, `outputs/natal17_musical/cena_00${i}.mp4`, path.join(natalDir, `clips/cena_00${i}.mp4`))
    );
  }

  // 2) Download Ep 16 Long 16:9 assets
  const longDir = path.resolve("episodes/ep16_long");
  const longPtMp3 = await downloadFileFromGcs(token, "outputs/ep16_long_musical/ep16_long_pt.mp3", path.join(longDir, "audio/ep16_long_pt.mp3"));
  const longEnMp3 = await downloadFileFromGcs(token, "outputs/ep16_long_musical/ep16_long_en.mp3", path.join(longDir, "audio/ep16_long_en.mp3"));
  const longClips = [];
  for (let i = 1; i <= 5; i++) {
    longClips.push(
      await downloadFileFromGcs(token, `outputs/ep16_long_musical/cena_00${i}.mp4`, path.join(longDir, `clips/cena_00${i}.mp4`))
    );
  }

  // 3) Render Natal #17 (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? natalPtMp3 : natalEnMp3;
    const totalDur = getDurationSec(songPath);
    const segDur = totalDur / 4;
    const natalSegments = [
      {
        character: "LUNA",
        clipPath: natalClips[0],
        start: 0,
        dur: segDur,
        speakerLabel: "Luna",
        accentColor: "#D62828",
        borderColor: "#F77F00",
        lines: lang === "pt" ? ["Bate a patinha no Natal,", "Nossa árvore é sensacional!"] : ["Clap your paws on Christmas day,", "By the tree we dance and play!"],
        isFinale: false
      },
      {
        character: "THEO",
        clipPath: natalClips[1],
        start: segDur,
        dur: segDur,
        speakerLabel: "Theo",
        accentColor: "#2A9D8F",
        borderColor: "#E9C46A",
        lines: lang === "pt" ? ["Cheiro doce de biscoito no ar,", "Todo mundo junto pra dançar!"] : ["Gingerbread cookies smell so sweet,", "Move your ears and tap your feet!"],
        isFinale: false
      },
      {
        character: "RAVEN",
        clipPath: natalClips[2],
        start: segDur * 2,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Raven e Vlad" : "Raven & Vlad",
        accentColor: "#E63946",
        borderColor: "#F4A261",
        lines: lang === "pt" ? ["Brilha a estrela lá no céu,", "Logo chega o Papai Noel!"] : ["Twinkle star up in the sky,", "Santa's sleigh will soon fly by!"],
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
        lines: lang === "pt" ? ["Canta alegre com você,", "Feliz Natal pra valer!"] : ["Sing along and dance with glee,", "Merry Christmas from our family!"],
        isFinale: true
      }
    ];

    const outPath = path.join(natalDir, "output", `Natal17_Musical_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(natalDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1080,
      height: 1920,
      segments: natalSegments,
      songTitle: lang === "pt" ? "NATAL MUSICAL #17 — FAMÍLIA SPITZ" : "CHRISTMAS DANCE #17 — SPITZ FAMILY",
      lang,
      isChristmas: true
    });
    console.log(`✅ Natal #17 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 4) Render Ep 16 Longo 16:9 (PT & EN) — 10 dynamic musical segments rotating through all 5 brand-new 16:9 dancing clips
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? longPtMp3 : longEnMp3;
    const totalDur = getDurationSec(songPath);
    const numSegs = 10;
    const segDur = totalDur / numSegs;

    const ptLines = [
      ["Bate a patinha, um, dois, três!", "Vem dançar aqui outra vez!"],
      ["Na cozinha tem bolinho bom,", "Mamãe canta no melhor som!"],
      ["Bate a patinha e bate a mão,", "Pula alto com emoção!"],
      ["Canta junto com você,", "Alegria pra valer!"],
      ["Lá no quintal o sol brilhou,", "O papai já começou!"],
      ["Gira, gira sem parar,", "Todo mundo vai brincar!"],
      ["No quarto rosa tem violão,", "E tambor no coração!"],
      ["Xilofone a tocar,", "Vem com a gente celebrar!"],
      ["Bate a patinha e bate a mão,", "Pula alto com emoção!"],
      ["Canta junto com você,", "Alegria pra valer!"]
    ];
    const enLines = [
      ["Clap your little paws, one, two, three!", "Come and dance along with me!"],
      ["In the kitchen cupcakes gleam,", "Mommy sings a sunny theme!"],
      ["Clap your paws and jump up high,", "Reach your ears up to the sky!"],
      ["Sing and dance along all day,", "Laugh and bounce and come and play!"],
      ["On the sunny wooden deck,", "Daddy dances with no check!"],
      ["Spin around and wag your tail,", "Happy music will not fail!"],
      ["Strum the guitar, beat the drum,", "Every little pup can come!"],
      ["Play the bright xylophone tune,", "Dancing underneath the noon!"],
      ["Clap your paws and jump up high,", "Reach your ears up to the sky!"],
      ["Sing and dance along all day,", "Laugh and bounce and come and play!"]
    ];

    const castCycle = [
      { character: "RAVEN", clipIdx: 0, pt: "Mamãe Raven", en: "Mommy Raven", accent: "#FF4D8D", border: "#FF85B3" },
      { character: "RAVEN", clipIdx: 0, pt: "Mamãe Raven", en: "Mommy Raven", accent: "#FF4D8D", border: "#FF85B3" },
      { character: "JONNY", clipIdx: 4, pt: "Jonny", en: "Jonny", accent: "#27AE60", border: "#6FCF97" },
      { character: "LUNA", clipIdx: 2, pt: "Luna", en: "Luna", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "VLAD", clipIdx: 1, pt: "Papai Vlad", en: "Daddy Vlad", accent: "#2D9CDB", border: "#56CCF2" },
      { character: "VLAD", clipIdx: 1, pt: "Papai Vlad", en: "Daddy Vlad", accent: "#2D9CDB", border: "#56CCF2" },
      { character: "LUNA", clipIdx: 2, pt: "Luna", en: "Luna", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "THEO", clipIdx: 3, pt: "Theo", en: "Theo", accent: "#F2994A", border: "#F2C94C" },
      { character: "JONNY", clipIdx: 4, pt: "Jonny", en: "Jonny", accent: "#27AE60", border: "#6FCF97" },
      { character: "THEO", clipIdx: 3, pt: "Família Spitz", en: "Spitz Family", accent: "#FF5E5B", border: "#FFD166" }
    ];

    const longSegments = castCycle.map((c, idx) => ({
      character: c.character,
      clipPath: longClips[c.clipIdx],
      start: idx * segDur,
      dur: idx === numSegs - 1 ? totalDur - idx * segDur : segDur,
      speakerLabel: lang === "pt" ? c.pt : c.en,
      accentColor: c.accent,
      borderColor: c.border,
      lines: (lang === "pt" ? ptLines : enLines)[idx],
      isFinale: idx === numSegs - 1
    }));

    const outPath = path.join(longDir, "output", `Ep16_Long_Musical_16x9_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(longDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1920,
      height: 1080,
      segments: longSegments,
      songTitle: lang === "pt" ? "BATE A PATINHA! — O GRANDE MUSICAL DA FAMÍLIA SPITZ" : "CLAP YOUR PAWS! — THE SPITZ FAMILY MUSICAL",
      lang,
      isChristmas: false
    });
    console.log(`✅ Ep 16 Longo 16:9 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 5) Agendar os 4 vídeos no YouTube para amanhã (2026-12-03) nos horários oficiais
  const uploads = [
    {
      videoPath: path.join(natalDir, "output/Natal17_Musical_PT.mp4"),
      title: "🎄 Bate a Patinha no Natal! Dança de Natal da Família Spitz 🐾🎶 | Especial de Natal #17 #Shorts",
      description:
        "🎄 Bate a patinha no Natal! A Luna, o Theo, a Mamãe Raven, o Papai Vlad e o Jonny prepararam uma dança natalina super alegre com árvore iluminada, biscoitos de gengibre e lareira na Casa Azul!\n\n" +
        "Música natalina infantil 100% original para cantar e dançar em família! 🎅🐾🎶\n\n" +
        "👉 Inscreva-se no canal @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #EspecialDeNatal #MusicaDeNatal #SpitzAlemao #LuluDaPomerania #Shorts",
      tags: ["Funny Spitz Family", "Especial de Natal", "música de Natal infantil", "Spitz Alemão", "Lulu da Pomerânia", "Shorts"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-03T12:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep16_Long_Musical_16x9_PT.mp4"),
      title: "🎵 Bate a Patinha! O Grande Musical da Família Spitz (Música Infantil Original) 🐾🎶 | Ep. 16",
      description:
        "🎵 Bem-vindos ao Grande Musical da Família Spitz! Cante, pule e dance com a Mamãe Raven na cozinha dos cupcakes, o Papai Vlad no deck do jardim, a Luna no quarto do violão, o Theo no tambor e o Jonny no xilofone arco-íris!\n\n" +
        "Canção infantil 100% original feita especialmente para divertir crianças e famílias inteiras! 🐾✨\n\n" +
        "👉 Inscreva-se no @FunnySpitzFamily para novos musicais e histórias todos os dias!\n\n" +
        "#FunnySpitzFamily #MusicaInfantil #CantigaInfantil #SpitzAlemao #LuluDaPomerania #DesenhoInfantil",
      tags: ["Funny Spitz Family", "música infantil", "cantiga infantil", "música para crianças", "Spitz Alemão", "Lulu da Pomerânia", "bate a patinha"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-03T17:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep16_Long_Musical_16x9_EN.mp4"),
      title: "🎵 Clap Your Little Paws! The Big Funny Spitz Family Musical (Original Kids Song) 🐾🎶 | Ep. 16",
      description:
        "🎵 Welcome to the Big Funny Spitz Family Musical! Sing, jump, and dance with Mommy Raven by the cupcakes, Daddy Vlad on the sunny garden deck, Luna with her guitar, Theo with his toy drums, and Jonny on the rainbow xylophone mat!\n\n" +
        "100% original kids nursery rhyme & musical dance show for toddlers and families! 🐾✨\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN for new original kids songs and Pomeranian adventures every day!\n\n" +
        "#FunnySpitzFamily #KidsSongs #NurseryRhymes #Pomeranian #DancingDogs #ToddlerSongs",
      tags: ["Funny Spitz Family", "kids songs", "nursery rhymes", "Pomeranian", "dancing dogs", "clap your paws", "toddler songs"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-03T19:00:00-03:00"
    },
    {
      videoPath: path.join(natalDir, "output/Natal17_Musical_EN.mp4"),
      title: "🎄 Clap Your Paws on Christmas Day! Funny Spitz Family Christmas Dance 🐾🎶 | Christmas Special #17 #Shorts",
      description:
        "🎄 Clap your paws on Christmas day! Luna, Theo, Mommy Raven, Daddy Vlad, and Jonny are singing and dancing by the glowing Christmas tree, gingerbread cookies, and cozy fireplace at the Blue House!\n\n" +
        "100% original Christmas kids song to sing and dance along! 🎅🐾🎶\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #ChristmasSpecial #ChristmasKidsSong #Pomeranian #CuteDogs #Shorts",
      tags: ["Funny Spitz Family", "Christmas Special", "Christmas kids song", "Pomeranian", "dancing dogs", "Shorts"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-03T20:00:00-03:00"
    }
  ];

  const results = [];
  for (const u of uploads) {
    const res = await uploadVideoToYouTube({
      videoPath: u.videoPath,
      title: u.title,
      description: u.description,
      tags: u.tags,
      defaultLanguage: u.defaultLanguage,
      publishAtIso: u.publishAtIso,
      madeForKids: true
    });
    results.push({ title: u.title, lang: u.defaultLanguage, publishAt: u.publishAtIso, ...res });
    console.log("📅 Agendado:", res);
  }

  // 6) Atualiza históricos oficiais
  const histPath = path.resolve("config/history.json");
  const hist = JSON.parse(fs.readFileSync(histPath, "utf-8"));
  if (hist.lastEpisodeNumber < 16) {
    hist.lastEpisodeNumber = 16;
    hist.publishedThemes.push("Episódio 16: Bate a Patinha! O Grande Musical da Família Spitz (Formato Musical Infantil)");
    fs.writeFileSync(histPath, JSON.stringify(hist, null, 2), "utf-8");
  }

  const xmasPath = path.resolve("config/christmas_history.json");
  const xmas = JSON.parse(fs.readFileSync(xmasPath, "utf-8"));
  if (xmas.lastChristmasEpisode < 17) {
    xmas.lastChristmasEpisode = 17;
    xmas.publishedEpisodes.push("Especial de Natal #17: Bate a Patinha no Natal! Dança de Natal da Família Spitz");
    fs.writeFileSync(xmasPath, JSON.stringify(xmas, null, 2), "utf-8");
  }

  console.log("🎉 TODOS OS 4 VÍDEOS RESTANTES MONTADOS E AGENDADOS COM SUCESSO!", JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
