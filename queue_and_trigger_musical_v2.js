import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";

const SA_PATH = "C:/Users/vinic/Downloads/feisty-return-418113-ab24e70468a6.json";
const BUCKET_NAME = "vinny_dark_channel-video-factory";
const BRAIN_DIR = "C:/Users/vinic/.gemini/antigravity/brain/9ca0feee-659c-4b68-994a-3ce280204fea";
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

  const scenesToUpload = [
    {
      ordem: 1,
      gcsPath: "inputs/preview_musical_v2/cena_01_raven_dance.jpg",
      localPath: path.join(BRAIN_DIR, "dance_raven_kitchen_angle2_9x16_1796243278233.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress dancing joyfully on the sunlit wooden kitchen floor, bouncing rhythmically up and down on her front paws, swaying her head and ears to the musical beat, wagging her fluffy tail happily, opening and closing her mouth cheerfully singing a kids song to the camera, bright colorful bunting flags gently swaying in the sunlit kitchen, lively cinematic camera, strictly no humans."
    },
    {
      ordem: 2,
      gcsPath: "inputs/preview_musical_v2/cena_02_vlad_dance.jpg",
      localPath: path.join(BRAIN_DIR, "dance_vlad_backyard_garden_9x16_1796243288226.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy light-cream Pomeranian dog wearing round gold glasses, blue-and-white striped shirt, and navy bow tie prancing and dancing playfully across the sunny green backyard lawn, lifting his front paws rhythmically in a happy dance step, spinning slightly and wagging his fluffy tail, opening and closing his mouth happily singing to the camera, colorful rainbow pinwheels spinning in the breeze in front of the blue house, smooth lively camera tracking, strictly no humans."
    },
    {
      ordem: 3,
      gcsPath: "inputs/preview_musical_v2/cena_03_jonny_dance.jpg",
      localPath: path.join(BRAIN_DIR, "dance_jonny_music_stage_9x16_1796243299225.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt and dark navy bow tie jumping and dancing excitedly on the colorful rainbow playroom rug right next to the toy xylophone and ukulele, bouncing rhythmically on his paws, bobbing his head happily to the music, ears bouncing, opening and closing his mouth joyfully singing along, warm sunlight streaming through the playroom windows, lively camera motion, strictly no humans."
    },
    {
      ordem: 4,
      gcsPath: "inputs/preview_musical_v2/cena_04_family_dance.jpg",
      localPath: path.join(BRAIN_DIR, "dance_family_sunroom_9x16_1796243309673.jpg"),
      prompt:
        "A realistic sunny DSLR video of all five fluffy Pomeranian dogs standing together on the sunlit living room rug bouncing and dancing happily in unison to upbeat music, bobbing their heads rhythmically, wagging their tails, opening and closing their mouths singing cheerfully together as a happy family chorus, colorful pastel balloons gently floating above them in the bright sunny living room, smooth celebratory camera motion, strictly no humans."
    }
  ];

  const cenasPayload = [];
  for (const s of scenesToUpload) {
    console.log(`☁️ Enviando ${path.basename(s.localPath)} -> gs://${BUCKET_NAME}/${s.gcsPath}`);
    await uploadToGcs(gcsToken, s.gcsPath, fs.readFileSync(s.localPath), "image/jpeg");
    cenasPayload.push({
      ordem: s.ordem,
      imagem_inicial: s.gcsPath,
      prompt: s.prompt
    });
  }

  const musicasPayload = [
    {
      nome: "musica_pt",
      segundos: 32,
      tags: "children's nursery rhyme, brazilian kids pop, cheerful upbeat ukulele, bright marimba, xylophone, hand claps, happy bright female singing vocals, children chorus, playful, energetic, 120 bpm, sunny joyful melody",
      lyrics:
        "[verse]\n" +
        "[pt]Bate a patinha, um, dois, tres!\n" +
        "[pt]Vem dancar com a mamae outra vez!\n" +
        "[pt]Mexe a orelhinha, gira no quintal,\n" +
        "[pt]Com o Papai Vlad a festa e sensacional!\n\n" +
        "[chorus]\n" +
        "[pt]Pula, pula alto, da um sorrisao!\n" +
        "[pt]Bate a patinha e bate a mao!\n" +
        "[pt]A Familia Spitz canta com voce,\n" +
        "[pt]Musica e alegria para valer!"
    },
    {
      nome: "musica_en",
      segundos: 32,
      tags: "children's nursery rhyme, cheerful kids pop, upbeat ukulele, bright marimba, xylophone, hand claps, happy bright female singing vocals, children chorus, playful, energetic, 120 bpm, sunny joyful melody",
      lyrics:
        "[verse]\n" +
        "Clap your little paws, one, two, three!\n" +
        "Come and dance in the kitchen with me!\n" +
        "Wiggle your ears and spin around slow,\n" +
        "Out in the garden with Daddy we go!\n\n" +
        "[chorus]\n" +
        "Jump up high and give a big smile!\n" +
        "Clap your paws and dance in style!\n" +
        "The Funny Spitz Family sings all day,\n" +
        "Come bounce and sing and dance and play!"
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  fila.projetos = fila.projetos.filter((p) => p.id !== "preview_musical_v2");
  fila.projetos.push({
    id: "preview_musical_v2",
    status: "pendente",
    musicas: musicasPayload,
    cenas: cenasPayload
  });

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ Projeto 'preview_musical_v2' (2 músicas cantadas ACE-Step + 4 cenas inéditas dançando Wan 2.2) enfileirado no GCS!");

  // Dispara o Worker Kaggle GPU Version 16 (ACE-Step v1 3.5B + Wan 2.2 14B Dual-Model MoE)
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
  console.log("🚀 Kaggle GPU Worker V16 (ACE-Step Cantando + Wan 2.2 Dançando) disparado com sucesso!", pushBody);
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
