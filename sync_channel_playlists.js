import { google } from "googleapis";
import { getAuthenticatedClient } from "./src/youtube-upload.js";

async function listAllPlaylistVideoIds(youtube, playlistId) {
  const ids = [];
  let pageToken = undefined;
  do {
    const res = await youtube.playlistItems.list({
      part: ["contentDetails"],
      playlistId,
      maxResults: 50,
      pageToken
    });
    for (const item of res.data.items || []) {
      const vid = item.contentDetails?.videoId;
      if (vid) ids.push(vid);
    }
    pageToken = res.data.nextPageToken;
  } while (pageToken);
  return ids;
}

async function syncChannelPlaylist(lang, targetPlaylistMatch) {
  const auth = await getAuthenticatedClient(lang);
  const youtube = google.youtube({ version: "v3", auth });

  const chRes = await youtube.channels.list({ part: ["contentDetails", "snippet"], mine: true });
  const ch = chRes.data.items?.[0];
  if (!ch) throw new Error(`Canal não encontrado para ${lang}`);
  const uploadsId = ch.contentDetails.relatedPlaylists.uploads;
  console.log(`\n📺 Canal ${lang}: ${ch.snippet.title} (uploads: ${uploadsId})`);

  const plsRes = await youtube.playlists.list({ part: ["snippet", "contentDetails"], mine: true, maxResults: 50 });
  const targetPl = (plsRes.data.items || []).find((p) =>
    p.snippet.title.toLowerCase().includes(targetPlaylistMatch.toLowerCase())
  );
  if (!targetPl) {
    console.log(`⚠️ Playlist contendo "${targetPlaylistMatch}" não encontrada em ${lang}.`);
    return { lang, playlistId: null, totalVideos: 0, alreadyIn: 0, added: 0 };
  }

  console.log(`🎯 Playlist alvo: "${targetPl.snippet.title}" (ID: ${targetPl.id})`);

  const allUploads = await listAllPlaylistVideoIds(youtube, uploadsId);
  const existingInPl = new Set(await listAllPlaylistVideoIds(youtube, targetPl.id));
  const missing = allUploads.filter((id) => !existingInPl.has(id));

  console.log(`   Total de vídeos no canal: ${allUploads.length} | Já na playlist: ${existingInPl.size} | Faltando adicionar: ${missing.length}`);

  let added = 0;
  let failed = 0;
  for (const videoId of missing) {
    try {
      await youtube.playlistItems.insert({
        part: ["snippet"],
        requestBody: {
          snippet: {
            playlistId: targetPl.id,
            resourceId: {
              kind: "youtube#video",
              videoId
            }
          }
        }
      });
      added++;
      if (added % 10 === 0 || added === missing.length) {
        console.log(`   ✅ Adicionados ${added}/${missing.length}...`);
      }
    } catch (err) {
      failed++;
      console.warn(`   ⚠️ Falha ao adicionar ${videoId}: ${err.message}`);
      if (String(err.message).toLowerCase().includes("quota")) {
        console.warn("   🛑 Cota da YouTube API atingida; encerrando lote atual.");
        break;
      }
    }
  }

  return {
    lang,
    playlistTitle: targetPl.snippet.title,
    playlistId: targetPl.id,
    totalVideos: allUploads.length,
    alreadyIn: existingInPl.size,
    added,
    failed
  };
}

async function main() {
  const ptSummary = await syncChannelPlaylist("pt-BR", "Puppies, filhotes");
  const enSummary = await syncChannelPlaylist("en-US", "Spitz family");
  console.log("\n🎉 RESUMO FINAL:", JSON.stringify({ ptSummary, enSummary }, null, 2));
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
