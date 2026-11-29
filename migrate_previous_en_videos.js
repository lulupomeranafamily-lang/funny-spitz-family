import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import { getAuthenticatedClient, uploadVideoToYouTube } from "./src/youtube-upload.js";

const MIGRATION_LOG_PATH = path.resolve("config/migrated_en_videos.json");

function loadMigrationLog() {
  if (fs.existsSync(MIGRATION_LOG_PATH)) {
    return JSON.parse(fs.readFileSync(MIGRATION_LOG_PATH, "utf-8"));
  }
  return { deletedDuplicateDrafts: [], migratedToEnChannel: {}, removedFromPtChannel: [] };
}

function saveMigrationLog(log) {
  fs.writeFileSync(MIGRATION_LOG_PATH, JSON.stringify(log, null, 2), "utf-8");
}

async function main() {
  const log = loadMigrationLog();
  const enAuth = await getAuthenticatedClient("en-US");
  const ytEn = google.youtube({ version: "v3", auth: enAuth });

  // 1. Remove duplicate older drafts of Ep14 on @FunnySpitzFamilyEN (keeping the photorealistic V7 ones: 7zk6jcviYH0, SjAY1BVceRA, D3_w_48h3Do)
  const duplicateDraftIds = ["OyCx2JDyscM", "wTz4W8rp3Dw", "ydSmtiwx5mc"];
  for (const vid of duplicateDraftIds) {
    if (!log.deletedDuplicateDrafts.includes(vid)) {
      try {
        await ytEn.videos.delete({ id: vid });
        console.log(`🧹 Removido rascunho duplicado antigo ${vid} do canal @FunnySpitzFamilyEN`);
        log.deletedDuplicateDrafts.push(vid);
        saveMigrationLog(log);
      } catch (err) {
        console.warn(`⚠️ Aviso ao remover duplicado ${vid}: ${err.message}`);
      }
    }
  }

  // 2. Discover all previous English episodes (ep03..ep13_long and natal_ep02..natal_ep13)
  const episodesRoot = path.resolve("episodes");
  const dirs = fs.readdirSync(episodesRoot).sort();
  const candidates = [];

  for (const d of dirs) {
    // Skip ep14, ep15, natal_ep01 (already on EN channel as rfAlXKK8NfE), natal_ep14, natal_ep15
    if (["ep14", "ep14_long", "ep15", "ep15_long", "natal_ep01", "natal_ep14", "natal_ep15", "teste_realismo"].includes(d)) {
      continue;
    }
    const epDir = path.join(episodesRoot, d);
    const outDir = path.join(epDir, "output");
    if (!fs.existsSync(outDir)) continue;

    const mp4File = fs.readdirSync(outDir).find((f) => f.endsWith(".mp4") && /_EN_/i.test(f));
    if (!mp4File) continue;

    const jsonFile = fs.readdirSync(epDir).find((f) => f.endsWith(".json"));
    const epData = jsonFile ? JSON.parse(fs.readFileSync(path.join(epDir, jsonFile), "utf-8")) : null;

    const isLong = d.endsWith("_long");
    const isNatal = d.startsWith("natal_");
    const epNum = epData?.episodeNumber || Number(d.replace(/\D+/g, "")) || 1;

    const title = isLong
      ? epData?.seo?.en?.title || epData?.title?.en || `Funny Spitz Family Full 3D Episode #${epNum} | Talking Pomeranian Dogs`
      : epData?.seo?.en?.selectedTitle ||
        epData?.title?.en ||
        (isNatal
          ? `🎄 Spitz Family Christmas Special #${epNum} | Holiday Preparation #Shorts`
          : `🐾 Funny Spitz Family Episode #${epNum} | Talking Pomeranian Dogs #Shorts`);

    const description =
      epData?.description?.en ||
      epData?.seo?.en?.description ||
      `Watch Raven, Vlad, Luna, Theo, and Jonny in another hilarious family adventure at the Blue House! 🐾❤️ Subscribe to @FunnySpitzFamilyEN! #FunnySpitzFamily #Pomeranian #TalkingDogs`;

    const tags = epData?.seo?.en?.tags || epData?.tags || ["Funny Spitz Family", "Pomeranian", "Talking Dogs", "Cute Dogs"];
    const thumbFile = fs.readdirSync(outDir).find((f) => /thumb.*en/i.test(f) && f.endsWith(".png"));

    candidates.push({
      key: d,
      videoPath: path.join(outDir, mp4File),
      thumbnailPath: thumbFile ? path.join(outDir, thumbFile) : null,
      title: title.slice(0, 98),
      description,
      tags
    });
  }

  console.log(`📦 Encontrados ${candidates.length} vídeos anteriores em inglês para migrar para @FunnySpitzFamilyEN.`);

  for (const item of candidates) {
    if (log.migratedToEnChannel[item.key]) {
      console.log(`⏭️ [${item.key}] Já migrado anteriormente (${log.migratedToEnChannel[item.key].url}).`);
      continue;
    }

    try {
      console.log(`🚀 Migrando [${item.key}] -> @FunnySpitzFamilyEN: "${item.title}"...`);
      const res = await uploadVideoToYouTube({
        videoPath: item.videoPath,
        thumbnailPath: item.thumbnailPath,
        title: item.title,
        description: item.description,
        tags: item.tags,
        defaultLanguage: "en-US",
        publishAtIso: null,
        madeForKids: true
      });
      log.migratedToEnChannel[item.key] = res;
      saveMigrationLog(log);
    } catch (err) {
      console.warn(`⚠️ Limite diário de upload da API do YouTube atingido ao enviar [${item.key}]: ${err.message}`);
      console.log(`ℹ️ Progresso salvo em config/migrated_en_videos.json (${Object.keys(log.migratedToEnChannel).length}/${candidates.length} concluídos). O restante será enviado automaticamente no próximo ciclo.`);
      break;
    }
  }

  console.log("✅ Resumo da migração para @FunnySpitzFamilyEN:", {
    totalMigrated: Object.keys(log.migratedToEnChannel).length,
    totalCandidates: candidates.length,
    migrated: log.migratedToEnChannel
  });
}

main().catch((err) => {
  console.error("❌ Erro na migração:", err);
  process.exit(1);
});
