import fs from "node:fs";
import path from "node:path";
import { uploadVideoToYouTube } from "./src/youtube-upload.js";

const DRIVE_DIR = "G:/Meu Drive/Funny Spitz Family";

async function main() {
  const ptVideo = path.resolve("episodes/preview_musical_pt_v3/PREVIEW_MUSICAL_CANTADO_DANCANDO_PT_V2.mp4");
  const enVideo = path.resolve("episodes/preview_musical_v2/output/PREVIEW_MUSICAL_CANTADO_DANCANDO_EN.mp4");

  if (!fs.existsSync(ptVideo)) throw new Error("PT video not found: " + ptVideo);
  if (!fs.existsSync(enVideo)) throw new Error("EN video not found: " + enVideo);

  // Salva cópias oficiais com nome do Episódio 16 no Google Drive
  if (fs.existsSync(DRIVE_DIR)) {
    fs.copyFileSync(ptVideo, path.join(DRIVE_DIR, "Ep16_Short_Musical_PT.mp4"));
    fs.copyFileSync(enVideo, path.join(DRIVE_DIR, "Ep16_Short_Musical_EN.mp4"));
  }

  console.log("🚀 Agendando Short Musical Ep. 16 PT-BR para 2026-12-03T07:00:00-03:00 (@FunnySpitzFamily)...");
  const ptRes = await uploadVideoToYouTube({
    videoPath: ptVideo,
    title: "🎵 Bate a Patinha! Dança Musical da Família Spitz 🐾✨ | Ep. 16 #Shorts",
    description:
      "🎵 Bate a patinha, um, dois, três! Vem cantar e dançar com a Mamãe Raven, o Papai Vlad, o Jonny, a Luna e o Theo na Casa Azul!\n\n" +
      "Música infantil 100% original e divertida para cantar, pular e brincar em família! 🐾🎶\n\n" +
      "👉 Inscreva-se no canal @FunnySpitzFamily e ative o sininho para mais músicas e aventuras todos os dias!\n\n" +
      "#FunnySpitzFamily #MusicaInfantil #SpitzAlemao #LuluDaPomerania #Shorts #CantarEDancar",
    tags: [
      "Funny Spitz Family",
      "música infantil",
      "música para crianças",
      "Spitz Alemão",
      "Lulu da Pomerânia",
      "cachorro dançando",
      "bate a patinha",
      "cantiga infantil",
      "Cocomelon Brasil",
      "Shorts"
    ],
    defaultLanguage: "pt-BR",
    publishAtIso: "2026-12-03T07:00:00-03:00",
    madeForKids: true
  });
  console.log("✅ PT Short agendado:", ptRes);

  console.log("🚀 Agendando Daily Musical Short Ep. 16 EN-US para 2026-12-03T18:00:00-03:00 (@FunnySpitzFamilyEN)...");
  const enRes = await uploadVideoToYouTube({
    videoPath: enVideo,
    title: "🎵 Clap Your Little Paws! Funny Spitz Family Dance Song 🐾✨ | Ep. 16 #Shorts",
    description:
      "🎵 Clap your little paws, one, two, three! Come sing and dance with Mommy Raven, Daddy Vlad, Jonny, Luna, and Theo at the Blue House!\n\n" +
      "100% original kids nursery rhyme & dance song for toddlers and families to sing, bounce, and play along! 🐾🎶\n\n" +
      "👉 Subscribe to @FunnySpitzFamilyEN for new kids songs and adorable Pomeranian adventures every day!\n\n" +
      "#FunnySpitzFamily #KidsSongs #NurseryRhymes #Pomeranian #CuteDogs #Shorts",
    tags: [
      "Funny Spitz Family",
      "kids songs",
      "nursery rhymes",
      "Pomeranian",
      "dancing dogs",
      "clap your paws",
      "toddler dance song",
      "cute dogs",
      "Shorts"
    ],
    defaultLanguage: "en-US",
    publishAtIso: "2026-12-03T18:00:00-03:00",
    madeForKids: true
  });
  console.log("✅ EN Short agendado:", enRes);
}

main().catch((err) => {
  console.error("❌ Erro ao agendar Shorts Ep. 16:", err);
  process.exit(1);
});
