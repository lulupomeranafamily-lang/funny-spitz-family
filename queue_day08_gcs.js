import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";

const SA_PATH = "C:/Users/vinic/Downloads/feisty-return-418113-ab24e70468a6.json";
const BUCKET_NAME = "vinny_dark_channel-video-factory";
const BRAIN_DIR = "C:/Users/vinic/.gemini/antigravity/brain/9ca0feee-659c-4b68-994a-3ce280204fea";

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

  // 1) Ep. 18 Short Musical songs (reutiliza os 5 clipes 16:9 inéditos do Ep. 18 cortados para 9:16!)
  const shortMusicas = [
    {
      nome: "ep18_short_pt",
      segundos: 34,
      language: "pt",
      bpm: 116,
      keyscale: "C major",
      seed: 202612081,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, hand claps, Galinha Pintadinha style, crisp clear Portuguese diction, sunny rainbow melody",
      lyrics:
        "[verse]\n" +
        "Vermelho e amarelo no salão,\n" +
        "Azul e verde no meu coração!\n" +
        "Rosa e roxo pra pular,\n" +
        "Laranja lindo pra dançar!\n\n" +
        "[chorus]\n" +
        "Arco-íris vem brilhar,\n" +
        "Pula na cor sem parar!\n" +
        "Canta alegre com você,\n" +
        "Cores lindas pra aprender!"
    },
    {
      nome: "ep18_short_en",
      segundos: 34,
      language: "en",
      bpm: 116,
      keyscale: "C major",
      seed: 202612082,
      tags: "Children's nursery rhyme, cheerful kids pop song, bright happy female vocals, upbeat ukulele, xylophone, marimba, hand claps, children chorus, Cocomelon sunny rainbow colors learning song",
      lyrics:
        "[verse]\n" +
        "Red and yellow, jump up high,\n" +
        "Blue and green beneath the sky!\n" +
        "Pink and purple, spin around,\n" +
        "Orange bouncing on the ground!\n\n" +
        "[chorus]\n" +
        "Rainbow colors shine so bright,\n" +
        "Dance and sing in sunny light!\n" +
        "Clap your paws and come and play,\n" +
        "Learn the rainbow every day!"
    }
  ];

  // 2) Especial de Natal #19 (9:16, 432x768)
  const natalScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal19_musical/cena_01_vlad_lights.jpg",
      localPath: path.join(BRAIN_DIR, "natal19_vlad_lights_porch_9x16_1796715116454.jpg"),
      prompt:
        "A realistic cozy Christmas twilight DSLR video of the fluffy light-cream Pomeranian dog wearing thin round gold glasses, blue-and-white striped shirt, navy bow tie, and red Santa hat dancing joyfully on two paws on the Blue House porch wrapped in twinkling rainbow Christmas string lights, waving his front paws rhythmically, wagging his fluffy tail, opening and closing his mouth cheerfully singing a Christmas song, strictly no humans."
    },
    {
      ordem: 2,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal19_musical/cena_02_raven_ornaments.jpg",
      localPath: path.join(BRAIN_DIR, "natal19_raven_ornaments_9x16_1796715125752.jpg"),
      prompt:
        "A realistic sunny Christmas DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress bouncing and dancing happily on the living room rug beside the wicker basket of colorful shiny red, gold, blue, and green Christmas ornaments, swaying her head and ears to the music, wagging her fluffy tail, opening and closing her mouth singing cheerfully, strictly no humans."
    },
    {
      ordem: 3,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal19_musical/cena_03_jonny_stars.jpg",
      localPath: path.join(BRAIN_DIR, "natal19_jonny_star_lights_9x16_1796715133587.jpg"),
      prompt:
        "A realistic bright Christmas DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt, dark navy bow tie, and green knitted elf scarf jumping and dancing excitedly on the plush cream carpet surrounded by glowing multicolored Christmas star lights and gift boxes, bouncing rhythmically, opening and closing his mouth joyfully singing, strictly no humans."
    },
    {
      ordem: 4,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal19_musical/cena_04_family_rainbow_tree.jpg",
      localPath: path.join(BRAIN_DIR, "natal19_family_rainbow_tree_9x16_1796715143124.jpg"),
      prompt:
        "A realistic celebratory Christmas DSLR video of all five fluffy Pomeranian dogs standing joyfully in a happy semicircle on the living room rug in front of the tall Christmas tree glowing with multicolored rainbow lights, bouncing and swaying happily in unison, wagging their tails, opening and closing their mouths singing a joyful Christmas chorus together, twinkling rainbow tree lights, strictly no humans."
    }
  ]);

  const natalMusicas = [
    {
      nome: "natal19_pt",
      segundos: 36,
      language: "pt",
      bpm: 114,
      keyscale: "C major",
      seed: 202612083,
      tags: "Brazilian children's Christmas nursery rhyme, cheerful festive Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, sleigh bells, bright ukulele, glockenspiel, marimba, hand claps, Galinha Pintadinha Christmas style, crisp clear diction",
      lyrics:
        "[verse]\n" +
        "Pisca, pisca sem parar,\n" +
        "Luzes lindas a brilhar!\n" +
        "Verde, ouro, azul e cor,\n" +
        "Noite cheia de amor!\n\n" +
        "[chorus]\n" +
        "Bate a patinha no Natal,\n" +
        "Nosso pinheiro é sensacional!\n" +
        "Canta alegre com você,\n" +
        "Feliz Natal pra valer!"
    },
    {
      nome: "natal19_en",
      segundos: 36,
      language: "en",
      bpm: 114,
      keyscale: "C major",
      seed: 202612084,
      tags: "Children's Christmas nursery rhyme, cheerful festive kids pop song, bright happy female vocals, sleigh bells, upbeat ukulele, glockenspiel, marimba, hand claps, children chorus, Cocomelon Christmas style",
      lyrics:
        "[verse]\n" +
        "Twinkle, twinkle, rainbow bright,\n" +
        "Christmas lights glow in the night!\n" +
        "Red and gold and green and blue,\n" +
        "Sparkling on the tree for you!\n\n" +
        "[chorus]\n" +
        "Clap your paws on Christmas day,\n" +
        "Dance beneath the lights and play!\n" +
        "Sing along and shout hooray,\n" +
        "Merry Christmas comes our way!"
    }
  ];

  // 3) Ep. 18 Longo Musical (16:9 widescreen, 768x432)
  const longScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep18_long_musical/cena_01_raven_red_yellow.jpg",
      localPath: path.join(BRAIN_DIR, "ep18_01_raven_red_yellow_16x9_1796715112111.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and floral dress dancing joyfully on two paws in the sunlit art studio surrounded by bright red and yellow blocks and balloons, waving her paws rhythmically, wagging her fluffy tail, opening and closing her mouth cheerfully singing a kids song, strictly no humans."
    },
    {
      ordem: 2,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep18_long_musical/cena_02_vlad_blue_green.jpg",
      localPath: path.join(BRAIN_DIR, "ep18_02_vlad_blue_green_16x9_v2_1796715191032.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy light-cream Pomeranian dog wearing thin round gold glasses, blue-and-white striped shirt, and navy bow tie prancing and dancing cheerfully across the blue and green stepping stones on the sunny lawn in front of the Blue House, blue and green pinwheels spinning in the breeze, wagging his fluffy tail, opening and closing his mouth happily singing, strictly no humans."
    },
    {
      ordem: 3,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep18_long_musical/cena_03_luna_pink_purple.jpg",
      localPath: path.join(BRAIN_DIR, "ep18_03_luna_pink_purple_16x9_v2_1796715199340.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy black Pomeranian dog wearing round gold glasses, pearl necklace, and pink ruffled blouse jumping and dancing joyfully in the sunny playroom corner surrounded by pink and purple ribbons, plush star pillows, and floating lilac balloons, bouncing happily, opening and closing her mouth cheerfully singing, strictly no humans."
    },
    {
      ordem: 4,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep18_long_musical/cena_04_theo_orange_rainbow.jpg",
      localPath: path.join(BRAIN_DIR, "ep18_04_theo_orange_rainbow_16x9_1796715138863.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-orange Pomeranian dog wearing rainbow-framed glasses and blue button-up shirt bouncing mid-air and dancing joyfully on the sunlit wooden veranda surrounded by bright orange, yellow, and rainbow hula hoops and colorful beach balls, wagging his tail, opening and closing his mouth singing happily, strictly no humans."
    },
    {
      ordem: 5,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep18_long_musical/cena_05_family_rainbow_arch.jpg",
      localPath: path.join(BRAIN_DIR, "ep18_05_family_rainbow_arch_16x9_1796715148282.jpg"),
      prompt:
        "A realistic sunny widescreen celebratory DSLR video of all five fluffy Pomeranian dogs standing in a happy semicircle on the green backyard lawn beneath the giant rainbow balloon arch in front of the Blue House, bouncing and dancing happily in unison, wagging their fluffy tails, opening and closing their mouths singing cheerfully together as a happy family chorus, strictly no humans."
    }
  ]);

  const longMusicas = [
    {
      nome: "ep18_long_pt",
      segundos: 135,
      language: "pt",
      bpm: 115,
      keyscale: "C major",
      seed: 202612085,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop musical, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, acoustic guitar, playful drums, hand claps, joyful happy children chorus, Galinha Pintadinha style, crisp clear Portuguese diction",
      lyrics:
        "[verse 1]\n" +
        "Vermelho brilha como o amor,\n" +
        "Amarelo é o sol em flor!\n" +
        "Bate a patinha sem parar,\n" +
        "Todas as cores vão dançar!\n\n" +
        "[chorus]\n" +
        "Arco-íris vem brilhar,\n" +
        "Pula na cor sem parar!\n" +
        "Canta alegre com você,\n" +
        "Cores lindas pra aprender!\n\n" +
        "[verse 2]\n" +
        "Azul da cor do céu de verão,\n" +
        "Verde na grama do jardim tão bom!\n" +
        "Gira, gira no quintal,\n" +
        "Nossa festa é sensacional!\n\n" +
        "[chorus]\n" +
        "Arco-íris vem brilhar,\n" +
        "Pula na cor sem parar!\n" +
        "Canta alegre com você,\n" +
        "Cores lindas pra aprender!\n\n" +
        "[bridge]\n" +
        "Rosa e roxo no salão,\n" +
        "Laranja alegre no coração!\n" +
        "Uma, duas, três no ar,\n" +
        "Todo mundo vai brincar!\n\n" +
        "[chorus]\n" +
        "Arco-íris vem brilhar,\n" +
        "Pula na cor sem parar!\n" +
        "Canta alegre com você,\n" +
        "Cores lindas pra aprender!"
    },
    {
      nome: "ep18_long_en",
      segundos: 135,
      language: "en",
      bpm: 115,
      keyscale: "C major",
      seed: 202612086,
      tags: "Children's nursery rhyme, cheerful kids pop musical, bright happy female vocals, upbeat ukulele, xylophone, marimba, acoustic guitar, playful toy drums, hand claps, joyful children chorus, Cocomelon sunny rainbow colors song",
      lyrics:
        "[verse 1]\n" +
        "Red is bright like berries sweet,\n" +
        "Yellow sun shines at our feet!\n" +
        "Clap your paws and jump up high,\n" +
        "Paint the colors in the sky!\n\n" +
        "[chorus]\n" +
        "Rainbow colors shine so bright,\n" +
        "Dance and sing in sunny light!\n" +
        "Clap your paws and come and play,\n" +
        "Learn the rainbow every day!\n\n" +
        "[verse 2]\n" +
        "Blue is sparkling in the sky,\n" +
        "Green is where the flowers lie!\n" +
        "Hop across the sunny lawn,\n" +
        "Dancing from the morning dawn!\n\n" +
        "[chorus]\n" +
        "Rainbow colors shine so bright,\n" +
        "Dance and sing in sunny light!\n" +
        "Clap your paws and come and play,\n" +
        "Learn the rainbow every day!\n\n" +
        "[bridge]\n" +
        "Pink and purple ribbons fly,\n" +
        "Orange hoops roll right on by!\n" +
        "One, two, three, let's shout hooray,\n" +
        "Rainbow magic every day!\n\n" +
        "[chorus]\n" +
        "Rainbow colors shine so bright,\n" +
        "Dance and sing in sunny light!\n" +
        "Clap your paws and come and play,\n" +
        "Learn the rainbow every day!"
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  // Marca qualquer item antigo como concluido para o Colab rodar apenas os 3 projetos de hoje (08/12)
  for (const p of fila.projetos) {
    if (p.status !== "concluido") p.status = "concluido";
  }
  const ids = new Set(["ep18_short_musical", "natal19_musical", "ep18_long_musical"]);
  fila.projetos = fila.projetos.filter((p) => !ids.has(p.id));
  fila.projetos.push(
    { id: "ep18_short_musical", status: "pendente", musicas: shortMusicas, cenas: [] },
    { id: "natal19_musical", status: "pendente", musicas: natalMusicas, cenas: natalScenes },
    { id: "ep18_long_musical", status: "pendente", musicas: longMusicas, cenas: longScenes }
  );

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ 3 projetos musicais de 08/12 (6 músicas ACE-Step 1.5 + 9 cenas inéditas Wan 2.2) enfileirados no GCS!");
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
