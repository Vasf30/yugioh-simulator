export type CardType = "monster" | "spell" | "trap" | "fusion";
export type ZoneType = "monster" | "spell-trap" | "field" | "extra";

export interface Card {
  id: string;
  name: string;
  cardType: CardType;
  description: string;
  imageId: number;
  atk?: number;
  def?: number;
}

export interface Zone {
  card: Card | null;
  position: "atk" | "def" | "face-down";
}

export interface GameState {
  deck: Card[];
  hand: Card[];
  monsterZones: (Card | null)[];
  spellTrapZones: (Card | null)[];
  fieldZone: Card | null;
  graveyard: Card[];
  extraDeck: Card[];
  negates: number;
  turn: number;
  log: LogEntry[];
  phase: "draw" | "main" | "battle" | "end";
}

export interface LogEntry {
  message: string;
  type: "play" | "negate" | "special" | "info" | "ai" | "win";
  timestamp: number;
}

export const CARD_DEFS: Record<string, Omit<Card, "id">> = {
  Aluber: {
    name: "Aluber the Jester of Despia",
    cardType: "monster",
    description: "When Normal Summoned: Add 1 'Branded' card from Deck to hand.",
    imageId: 62962630,
    atk: 1800,
    def: 0,
  },
  "Branded Fusion": {
    name: "Branded Fusion",
    cardType: "spell",
    description: "Fusion Summon 1 'Despia' or 'Albaz' monster using materials from your Deck.",
    imageId: 44362883,
  },
  Mirrorjade: {
    name: "Mirrorjade the Iceblade Dragon",
    cardType: "fusion",
    description: "Negate and banish by shuffling Albaz from GY or field.",
    imageId: 44146295,
    atk: 3000,
    def: 2500,
  },
  "Branded in Red": {
    name: "Branded in Red",
    cardType: "trap",
    description: "Fusion Summon 1 Despia monster or 'Mirrorjade' from the GY.",
    imageId: 82738008,
  },
  "Despian Tragedy": {
    name: "Despian Tragedy",
    cardType: "monster",
    description: "If this card is destroyed, add 1 Despia monster or 'Branded' card from Deck.",
    imageId: 36577931,
    atk: 1800,
    def: 0,
  },
  Albaz: {
    name: "Fallen of Albaz",
    cardType: "monster",
    description: "Shuffle into the Extra Deck to Fusion Summon using opponent's monster.",
    imageId: 68468459,
    atk: 1500,
    def: 0,
  },
};

export const CARD_IMAGE_URL = (imageId: number) =>
  `https://images.ygoprodeck.com/images/cards/${imageId}.jpg`;

