import fs from "node:fs";
import path from "node:path";
import { uploadVideoToYouTube } from "./src/youtube-upload.js";

const PT_UPLOAD_LOG = path.resolve("config/uploaded_pt_videos.json");

function loadLog() {
  if (fs.existsSync(PT_UPLOAD_LOG)) return JSON.parse(fs.readFileSync(PT_UPLOAD_LOG, "utf-8"));
  return { uploaded: {} };
}

function saveLog(log) {
  fs.writeFileSync(PT_UPLOAD_LOG, JSON.stringify(log, null, 2), "utf-8");
}

async function main() {
  const log = loadLog();

  const jobs = [
    {
      key: "natal_ep16_pt",
      video: "episodes/preview_movimento_ep16/output/Natal_Ep16_PT_FunnySpitzFamily_9x16.mp4",
      thumb: "episodes/preview_movimento_ep16/output/thumbnail_PT.png",
      title: "🎄 O Cheirinho dos Biscoitos de Natal na Casa Azul! 🍪🐾 | Especial de Natal #16 #Shorts",
      description:
        "Mamãe Raven preparou biscoitos quentinhos na cozinha, Papai Vlad sentiu o cheirinho lá da varanda iluminada e o pequeno Jonny veio correndo da lareira de pedra! 🎄🍪🐾 Assista ao Especial de Natal #16 com movimentos reais pelos cenários e inscreva-se no canal @FunnySpitzFamily! ❤️ #FunnySpitzFamily #EspecialDeNatal #SpitzAlemao #Shorts",
      tags: ["Funny Spitz Family", "Especial de Natal", "Biscoitos de Natal", "Spitz Alemão", "Lulu da Pomerânia", "Cachorros Falantes", "Shorts de Natal"]
    },
    {
      key: "natal_ep15_pt",
      json: "episodes/natal_ep15/natal_ep15.json",
      video: "episodes/natal_ep15/output/Natal_Ep15_PT_FunnySpitzFamily_9x16.mp4",
      thumb: "episodes/natal_ep15/output/thumbnail_PT.png",
      isLong: false
    },
    {
      key: "ep15_short_pt",
      json: "episodes/ep15/ep15.json",
      video: "episodes/ep15/output/Ep15_PT_FunnySpitzFamily_9x16.mp4",
      thumb: "episodes/ep15/output/thumbnail_PT.png",
      isLong: false
    },
    {
      key: "ep15_long_pt",
      json: "episodes/ep15_long/ep15_long.json",
      video: "episodes/ep15_long/output/Ep15_Longo_16x9_PT_FunnySpitzFamily.mp4",
      thumb: "episodes/ep15_long/output/thumbnail_16x9_PT.png",
      isLong: true
    },
    {
      key: "natal_ep14_pt",
      json: "episodes/natal_ep14/natal_ep14.json",
      video: "episodes/natal_ep14/output/Natal_Ep14_PT_FunnySpitzFamily_9x16.mp4",
      thumb: "episodes/natal_ep14/output/thumbnail_PT.png",
      isLong: false
    },
    {
      key: "ep14_short_pt",
      json: "episodes/ep14/ep14.json",
      video: "episodes/ep14/output/Ep14_PT_FunnySpitzFamily_9x16.mp4",
      thumb: "episodes/ep14/output/thumbnail_PT.png",
      isLong: false
    },
    {
      key: "ep14_long_pt",
      json: "episodes/ep14_long/ep14_long.json",
      video: "episodes/ep14_long/output/Ep14_Longo_16x9_PT_FunnySpitzFamily.mp4",
      thumb: "episodes/ep14_long/output/thumbnail_16x9_PT.png",
      isLong: true
    }
  ];

  const results = [];
  for (const job of jobs) {
    if (log.uploaded[job.key]) {
      console.log(`⏭️ [${job.key}] Já publicado anteriormente (${log.uploaded[job.key].url}).`);
      continue;
    }
    let title = job.title;
    let description = job.description;
    let tags = job.tags;
    if (job.json) {
      const data = JSON.parse(fs.readFileSync(path.resolve(job.json), "utf-8"));
      title = job.isLong ? data.seo.pt.title : data.seo.pt.selectedTitle;
      description = job.isLong ? data.description.pt : data.seo.pt.description;
      tags = data.seo.pt.tags;
    }
    try {
      const up = await uploadVideoToYouTube({
        videoPath: path.resolve(job.video),
        thumbnailPath: path.resolve(job.thumb),
        title,
        description,
        tags,
        defaultLanguage: "pt-BR",
        publishAtIso: null,
        madeForKids: true
      });
      log.uploaded[job.key] = { title, ...up };
      saveLog(log);
      results.push({ key: job.key, title, ...up });
    } catch (err) {
      console.warn(`⚠️ Parando upload PT em [${job.key}]: ${err.message}`);
      break;
    }
  }
  console.log("🎉 UPLOAD DE VÍDEOS EM PORTUGUÊS FINALIZADO:", results);
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
