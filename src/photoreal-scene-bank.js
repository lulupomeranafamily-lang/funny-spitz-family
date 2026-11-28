import fs from "node:fs";
import path from "node:path";

export const PHOTOREAL_BANK_9X16 = {
  NARRADOR: ["assets/photoreal_scenes/9x16/house_exterior.jpg"],
  RAVEN: [
    "assets/photoreal_scenes/9x16/raven_kitchen_island.jpg",
    "assets/photoreal_scenes/9x16/raven_dining_room.jpg",
    "assets/photoreal_scenes/9x16/raven_kitchen.jpg",
    "assets/photoreal_scenes/9x16/raven_christmas.jpg"
  ],
  VLAD: [
    "assets/photoreal_scenes/9x16/vlad_kitchen_popcorn.jpg",
    "assets/photoreal_scenes/9x16/vlad_porch_garden.jpg",
    "assets/photoreal_scenes/9x16/vlad_kitchen.jpg",
    "assets/photoreal_scenes/9x16/vlad_livingroom.jpg",
    "assets/photoreal_scenes/9x16/vlad_christmas.jpg"
  ],
  LUNA: [
    "assets/photoreal_scenes/9x16/luna_staircase_hallway.jpg",
    "assets/photoreal_scenes/9x16/luna_bedroom_vanity.jpg",
    "assets/photoreal_scenes/9x16/luna_livingroom.jpg",
    "assets/photoreal_scenes/9x16/luna_christmas.jpg"
  ],
  THEO: [
    "assets/photoreal_scenes/9x16/theo_study_laboratory.jpg",
    "assets/photoreal_scenes/9x16/theo_attic_beams.jpg",
    "assets/photoreal_scenes/9x16/theo_livingroom.jpg",
    "assets/photoreal_scenes/9x16/theo_christmas.jpg"
  ],
  JONNY: [
    "assets/photoreal_scenes/9x16/jonny_fireplace_hearth.jpg",
    "assets/photoreal_scenes/9x16/jonny_playroom_rugs.jpg",
    "assets/photoreal_scenes/9x16/jonny_livingroom.jpg",
    "assets/photoreal_scenes/9x16/jonny_christmas.jpg"
  ],
  FAMILIA: ["assets/photoreal_scenes/9x16/family_vertical.jpg"]
};

export const PHOTOREAL_BANK_16X9 = {
  NARRADOR: ["assets/photoreal_scenes/16x9/house_exterior.jpg"],
  RAVEN: [
    "assets/photoreal_scenes/16x9/raven_kitchen_island.jpg",
    "assets/photoreal_scenes/16x9/raven_dining_feast.jpg",
    "assets/photoreal_scenes/16x9/raven_kitchen.jpg",
    "assets/photoreal_scenes/16x9/raven_christmas.jpg"
  ],
  VLAD: [
    "assets/photoreal_scenes/16x9/vlad_kitchen_popcorn.jpg",
    "assets/photoreal_scenes/16x9/vlad_patio_garden.jpg",
    "assets/photoreal_scenes/16x9/vlad_livingroom.jpg",
    "assets/photoreal_scenes/16x9/vlad_christmas.jpg"
  ],
  LUNA: [
    "assets/photoreal_scenes/16x9/luna_staircase_hallway.jpg",
    "assets/photoreal_scenes/16x9/luna_bedroom_vanity.jpg",
    "assets/photoreal_scenes/16x9/luna_livingroom.jpg",
    "assets/photoreal_scenes/16x9/luna_christmas.jpg"
  ],
  THEO: [
    "assets/photoreal_scenes/16x9/theo_study_laboratory.jpg",
    "assets/photoreal_scenes/16x9/theo_attic_beams.jpg",
    "assets/photoreal_scenes/16x9/theo_livingroom.jpg",
    "assets/photoreal_scenes/16x9/theo_christmas.jpg"
  ],
  JONNY: [
    "assets/photoreal_scenes/16x9/jonny_fireplace_hearth.jpg",
    "assets/photoreal_scenes/16x9/jonny_playroom_rugs.jpg",
    "assets/photoreal_scenes/16x9/jonny_livingroom.jpg",
    "assets/photoreal_scenes/16x9/jonny_christmas.jpg"
  ],
  FAMILIA: ["assets/photoreal_scenes/16x9/family_talking.jpg"]
};

/**
 * Assigns a varied photorealistic room scene for each character appearance,
 * ensuring continuous environment changes from scene to scene.
 */
export function assignMultiRoomPhotorealScene({
  character,
  charUsageCount = 0,
  episodeNumber = 1,
  aspectRatio = "9:16",
  outPath
}) {
  const bank = aspectRatio === "16:9" ? PHOTOREAL_BANK_16X9 : PHOTOREAL_BANK_9X16;
  const pool = bank[character] || bank.FAMILIA;
  const pickIdx = (episodeNumber + charUsageCount) % pool.length;
  const chosenAbs = path.resolve(pool[pickIdx]);
  if (fs.existsSync(chosenAbs)) {
    fs.copyFileSync(chosenAbs, outPath);
    return chosenAbs;
  }
  throw new Error(`Cena fotorrealista multi-ambiente não encontrada: ${chosenAbs}`);
}