let _idCounter = 1;
export function makeCard(key: keyof typeof CARD_DEFS): Card {
  return {
    id: `${key}-${_idCounter++}`,
    ...CARD_DEFS[key],
  };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createDeck(): Card[] {
  const deck: Card[] = [
    ...Array(3).fill(null).map(() => makeCard("Aluber")),
    ...Array(3).fill(null).map(() => makeCard("Branded Fusion")),
    ...Array(2).fill(null).map(() => makeCard("Albaz")),
    ...Array(2).fill(null).map(() => makeCard("Despian Tragedy")),
    ...Array(2).fill(null).map(() => makeCard("Branded in Red")),
  ];
  return shuffle(deck);
}

export function initGame(): GameState {
  const deck = createDeck();
  return {
    deck: deck.slice(5),
    hand: deck.slice(0, 5),
    monsterZones: [null, null, null, null, null],
    spellTrapZones: [null, null, null, null, null],
    fieldZone: null,
    graveyard: [],
    extraDeck: [],
    negates: 0,
    turn: 1,
    phase: "main",
    log: [{ message: "Duel Start! 5 cards drawn. Run AI Turn or play manually.", type: "info", timestamp: Date.now() }],
  };
}

function findFreeMonsterZone(state: GameState): number {
  return state.monsterZones.findIndex(z => z === null);
}

function findFreeSpellTrapZone(state: GameState): number {
  return state.spellTrapZones.findIndex(z => z === null);
}

export function playCard(state: GameState, card: Card): GameState {
  if (!state.hand.find(c => c.id === card.id)) return state;

  const newHand = state.hand.filter(c => c.id !== card.id);
  let s: GameState = { ...state, hand: newHand };
  const log = (...args: [string, LogEntry["type"]]) => {
    s = { ...s, log: [...s.log, { message: args[0], type: args[1], timestamp: Date.now() }] };
  };

  const key = Object.keys(CARD_DEFS).find(k => CARD_DEFS[k].name === card.name);

  if (key === "Aluber") {
    if (Math.random() < 0.3) {
      log("Infinite Imperm negated Aluber!", "negate");
      s = { ...s, graveyard: [...s.graveyard, card] };
    } else {
      const zoneIdx = findFreeMonsterZone(s);
      if (zoneIdx >= 0) {
        const zones = [...s.monsterZones];
        zones[zoneIdx] = card;
        s = { ...s, monsterZones: zones };
        log(`Aluber the Jester of Despia Normal Summoned!`, "play");
        const bfCard = makeCard("Branded Fusion");
        s = { ...s, hand: [...s.hand, bfCard] };
        log("Aluber's effect: Branded Fusion added to hand!", "special");
      }
    }
  } else if (key === "Branded Fusion") {
    if (Math.random() < 0.3) {
      log("Ash Blossom & Joyous Spring negated Branded Fusion!", "negate");
      s = { ...s, graveyard: [...s.graveyard, card] };
    } else {
      s = { ...s, graveyard: [...s.graveyard, card] };
      log("Branded Fusion activated — Fusion Summoning from Deck!", "play");
      const mirrorjade = makeCard("Mirrorjade");
      const zoneIdx = findFreeMonsterZone(s);
      if (zoneIdx >= 0) {
        const zones = [...s.monsterZones];
        zones[zoneIdx] = mirrorjade;
        s = { ...s, monsterZones: zones, negates: s.negates + 1 };
        log("Mirrorjade the Iceblade Dragon Fusion Summoned! (Negate gained)", "special");
      }
    }
  } else if (key === "Branded in Red") {
    const zoneIdx = findFreeSpellTrapZone(s);
    if (zoneIdx >= 0) {
      const zones = [...s.spellTrapZones];
      zones[zoneIdx] = card;
      s = { ...s, spellTrapZones: zones };
      log("Branded in Red Set in Spell/Trap Zone.", "play");
    }
  } else if (card.cardType === "spell" || card.cardType === "trap") {
    const zoneIdx = findFreeSpellTrapZone(s);
    if (zoneIdx >= 0) {
      const zones = [...s.spellTrapZones];
      zones[zoneIdx] = card;
      s = { ...s, spellTrapZones: zones };
      log(`${card.name} played to Spell/Trap Zone.`, "play");
    }
  } else {
    const zoneIdx = findFreeMonsterZone(s);
    if (zoneIdx >= 0) {
      const zones = [...s.monsterZones];
      zones[zoneIdx] = card;
      s = { ...s, monsterZones: zones };
      log(`${card.name} Normal Summoned.`, "play");
    }
  }

  return s;
}

export function drawCard(state: GameState): GameState {
  if (state.deck.length === 0) {
    return { ...state, log: [...state.log, { message: "Deck Out! No cards remaining.", type: "info", timestamp: Date.now() }] };
  }
  const [drawn, ...remaining] = state.deck;
  return {
    ...state,
    hand: [...state.hand, drawn],
    deck: remaining,
    log: [...state.log, { message: `Drew ${drawn.name}.`, type: "info", timestamp: Date.now() }],
  };
}

export function nextTurn(state: GameState): GameState {
  if (state.deck.length === 0) {
    return { ...state, log: [...state.log, { message: "Deck Out! You lose by drawing out.", type: "win", timestamp: Date.now() }] };
  }
  const [drawn, ...remaining] = state.deck;
  return {
    ...state,
    hand: [...state.hand, drawn],
    deck: remaining,
    turn: state.turn + 1,
    phase: "main",
    log: [...state.log, { message: `Turn ${state.turn + 1} — Drew ${drawn.name}.`, type: "info", timestamp: Date.now() }],
  };
}

export function evaluateState(state: GameState): number {
  const fieldCards = state.monsterZones.filter(Boolean).length + state.spellTrapZones.filter(Boolean).length;
  let score = fieldCards * 10;
  score += state.negates * 30;
  const hasMirrorjade = state.monsterZones.some(c => c?.name === CARD_DEFS["Mirrorjade"].name);
  if (hasMirrorjade) score += 50;
  return score;
}

export function isWinState(state: GameState): boolean {
  return state.negates >= 1 && state.monsterZones.some(c => c?.name === CARD_DEFS["Mirrorjade"].name);
}
