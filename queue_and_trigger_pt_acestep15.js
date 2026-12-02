import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";

const SA_PATH = "C:/Users/vinic/Downloads/feisty-return-418113-ab24e70468a6.json";
const BUCKET_NAME = "vinny_dark_channel-video-factory";
const KAGGLE_DIR = "G:/Meu Drive/Funny Spitz Family/fabrica-video-mcp/kaggle-worker";
const KAGGLE_TOKEN = fs.readFileSync("C:/Users/vinic/.kaggle/access_token", "utf-8").trim();

async function getGcsToken() {
  const auth = new google.auth.GoogleAuth({
    keyFile: SA_PATH,
    scopes: ["https://www.googleapis.com/auth/devstorage.read_write"]
  });
  const client = await auth.getClient();
  const tokenRes = await client.getAccessToken();
  return tokenRes.token;
}

async function uploadToGcs(token, objectName, buffer, contentType) {
  const url = `https://storage.googleapis.com/upload/storage/v1/b/${BUCKET_NAME}/o?uploadType=media&name=${encodeURIComponent(objectName)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": contentType
    },
    body: buffer
  });
  if (!res.ok) throw new Error(`GCS upload failed (${res.status}): ${await res.text()}`);
  return res.json();
}

async function downloadTextFromGcs(token, objectName) {
  const url = `https://storage.googleapis.com/storage/v1/b/${BUCKET_NAME}/o/${encodeURIComponent(objectName)}?alt=media`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GCS download failed (${res.status}): ${await res.text()}`);
  return res.text();
}

async function main() {
  const gcsToken = await getGcsToken();

  const ptLyrics =
    "[verse]\n" +
    "Bate a patinha, um, dois, três!\n" +
    "Vem dançar aqui outra vez!\n" +
    "Mexe a orelha no quintal,\n" +
    "Nossa festa é tão legal!\n\n" +
    "[chorus]\n" +
    "Pula alto com emoção,\n" +
    "Bate palma, bate a mão!\n" +
    "Canta junto com você,\n" +
    "Alegria pra valer!";

  const musicasPayload = [
    {
      nome: "musica_pt_v3_a",
      segundos: 32,
      language: "pt",
      bpm: 112,
      keyscale: "C major",
      seed: 20261202,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, hand claps, joyful playful melody, Galinha Pintadinha style, crisp clear diction, sunny happy mood",
      lyrics: ptLyrics
    },
    {
      nome: "musica_pt_v3_b",
      segundos: 32,
      language: "pt",
      bpm: 118,
      keyscale: "G major",
      seed: 7771234,
      tags: "Upbeat Brazilian kids song, nursery rhyme, warm joyful female singer with crystal clear Brazilian Portuguese pronunciation, acoustic guitar, ukulele, glockenspiel, soft shaker, children chorus clapping, cheerful happy melody",
      lyrics: ptLyrics
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  fila.projetos = fila.projetos.filter((p) => p.id !== "preview_musical_pt_v3");
  fila.projetos.push({
    id: "preview_musical_pt_v3",
    status: "pendente",
    musicas: musicasPayload,
    cenas: []
  });

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ Projeto 'preview_musical_pt_v3' (2 versões PT-BR ACE-Step 1.5 Turbo AIO) enfileirado no GCS!");

  const wfI2v = fs.readFileSync(path.join(KAGGLE_DIR, "workflow_i2v_wan22.json"), "utf-8");
  const wfAce = fs.readFileSync(path.join(KAGGLE_DIR, "workflow_acestep_music.json"), "utf-8");
  const workerPy = fs.readFileSync(path.join(KAGGLE_DIR, "worker_noturno.py"), "utf-8");
  const combinedScript =
    `import os\n` +
    `os.makedirs("/kaggle/working", exist_ok=True)\n` +
    `with open("/kaggle/working/workflow_i2v_wan22.json", "w", encoding="utf-8") as _f:\n` +
    `    _f.write(${JSON.stringify(wfI2v)})\n` +
    `with open("/kaggle/working/workflow_acestep_music.json", "w", encoding="utf-8") as _f:\n` +
    `    _f.write(${JSON.stringify(wfAce)})\n\n` +
    workerPy;

  const pushRes = await fetch("https://www.kaggle.com/api/v1/kernels/push", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${KAGGLE_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      slug: "vinny23011946/notebookdarkchannelproduction",
      newTitle: "notebookDarkChannelProduction",
      text: combinedScript,
      language: "python",
      kernelType: "script",
      isPrivate: true,
      enableGpu: true,
      enableInternet: true,
      accelerator: "NvidiaTeslaT4"
    })
  });

  const pushBody = await pushRes.text();
  if (!pushRes.ok) {
    throw new Error(`Kaggle push failed (${pushRes.status}): ${pushBody}`);
  }
  console.log("🚀 Kaggle GPU Worker V17 (ACE-Step 1.5 Turbo AIO PT-BR) disparado com sucesso!", pushBody);
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
