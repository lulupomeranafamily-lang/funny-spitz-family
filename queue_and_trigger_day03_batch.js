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
  return (await client.getAccessToken()).token;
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

  // 1) Especial de Natal #17 (9:16 vertical, 432x768)
  const natalScenes = [
    {
      ordem: 1,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal17_musical/cena_01_luna_tree.jpg",
      localPath: path.join(BRAIN_DIR, "natal17_luna_tree_9x16_1796254886140.jpg"),
      prompt:
        "A realistic cozy Christmas DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, pink ruffled blouse, and red Santa hat dancing joyfully on two paws on the cream rug in front of the glowing Christmas tree, swaying rhythmically, bouncing her paws, wagging her fluffy tail, opening and closing her mouth cheerfully singing a Christmas kids song to the camera, sparkling golden lights twinkling behind her, strictly no humans."
    },
    {
      ordem: 2,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal17_musical/cena_02_theo_gingerbread.jpg",
      localPath: path.join(BRAIN_DIR, "natal17_theo_gingerbread_9x16_1796254951109.jpg"),
      prompt:
        "A realistic sunny Christmas DSLR video of the fluffy cream-orange Pomeranian dog wearing rainbow-framed glasses, blue shirt, and red Santa hat bouncing and dancing happily on the wooden kitchen bench beside the tray of decorated gingerbread cookies, bobbing his head rhythmically, wagging his fluffy tail, opening and closing his mouth happily singing a Christmas song, gentle snow visible outside the snowflake window, strictly no humans."
    },
    {
      ordem: 3,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal17_musical/cena_03_raven_vlad_fireplace.jpg",
      localPath: path.join(BRAIN_DIR, "natal17_vlad_raven_fireplace_9x16_1796254905318.jpg"),
      prompt:
        "A realistic cozy Christmas DSLR video of both fluffy Pomeranian dogs (the black female in floral dress and pearl necklace on the left, and the light-cream male in blue-striped shirt and navy bow tie on the right) dancing joyfully together on the red plaid rug in front of the warm glowing fireplace with five red stockings, bouncing rhythmically, waving their front paws, wagging their tails, singing cheerfully to the camera, warm fire flickering gently, strictly no humans."
    },
    {
      ordem: 4,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal17_musical/cena_04_family_presents.jpg",
      localPath: path.join(BRAIN_DIR, "natal17_family_presents_9x16_1796254914083.jpg"),
      prompt:
        "A realistic celebratory Christmas DSLR video of all five fluffy Pomeranian dogs standing together in a happy semicircle on the living room rug surrounded by wrapped Christmas presents and the sparkling tree, bouncing and swaying happily in rhythm together, wagging their fluffy tails, opening and closing their mouths singing a joyful Christmas chorus to the camera, warm twinkling Christmas lights, strictly no humans."
    }
  ];

  const natalCenasPayload = [];
  for (const s of natalScenes) {
    console.log(`☁️ Enviando ${path.basename(s.localPath)} -> gs://${BUCKET_NAME}/${s.gcsPath}`);
    await uploadToGcs(gcsToken, s.gcsPath, fs.readFileSync(s.localPath), "image/jpeg");
    natalCenasPayload.push({
      ordem: s.ordem,
      width: s.width,
      height: s.height,
      imagem_inicial: s.gcsPath,
      prompt: s.prompt
    });
  }

  const natalMusicasPayload = [
    {
      nome: "natal17_pt",
      segundos: 36,
      language: "pt",
      bpm: 114,
      keyscale: "C major",
      seed: 202612031,
      tags: "Brazilian children's Christmas nursery rhyme, cheerful festive Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, sleigh bells, bright ukulele, glockenspiel, marimba, hand claps, joyful playful holiday melody, Galinha Pintadinha Christmas style, crisp clear diction",
      lyrics:
        "[verse]\n" +
        "Bate a patinha no Natal,\n" +
        "Nossa árvore é sensacional!\n" +
        "Cheiro doce de biscoito no ar,\n" +
        "Todo mundo junto pra dançar!\n\n" +
        "[chorus]\n" +
        "Brilha a estrela lá no céu,\n" +
        "Logo chega o Papai Noel!\n" +
        "Canta alegre com você,\n" +
        "Feliz Natal pra valer!"
    },
    {
      nome: "natal17_en",
      segundos: 36,
      language: "en",
      bpm: 114,
      keyscale: "C major",
      seed: 202612032,
      tags: "Children's Christmas nursery rhyme, cheerful festive kids pop song, bright happy female vocals, sleigh bells, upbeat ukulele, glockenspiel, marimba, hand claps, children chorus, playful sunny holiday melody, Cocomelon Christmas style",
      lyrics:
        "[verse]\n" +
        "Clap your paws on Christmas day,\n" +
        "By the tree we dance and play!\n" +
        "Gingerbread cookies smell so sweet,\n" +
        "Move your ears and tap your feet!\n\n" +
        "[chorus]\n" +
        "Twinkle star up in the sky,\n" +
        "Santa's sleigh will soon fly by!\n" +
        "Sing along and dance with glee,\n" +
        "Merry Christmas from our family!"
    }
  ];

  // 2) Episódio 16 Longo Musical (16:9 widescreen, 768x432)
  const longScenes = [
    {
      ordem: 1,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep16_long_musical/cena_01_raven_cupcakes.jpg",
      localPath: path.join(BRAIN_DIR, "ep16_long_01_raven_cupcakes_16x9_1796254888132.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress dancing happily on two paws in the pastel sunlit breakfast nook beside colorful cupcakes, swaying rhythmically, bouncing her paws, wagging her fluffy tail, opening and closing her mouth cheerfully singing a kids song to the camera, pastel bunting flags gently swaying, strictly no humans."
    },
    {
      ordem: 2,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep16_long_musical/cena_02_vlad_deck.jpg",
      localPath: path.join(BRAIN_DIR, "ep16_long_02_vlad_deck_16x9_1796254898053.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy light-cream Pomeranian dog wearing thin round gold glasses, blue-and-white striped shirt, and navy bow tie prancing and dancing cheerfully on the sunlit wooden garden deck, waving his raised paw rhythmically, swaying his head and ears to the music, wagging his fluffy tail, opening and closing his mouth happily singing, rainbow pinwheels spinning in the breeze, strictly no humans."
    },
    {
      ordem: 3,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep16_long_musical/cena_03_luna_bedroom.jpg",
      localPath: path.join(BRAIN_DIR, "ep16_long_03_luna_bedroom_16x9_1796254905885.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and pink ruffled blouse dancing joyfully on the fluffy pink rug in her sunlit bedroom beside the acoustic guitar, bouncing rhythmically on her paws, bobbing her head and ears to the beat, opening and closing her mouth cheerfully singing a kids song, warm fairy lights glowing, strictly no humans."
    },
    {
      ordem: 4,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep16_long_musical/cena_04_theo_drums.jpg",
      localPath: path.join(BRAIN_DIR, "ep16_long_04_theo_patio_drums_16x9_1796254915602.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-orange Pomeranian dog wearing rainbow-framed glasses and blue shirt jumping and dancing excitedly on the sunlit sunroom tiled floor beside the toy drum and colorful maracas, bouncing happily up and down, wagging his fluffy tail, opening and closing his mouth singing joyfully to the music, lush potted plants swaying softly, strictly no humans."
    },
    {
      ordem: 5,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep16_long_musical/cena_05_jonny_rainbow.jpg",
      localPath: path.join(BRAIN_DIR, "ep16_long_05_jonny_rainbow_16x9_1796254924967.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt and dark navy bow tie hopping and dancing playfully across the vibrant rainbow playroom mat next to the colorful toy xylophone and blocks, bouncing happily, ears flopping in rhythm, opening and closing his mouth singing cheerfully, pastel balloons gently bobbing in the sunlit room, strictly no humans."
    }
  ];

  const longCenasPayload = [];
  for (const s of longScenes) {
    console.log(`☁️ Enviando ${path.basename(s.localPath)} -> gs://${BUCKET_NAME}/${s.gcsPath}`);
    await uploadToGcs(gcsToken, s.gcsPath, fs.readFileSync(s.localPath), "image/jpeg");
    longCenasPayload.push({
      ordem: s.ordem,
      width: s.width,
      height: s.height,
      imagem_inicial: s.gcsPath,
      prompt: s.prompt
    });
  }

  const longMusicasPayload = [
    {
      nome: "ep16_long_pt",
      segundos: 135,
      language: "pt",
      bpm: 115,
      keyscale: "C major",
      seed: 202612033,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop musical, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, acoustic guitar, playful drum, hand claps, joyful happy children chorus, Galinha Pintadinha style, crisp clear Portuguese diction",
      lyrics:
        "[verse 1]\n" +
        "Bate a patinha, um, dois, três!\n" +
        "Vem dançar aqui outra vez!\n" +
        "Na cozinha tem bolinho bom,\n" +
        "Mamãe canta no melhor som!\n\n" +
        "[chorus]\n" +
        "Bate a patinha e bate a mão,\n" +
        "Pula alto com emoção!\n" +
        "Canta junto com você,\n" +
        "Alegria pra valer!\n\n" +
        "[verse 2]\n" +
        "Lá no quintal o sol brilhou,\n" +
        "O papai já começou!\n" +
        "Gira, gira sem parar,\n" +
        "Todo mundo vai brincar!\n\n" +
        "[chorus]\n" +
        "Bate a patinha e bate a mão,\n" +
        "Pula alto com emoção!\n" +
        "Canta junto com você,\n" +
        "Alegria pra valer!\n\n" +
        "[bridge]\n" +
        "No quarto rosa tem violão,\n" +
        "E tambor no coração!\n" +
        "Xilofone a tocar,\n" +
        "Vem com a gente celebrar!\n\n" +
        "[chorus]\n" +
        "Bate a patinha e bate a mão,\n" +
        "Pula alto com emoção!\n" +
        "Canta junto com você,\n" +
        "Alegria pra valer!"
    },
    {
      nome: "ep16_long_en",
      segundos: 135,
      language: "en",
      bpm: 115,
      keyscale: "C major",
      seed: 202612034,
      tags: "Children's nursery rhyme, cheerful kids pop musical, bright happy female vocals, upbeat ukulele, xylophone, marimba, acoustic guitar, playful toy drums, hand claps, joyful children chorus, Cocomelon sunny playful melody",
      lyrics:
        "[verse 1]\n" +
        "Clap your little paws, one, two, three!\n" +
        "Come and dance along with me!\n" +
        "In the kitchen cupcakes gleam,\n" +
        "Mommy sings a sunny theme!\n\n" +
        "[chorus]\n" +
        "Clap your paws and jump up high,\n" +
        "Reach your ears up to the sky!\n" +
        "Sing and dance along all day,\n" +
        "Laugh and bounce and come and play!\n\n" +
        "[verse 2]\n" +
        "On the sunny wooden deck,\n" +
        "Daddy dances with no check!\n" +
        "Spin around and wag your tail,\n" +
        "Happy music will not fail!\n\n" +
        "[chorus]\n" +
        "Clap your paws and jump up high,\n" +
        "Reach your ears up to the sky!\n" +
        "Sing and dance along all day,\n" +
        "Laugh and bounce and come and play!\n\n" +
        "[bridge]\n" +
        "Strum the guitar, beat the drum,\n" +
        "Every little pup can come!\n" +
        "Play the bright xylophone tune,\n" +
        "Dancing underneath the noon!\n\n" +
        "[chorus]\n" +
        "Clap your paws and jump up high,\n" +
        "Reach your ears up to the sky!\n" +
        "Sing and dance along all day,\n" +
        "Laugh and bounce and come and play!"
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  fila.projetos = fila.projetos.filter((p) => p.id !== "natal17_musical" && p.id !== "ep16_long_musical");
  fila.projetos.push(
    {
      id: "natal17_musical",
      status: "pendente",
      musicas: natalMusicasPayload,
      cenas: natalCenasPayload
    },
    {
      id: "ep16_long_musical",
      status: "pendente",
      musicas: longMusicasPayload,
      cenas: longCenasPayload
    }
  );

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ Projetos 'natal17_musical' + 'ep16_long_musical' (4 músicas ACE-Step 1.5 + 9 cenas inéditas Wan 2.2) enfileirados!");

  // Dispara Kaggle GPU Worker V18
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
  console.log("🚀 Kaggle GPU Worker V18 disparado com sucesso!", pushBody);
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
