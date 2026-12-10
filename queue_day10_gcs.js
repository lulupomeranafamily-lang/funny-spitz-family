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

  // 1) Ep. 19 Short Musical songs
  const shortMusicas = [
    {
      nome: "ep19_short_pt",
      segundos: 34,
      language: "pt",
      bpm: 116,
      keyscale: "C major",
      seed: 202612101,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, hand claps, Galinha Pintadinha counting song style, crisp clear Portuguese diction",
      lyrics:
        "[verse]\n" +
        "Um, dois, três, vamos contar,\n" +
        "Quatro, cinco pra pular!\n" +
        "Bate a patinha no salão,\n" +
        "Conta alegre de montão!\n\n" +
        "[chorus]\n" +
        "Um, dois, três, quatro, cinco já!\n" +
        "Todo mundo vai dançar!\n" +
        "Canta junto com você,\n" +
        "Contar e rir pra valer!"
    },
    {
      nome: "ep19_short_en",
      segundos: 34,
      language: "en",
      bpm: 116,
      keyscale: "C major",
      seed: 202612102,
      tags: "Children's nursery rhyme, cheerful kids counting song, bright happy female vocals, upbeat ukulele, xylophone, marimba, hand claps, children chorus, Cocomelon sunny playful counting melody",
      lyrics:
        "[verse]\n" +
        "One, two, three, come count with me,\n" +
        "Four and five, jump joyfully!\n" +
        "Clap your paws and spin around,\n" +
        "Bounce and giggle on the ground!\n\n" +
        "[chorus]\n" +
        "One, two, three, four, five hooray!\n" +
        "We love counting every day!\n" +
        "Sing and dance along with glee,\n" +
        "Happy counting family!"
    }
  ];

  // 2) Especial de Natal #20 (9:16, 432x768)
  const natalScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal20_musical/cena_01_jonny_gift.jpg",
      localPath: path.join(BRAIN_DIR, "natal20_jonny_gift_box_9x16_1796916070689.jpg"),
      prompt:
        "A realistic cozy Christmas DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt, dark bow tie, and red Santa hat bouncing excitedly on the sunlit living room rug beside the big red-and-gold Christmas gift box, wagging his fluffy tail, opening and closing his mouth happily singing a Christmas counting song, warm tree lights twinkling, strictly no humans."
    },
    {
      ordem: 2,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal20_musical/cena_02_family_gifts.jpg",
      localPath: path.join(BRAIN_DIR, "natal20_family_five_gifts_9x16_1796916088004.jpg"),
      prompt:
        "A realistic celebratory Christmas DSLR video of all five fluffy Pomeranian dogs standing joyfully behind the row of five colorful wrapped Christmas presents in front of the glowing Christmas tree, bouncing and swaying rhythmically in unison, wagging their tails, opening and closing their mouths singing cheerfully together, strictly no humans."
    },
    {
      ordem: 3,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal20_musical/cena_03_jonny_spin.jpg",
      localPath: path.join(BRAIN_DIR, "natal20_jonny_gift_box_9x16_1796916070689.jpg"),
      prompt:
        "A realistic sunny Christmas DSLR video of the fluffy cream-gold Pomeranian puppy in his red Santa hat playfully lifting his front paws and hopping in a happy little dance beside the giant shiny Christmas present, ears bouncing, smiling wide singing to the camera, sparkling golden tree lights, strictly no humans."
    },
    {
      ordem: 4,
      width: 432,
      height: 768,
      gcsPath: "inputs/natal20_musical/cena_04_family_finale.jpg",
      localPath: path.join(BRAIN_DIR, "natal20_family_five_gifts_9x16_1796916088004.jpg"),
      prompt:
        "A realistic joyful Christmas finale DSLR video of all five fluffy Pomeranian dogs dancing excitedly together behind the five wrapped Christmas presents, bobbing their heads happily to the holiday beat, wagging fluffy tails, singing a cheerful Christmas chorus to the camera, glowing warm lights, strictly no humans."
    }
  ]);

  const natalMusicas = [
    {
      nome: "natal20_pt",
      segundos: 36,
      language: "pt",
      bpm: 114,
      keyscale: "C major",
      seed: 202612103,
      tags: "Brazilian children's Christmas nursery rhyme, cheerful festive Brazilian kids pop song, clear fluent Brazilian Portuguese female vocals, sleigh bells, bright ukulele, glockenspiel, marimba, hand claps, Galinha Pintadinha Christmas style, crisp clear diction",
      lyrics:
        "[verse]\n" +
        "Um, dois, três presentes lá,\n" +
        "Quatro, cinco pra brilhar!\n" +
        "Debaixo da árvore em flor,\n" +
        "Cada laço é puro amor!\n\n" +
        "[chorus]\n" +
        "Conta alegre no Natal,\n" +
        "Nossa festa é sensacional!\n" +
        "Canta junto com você,\n" +
        "Feliz Natal pra valer!"
    },
    {
      nome: "natal20_en",
      segundos: 36,
      language: "en",
      bpm: 114,
      keyscale: "C major",
      seed: 202612104,
      tags: "Children's Christmas nursery rhyme, cheerful festive kids pop song, bright happy female vocals, sleigh bells, upbeat ukulele, glockenspiel, marimba, hand claps, children chorus, Cocomelon Christmas counting song",
      lyrics:
        "[verse]\n" +
        "One, two, three bright gifts to see,\n" +
        "Four and five beneath the tree!\n" +
        "Shiny ribbons, red and gold,\n" +
        "Christmas magic to behold!\n\n" +
        "[chorus]\n" +
        "Count and clap on Christmas day,\n" +
        "Dance around the gifts and play!\n" +
        "Sing along and shout hooray,\n" +
        "Merry Christmas comes our way!"
    }
  ];

  // 3) Ep. 19 Longo Musical (16:9 widescreen, 768x432)
  const longScenes = await uploadScenes(gcsToken, [
    {
      ordem: 1,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep19_long_musical/cena_01_jonny_ball.jpg",
      localPath: path.join(BRAIN_DIR, "ep19_01_jonny_one_ball_16x9_1796915614564.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of the fluffy cream-gold Pomeranian puppy wearing a white shirt and dark navy bow tie bouncing and hopping joyfully on the sunlit playroom floor next to the colorful striped beach ball, wagging his fluffy tail, opening and closing his mouth singing a cheerful counting song, strictly no humans."
    },
    {
      ordem: 2,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep19_long_musical/cena_02_luna_theo_stars.jpg",
      localPath: path.join(BRAIN_DIR, "ep19_04_luna_theo_four_stars_16x9_1796916030541.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of both fluffy Pomeranian dogs (Luna in her pink ruffled blouse and gold glasses on the left, and Theo in his blue shirt and rainbow glasses on the right) dancing joyfully together on the sunlit living room rug surrounded by the four colorful plush star cushions, bouncing rhythmically, wagging their tails, singing happily to the camera, strictly no humans."
    },
    {
      ordem: 3,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep19_long_musical/cena_03_family_five.jpg",
      localPath: path.join(BRAIN_DIR, "ep19_05_family_five_pups_16x9_1796916276404.jpg"),
      prompt:
        "A realistic sunny widescreen DSLR video of all five fluffy Pomeranian dogs lined up on the colorful rainbow rug in the bright sunlit conservatory dancing happily in unison, bouncing on their paws, bobbing their heads to the musical beat, opening and closing their mouths singing cheerfully together as a happy chorus, strictly no humans."
    },
    {
      ordem: 4,
      width: 768,
      height: 432,
      gcsPath: "inputs/ep19_long_musical/cena_04_family_celebrate.jpg",
      localPath: path.join(BRAIN_DIR, "ep19_05_family_five_pups_16x9_1796916276404.jpg"),
      prompt:
        "A realistic joyful widescreen celebratory DSLR video of all five fluffy Pomeranian dogs jumping and swaying playfully in rhythm on the rainbow rug in the sunlit conservatory, wagging fluffy tails, ears bouncing, singing a lively finale chorus to the camera with smooth gentle camera motion, strictly no humans."
    }
  ]);

  const longMusicas = [
    {
      nome: "ep19_long_pt",
      segundos: 135,
      language: "pt",
      bpm: 115,
      keyscale: "C major",
      seed: 202612105,
      tags: "Brazilian children's nursery rhyme, cheerful Brazilian kids pop musical, clear fluent Brazilian Portuguese female vocals, bright ukulele, xylophone, marimba, acoustic guitar, playful drums, hand claps, joyful happy children chorus, Galinha Pintadinha counting song style, crisp clear Portuguese diction",
      lyrics:
        "[verse 1]\n" +
        "Número um é uma bola no ar,\n" +
        "Número dois, dois bolinhos pra assar!\n" +
        "Bate a patinha no ritmo bom,\n" +
        "Vamos contar neste lindo som!\n\n" +
        "[chorus]\n" +
        "Um, dois, três, quatro, cinco já!\n" +
        "Todo mundo vai dançar!\n" +
        "Canta junto com você,\n" +
        "Contar e rir pra valer!\n\n" +
        "[verse 2]\n" +
        "Número três, três balões a voar,\n" +
        "Número quatro, estrelinhas a brilhar!\n" +
        "Gira, gira sem parar,\n" +
        "Todo mundo vai brincar!\n\n" +
        "[chorus]\n" +
        "Um, dois, três, quatro, cinco já!\n" +
        "Todo mundo vai dançar!\n" +
        "Canta junto com você,\n" +
        "Contar e rir pra valer!\n\n" +
        "[bridge]\n" +
        "Número cinco é a nossa união,\n" +
        "Cinco amiguinhos no coração!\n" +
        "Pula alto, bate a mão,\n" +
        "Que alegria esta canção!\n\n" +
        "[chorus]\n" +
        "Um, dois, três, quatro, cinco já!\n" +
        "Todo mundo vai dançar!\n" +
        "Canta junto com você,\n" +
        "Contar e rir pra valer!"
    },
    {
      nome: "ep19_long_en",
      segundos: 135,
      language: "en",
      bpm: 115,
      keyscale: "C major",
      seed: 202612106,
      tags: "Children's nursery rhyme, cheerful kids pop musical, bright happy female vocals, upbeat ukulele, xylophone, marimba, acoustic guitar, playful toy drums, hand claps, joyful children chorus, Cocomelon sunny counting 1 to 5 song",
      lyrics:
        "[verse 1]\n" +
        "Number one is a bright beach ball,\n" +
        "Number two, cupcakes big and tall!\n" +
        "Clap your paws to the sunny beat,\n" +
        "Count along and move your feet!\n\n" +
        "[chorus]\n" +
        "One, two, three, four, five hooray!\n" +
        "We love counting every day!\n" +
        "Sing and dance along with glee,\n" +
        "Happy counting family!\n\n" +
        "[verse 2]\n" +
        "Number three, balloons in the sky,\n" +
        "Number four, shiny stars up high!\n" +
        "Spin around on the sunny rug,\n" +
        "Give your family a happy hug!\n\n" +
        "[chorus]\n" +
        "One, two, three, four, five hooray!\n" +
        "We love counting every day!\n" +
        "Sing and dance along with glee,\n" +
        "Happy counting family!\n\n" +
        "[bridge]\n" +
        "Number five is our family crew,\n" +
        "Five happy pups dancing with you!\n" +
        "Jump up high and clap your paws,\n" +
        "Give a cheer and big applause!\n\n" +
        "[chorus]\n" +
        "One, two, three, four, five hooray!\n" +
        "We love counting every day!\n" +
        "Sing and dance along with glee,\n" +
        "Happy counting family!"
    }
  ];

  const rawQueue = await downloadTextFromGcs(gcsToken, "fila_producao.json");
  const fila = rawQueue ? JSON.parse(rawQueue) : { projetos: [] };
  for (const p of fila.projetos) {
    if (p.status !== "concluido") p.status = "concluido";
  }
  const ids = new Set(["ep19_short_musical", "natal20_musical", "ep19_long_musical"]);
  fila.projetos = fila.projetos.filter((p) => !ids.has(p.id));
  fila.projetos.push(
    { id: "ep19_short_musical", status: "pendente", musicas: shortMusicas, cenas: [] },
    { id: "natal20_musical", status: "pendente", musicas: natalMusicas, cenas: natalScenes },
    { id: "ep19_long_musical", status: "pendente", musicas: longMusicas, cenas: longScenes }
  );

  await uploadToGcs(
    gcsToken,
    "fila_producao.json",
    Buffer.from(JSON.stringify(fila, null, 2), "utf-8"),
    "application/json"
  );
  console.log("✅ 3 projetos musicais de 10/12 (6 músicas ACE-Step 1.5 + 8 clipes inéditos Wan 2.2) enfileirados no GCS!");
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
