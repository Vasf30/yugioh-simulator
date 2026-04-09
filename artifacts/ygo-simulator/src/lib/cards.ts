export type CardType = "monster" | "spell" | "trap" | "fusion";
export type Attribute = "DARK" | "LIGHT" | "WATER" | "FIRE" | "EARTH" | "WIND" | "DIVINE";

export interface CardDef {
  name: string;
  imageId: number;
  cardType: CardType;
  level?: number;
  atk?: number;
  def?: number;
  attribute?: Attribute;
  description: string;
}

export interface Card extends CardDef {
  uid: string;
}

let _uid = 1;
export function makeCard(def: CardDef): Card {
  return { ...def, uid: `${def.name.replace(/\s/g, "_")}_${_uid++}` };
}

export const CARD_DEFS: Record<string, CardDef> = {
  // ===== PLAYER BRANDED/DESPIA DECK =====
  "Aluber": {
    name: "Aluber the Jester of Despia",
    imageId: 62962630,
    cardType: "monster",
    level: 4, atk: 1800, def: 0,
    attribute: "DARK",
    description: "When Normal Summoned: Add 1 'Branded' Spell/Trap from your Deck to your hand.",
  },
  "Branded Fusion": {
    name: "Branded Fusion",
    imageId: 44362883,
    cardType: "spell",
    description: "Fusion Summon 1 'Despia' or 'Albaz' Fusion Monster from your Extra Deck, using monsters from your Deck as material.",
  },
  "Albaz": {
    name: "Fallen of Albaz",
    imageId: 68468459,
    cardType: "monster",
    level: 4, atk: 1500, def: 0,
    attribute: "DARK",
    description: "Can be used as Fusion Material. Shuffle into the Extra Deck to Fusion Summon using opponent's monster.",
  },
  "Despian Tragedy": {
    name: "Despian Tragedy",
    imageId: 36577931,
    cardType: "monster",
    level: 4, atk: 1800, def: 0,
    attribute: "LIGHT",
    description: "If this card is destroyed: Add 1 Despia monster or Branded Spell/Trap from Deck.",
  },
  "Branded in Red": {
    name: "Branded in Red",
    imageId: 82738008,
    cardType: "trap",
    description: "Fusion Summon 1 Despia Fusion Monster from the Extra Deck or GY.",
  },
  "Raigeki": {
    name: "Raigeki",
    imageId: 12580477,
    cardType: "spell",
    description: "Destroy all monsters your opponent controls.",
  },
  "Dark Hole": {
    name: "Dark Hole",
    imageId: 53129443,
    cardType: "spell",
    description: "Destroy all monsters on the field.",
  },
  "Mirror Force": {
    name: "Mirror Force",
    imageId: 44095762,
    cardType: "trap",
    description: "When an opponent's monster declares an attack: Destroy all Attack Position monsters your opponent controls.",
  },
  // ===== PLAYER EXTRA DECK =====
  "Mirrorjade": {
    name: "Mirrorjade the Iceblade Dragon",
    imageId: 44146295,
    cardType: "fusion",
    level: 11, atk: 3000, def: 2500,
    attribute: "DARK",
    description: "1 'Fallen of Albaz' + 1 DARK monster. Once per turn: Banish 1 Fusion Monster from your Extra Deck; negate effects and banish at end of turn.",
  },
  // ===== OPPONENT CLASSIC DECK =====
  "Celtic Guardian": {
    name: "Celtic Guardian",
    imageId: 91152256,
    cardType: "monster",
    level: 4, atk: 1400, def: 1200,
    attribute: "EARTH",
    description: "An elf who learned to wield a sword, he baffles opponents with lightning-swift attacks.",
  },
  "Giant Soldier of Stone": {
    name: "Giant Soldier of Stone",
    imageId: 13039848,
    cardType: "monster",
    level: 3, atk: 1300, def: 2000,
    attribute: "EARTH",
    description: "A giant made of stone that protects the weak.",
  },
  "Mystical Elf": {
    name: "Mystical Elf",
    imageId: 15025844,
    cardType: "monster",
    level: 4, atk: 800, def: 2000,
    attribute: "LIGHT",
    description: "A delicate elf that lacks offense, but has a terrific defense supported by mystical power.",
  },
  "Kuriboh": {
    name: "Kuriboh",
    imageId: 40640057,
    cardType: "monster",
    level: 1, atk: 300, def: 200,
    attribute: "DARK",
    description: "Multiply: Discard this card; when a monster attacks directly, reduce damage to 0.",
  },
  "Summoned Skull": {
    name: "Summoned Skull",
    imageId: 70781052,
    cardType: "monster",
    level: 6, atk: 2500, def: 1200,
    attribute: "DARK",
    description: "A fiend with dark powers for confusing the enemy. Among the top class of the fiend-type monsters.",
  },
  "Dark Magician": {
    name: "Dark Magician",
    imageId: 46986414,
    cardType: "monster",
    level: 7, atk: 2500, def: 2100,
    attribute: "DARK",
    description: "The ultimate wizard in terms of attack and defense.",
  },
  "Fissure": {
    name: "Fissure",
    imageId: 66788016,
    cardType: "spell",
    description: "Destroy the 1 face-up monster your opponent controls that has the lowest ATK.",
  },
  "Trap Hole": {
    name: "Trap Hole",
    imageId: 4206964,
    cardType: "trap",
    description: "When your opponent Normal or Flip Summons a monster with 1000+ ATK: Destroy that monster.",
  },
};

export function makePlayerMainDeck(): Card[] {
  return shuffle([
    ...Array(3).fill(0).map(() => makeCard(CARD_DEFS["Aluber"])),
    ...Array(3).fill(0).map(() => makeCard(CARD_DEFS["Branded Fusion"])),
    ...Array(2).fill(0).map(() => makeCard(CARD_DEFS["Albaz"])),
    ...Array(2).fill(0).map(() => makeCard(CARD_DEFS["Despian Tragedy"])),
    ...Array(2).fill(0).map(() => makeCard(CARD_DEFS["Branded in Red"])),
    makeCard(CARD_DEFS["Raigeki"]),
    makeCard(CARD_DEFS["Dark Hole"]),
    makeCard(CARD_DEFS["Mirror Force"]),
  ]);
}

export function makePlayerExtraDeck(): Card[] {
  return [
    makeCard(CARD_DEFS["Mirrorjade"]),
    makeCard(CARD_DEFS["Mirrorjade"]),
  ];
}

export function makeOpponentMainDeck(): Card[] {
  return shuffle([
    ...Array(3).fill(0).map(() => makeCard(CARD_DEFS["Celtic Guardian"])),
    ...Array(3).fill(0).map(() => makeCard(CARD_DEFS["Giant Soldier of Stone"])),
    ...Array(2).fill(0).map(() => makeCard(CARD_DEFS["Mystical Elf"])),
    ...Array(2).fill(0).map(() => makeCard(CARD_DEFS["Kuriboh"])),
    makeCard(CARD_DEFS["Summoned Skull"]),
    makeCard(CARD_DEFS["Dark Magician"]),
    makeCard(CARD_DEFS["Raigeki"]),
    makeCard(CARD_DEFS["Dark Hole"]),
    makeCard(CARD_DEFS["Mirror Force"]),
    makeCard(CARD_DEFS["Fissure"]),
    makeCard(CARD_DEFS["Trap Hole"]),
  ]);
}

export function makeOpponentExtraDeck(): Card[] {
  return [];
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const CARD_IMAGE_URL = (imageId: number) =>
  `https://images.ygoprodeck.com/images/cards/${imageId}.jpg`;
