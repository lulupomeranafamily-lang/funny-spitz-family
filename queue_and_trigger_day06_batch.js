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

async function uploadScenes(gcsToken, scenes) {
  const payload = [];
  for (const s of scenes) {
    console.log(`☁️ Enviando ${path.basename(s.localPath)} -> gs://${BUCKET_NAME}/${s.gcsPath}`);
    await uploadToGcs(gcsToken, s.gcsPath, fs.readFileSync(s.localPath), "image/jpeg");
    payload.push({
      ordem: s.ordem,
      width: s.width,
      height: s.height,
      imagem_inicial: s.gcsPath,
      prompt: s.prompt
    });
  }
  return payload;
}

async function main() {
  const gcsToken = await getGcsToken();

  // 1) Ep. 17 Short Musical (9:16, 432x768)
  const shortScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 432,
      height: 768,
      gcsPath: "inputs/ep17_short_musical/cena_01_jonny_bubbles.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_short_01_jonny_bubbles_9x16_1796574934015.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt and dark navy bow tie bouncing joyfully on the pastel bathmat beside the yellow rubber ducky and bathtub, jumping playfully to pop floating iridescent soap bubbles, wagging his fluffy tail, opening and closing his mouth cheerfully singing a kids song, shimmering bubbles drifting upward, strictly no humans."
    },
    {
      ordem: 2,
      width: 432,
      height: 768,
      gcsPath: "inputs/ep17_short_musical/cena_02_raven_bubbles.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_short_02_raven_bath_bubbles_9x16_1796574943741.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress dancing joyfully on her hind paws on the pastel tiled bathroom floor, playfully waving her front paws at floating rainbow soap bubbles, swaying her head and ears to the music, opening and closing her mouth singing cheerfully to the camera, strictly no humans."
    },
    {
      ordem: 3,
      width: 432,
      height: 768,
      gcsPath: "inputs/ep17_short_musical/cena_03_vlad_bubbles.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_short_03_vlad_bubble_wand_9x16_1796574953730.jpg"),
      prompt:
        "A realistic sunny DSLR video of the fluffy light-cream Pomeranian dog wearing thin round gold glasses, blue-and-white striped shirt, and navy bow tie prancing and dancing cheerfully on the sunlit front porch of the Blue House surrounded by giant shimmering rainbow soap bubbles floating in the golden sunlight, bouncing rhythmically, wagging his fluffy tail, singing happily to the camera, strictly no humans."
    },
    {
      ordem: 4,
      width: 432,
      height: 768,
      gcsPath: "inputs/ep17_short_musical/cena_04_family_bubbles.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_short_04_family_bubbles_yard_9x16_1796574962352.jpg"),
      prompt:
        "A realistic sunny DSLR video of all five fluffy Pomeranian dogs standing in a happy semicircle on the sunny patio beside the Blue House bouncing and dancing happily in unison as shimmering rainbow soap bubbles float all around them, wagging their tails, opening and closing their mouths singing cheerfully together as a happy family chorus, strictly no humans."
    }
  ]);

  const shortMusicas = [
    {
      nome: "ep17_short_pt",
      segundos: 34,
      language: "pt",
      bpm: 114,
      keyscale: "C major",
      seed: 202612061,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, playful bubble pop percussion, hand claps, Galinha Pintadinha style, crisp clear Portuguese diction, sunny joyful melody",
      lyrics:
        "[verse]\n" +
        "Bolha de sabão no ar,\n" +
        "Ploc, ploc, vamos estourar!\n" +
        "Sobe alto sem parar,\n" +
        "Vem com a gente mergulhar!\n\n" +
        "[chorus]\n" +
        "Espuma fofa, que emoção,\n" +
        "Brilha a bolha de sabão!\n" +
        "Pula, gira com você,\n" +
        "Banho alegre pra valer!"
    },
    {
      nome: "ep17_short_en",
      segundos: 34,
      language: "en",
      bpm: 114,
      keyscale: "C major",
      seed: 202612062,
      tags: "Children's nursery rhyme, cheerful kids pop song, bright happy female vocals, upbeat ukulele, xylophone, marimba, playful hand claps, children chorus, Cocomelon sunny joyful bubble bath melody",
      lyrics:
        "[verse]\n" +
        "Pop, pop, bubbles in the air,\n" +
        "Rainbow bubbles everywhere!\n" +
        "Floating high and floating low,\n" +
        "Watch the shiny bubbles glow!\n\n" +
        "[chorus]\n" +
        "Jump and pop them, one, two, three,\n" +
        "Dance and sing along with me!\n" +
        "Splash and giggle, wag and play,\n" +
        "Happy bubble bath today!"
    }
  ];

  // 2) Especial de Natal #18 (9:16, 432x768)
  const natalScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal18_musical/cena_01_jonny_cocoa.jpg",
      localPath: path.join(BRAIN_DIR, "natal18_jonny_cocoa_9x16_1796574771715.jpg"),
      prompt:
        "A realistic cozy Christmas DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt, dark bow tie, and red knitted scarf bouncing and dancing happily on the cushioned bench beside the red mug of hot cocoa with marshmallows and candy cane, wagging his tail, bobbing his head, opening and closing his mouth cheerfully singing a Christmas song, warm twinkling fairy lights behind him, strictly no humans."
    },
    {
      ordem: 2,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal18_musical/cena_02_luna_reindeer.jpg",
      localPath: path.join(BRAIN_DIR, "natal18_luna_reindeer_9x16_1796574781575.jpg"),
      prompt:
        "A realistic bright Christmas DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, pink ruffled blouse, and plush reindeer antlers headband dancing joyfully on two paws on the snowy-white fluffy rug beside the plush reindeer toy, swaying rhythmically, bouncing her paws, opening and closing her mouth singing cheerfully to the camera, glowing golden stars twinkling, strictly no humans."
    },
    {
      ordem: 3,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal18_musical/cena_03_theo_snowflakes.jpg",
      localPath: path.join(BRAIN_DIR, "natal18_theo_snowflakes_window_9x16_1796574790528.jpg"),
      prompt:
        "A realistic bright Christmas DSLR video of the fluffy cream-orange Pomeranian dog wearing rainbow-framed glasses, blue button-up shirt, and green knitted scarf jumping and dancing joyfully on the wooden window seat while soft snow gently falls outside the snowflake-decorated window, wagging his tail, opening and closing his mouth happily singing a Christmas song, strictly no humans."
    },
    {
      ordem: 4,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal18_musical/cena_04_family_cocoa.jpg",
      localPath: path.join(BRAIN_DIR, "natal18_family_cocoa_tree_9x16_1796574798349.jpg"),
      prompt:
        "A realistic celebratory Christmas DSLR video of all five fluffy Pomeranian dogs standing on their hind paws dancing joyfully in unison on the red living room rug behind the five mugs of hot cocoa and in front of the glowing Christmas tree, bouncing rhythmically, waving their front paws, opening and closing their mouths singing a joyful Christmas chorus together, twinkling warm tree lights, strictly no humans."
    }
  ]);

  const natalMusicas = [
    {
      nome: "natal18_pt",
      segundos: 36,
      language: "pt",
      bpm: 114,
      keyscale: "C major",
      seed: 202612063,
      tags: "Brazilian children's Christmas nursery rhyme, cheerful festive Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, sleigh bells, bright ukulele, glockenspiel, marimba, hand claps, joyful playful holiday melody, Galinha Pintadinha Christmas style, crisp clear diction",
      lyrics:
        "[verse]\n" +
        "Floco de neve vem cair,\n" +
        "Faz todo mundo aqui sorrir!\n" +
        "Chocolate quente, que sabor,\n" +
        "Nossa casa é puro amor!\n\n" +
        "[chorus]\n" +
        "Bate palma no Natal,\n" +
        "Nossa festa é tão legal!\n" +
        "Canta alegre com você,\n" +
        "Feliz Natal pra valer!"
    },
    {
      nome: "natal18_en",
      segundos: 36,
      language: "en",
      bpm: 114,
      keyscale: "C major",
      seed: 202612064,
      tags: "Children's Christmas nursery rhyme, cheerful festive kids pop song, bright happy female vocals, sleigh bells, upbeat ukulele, glockenspiel, marimba, hand claps, children chorus, playful sunny holiday melody, Cocomelon Christmas style",
      lyrics:
        "[verse]\n" +
        "Snowflakes falling on my nose,\n" +
        "Winter magic gently glows!\n" +
        "Warm hot cocoa, sweet and bright,\n" +
        "Dancing by the Christmas light!\n\n" +
        "[chorus]\n" +
        "Clap your paws on Christmas day,\n" +
        "Sing and dance and shout hooray!\n" +
        "Joyful music fills the tree,\n" +
        "Merry Christmas from our family!"
    }
  ];

  // 3) Ep. 17 Longo Musical (16:9 widescreen, 768x432)
  const longScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep17_long_musical/cena_01_jonny_tub.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_long_01_jonny_tub_16x9_1796574774351.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt and dark navy bow tie jumping and dancing happily on the pastel striped bathmat beside the foaming clawfoot bathtub and yellow rubber duckies, bouncing joyfully to pop shimmering rainbow soap bubbles floating in the sunlit bathroom, opening and closing his mouth singing cheerfully, strictly no humans."
    },
    {
      ordem: 2,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep17_long_musical/cena_02_raven_laundry.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_long_02_raven_laundry_bubbles_16x9_1796574783346.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress dancing joyfully on two paws in the bright pastel sunlit laundry room surrounded by floating giant rainbow soap bubbles, waving her front paws playfully, swaying her head and ears to the music, opening and closing her mouth singing cheerfully to the camera, strictly no humans."
    },
    {
      ordem: 3,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep17_long_musical/cena_03_vlad_lawn.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_long_03_vlad_lawn_bubbles_16x9_1796574792426.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy light-cream Pomeranian dog wearing thin round gold glasses, blue-and-white striped shirt, and navy bow tie leaping and dancing playfully across the bright green backyard lawn chasing giant shimmering rainbow soap bubbles floating in front of the Blue House, wagging his fluffy tail, opening and closing his mouth singing happily, strictly no humans."
    },
    {
      ordem: 4,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep17_long_musical/cena_04_luna_balcony.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_long_04_luna_balcony_bubbles_16x9_1796574801057.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and pink ruffled blouse dancing joyfully on the sunlit pastel veranda lined with flowers as iridescent rainbow soap bubbles float past in golden morning light, bouncing rhythmically, wagging her fluffy tail, opening and closing her mouth cheerfully singing, strictly no humans."
    },
    {
      ordem: 5,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep17_long_musical/cena_05_theo_playroom.jpg",
      localPath: path.join(BRAIN_DIR, "ep17_long_05_theo_playroom_bubbles_16x9_1796574809830.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-orange Pomeranian dog wearing rainbow-framed glasses and blue button-up shirt bouncing joyfully in mid-air in the bright sunlit playroom surrounded by colorful toy bubble machines, pastel balloons, and floating shimmering soap bubbles, wagging his tail, opening and closing his mouth singing happily, strictly no humans."
    }
  ]);

  const longMusicas = [
    {
      nome: "ep17_long_pt",
      segundos: 135,
      language: "pt",
      bpm: 115,
      keyscale: "C major",
      seed: 202612065,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop musical, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, acoustic guitar, playful drums, hand claps, joyful happy children chorus, Galinha Pintadinha style, crisp clear Portuguese diction",
      lyrics:
        "[verse 1]\n" +
        "Bolha de sabão no ar,\n" +
        "Ploc, ploc, vamos estourar!\n" +
        "Na banheira tem patinho,\n" +
        "Espuma branca de montinho!\n\n" +
        "[chorus]\n" +
        "Espuma fofa, que emoção,\n" +
        "Brilha a bolha de sabão!\n" +
        "Pula, gira com você,\n" +
        "Banho alegre pra valer!\n\n" +
        "[verse 2]\n" +
        "No quintal o sol brilhou,\n" +
        "Muita bolha já voou!\n" +
        "Colorida como o céu,\n" +
        "Doce e leve como o mel!\n\n" +
        "[chorus]\n" +
        "Espuma fofa, que emoção,\n" +
        "Brilha a bolha de sabão!\n" +
        "Pula, gira com você,\n" +
        "Banho alegre pra valer!\n\n" +
        "[bridge]\n" +
        "Na varanda tem canção,\n" +
        "Bate palma com a mão!\n" +
        "Uma, duas, três no ar,\n" +
        "Todo mundo vai dançar!\n\n" +
        "[chorus]\n" +
        "Espuma fofa, que emoção,\n" +
        "Brilha a bolha de sabão!\n" +
        "Pula, gira com você,\n" +
        "Banho alegre pra valer!"
    },
    {
      nome: "ep17_long_en",
      segundos: 135,
      language: "en",
      bpm: 115,
      keyscale: "C major",
      seed: 202612066,
      tags: "Children's nursery rhyme, cheerful kids pop musical, bright happy female vocals, upbeat ukulele, xylophone, marimba, acoustic guitar, playful toy drums, hand claps, joyful children chorus, Cocomelon sunny bubble bath song",
      lyrics:
        "[verse 1]\n" +
        "Pop, pop, bubbles in the air,\n" +
        "Rainbow bubbles everywhere!\n" +
        "Rubber duckies in the foam,\n" +
        "Splash and giggle in our home!\n\n" +
        "[chorus]\n" +
        "Jump and pop them, one, two, three,\n" +
        "Dance and sing along with me!\n" +
        "Splash and giggle, wag and play,\n" +
        "Happy bubble bath today!\n\n" +
        "[verse 2]\n" +
        "Out upon the sunny grass,\n" +
        "Giant shiny bubbles pass!\n" +
        "Chase them high and chase them low,\n" +
        "Watch the rainbow colors glow!\n\n" +
        "[chorus]\n" +
        "Jump and pop them, one, two, three,\n" +
        "Dance and sing along with me!\n" +
        "Splash and giggle, wag and play,\n" +
        "Happy bubble bath today!\n\n" +
        "[bridge]\n" +
        "On the porch and in the sun,\n" +
        "Bubble dancing is so fun!\n" +
        "Clap your paws and spin around,\n" +
        "Hear the happy popping sound!\n\n" +
        "[chorus]\n" +
        "Jump and pop them, one, two, three,\n" +
        "Dance and sing along with me!\n" +
        "Splash and giggle, wag and play,\n" +
        "Happy bubble bath today!"
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  const ids = new Set(["ep17_short_musical", "natal18_musical", "ep17_long_musical"]);
  fila.projetos = fila.projetos.filter((p) => !ids.has(p.id));
  fila.projetos.push(
    { id: "ep17_short_musical", status: "pendente", musicas: shortMusicas, cenas: shortScenes },
    { id: "natal18_musical", status: "pendente", musicas: natalMusicas, cenas: natalScenes },
    { id: "ep17_long_musical", status: "pendente", musicas: longMusicas, cenas: longScenes }
  );

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ 3 projetos musicais de 06/12 (6 músicas ACE-Step 1.5 + 13 cenas inéditas Wan 2.2) enfileirados no GCS!");

  // Dispara Kaggle GPU Worker V19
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
  console.log("🚀 Kaggle GPU Worker V19 disparado com sucesso!", pushBody);
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
