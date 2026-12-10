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
        ${isChristmas ? "🎁" : "🔢"} ${escapeXml(songTitle)} ${isChristmas ? "🎄" : "♫"}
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
        🔢 ${escapeXml(songTitle)} ♫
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

  // 1) Download Ep. 19 songs + 4 brand-new Counting 1-5 clips
  const shortDir = path.resolve("episodes/ep19_short");
  const longDir = path.resolve("episodes/ep19_long");
  const shortPtMp3 = await downloadFileFromGcs(token, "outputs/ep19_short_musical/ep19_short_pt.mp3", path.join(shortDir, "audio/ep19_short_pt.mp3"));
  const shortEnMp3 = await downloadFileFromGcs(token, "outputs/ep19_short_musical/ep19_short_en.mp3", path.join(shortDir, "audio/ep19_short_en.mp3"));
  const longPtMp3 = await downloadFileFromGcs(token, "outputs/ep19_long_musical/ep19_long_pt.mp3", path.join(longDir, "audio/ep19_long_pt.mp3"));
  const longEnMp3 = await downloadFileFromGcs(token, "outputs/ep19_long_musical/ep19_long_en.mp3", path.join(longDir, "audio/ep19_long_en.mp3"));
  const ep19Clips = [];
  for (let i = 1; i <= 4; i++) {
    ep19Clips.push(await downloadFileFromGcs(token, `outputs/ep19_long_musical/cena_00${i}.mp4`, path.join(longDir, `clips/cena_00${i}.mp4`)));
  }

  // 2) Download Natal #20 songs + 4 brand-new Five Gifts clips
  const natalDir = path.resolve("episodes/natal_ep20");
  const natalPtMp3 = await downloadFileFromGcs(token, "outputs/natal20_musical/natal20_pt.mp3", path.join(natalDir, "audio/natal20_pt.mp3"));
  const natalEnMp3 = await downloadFileFromGcs(token, "outputs/natal20_musical/natal20_en.mp3", path.join(natalDir, "audio/natal20_en.mp3"));
  const natalClips = [];
  for (let i = 1; i <= 4; i++) {
    natalClips.push(await downloadFileFromGcs(token, `outputs/natal20_musical/cena_00${i}.mp4`, path.join(natalDir, `clips/cena_00${i}.mp4`)));
  }

  // 3) Render Ep. 19 Short (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? shortPtMp3 : shortEnMp3;
    const totalDur = getDurationSec(songPath);
    const segDur = totalDur / 4;
    const segs = [
      {
        character: "JONNY",
        clipPath: ep19Clips[0],
        start: 0,
        dur: segDur,
        speakerLabel: "Jonny",
        accentColor: "#27AE60",
        borderColor: "#6FCF97",
        lines: lang === "pt" ? ["Um, dois, três, vamos contar,", "Quatro, cinco pra pular!"] : ["One, two, three, come count with me,", "Four and five, jump joyfully!"],
        isFinale: false
      },
      {
        character: "LUNA",
        clipPath: ep19Clips[1],
        start: segDur,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Luna e Theo" : "Luna & Theo",
        accentColor: "#9B51E0",
        borderColor: "#BB6BD9",
        lines: lang === "pt" ? ["Bate a patinha no salão,", "Conta alegre de montão!"] : ["Clap your paws and spin around,", "Bounce and giggle on the ground!"],
        isFinale: false
      },
      {
        character: "FAMILIA",
        clipPath: ep19Clips[2],
        start: segDur * 2,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Família Spitz" : "Spitz Family",
        accentColor: "#2D9CDB",
        borderColor: "#56CCF2",
        lines: lang === "pt" ? ["Um, dois, três, quatro, cinco já!", "Todo mundo vai dançar!"] : ["One, two, three, four, five hooray!", "We love counting every day!"],
        isFinale: false
      },
      {
        character: "FAMILIA",
        clipPath: ep19Clips[3],
        start: segDur * 3,
        dur: totalDur - segDur * 3,
        speakerLabel: lang === "pt" ? "Família Spitz" : "Spitz Family",
        accentColor: "#FF5E5B",
        borderColor: "#FFD166",
        lines: lang === "pt" ? ["Canta junto com você,", "Contar e rir pra valer!"] : ["Sing and dance along with glee,", "Happy counting family!"],
        isFinale: true
      }
    ];
    const outPath = path.join(shortDir, "output", `Ep19_Short_Musical_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(shortDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1080,
      height: 1920,
      segments: segs,
      songTitle: lang === "pt" ? "CONTA DE 1 A 5! — FAMÍLIA SPITZ" : "COUNT 1 TO 5! — SPITZ FAMILY",
      lang,
      isChristmas: false
    });
    console.log(`✅ Ep. 19 Short (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 4) Render Natal #20 (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? natalPtMp3 : natalEnMp3;
    const totalDur = getDurationSec(songPath);
    const segDur = totalDur / 4;
    const segs = [
      {
        character: "JONNY",
        clipPath: natalClips[0],
        start: 0,
        dur: segDur,
        speakerLabel: "Jonny",
        accentColor: "#D62828",
        borderColor: "#F77F00",
        lines: lang === "pt" ? ["Um, dois, três presentes lá,", "Quatro, cinco pra brilhar!"] : ["One, two, three bright gifts to see,", "Four and five beneath the tree!"],
        isFinale: false
      },
      {
        character: "FAMILIA",
        clipPath: natalClips[1],
        start: segDur,
        dur: segDur,
        speakerLabel: lang === "pt" ? "Família Spitz" : "Spitz Family",
        accentColor: "#2A9D8F",
        borderColor: "#E9C46A",
        lines: lang === "pt" ? ["Debaixo da árvore em flor,", "Cada laço é puro amor!"] : ["Shiny ribbons, red and gold,", "Christmas magic to behold!"],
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
        lines: lang === "pt" ? ["Conta alegre no Natal,", "Nossa festa é sensacional!"] : ["Count and clap on Christmas day,", "Dance around the gifts and play!"],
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
        lines: lang === "pt" ? ["Canta junto com você,", "Feliz Natal pra valer!"] : ["Sing along and shout hooray,", "Merry Christmas comes our way!"],
        isFinale: true
      }
    ];
    const outPath = path.join(natalDir, "output", `Natal20_Musical_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(natalDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1080,
      height: 1920,
      segments: segs,
      songTitle: lang === "pt" ? "NATAL MUSICAL #20 — 5 PRESENTES" : "CHRISTMAS #20 — FIVE PRESENTS",
      lang,
      isChristmas: true
    });
    console.log(`✅ Natal #20 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 5) Render Ep. 19 Long 16:9 (PT & EN)
  for (const lang of ["pt", "en"]) {
    const songPath = lang === "pt" ? longPtMp3 : longEnMp3;
    const totalDur = getDurationSec(songPath);
    const numSegs = 10;
    const segDur = totalDur / numSegs;

    const ptLines = [
      ["Número um é uma bola no ar,", "Número dois, dois bolinhos pra assar!"],
      ["Bate a patinha no ritmo bom,", "Vamos contar neste lindo som!"],
      ["Um, dois, três, quatro, cinco já!", "Todo mundo vai dançar!"],
      ["Canta junto com você,", "Contar e rir pra valer!"],
      ["Número três, três balões a voar,", "Número quatro, estrelinhas a brilhar!"],
      ["Gira, gira sem parar,", "Todo mundo vai brincar!"],
      ["Número cinco é a nossa união,", "Cinco amiguinhos no coração!"],
      ["Pula alto, bate a mão,", "Que alegria esta canção!"],
      ["Um, dois, três, quatro, cinco já!", "Todo mundo vai dançar!"],
      ["Canta junto com você,", "Contar e rir pra valer!"]
    ];
    const enLines = [
      ["Number one is a bright beach ball,", "Number two, cupcakes big and tall!"],
      ["Clap your paws to the sunny beat,", "Count along and move your feet!"],
      ["One, two, three, four, five hooray!", "We love counting every day!"],
      ["Sing and dance along with glee,", "Happy counting family!"],
      ["Number three, balloons in the sky,", "Number four, shiny stars up high!"],
      ["Spin around on the sunny rug,", "Give your family a happy hug!"],
      ["Number five is our family crew,", "Five happy pups dancing with you!"],
      ["Jump up high and clap your paws,", "Give a cheer and big applause!"],
      ["One, two, three, four, five hooray!", "We love counting every day!"],
      ["Sing and dance along with glee,", "Happy counting family!"]
    ];

    const castCycle = [
      { character: "JONNY", clipIdx: 0, pt: "Jonny", en: "Jonny", accent: "#27AE60", border: "#6FCF97" },
      { character: "JONNY", clipIdx: 0, pt: "Jonny", en: "Jonny", accent: "#27AE60", border: "#6FCF97" },
      { character: "FAMILIA", clipIdx: 2, pt: "Família Spitz", en: "Spitz Family", accent: "#FF5E5B", border: "#FFD166" },
      { character: "LUNA", clipIdx: 1, pt: "Luna e Theo", en: "Luna & Theo", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "LUNA", clipIdx: 1, pt: "Luna e Theo", en: "Luna & Theo", accent: "#9B51E0", border: "#BB6BD9" },
      { character: "FAMILIA", clipIdx: 2, pt: "Família Spitz", en: "Spitz Family", accent: "#2D9CDB", border: "#56CCF2" },
      { character: "FAMILIA", clipIdx: 3, pt: "Família Spitz", en: "Spitz Family", accent: "#F2994A", border: "#F2C94C" },
      { character: "JONNY", clipIdx: 0, pt: "Jonny", en: "Jonny", accent: "#27AE60", border: "#6FCF97" },
      { character: "FAMILIA", clipIdx: 2, pt: "Família Spitz", en: "Spitz Family", accent: "#FF4D8D", border: "#FFCA3A" },
      { character: "FAMILIA", clipIdx: 3, pt: "Família Spitz", en: "Spitz Family", accent: "#FF5E5B", border: "#FFD166" }
    ];

    const segs = castCycle.map((c, idx) => ({
      character: c.character,
      clipPath: ep19Clips[c.clipIdx],
      start: idx * segDur,
      dur: idx === numSegs - 1 ? totalDur - idx * segDur : segDur,
      speakerLabel: lang === "pt" ? c.pt : c.en,
      accentColor: c.accent,
      borderColor: c.border,
      lines: (lang === "pt" ? ptLines : enLines)[idx],
      isFinale: idx === numSegs - 1
    }));

    const outPath = path.join(longDir, "output", `Ep19_Long_Musical_16x9_${lang.toUpperCase()}.mp4`);
    await renderMusicalVideo({
      workDir: path.join(longDir, "work", lang),
      outMp4: outPath,
      songPath,
      width: 1920,
      height: 1080,
      segments: segs,
      songTitle: lang === "pt" ? "VAMOS CONTAR DE 1 ATÉ 5! — FAMÍLIA SPITZ" : "COUNT 1 TO 5! — THE SPITZ FAMILY MUSICAL",
      lang,
      isChristmas: false
    });
    console.log(`✅ Ep. 19 Longo 16:9 (${lang.toUpperCase()}) pronto: ${outPath}`);
  }

  // 6) Publicar / Agendar os 6 vídeos de hoje (10/12/2026) nos horários oficiais (já inclui nas playlists oficiais!)
  const uploads = [
    {
      videoPath: path.join(shortDir, "output/Ep19_Short_Musical_PT.mp4"),
      title: "🔢 Vamos Contar de 1 até 5! Pula e Conta com a Família Spitz 🐾🎶 | Ep. 19 #Shorts",
      description:
        "🔢 Um, dois, três, quatro, cinco! Vem aprender a contar cantando e dançando com o Jonny, a Luna, o Theo, a Mamãe Raven e o Papai Vlad na Casa Azul!\n\n" +
        "Música infantil educativa 100% original para contar e brincar em família! 🐾✨\n\n" +
        "👉 Inscreva-se no canal @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #ContarDe1A5 #MusicaInfantil #AprenderAContar #SpitzAlemao #Shorts",
      tags: ["Funny Spitz Family", "contar de 1 a 5", "aprender a contar", "música infantil", "Spitz Alemão", "Lulu da Pomerânia", "Shorts"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-10T07:00:00-03:00"
    },
    {
      videoPath: path.join(natalDir, "output/Natal20_Musical_PT.mp4"),
      title: "🎁 Cinco Presentes de Natal! Contagem Regressiva da Família Spitz 🎄🐾 | Especial de Natal #20 #Shorts",
      description:
        "🎁 Um, dois, três, quatro, cinco presentes brilhando debaixo da árvore! Vem cantar e dançar no Especial de Natal #20 com o Jonny e toda a Família Spitz na Casa Azul!\n\n" +
        "Música natalina infantil 100% original! 🎅🐾✨\n\n" +
        "👉 Inscreva-se no canal @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #EspecialDeNatal #PresentesDeNatal #MusicaDeNatal #SpitzAlemao #Shorts",
      tags: ["Funny Spitz Family", "Especial de Natal", "presentes de Natal", "música de Natal infantil", "Spitz Alemão", "Shorts"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-10T12:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep19_Long_Musical_16x9_PT.mp4"),
      title: "🔢 Vamos Contar de 1 até 5! O Grande Musical dos Números da Família Spitz 🐾🎶 | Ep. 19",
      description:
        "🔢 Vamos aprender os números de 1 a 5 cantando, pulando e dançando com o Jonny, a Luna, o Theo, a Mamãe Raven e o Papai Vlad na Casa Azul!\n\n" +
        "Canção educativa infantil 100% original para crianças e famílias! 🐾✨\n\n" +
        "👉 Inscreva-se no @FunnySpitzFamily!\n\n" +
        "#FunnySpitzFamily #AprenderAContar #NumerosInfantil #MusicaInfantil #SpitzAlemao #LuluDaPomerania",
      tags: ["Funny Spitz Family", "aprender a contar", "números 1 a 5", "música infantil", "cantiga infantil", "Spitz Alemão"],
      defaultLanguage: "pt-BR",
      publishAtIso: "2026-12-10T17:00:00-03:00"
    },
    {
      videoPath: path.join(shortDir, "output/Ep19_Short_Musical_EN.mp4"),
      title: "🔢 Count 1 to 5 Dance! Jump and Count with Funny Spitz Family 🐾🎶 | Ep. 19 #Shorts",
      description:
        "🔢 One, two, three, four, five! Sing, jump, and learn to count with Jonny, Luna, Theo, Mommy Raven, and Daddy Vlad at the Blue House!\n\n" +
        "100% original kids counting song & dance! 🐾✨\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #Count1To5 #CountingSong #KidsSongs #NurseryRhymes #Pomeranian #Shorts",
      tags: ["Funny Spitz Family", "count 1 to 5", "counting song", "kids songs", "nursery rhymes", "Pomeranian", "Shorts"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-10T18:00:00-03:00"
    },
    {
      videoPath: path.join(longDir, "output/Ep19_Long_Musical_16x9_EN.mp4"),
      title: "🔢 Count 1 to 5 Dance! The Big Funny Spitz Family Counting Musical (Original Kids Song) 🐾🎶 | Ep. 19",
      description:
        "🔢 Learn to count from 1 to 5 by singing and dancing with the Funny Spitz Family! Jonny, Luna, Theo, Mommy Raven, and Daddy Vlad dance and count together in the sunny conservatory!\n\n" +
        "100% original kids counting song & nursery rhyme musical! 🐾✨\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #CountingSong #LearnToCount #KidsSongs #NurseryRhymes #Pomeranian #DancingDogs",
      tags: ["Funny Spitz Family", "counting song", "learn to count", "kids songs", "nursery rhymes", "Pomeranian", "dancing dogs"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-10T19:00:00-03:00"
    },
    {
      videoPath: path.join(natalDir, "output/Natal20_Musical_EN.mp4"),
      title: "🎁 Five Christmas Presents! Counting Under the Tree with Funny Spitz Family 🎄🐾 | Christmas Special #20 #Shorts",
      description:
        "🎁 One, two, three, four, five bright Christmas gifts beneath the tree! Sing and dance along in Christmas Special #20 with Jonny and the Funny Spitz Family!\n\n" +
        "100% original Christmas kids counting song! 🎅🐾🎶\n\n" +
        "👉 Subscribe to @FunnySpitzFamilyEN!\n\n" +
        "#FunnySpitzFamily #ChristmasSpecial #ChristmasPresents #ChristmasKidsSong #Pomeranian #Shorts",
      tags: ["Funny Spitz Family", "Christmas Special", "Christmas presents song", "Christmas kids song", "Pomeranian", "Shorts"],
      defaultLanguage: "en-US",
      publishAtIso: "2026-12-10T20:00:00-03:00"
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
  if (hist.lastEpisodeNumber < 19) {
    hist.lastEpisodeNumber = 19;
    hist.publishedThemes.push("Episódio 19: Vamos Contar de 1 até 5! O Musical dos Números da Família Spitz");
    fs.writeFileSync(histPath, JSON.stringify(hist, null, 2), "utf-8");
  }

  const xmasPath = path.resolve("config/christmas_history.json");
  const xmas = JSON.parse(fs.readFileSync(xmasPath, "utf-8"));
  if (xmas.lastChristmasEpisode < 20) {
    xmas.lastChristmasEpisode = 20;
    xmas.publishedEpisodes.push("Especial de Natal #20: Cinco Presentes de Natal! Contagem Regressiva da Família Spitz");
    fs.writeFileSync(xmasPath, JSON.stringify(xmas, null, 2), "utf-8");
  }

  console.log("🎉 TODOS OS 6 VÍDEOS DE 10/12/2026 PUBLICADOS/AGENDADOS COM SUCESSO!", JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
