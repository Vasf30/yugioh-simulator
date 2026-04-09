export type CardType = "monster" | "spell" | "trap" | "fusion";

export interface Card {
  id: string;
  name: string;
  cardType: CardType;
  description: string;
  color: string;
}

export interface GameState {
  deck: Card[];
  hand: Card[];
  field: Card[];
  graveyard: Card[];
  negates: number;
  turn: number;
  log: LogEntry[];
}

export interface LogEntry {
  message: string;
  type: "play" | "negate" | "special" | "info" | "ai" | "win";
  timestamp: number;
}

export const CARDS: Record<string, Omit<Card, "id">> = {
  Aluber: {
    name: "Aluber the Jester of Despia",
    cardType: "monster",
    description: "When Normal Summoned: Add 1 'Branded' card from your Deck to your hand.",
    color: "#7c3aed",
  },
  "Branded Fusion": {
    name: "Branded Fusion",
    cardType: "spell",
    description: "Fusion Summon 1 'Despia' or 'Albaz' monster using materials from your Deck.",
    color: "#2563eb",
  },
  Mirrorjade: {
    name: "Mirrorjade the Iceblade Dragon",
    cardType: "fusion",
    description: "Gains effects when Albaz is used as material. Banishes on destruction.",
    color: "#0891b2",
  },
  "Branded in Red": {
    name: "Branded in Red",
    cardType: "trap",
    description: "Fusion Summon 1 Despia monster or 'Mirrorjade' from the GY.",
    color: "#dc2626",
  },
  "Despian Tragedy": {
    name: "Despian Tragedy",
    cardType: "monster",
    description: "Add 1 Despia monster or 'Branded' card from your Deck when destroyed.",
    color: "#9333ea",
  },
  Albaz: {
    name: "Fallen of Albaz",
    cardType: "monster",
    description: "Shuffle into the Extra Deck to Fusion Summon using an opponent's monster.",
    color: "#1d4ed8",
  },
};

function makeCard(name: keyof typeof CARDS): Card {
  return {
    id: `${name}-${Math.random().toString(36).slice(2, 9)}`,
    name: CARDS[name].name,
    cardType: CARDS[name].cardType,
    description: CARDS[name].description,
    color: CARDS[name].color,
  };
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

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function initGame(): GameState {
  const deck = createDeck();
  const hand = deck.slice(0, 5);
  const remaining = deck.slice(5);
  return {
    deck: remaining,
    hand,
    field: [],
    graveyard: [],
    negates: 0,
    turn: 1,
    log: [{ message: "Game started! Draw 5 cards. Let the AI choose your plays.", type: "info", timestamp: Date.now() }],
  };
}

export interface PlayResult {
  newState: GameState;
  negated: boolean;
  played: boolean;
  specialSummoned: Card | null;
}

export function playCard(state: GameState, card: Card): PlayResult {
  if (!state.hand.find(c => c.id === card.id)) {
    return { newState: state, negated: false, played: false, specialSummoned: null };
  }

  const newHand = state.hand.filter(c => c.id !== card.id);
  const newLog = [...state.log];
  let newField = [...state.field];
  let newGraveyard = [...state.graveyard];
  let newNegates = state.negates;
  let negated = false;
  let specialSummoned: Card | null = null;
  let newDeck = [...state.deck];
  let newHand2 = [...newHand];

  const shortName = Object.keys(CARDS).find(k => CARDS[k].name === card.name) ?? card.name;

  if (shortName === "Aluber") {
    if (Math.random() < 0.3) {
      newLog.push({ message: `Imperm negated ${card.name}!`, type: "negate", timestamp: Date.now() });
      newGraveyard = [...newGraveyard, card];
      negated = true;
    } else {
      newField = [...newField, card];
      newLog.push({ message: `${card.name} Normal Summoned!`, type: "play", timestamp: Date.now() });
      const bfInDeck = newDeck.find(c => CARDS[Object.keys(CARDS).find(k => CARDS[k].name === c.name) ?? ""]?.name === CARDS["Branded Fusion"].name);
      if (bfInDeck) {
        newDeck = newDeck.filter(c => c.id !== bfInDeck.id);
        newHand2 = [...newHand2, bfInDeck];
        newLog.push({ message: "Aluber searched Branded Fusion from Deck!", type: "special", timestamp: Date.now() });
      } else {
        const bfCard = makeCard("Branded Fusion");
        newHand2 = [...newHand2, bfCard];
        newLog.push({ message: "Aluber added Branded Fusion to hand!", type: "special", timestamp: Date.now() });
      }
    }
  } else if (shortName === "Branded Fusion") {
    if (Math.random() < 0.3) {
      newLog.push({ message: `Ash Blossom negated ${card.name}!`, type: "negate", timestamp: Date.now() });
      newGraveyard = [...newGraveyard, card];
      negated = true;
    } else {
      newGraveyard = [...newGraveyard, card];
      newLog.push({ message: `${card.name} activated!`, type: "play", timestamp: Date.now() });
      const mirrorjade = makeCard("Mirrorjade");
      newField = [...newField, mirrorjade];
      specialSummoned = mirrorjade;
      newNegates += 1;
      newLog.push({ message: "Mirrorjade the Iceblade Dragon Fusion Summoned! Negate gained.", type: "special", timestamp: Date.now() });
    }
  } else if (shortName === "Branded in Red") {
    newGraveyard = [...newGraveyard, card];
    newLog.push({ message: `${card.name} activated!`, type: "play", timestamp: Date.now() });
    const gjin = makeCard("Mirrorjade");
    newField = [...newField, gjin];
    newNegates += 1;
    newLog.push({ message: "Mirrorjade revived from Graveyard via Branded in Red!", type: "special", timestamp: Date.now() });
  } else {
    newField = [...newField, card];
    newLog.push({ message: `${card.name} played to field.`, type: "play", timestamp: Date.now() });
  }

  return {
    newState: {
      ...state,
      hand: newHand2,
      field: newField,
      graveyard: newGraveyard,
      negates: newNegates,
      deck: newDeck,
      log: newLog,
    },
    negated,
    played: true,
    specialSummoned,
  };
}

export function drawCard(state: GameState): GameState {
  if (state.deck.length === 0) {
    return {
      ...state,
      log: [...state.log, { message: "Deck is empty! Cannot draw.", type: "info", timestamp: Date.now() }],
    };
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
    return {
      ...state,
      log: [...state.log, { message: "Out of cards — Deck Out!", type: "win", timestamp: Date.now() }],
    };
  }
  const [drawn, ...remaining] = state.deck;
  return {
    ...state,
    hand: [...state.hand, drawn],
    deck: remaining,
    turn: state.turn + 1,
    log: [...state.log, { message: `Turn ${state.turn + 1}: Drew ${drawn.name}.`, type: "info", timestamp: Date.now() }],
  };
}

export function evaluateState(state: GameState): number {
  let score = 0;
  score += state.field.length * 10;
  score += state.negates * 30;
  const hasMirrorjade = state.field.some(c => Object.keys(CARDS).find(k => CARDS[k].name === c.name) === "Mirrorjade");
  if (hasMirrorjade) score += 50;
  return score;
}

export function isWinState(state: GameState): boolean {
  return state.negates >= 2 && state.field.some(c => c.name === CARDS["Mirrorjade"].name);
}
