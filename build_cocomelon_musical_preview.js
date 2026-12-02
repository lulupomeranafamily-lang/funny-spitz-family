import fs from "node:fs";
import path from "node:path";
import { produceMusicalShort } from "./src/produce-musical-short.js";

const DRIVE_DIR = "G:/Meu Drive/Funny Spitz Family";

async function main() {
  const epDir = path.resolve("episodes/preview_musical_cocomelon");
  const clipsDir = path.join(epDir, "clips");
  const imagesDir = path.join(epDir, "images");
  fs.mkdirSync(clipsDir, { recursive: true });
  fs.mkdirSync(imagesDir, { recursive: true });

  // Copia os 3 clipes Wan 2.2 14B de movimento real pelos cenários já aprovados pelo usuário!
  const srcWanDir = path.resolve("episodes/preview_movimento_ep16/clips");
  fs.copyFileSync(path.join(srcWanDir, "scene_00.mp4"), path.join(clipsDir, "scene_00.mp4"));
  fs.copyFileSync(path.join(srcWanDir, "scene_01.mp4"), path.join(clipsDir, "scene_01.mp4"));
  fs.copyFileSync(path.join(srcWanDir, "scene_02.mp4"), path.join(clipsDir, "scene_02.mp4"));

  // Imagens de referência + retrato da família reunida para o refrão final!
  const photoDir = path.resolve("assets/photoreal_scenes/9x16");
  fs.copyFileSync(path.join(photoDir, "raven_kitchen.jpg"), path.join(imagesDir, "00_RAVEN.jpg"));
  fs.copyFileSync(path.join(photoDir, "vlad_porch_garden.jpg"), path.join(imagesDir, "01_VLAD.jpg"));
  fs.copyFileSync(path.join(photoDir, "jonny_fireplace_hearth.jpg"), path.join(imagesDir, "02_JONNY.jpg"));
  fs.copyFileSync(path.join(photoDir, "family_vertical.jpg"), path.join(imagesDir, "03_FAMILIA.jpg"));

  const episodeData = {
    episodeNumber: 17,
    series: "Musical_Cocomelon_Preview",
    songTitle: {
      pt: "BATE A PATINHA! — FAMÍLIA SPITZ",
      en: "CLAP YOUR PAWS! — SPITZ FAMILY"
    },
    scenes: [
      {
        id: "00",
        character: "RAVEN",
        imageFile: "00_RAVEN.jpg",
        text: {
          pt: "Bate a patinha, um, dois, três! Vem cantar com a mamãe outra vez! Na cozinha tem música e alegria, vamos dançar todos os dias!",
          en: "Clap your little paws, one, two, three! Come sing and dance with Mommy and me! Happy music fills our kitchen bright, let us bounce and play with all our might!"
        }
      },
      {
        id: "01",
        character: "VLAD",
        imageFile: "01_VLAD.jpg",
        text: {
          pt: "Mexe a orelhinha, gira devagar! Com o Papai Vlad é só pular! Na varanda iluminada a festa começou, bate a patinha que o ritmo chegou!",
          en: "Wiggle your ears and spin around slow! With Daddy Vlad it is time to go! Out on the porch under golden lights, clap your paws to the rhythm tonight!"
        }
      },
      {
        id: "02",
        character: "JONNY",
        imageFile: "02_JONNY.jpg",
        text: {
          pt: "Pula, pula alto, dá um sorrisão! Bate a patinha e bate a mão! Perto da lareira eu vou dançar, vem comigo, amiguinho, vamos brincar!",
          en: "Jump up high and give a big smile! Clap your paws and dance in style! By the cozy fire I love to play, come bounce with me every single day!"
        }
      },
      {
        id: "03",
        character: "FAMILIA",
        isFinale: true,
        imageFile: "03_FAMILIA.jpg",
        text: {
          pt: "Bate a patinha, um, dois, três! A Família Spitz canta com vocês! Deixe seu like, se inscreva já, que amanhã tem mais música para dançar!",
          en: "Clap your little paws, one, two, three! Sing along with the Spitz Family! Hit like and subscribe right away, for more happy songs every single day!"
        }
      }
    ]
  };

  console.log("🎵 [1/2] Produzindo Preview Musical Cocomelon-Style (PORTUGUÊS)...");
  const ptRes = await produceMusicalShort({ episodeData, episodeDir: epDir, lang: "pt" });

  console.log("🎵 [2/2] Produzindo Preview Musical Cocomelon-Style (INGLÊS)...");
  const enRes = await produceMusicalShort({ episodeData, episodeDir: epDir, lang: "en" });

  if (fs.existsSync(DRIVE_DIR)) {
    fs.copyFileSync(ptRes.videoPath, path.join(DRIVE_DIR, "PREVIEW_MUSICAL_COCOMELON_PT.mp4"));
    fs.copyFileSync(enRes.videoPath, path.join(DRIVE_DIR, "PREVIEW_MUSICAL_COCOMELON_EN.mp4"));
  }

  console.log("🎉 PREVIEWS MUSICAIS PRONTOS NO GOOGLE DRIVE!", {
    pt: path.join(DRIVE_DIR, "PREVIEW_MUSICAL_COCOMELON_PT.mp4"),
    en: path.join(DRIVE_DIR, "PREVIEW_MUSICAL_COCOMELON_EN.mp4")
  });
}

main().catch((err) => {
  console.error("❌ Erro:", err);
  process.exit(1);
});
