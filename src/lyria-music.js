import fs from "node:fs";
import path from "node:path";

export function resolveGeminiApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const secretsFile = path.resolve("config/SECRETS_PARA_COPIAR_NO_GITHUB.txt");
  if (fs.existsSync(secretsFile)) {
    const lines = fs.readFileSync(secretsFile, "utf-8").split(/\r?\n/);
    const keyLine = lines.find((l) => l.trim().startsWith("AIza") || l.trim().startsWith("AQ."));
    if (keyLine) return keyLine.trim();
  }
  throw new Error("GEMINI_API_KEY não encontrada!");
}

/**
 * Generates a 100% original, royalty-free kids nursery rhyme song (with vocals and melody)
 * using Google's Lyria 3.5 / Lyria 3 Clip API via Gemini Interactions endpoint.
 */
export async function generateLyriaSong({
  prompt,
  outPath,
  model = "lyria-3-clip-preview"
}) {
  const apiKey = resolveGeminiApiKey();
  const url = "https://generativelanguage.googleapis.com/v1beta/interactions";

  console.log(`🎵 Chamando Google ${model} para compor música infantil 100% original...`);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      input: prompt
    })
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Lyria API HTTP ${res.status}: ${text.slice(0, 400)}`);
  }

  const data = JSON.parse(text);
  // Extract base64 audio from interaction.outputs or interaction.steps
  let audioB64 = null;
  let mimeType = "audio/mpeg";
  let lyricsText = "";

  const scanBlocks = (blocks) => {
    if (!Array.isArray(blocks)) return;
    for (const blk of blocks) {
      if (blk.type === "audio" && blk.data) {
        audioB64 = blk.data;
        if (blk.mime_type) mimeType = blk.mime_type;
      } else if (blk.type === "text" && blk.text) {
        lyricsText += blk.text + "\n";
      }
    }
  };

  scanBlocks(data.outputs);
  if (Array.isArray(data.steps)) {
    for (const st of data.steps) {
      scanBlocks(st.content);
      scanBlocks(st.outputs);
    }
  }
  if (!audioB64 && data.output_audio?.data) {
    audioB64 = data.output_audio.data;
  }

  if (!audioB64) {
    throw new Error(`Lyria retornou sem bloco de áudio. Chaves: ${Object.keys(data).join(", ")} | Preview: ${text.slice(0, 400)}`);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(audioB64, "base64"));
  console.log(`✅ Música 100% original (${mimeType}) salva em: ${outPath} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
  return { outPath, mimeType, lyricsText: lyricsText.trim() };
}

if (process.argv[1] && process.argv[1].endsWith("lyria-music.js")) {
  const promptPt = `
Create an ultra-catchy, joyful children's nursery rhyme song in Brazilian Portuguese, inspired by upbeat preschool sing-along songs.
Style: Bright cheerful ukulele, bouncy marimba and xylophone melody, playful glockenspiel bells, rhythmic hand claps, warm acoustic bass, 120 BPM, happy clear female and children's chorus vocals singing with big smiles and playful energy.
100% original melody, crisp studio production.

[Verse]
Bate a patinha, um, dois, três!
A Família Spitz vai dançar outra vez!
Mexe a orelhinha, pula sem parar,
Na Casa Azul é hora de brincar!

[Chorus]
Pula, pula, gira e dá um sorrisão!
Bate a patinha, bate a mão!
Com a Mamãe Raven e o Papai Vlad,
Alegria e música de verdade!
`;

  const promptEn = `
Create an ultra-catchy, joyful children's nursery rhyme song in English, inspired by upbeat preschool sing-along songs.
Style: Bright cheerful ukulele, bouncy marimba and xylophone melody, playful glockenspiel bells, rhythmic hand claps, warm acoustic bass, 120 BPM, happy clear female and children's chorus vocals singing with big smiles and playful energy.
100% original melody, crisp studio production.

[Verse]
Clap your little paws, one, two, three!
Dance with the Funny Spitz Family!
Wiggle your ears and jump up high,
Under the sunny happy sky!

[Chorus]
Jump up, spin around, give a big smile!
Clap your paws and dance in style!
Mommy Raven, Daddy Vlad and pups so sweet,
Everyone is dancing to the happy beat!
`;

  (async () => {
    const outDir = path.resolve("episodes/preview_musical_cocomelon");
    await generateLyriaSong({
      prompt: promptPt,
      outPath: path.join(outDir, "song_pt.mp3"),
      model: "lyria-3-clip-preview"
    });
    await generateLyriaSong({
      prompt: promptEn,
      outPath: path.join(outDir, "song_en.mp3"),
      model: "lyria-3-clip-preview"
    });
  })().catch((err) => {
    console.error("❌ Erro Lyria:", err.message);
    process.exit(1);
  });
}
