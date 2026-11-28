import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { CHARACTERS } from "./characters.js";
import { produceEpisodeForLanguage } from "./produce-episode.js";
import { produceLongEpisode16x9 } from "./produce-long-16x9.js";
import { uploadVideoToYouTube } from "./youtube-upload.js";
import { generateUniqueSceneImage } from "./image-gen.js";

const HISTORY_PATH = path.resolve("config/history.json");

/**
 * Chama a Gemini API gratuita (Google AI Studio Free Tier) para gerar o roteiro bilíngue (PT + EN),
 * descrições visuais consistentes e metadados de SEO completos.
 */
async function generateEpisodeScriptWithGemini({ episodeNumber, cycleDate, pastThemes }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Variável GEMINI_API_KEY não definida nos Secrets do GitHub!");
  }

  const prompt = `
Você é o roteirista oficial do canal infantil/familiar "Funny Spitz Family" (@FunnySpitzFamily).
Crie o roteiro completo e metadados de SEO para o Episódio ${episodeNumber} (data do ciclo: ${cycleDate}), em formato JSON puro (sem blocos markdown), bilíngue (Português e Inglês).

TEMAS JÁ PUBLICADOS (PROIBIDO REPETIR):
${pastThemes.map((t) => `- ${t}`).join("\n")}

PERSONAGENS FIXOS (mantenha 100% da personalidade e aparência nas descrições em inglês de imagePrompt):
- RAVEN (Mamãe): ${CHARACTERS.RAVEN.visual}
- VLAD (Papai, voz grave de alfa mas bem-humorado e dorminhoco/atrapalhado): ${CHARACTERS.VLAD.visual}
- LUNA (15 anos, adolescente fofa): ${CHARACTERS.LUNA.visual}
- THEO (10 anos, curioso e criativo): ${CHARACTERS.THEO.visual}
- JONNY (8 anos, caçula esperto): ${CHARACTERS.JONNY.visual}

ESTRUTURA OBRIGATÓRIA DE 8 CENAS (00 a 07) E REGRAS DE DIÁLOGO NATURAL:
- Cena "00" (NARRADOR): Sempre na casa azul (imageFile: "00_Abertura_Casa_Azul_9x16.png", fallbackAsset: "00_Abertura_Casa_Azul_9x16.webp").
- Cenas "01" a "06": Desenvolva uma história divertida, familiar e com humor leve (gancho, mistério/confusão divertida, clímax engraçado com a família). Cada fala deve ter entre 8 e 15 palavras.
- REGRAS DE NATURALIDADE DAS FALAS (MUITO IMPORTANTE PARA O TTS):
  1. Escreva diálogos 100% naturais, coloquiais e fluidos, como uma família real conversando com carinho e bom humor.
  2. PROIBIDO escrever onomatopeias literais que soam robóticas no TTS (NUNCA escreva "Ronc...", "Haha!", "Hahaha", "Hã?!", "Snore...", "Zzz"). Use palavras reais e pausas naturais com vírgulas.
  3. PROIBIDO usar expressões traduzidas ou artificiais como "Pelos meus bigodes!" / "By my whiskers!".
- Para cada cena de 01 a 06, inclua um campo "imagePrompt" em inglês descrevendo a cena vertical 9:16 fotorrealista cinematográfica com a descrição exata da roupa e óculos do personagem daquela cena!
- Cena "07" (NARRADOR, isFinale: true): Encerramento com todos no sofá (imageFile: "07_Final_Familia_Sofa_9x16.png", fallbackAsset: "09_Final_Familia_CORRIGIDA_5_dogs_9x16.webp").

Retorne APENAS um JSON válido seguindo exatamente este schema:
{
  "episodeNumber": ${episodeNumber},
  "cycleDate": "${cycleDate}",
  "theme": { "pt": "...", "en": "..." },
  "seo": {
    "pt": {
      "titleOptions": ["...", "...", "..."],
      "selectedTitle": "... #Shorts",
      "description": "...",
      "tags": ["Funny Spitz Family", "Spitz Alemão", "Lulu da Pomerânia", "..."],
      "hashtags": ["#FunnySpitzFamily", "#SpitzAlemao", "#Shorts"],
      "thumbnailText": "TEXTO CURTO ATÉ 4 PALAVRAS",
      "scheduledTime": "07:00"
    },
    "en": {
      "titleOptions": ["...", "...", "..."],
      "selectedTitle": "... #Shorts",
      "description": "...",
      "tags": ["Funny Spitz Family", "Pomeranian", "Cute Dogs", "..."],
      "hashtags": ["#FunnySpitzFamily", "#Pomeranian", "#Shorts"],
      "thumbnailText": "SHORT TEXT MAX 4 WORDS",
      "scheduledTime": "18:00"
    }
  },
  "scenes": [
    {
      "id": "00",
      "character": "NARRADOR",
      "imageFile": "00_Abertura_Casa_Azul_9x16.png",
      "fallbackAsset": "00_Abertura_Casa_Azul_9x16.webp",
      "zoomDirection": "in",
      "text": { "pt": "...", "en": "..." }
    },
    {
      "id": "01",
      "character": "RAVEN",
      "imageFile": "01_Cena.png",
      "imagePrompt": "Photorealistic cinematic 9:16 vertical portrait of ...",
      "zoomDirection": "out",
      "text": { "pt": "...", "en": "..." }
    }
  ]
}
`;

  const candidateModels = [
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
    "gemini-2.0-flash"
  ];

  const endpoints = [];
  for (const model of candidateModels) {
    endpoints.push(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${apiKey}`
    );
  }

  let lastErr = "";
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.8
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const cleaned = rawJson
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();
          const parsed = JSON.parse(cleaned);
          if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length >= 6) {
            console.log(`✅ Roteiro gerado com sucesso via ${endpoint.split("?")[0]}`);
            return parsed;
          }
        }
      } else {
        lastErr = `(${res.status}) ${await res.text()}`;
      }
    } catch (err) {
      lastErr = err.message;
    }
  }

  throw new Error(`Erro na Gemini/Vertex API: ${lastErr}`);
}

const PHOTOREAL_SCENE_BANK_9X16 = {
  NARRADOR: ["assets/photoreal_scenes/9x16/house_exterior.jpg"],
  RAVEN: [
    "assets/photoreal_scenes/9x16/raven_kitchen.jpg",
    "assets/photoreal_scenes/9x16/raven_christmas.jpg"
  ],
  VLAD: [
    "assets/photoreal_scenes/9x16/vlad_livingroom.jpg",
    "assets/photoreal_scenes/9x16/vlad_christmas.jpg"
  ],
  LUNA: [
    "assets/photoreal_scenes/9x16/luna_livingroom.jpg",
    "assets/photoreal_scenes/9x16/luna_christmas.jpg"
  ],
  THEO: [
    "assets/photoreal_scenes/9x16/theo_livingroom.jpg",
    "assets/photoreal_scenes/9x16/theo_christmas.jpg"
  ],
  JONNY: [
    "assets/photoreal_scenes/9x16/jonny_livingroom.jpg",
    "assets/photoreal_scenes/9x16/jonny_christmas.jpg"
  ],
  FAMILIA: ["assets/photoreal_scenes/9x16/family_vertical.jpg"]
};

function assignPhotorealScene9x16({ character, charUsageCount, episodeNumber, outPath }) {
  const pool = PHOTOREAL_SCENE_BANK_9X16[character] || PHOTOREAL_SCENE_BANK_9X16.FAMILIA;
  const pickIdx = (episodeNumber + charUsageCount) % pool.length;
  const chosenAbs = path.resolve(pool[pickIdx]);
  if (fs.existsSync(chosenAbs)) {
    fs.copyFileSync(chosenAbs, outPath);
    return;
  }
  throw new Error(`Cena fotorrealista 9:16 não encontrada: ${chosenAbs}`);
}

async function runDailyCloudCycle() {
  const history = fs.existsSync(HISTORY_PATH)
    ? JSON.parse(fs.readFileSync(HISTORY_PATH, "utf-8"))
    : { lastEpisodeNumber: 3, publishedThemes: [] };

  const nextEpNum = history.lastEpisodeNumber + 1;
  const cycleDate = new Date().toISOString().slice(0, 10);
  const epFolder = path.resolve(
    `episodes/ep${String(nextEpNum).padStart(2, "0")}`
  );
  const imagesDir = path.join(epFolder, "images");
  fs.mkdirSync(imagesDir, { recursive: true });

  console.log(`🎬 Iniciando Ciclo Diário em Nuvem - Episódio ${nextEpNum} (${cycleDate})...`);

  // Etapa 1 e 2: Pesquisa de tema inédito + Roteiro Bilíngue + SEO
  const episodeData = await generateEpisodeScriptWithGemini({
    episodeNumber: nextEpNum,
    cycleDate,
    pastThemes: history.publishedThemes
  });

  // Garante abertura, nomes de arquivos de imagem e encerramento oficiais
  episodeData.scenes.forEach((s, idx) => {
    s.id = String(idx).padStart(2, "0");
    if (!s.imageFile) s.imageFile = `${s.id}_${s.character}_9x16.png`;
  });
  episodeData.scenes[0].fallbackAsset = "00_Abertura_Casa_Azul_9x16.webp";
  const lastScene = episodeData.scenes[episodeData.scenes.length - 1];
  lastScene.isFinale = true;
  lastScene.fallbackAsset = "09_Final_Familia_CORRIGIDA_5_dogs_9x16.webp";
  lastScene.banner = {
    pt: ["Somos a Spitz Funny Family!", "Bem-vindo à nossa família!"],
    en: ["We are the Funny Spitz Family!", "Welcome to our family!"]
  };

  const epJsonPath = path.join(
    epFolder,
    `ep${String(nextEpNum).padStart(2, "0")}.json`
  );
  fs.writeFileSync(epJsonPath, JSON.stringify(episodeData, null, 2), "utf-8");

  // Etapa 3: Atribui retratos fotorrealistas DSLR 9:16 com boca articulada para todas as cenas
  const charCounter = {};
  for (let idx = 0; idx < episodeData.scenes.length; idx++) {
    const scene = episodeData.scenes[idx];
    const isLast = idx === episodeData.scenes.length - 1;
    const roleKey = idx === 0 ? "NARRADOR" : isLast ? "FAMILIA" : scene.character;
    const usage = charCounter[roleKey] || 0;
    charCounter[roleKey] = usage + 1;

    const imgOut = path.join(imagesDir, scene.imageFile);
    assignPhotorealScene9x16({
      character: roleKey,
      charUsageCount: usage,
      episodeNumber: nextEpNum,
      outPath: imgOut
    });
  }

  // Copia cena 01 ou 05 como base de thumbnail caso necessário
  const assetsDir = path.resolve("assets");
  const ptResult = await produceEpisodeForLanguage({
    episodeData,
    episodeDir: epFolder,
    assetsDir,
    lang: "pt"
  });
  const enResult = await produceEpisodeForLanguage({
    episodeData,
    episodeDir: epFolder,
    assetsDir,
    lang: "en"
  });

  // Etapa 6: Publicação (imediata até 28/11/2026 para validação; a partir de 29/11/2026 volta ao agendamento 07:00 e 18:00 America/Sao_Paulo)
  const shouldSchedule = cycleDate >= "2026-11-29";

  const ptUpload = await uploadVideoToYouTube({
    videoPath: ptResult.videoPath,
    thumbnailPath: ptResult.thumbnailPath,
    title: episodeData.seo.pt.selectedTitle,
    description: episodeData.seo.pt.description,
    tags: episodeData.seo.pt.tags,
    defaultLanguage: "pt-BR",
    publishAtIso: shouldSchedule ? `${cycleDate}T07:00:00-03:00` : null,
    madeForKids: true
  });

  const enUpload = await uploadVideoToYouTube({
    videoPath: enResult.videoPath,
    thumbnailPath: enResult.thumbnailPath,
    title: episodeData.seo.en.selectedTitle,
    description: episodeData.seo.en.description,
    tags: episodeData.seo.en.tags,
    defaultLanguage: "en-US",
    publishAtIso: shouldSchedule ? `${cycleDate}T18:00:00-03:00` : null,
    madeForKids: true
  });

  // Nota: O Vídeo Longo 16:9 das 17:00 agora é produzido em 3D Real no Desktop via Google Vids!
  console.log("ℹ️ Shorts 9:16 com frames agendados! O episódio longo 16:9 em 3D será gerado à tarde no Desktop via Google Vids.");

  // Etapa 7: Atualiza histórico e salva relatório
  history.lastEpisodeNumber = nextEpNum;
  history.publishedThemes.push(
    `Episódio ${nextEpNum}: ${episodeData.theme.pt}`
  );
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), "utf-8");

  const report = {
    ciclo: cycleDate,
    episodio: nextEpNum,
    videos: [
      {
        idioma: "pt-BR",
        tema: episodeData.theme.pt,
        titulo: episodeData.seo.pt.selectedTitle,
        video_id: ptUpload.videoId,
        url: ptUpload.url,
        horario_publicacao: ptUpload.publishAt,
        status: ptUpload.status
      },
      {
        idioma: "en-US",
        tema: episodeData.theme.en,
        titulo: episodeData.seo.en.selectedTitle,
        video_id: enUpload.videoId,
        url: enUpload.url,
        horario_publicacao: enUpload.publishAt,
        status: enUpload.status
      }
    ]
  };

  const reportPath = path.join(epFolder, "output", "relatorio_ciclo.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf-8");
  console.log("🎉 Ciclo em nuvem finalizado com sucesso!", report);
}

runDailyCloudCycle().catch((err) => {
  console.error("❌ Erro no ciclo em nuvem:", err);
  process.exit(1);
});
