import type { Card } from "./cards";
import {
  makePlayerMainDeck, makePlayerExtraDeck,
  makeOpponentMainDeck, makeOpponentExtraDeck,
  shuffle,
} from "./cards";

export type { Card };
export type Phase = "draw" | "standby" | "main1" | "battle" | "main2" | "end";
export type CardPosition = "atk" | "def" | "facedown";
export type Who = "player" | "opponent";

export interface FieldSlot {
  card: Card;
  position: CardPosition;
  summonedThisTurn: boolean;
  attackedThisTurn: boolean;
}

export interface LogEntry {
  message: string;
  type: "play" | "negate" | "special" | "info" | "damage" | "destroy" | "win" | "phase" | "attack";
  timestamp: number;
}

export interface SideState {
  lp: number;
  deck: Card[];
  hand: Card[];
  monsterZones: (FieldSlot | null)[];
  spellTrapZones: (FieldSlot | null)[];
  fieldZone: FieldSlot | null;
  graveyard: Card[];
  extraDeck: Card[];
  banished: Card[];
  normalSummonUsed: boolean;
}

export interface GameState {
  player: SideState;
  opponent: SideState;
  extraMonsterZones: (FieldSlot | null)[];
  turn: number;
  currentTurn: Who;
  phase: Phase;
  log: LogEntry[];
  winner: Who | null;
  turnCount: number;
  playerTurnsTaken: number;
  opponentTurnsTaken: number;
  goingFirst: Who;
}

// ─── helpers ───────────────────────────────────────────────────────────────

function addLog(state: GameState, message: string, type: LogEntry["type"]): GameState {
  return { ...state, log: [...state.log, { message, type, timestamp: Date.now() }] };
}

function side(state: GameState, who: Who): SideState {
  return who === "player" ? state.player : state.opponent;
}

function setSide(state: GameState, who: Who, s: SideState): GameState {
  return who === "player" ? { ...state, player: s } : { ...state, opponent: s };
}

export function tribuesRequired(level: number): number {
  if (level <= 4) return 0;
  if (level <= 6) return 1;
  return 2;
}

export function canPlayerAttack(state: GameState): boolean {
  // Cannot attack on the player's very first turn if they went first
  if (state.goingFirst === "player" && state.playerTurnsTaken === 0) return false;
  return true;
}

function checkWin(state: GameState): GameState {
  if (state.player.lp <= 0 && state.winner === null) {
    state = addLog({ ...state, winner: "opponent" }, "Your Life Points hit 0! Opponent wins!", "win");
  }
  if (state.opponent.lp <= 0 && state.winner === null) {
    state = addLog({ ...state, winner: "player" }, "Opponent LP reached 0! You win!", "win");
  }
  return state;
}

function sendToGY(state: GameState, who: Who, card: Card): GameState {
  const s = side(state, who);
  return setSide(state, who, { ...s, graveyard: [...s.graveyard, card] });
}

// Search deck for first matching card and add to hand
function searchDeck(state: GameState, who: Who, predicate: (c: Card) => boolean): GameState {
  const s = side(state, who);
  const idx = s.deck.findIndex(predicate);
  if (idx < 0) return state;
  const found = s.deck[idx];
  const newDeck = s.deck.filter((_, i) => i !== idx);
  state = setSide(state, who, { ...s, deck: newDeck, hand: [...s.hand, found] });
  return addLog(state, `${who === "player" ? "You search" : "Opponent searches"} deck → ${found.name}`, "special");
}

export function destroyMonster(state: GameState, who: Who, zoneIdx: number): GameState {
  const s = side(state, who);
  const slot = s.monsterZones[zoneIdx];
  if (!slot) return state;
  state = addLog(state, `${slot.card.name} is destroyed!`, "destroy");
  state = sendToGY(state, who, slot.card);
  const zones = [...side(state, who).monsterZones];
  zones[zoneIdx] = null;
  state = setSide(state, who, { ...side(state, who), monsterZones: zones });

  // ── Death trigger: Despian Tragedy ──
  if (slot.card.name === "Despian Tragedy" && who === "player") {
    const isBranded = (c: Card) =>
      c.name.includes("Branded") || c.name.includes("Despia") ||
      c.name === "Fallen of Albaz" || c.name === "Aluber the Jester of Despia";
    state = addLog(state, `Despian Tragedy effect! Searching for Despia/Branded card...`, "special");
    state = searchDeck(state, "player", isBranded);
  }

  return state;
}

export function destroyMonsterEMZ(state: GameState, emzIdx: number, owner: Who = "player"): GameState {
  const slot = state.extraMonsterZones[emzIdx];
  if (!slot) return state;
  state = addLog(state, `${slot.card.name} is destroyed in the Extra Monster Zone!`, "destroy");
  state = sendToGY(state, owner, slot.card);
  const emz = [...state.extraMonsterZones];
  emz[emzIdx] = null;
  return { ...state, extraMonsterZones: emz };
}

// ─── initGame ──────────────────────────────────────────────────────────────

function buildSide(deck: Card[], extra: Card[], drawCount = 5): SideState {
  const shuffled = shuffle(deck);
  return {
    lp: 8000,
    deck: shuffled.slice(drawCount),
    hand: shuffled.slice(0, drawCount),
    monsterZones: [null, null, null, null, null],
    spellTrapZones: [null, null, null, null, null],
    fieldZone: null,
    graveyard: [],
    extraDeck: extra,
    banished: [],
    normalSummonUsed: false,
  };
}

export function initGame(goingFirst: Who = "player"): GameState {
  const base: GameState = {
    player: buildSide(makePlayerMainDeck(), makePlayerExtraDeck()),
    opponent: buildSide(makeOpponentMainDeck(), makeOpponentExtraDeck()),
    extraMonsterZones: [null, null],
    turn: 1,
    currentTurn: goingFirst,
    phase: "draw",
    log: [],
    winner: null,
    turnCount: 1,
    playerTurnsTaken: 0,
    opponentTurnsTaken: 0,
    goingFirst,
  };
  const who = goingFirst === "player" ? "You go first!" : "Opponent goes first!";
  return addLog(base, `Duel start! ${who} Both players draw 5 cards.`, "phase");
}

// ─── Draw Phase ────────────────────────────────────────────────────────────

export function drawCard(state: GameState, who: Who): GameState {
  const s = side(state, who);
  if (s.deck.length === 0) {
    const winner = who === "player" ? "opponent" : "player";
    return addLog({ ...state, winner }, `${who === "player" ? "You" : "Opponent"} ran out of cards! Deck Out!`, "win");
  }
  const [drawn, ...remaining] = s.deck;
  state = setSide(state, who, { ...s, deck: remaining, hand: [...s.hand, drawn] });
  return addLog(state, who === "player" ? `Drew: ${drawn.name}.` : `Opponent draws a card.`, "info");
}

// ─── Phase helpers ─────────────────────────────────────────────────────────

const PHASE_NAMES: Record<Phase, string> = {
  draw: "Draw Phase", standby: "Standby Phase",
  main1: "Main Phase 1", battle: "Battle Phase",
  main2: "Main Phase 2", end: "End Phase",
};

export function skipToMain1(state: GameState): GameState {
  if (state.phase === "draw" && state.currentTurn === "player") {
    if (state.playerTurnsTaken > 0 || state.goingFirst !== "player") {
      state = drawCard(state, "player");
    }
    state = { ...state, phase: "main1" };
    state = addLog(state, `→ Main Phase 1`, "phase");
  }
  return state;
}

function endTurn(state: GameState): GameState {
  const who = state.currentTurn;

  // Discard to 6
  let s = side(state, who);
  if (s.hand.length > 6) {
    const discarded = s.hand.slice(6);
    s = { ...s, hand: s.hand.slice(0, 6), graveyard: [...s.graveyard, ...discarded] };
    state = setSide(state, who, s);
    state = addLog(state, `Discarded ${discarded.length} card(s) to hand limit.`, "info");
  }

  // Update turns taken counter
  if (who === "player") {
    state = { ...state, playerTurnsTaken: state.playerTurnsTaken + 1 };
  } else {
    state = { ...state, opponentTurnsTaken: state.opponentTurnsTaken + 1 };
  }

  // Reset summon/attack flags
  const resetSide = (ss: SideState): SideState => ({
    ...ss,
    normalSummonUsed: false,
    monsterZones: ss.monsterZones.map(z => z ? { ...z, summonedThisTurn: false, attackedThisTurn: false } : null),
  });
  state = { ...state, player: resetSide(state.player), opponent: resetSide(state.opponent) };
  const emzReset = state.extraMonsterZones.map(z => z ? { ...z, summonedThisTurn: false, attackedThisTurn: false } : null);
  state = { ...state, extraMonsterZones: emzReset };

  // Switch turns
  const nextWho: Who = who === "player" ? "opponent" : "player";
  const nextTurnCount = state.turnCount + 1;
  const nextTurn = nextWho === "player" ? state.turn + 1 : state.turn;
  state = { ...state, currentTurn: nextWho, phase: "draw", turn: nextTurn, turnCount: nextTurnCount };
  state = addLog(state, `─── Turn ${state.turn} — ${nextWho === "player" ? "Your" : "Opponent's"} Turn ───`, "phase");

  // Draw for new turn (skip draw on very first turn for whoever goes first)
  const isFirstTurnForNext = nextWho === "player" ? state.playerTurnsTaken === 0 : state.opponentTurnsTaken === 0;
  if (!isFirstTurnForNext) {
    state = drawCard(state, nextWho);
  }

  return state;
}

// ─── Normal Summon ─────────────────────────────────────────────────────────

export function normalSummon(
  state: GameState,
  handIdx: number,
  zoneIdx: number,
  tributeZoneIdxs: number[] = [],
  position: CardPosition = "atk"
): GameState {
  const s = side(state, "player");
  if (s.normalSummonUsed) return addLog(state, "Already used your Normal Summon this turn!", "info");
  const card = s.hand[handIdx];
  if (!card || card.cardType !== "monster") return state;

  const required = tribuesRequired(card.level ?? 0);
  if (tributeZoneIdxs.length < required) {
    return addLog(state, `${card.name} requires ${required} tribute(s)!`, "info");
  }

  let newS = { ...s };

  // Process tributes
  for (const ti of tributeZoneIdxs) {
    const slot = newS.monsterZones[ti];
    if (slot) {
      newS = { ...newS, graveyard: [...newS.graveyard, slot.card] };
      const zones = [...newS.monsterZones];
      zones[ti] = null;
      newS = { ...newS, monsterZones: zones };
      state = addLog(setSide(state, "player", newS), `Tributed ${slot.card.name}.`, "info");
      newS = side(state, "player");
    }
  }

  // Place card
  const zones = [...newS.monsterZones];
  zones[zoneIdx] = { card, position, summonedThisTurn: true, attackedThisTurn: false };
  newS = { ...newS, monsterZones: zones, hand: newS.hand.filter((_, i) => i !== handIdx), normalSummonUsed: true };
  state = setSide(state, "player", newS);

  const action = required > 0 ? "Tribute Summoned" : "Normal Summoned";
  state = addLog(state, `${action}: ${card.name} (ATK ${card.atk ?? 0})`, "play");

  // ── Summon trigger: Aluber the Jester of Despia ──
  if (card.name === "Aluber the Jester of Despia" && required === 0) {
    const isBranded = (c: Card) => c.name.includes("Branded") || c.name === "Despian Tragedy";
    const hasBranded = state.player.deck.some(isBranded);
    if (hasBranded) {
      state = addLog(state, `Aluber effect! Searching for a Branded Spell/Trap...`, "special");
      state = searchDeck(state, "player", isBranded);
    }
  }

  return state;
}

// ─── Set monster face-down ─────────────────────────────────────────────────

export function setMonster(state: GameState, handIdx: number, zoneIdx: number): GameState {
  const s = side(state, "player");
  if (s.normalSummonUsed) return addLog(state, "Already used your Normal Summon this turn!", "info");
  const card = s.hand[handIdx];
  if (!card || card.cardType !== "monster") return state;
  if ((card.level ?? 0) > 4) return addLog(state, "Cannot Set a high-level monster without tribute!", "info");
  if (s.monsterZones[zoneIdx]) return addLog(state, "That zone is occupied!", "info");

  const zones = [...s.monsterZones];
  zones[zoneIdx] = { card, position: "facedown", summonedThisTurn: true, attackedThisTurn: false };
  state = setSide(state, "player", { ...s, monsterZones: zones, hand: s.hand.filter((_, i) => i !== handIdx), normalSummonUsed: true });
  return addLog(state, `Set a monster face-down in Defense Position.`, "play");
}

// ─── Set spell/trap ────────────────────────────────────────────────────────

export function setSpellTrap(state: GameState, handIdx: number, zoneIdx: number): GameState {
  const s = side(state, "player");
  const card = s.hand[handIdx];
  if (!card || (card.cardType !== "spell" && card.cardType !== "trap")) return state;
  if (s.spellTrapZones[zoneIdx]) return addLog(state, "That zone is occupied!", "info");

  const zones = [...s.spellTrapZones];
  zones[zoneIdx] = { card, position: "facedown", summonedThisTurn: false, attackedThisTurn: false };
  state = setSide(state, "player", { ...s, spellTrapZones: zones, hand: s.hand.filter((_, i) => i !== handIdx) });
  return addLog(state, `Set ${card.name} face-down.`, "play");
}

// ─── Activate spell from hand ──────────────────────────────────────────────

export function activateSpell(state: GameState, handIdx: number): GameState {
  const s = side(state, "player");
  const card = s.hand[handIdx];
  if (!card) return state;

  state = setSide(state, "player", { ...s, hand: s.hand.filter((_, i) => i !== handIdx), graveyard: [...s.graveyard, card] });
  state = addLog(state, `Activated: ${card.name}`, "play");
  return applySpellEffect(state, card, "player");
}

function applySpellEffect(state: GameState, card: Card, who: Who): GameState {
  const opp: Who = who === "player" ? "opponent" : "player";

  if (card.name === "Raigeki") {
    const oppS = side(state, opp);
    const toDestroy = oppS.monsterZones.flatMap((z, i) => z ? [i] : []);
    for (const i of toDestroy) state = destroyMonster(state, opp, i);
    state = addLog(state, `Raigeki! All opponent monsters destroyed!`, "destroy");
  } else if (card.name === "Dark Hole") {
    for (let i = 0; i < 5; i++) {
      if (state.player.monsterZones[i]) state = destroyMonster(state, "player", i);
      if (state.opponent.monsterZones[i]) state = destroyMonster(state, "opponent", i);
    }
    state = addLog(state, `Dark Hole! All monsters destroyed!`, "destroy");
  } else if (card.name === "Branded Fusion") {
    state = activateBrandedFusion(state);
  } else if (card.name === "Branded in Red") {
    state = activateBrandedInRed(state);
  } else if (card.name === "Fissure") {
    const oppS = side(state, opp);
    let lowestIdx = -1, lowestATK = Infinity;
    oppS.monsterZones.forEach((z, i) => {
      if (z && z.position === "atk" && (z.card.atk ?? 0) < lowestATK) {
        lowestATK = z.card.atk ?? 0; lowestIdx = i;
      }
    });
    if (lowestIdx >= 0) state = destroyMonster(state, opp, lowestIdx);
    else state = addLog(state, "No valid target for Fissure.", "info");
  }

  return state;
}

function activateBrandedFusion(state: GameState): GameState {
  const mjIdx = state.player.extraDeck.findIndex(c => c.name === "Mirrorjade the Iceblade Dragon");
  if (mjIdx < 0) return addLog(state, "No Mirrorjade available in Extra Deck!", "info");

  const albazIdx = state.player.deck.findIndex(c => c.name === "Fallen of Albaz");
  if (albazIdx < 0) return addLog(state, "No Fallen of Albaz in Deck (Branded Fusion needs materials)!", "info");

  const mirrorjade = state.player.extraDeck[mjIdx];
  const albaz = state.player.deck[albazIdx];

  // Find a second DARK material from deck
  const darkIdx = state.player.deck.findIndex((c, i) => i !== albazIdx && c.cardType === "monster" && c.attribute === "DARK");
  const material2 = darkIdx >= 0 ? state.player.deck[darkIdx] : null;

  if (!material2) return addLog(state, "No second DARK monster material in Deck for Branded Fusion!", "info");

  let newExtra = state.player.extraDeck.filter((_, i) => i !== mjIdx);
  let newDeck = state.player.deck.filter(c => c.uid !== albaz.uid && c.uid !== material2.uid);
  const newGY = [...state.player.graveyard, albaz, material2];

  state = { ...state, player: { ...state.player, extraDeck: newExtra, deck: newDeck, graveyard: newGY } };

  // Place Mirrorjade: EMZ first, then main monster zone
  const emzFree = state.extraMonsterZones.findIndex(z => z === null);
  const monFree = state.player.monsterZones.findIndex(z => z === null);
  const mjSlot: FieldSlot = { card: mirrorjade, position: "atk", summonedThisTurn: true, attackedThisTurn: false };

  if (emzFree >= 0) {
    const emz = [...state.extraMonsterZones];
    emz[emzFree] = mjSlot;
    state = { ...state, extraMonsterZones: emz };
  } else if (monFree >= 0) {
    const zones = [...state.player.monsterZones];
    zones[monFree] = mjSlot;
    state = { ...state, player: { ...state.player, monsterZones: zones } };
  } else {
    return addLog(state, "No zone available for Mirrorjade!", "info");
  }

  state = addLog(state, `Fusion Summon: ${mirrorjade.name} (ATK ${mirrorjade.atk})!`, "special");
  state = addLog(state, `Materials → GY: ${albaz.name} + ${material2.name}`, "info");
  return state;
}

function activateBrandedInRed(state: GameState): GameState {
  // Fusion Summon from Extra Deck using GY monsters as material, or revive from GY
  const mjInExtra = state.player.extraDeck.find(c => c.name === "Mirrorjade the Iceblade Dragon");
  const mjInGY = state.player.graveyard.find(c => c.name === "Mirrorjade the Iceblade Dragon");

  if (mjInGY) {
    // Special Summon from GY
    const emzFree = state.extraMonsterZones.findIndex(z => z === null);
    const monFree = state.player.monsterZones.findIndex(z => z === null);
    const mjSlot: FieldSlot = { card: mjInGY, position: "atk", summonedThisTurn: true, attackedThisTurn: false };
    const newGY = state.player.graveyard.filter(c => c.uid !== mjInGY.uid);

    if (emzFree >= 0) {
      const emz = [...state.extraMonsterZones];
      emz[emzFree] = mjSlot;
      state = { ...state, extraMonsterZones: emz, player: { ...state.player, graveyard: newGY } };
    } else if (monFree >= 0) {
      const zones = [...state.player.monsterZones];
      zones[monFree] = mjSlot;
      state = { ...state, player: { ...state.player, monsterZones: zones, graveyard: newGY } };
    } else {
      return addLog(state, "No zone to Special Summon to!", "info");
    }
    return addLog(state, `Branded in Red: Special Summon ${mjInGY.name} from GY! (ATK ${mjInGY.atk})`, "special");
  } else if (mjInExtra) {
    // Try Fusion Summon from GY materials
    const albazInGY = state.player.graveyard.find(c => c.name === "Fallen of Albaz");
    const darkInGY = state.player.graveyard.find(c => c.cardType === "monster" && c.attribute === "DARK" && c.name !== "Fallen of Albaz");
    if (!albazInGY) return addLog(state, "No Fallen of Albaz in GY for Branded in Red!", "info");
    if (!darkInGY) return addLog(state, "No second DARK material in GY for Branded in Red!", "info");

    const newGY = state.player.graveyard.filter(c => c.uid !== albazInGY.uid && c.uid !== darkInGY.uid);
    const newExtra = state.player.extraDeck.filter(c => c.uid !== mjInExtra.uid);

    state = { ...state, player: { ...state.player, graveyard: newGY, extraDeck: newExtra } };

    const emzFree = state.extraMonsterZones.findIndex(z => z === null);
    const monFree = state.player.monsterZones.findIndex(z => z === null);
    const mjSlot: FieldSlot = { card: mjInExtra, position: "atk", summonedThisTurn: true, attackedThisTurn: false };

    if (emzFree >= 0) {
      const emz = [...state.extraMonsterZones];
      emz[emzFree] = mjSlot;
      state = { ...state, extraMonsterZones: emz };
    } else if (monFree >= 0) {
      const zones = [...state.player.monsterZones];
      zones[monFree] = mjSlot;
      state = { ...state, player: { ...state.player, monsterZones: zones } };
    } else return addLog(state, "No zone available!", "info");

    state = addLog(state, `Branded in Red: Fusion Summon ${mjInExtra.name}! (ATK ${mjInExtra.atk})`, "special");
    state = addLog(state, `Materials from GY: ${albazInGY.name} + ${darkInGY.name}`, "info");
    return state;
  }

  return addLog(state, "No valid targets for Branded in Red!", "info");
}

// ─── Activate set spell/trap from field ────────────────────────────────────

export function activateSetCard(state: GameState, who: Who, zoneIdx: number): GameState {
  const s = side(state, who);
  const slot = s.spellTrapZones[zoneIdx];
  if (!slot || slot.position !== "facedown") return state;

  const card = slot.card;
  const zones = [...s.spellTrapZones];
  zones[zoneIdx] = null;
  state = setSide(state, who, { ...s, spellTrapZones: zones, graveyard: [...s.graveyard, card] });
  state = addLog(state, `${who === "player" ? "Activated" : "Opponent activates"} set: ${card.name}`, "play");
  return applySpellEffect(state, card, who);
}

// ─── Battle ────────────────────────────────────────────────────────────────

export type AttackTarget =
  | { type: "monster"; zoneIdx: number }
  | { type: "emz"; emzIdx: number }
  | { type: "direct" };

export function declareAttack(
  state: GameState,
  attackerZoneIdx: number,
  attackerIsEMZ: boolean,
  target: AttackTarget
): GameState {
  if (state.phase !== "battle") return addLog(state, "Can only attack during Battle Phase!", "info");
  if (!canPlayerAttack(state)) return addLog(state, "Cannot attack on your first turn!", "info");

  const attackerSlot = attackerIsEMZ
    ? state.extraMonsterZones[attackerZoneIdx]
    : state.player.monsterZones[attackerZoneIdx];

  if (!attackerSlot) return state;
  if (attackerSlot.position !== "atk") return addLog(state, "Only ATK position monsters can attack!", "info");
  if (attackerSlot.attackedThisTurn) return addLog(state, `${attackerSlot.card.name} already attacked!`, "info");

  const attackerATK = attackerSlot.card.atk ?? 0;
  state = addLog(state, `${attackerSlot.card.name} attacks! (ATK ${attackerATK})`, "attack");

  // Mark attacked
  if (attackerIsEMZ) {
    const emz = [...state.extraMonsterZones];
    emz[attackerZoneIdx] = { ...attackerSlot, attackedThisTurn: true };
    state = { ...state, extraMonsterZones: emz };
  } else {
    const zones = [...state.player.monsterZones];
    zones[attackerZoneIdx] = { ...attackerSlot, attackedThisTurn: true };
    state = { ...state, player: { ...state.player, monsterZones: zones } };
  }

  if (target.type === "direct") {
    const oppS = state.opponent;
    if (oppS.monsterZones.some(z => z !== null)) {
      return addLog(state, "Cannot attack directly while opponent controls monsters!", "info");
    }
    const dmg = attackerATK;
    const newLP = Math.max(0, oppS.lp - dmg);
    state = { ...state, opponent: { ...oppS, lp: newLP } };
    state = addLog(state, `Direct attack! Opponent takes ${dmg} damage! (LP: ${newLP})`, "damage");
    return checkWin(state);
  }

  if (target.type === "emz") {
    const defSlot = state.extraMonsterZones[target.emzIdx];
    if (!defSlot) return state;
    return resolveBattle(state, attackerATK, attackerIsEMZ, attackerZoneIdx, defSlot, "opp-emz", target.emzIdx);
  }

  const defSlot = state.opponent.monsterZones[target.zoneIdx];
  if (!defSlot) return state;
  return resolveBattle(state, attackerATK, attackerIsEMZ, attackerZoneIdx, defSlot, "opp-mon", target.zoneIdx);
}

function resolveBattle(
  state: GameState,
  attackerATK: number,
  attackerIsEMZ: boolean,
  attackerZoneIdx: number,
  defSlot: FieldSlot,
  defType: "opp-mon" | "opp-emz",
  defIdx: number
): GameState {
  const isDefPos = defSlot.position !== "atk";
  const defStat = isDefPos ? (defSlot.card.def ?? 0) : (defSlot.card.atk ?? 0);

  if (defSlot.position === "facedown") {
    if (defType === "opp-mon") {
      const zones = [...state.opponent.monsterZones];
      zones[defIdx] = { ...defSlot, position: "def" };
      state = { ...state, opponent: { ...state.opponent, monsterZones: zones } };
    }
    state = addLog(state, `Flip! ${defSlot.card.name} revealed (DEF ${defSlot.card.def ?? 0})`, "info");
  }

  state = addLog(state, `${attackerATK} vs ${defStat} ${isDefPos ? "DEF" : "ATK"}`, "attack");

  const destroyDef = () => {
    if (defType === "opp-mon") return destroyMonster(state, "opponent", defIdx);
    return destroyMonsterEMZ(state, defIdx, "opponent");
  };
  const destroyAtk = () => {
    if (attackerIsEMZ) return destroyMonsterEMZ(state, attackerZoneIdx, "player");
    return destroyMonster(state, "player", attackerZoneIdx);
  };

  if (!isDefPos) {
    if (attackerATK > defStat) {
      const diff = attackerATK - defStat;
      const newLP = Math.max(0, state.opponent.lp - diff);
      state = destroyDef();
      state = { ...state, opponent: { ...state.opponent, lp: newLP } };
      state = addLog(state, `${defSlot.card.name} destroyed! Opponent takes ${diff} damage (LP: ${newLP})`, "damage");
    } else if (attackerATK < defStat) {
      const diff = defStat - attackerATK;
      const newLP = Math.max(0, state.player.lp - diff);
      state = destroyAtk();
      state = { ...state, player: { ...state.player, lp: newLP } };
      state = addLog(state, `Your monster overpowered! You take ${diff} damage (LP: ${newLP})`, "damage");
    } else {
      state = destroyDef();
      state = destroyAtk();
      state = addLog(state, `Equal strength — both monsters destroyed!`, "destroy");
    }
  } else {
    if (attackerATK > defStat) {
      state = destroyDef();
      state = addLog(state, `${defSlot.card.name} destroyed (DEF battle — no damage)`, "destroy");
    } else if (attackerATK < defStat) {
      const diff = defStat - attackerATK;
      const newLP = Math.max(0, state.player.lp - diff);
      state = { ...state, player: { ...state.player, lp: newLP } };
      state = addLog(state, `Attack repelled! You take ${diff} damage (LP: ${newLP})`, "damage");
    } else {
      state = addLog(state, `Stalemate — neither monster destroyed.`, "info");
    }
  }

  return checkWin(state);
}

// ─── Phase navigation ──────────────────────────────────────────────────────

export function goToBattlePhase(state: GameState): GameState {
  if (state.phase !== "main1" && state.phase !== "main2") return state;
  state = { ...state, phase: "battle" };
  return addLog(state, `→ Battle Phase`, "phase");
}

export function goToMain2(state: GameState): GameState {
  if (state.phase !== "battle") return state;
  state = { ...state, phase: "main2" };
  return addLog(state, `→ Main Phase 2`, "phase");
}

export function playerEndTurn(state: GameState): GameState {
  return endTurn(state);
}

// ─── Opponent AI ───────────────────────────────────────────────────────────

export function opponentDoTurn(state: GameState): GameState {
  if (state.currentTurn !== "opponent") return state;

  const oppCanAttack = !(state.goingFirst === "opponent" && state.opponentTurnsTaken === 0);

  // ── Draw phase (already done in endTurn unless very first turn)
  state = { ...state, phase: "main1" };
  state = addLog(state, `→ Opponent Main Phase 1`, "phase");

  // ── Activate spells from hand
  let oppS = state.opponent;
  for (let i = oppS.hand.length - 1; i >= 0; i--) {
    const card = oppS.hand[i];
    if (card.cardType === "spell") {
      const newHand = oppS.hand.filter((_, j) => j !== i);
      state = { ...state, opponent: { ...state.opponent, hand: newHand, graveyard: [...state.opponent.graveyard, card] } };
      state = addLog(state, `Opponent activates ${card.name}!`, "play");
      state = applySpellEffect(state, card, "opponent");
      if (state.winner) return endTurn(state);
      oppS = state.opponent;
    }
  }

  // ── Try Normal Summon
  oppS = state.opponent;
  const monstersOnField = oppS.monsterZones.filter(Boolean).length;
  const candidates = oppS.hand
    .map((card, i) => ({ card, i }))
    .filter(({ card }) => {
      if (card.cardType !== "monster") return false;
      const req = tribuesRequired(card.level ?? 0);
      return req <= monstersOnField;
    })
    .sort((a, b) => (b.card.atk ?? 0) - (a.card.atk ?? 0));

  if (candidates.length > 0 && !oppS.normalSummonUsed) {
    const { card, i } = candidates[0];
    const required = tribuesRequired(card.level ?? 0);

    // Tribute
    const tributeTargets = oppS.monsterZones
      .map((z, idx) => z ? idx : -1).filter(x => x >= 0).slice(0, required);
    for (const ti of tributeTargets) {
      const slot = state.opponent.monsterZones[ti];
      if (slot) {
        state = addLog(state, `Opponent tributes ${slot.card.name}.`, "info");
        const zones = [...state.opponent.monsterZones];
        zones[ti] = null;
        state = { ...state, opponent: { ...state.opponent, monsterZones: zones, graveyard: [...state.opponent.graveyard, slot.card] } };
      }
    }

    // Find free zone
    const freeZone = state.opponent.monsterZones.findIndex(z => z === null);
    if (freeZone >= 0) {
      const zones = [...state.opponent.monsterZones];
      zones[freeZone] = { card, position: "atk", summonedThisTurn: true, attackedThisTurn: false };
      const newHand = state.opponent.hand.filter((_, idx) => idx !== i);
      state = { ...state, opponent: { ...state.opponent, monsterZones: zones, hand: newHand, normalSummonUsed: true } };
      state = addLog(state, `Opponent Normal Summons ${card.name} (ATK ${card.atk ?? 0}).`, "play");

      // ── Trap Hole check: if player has Trap Hole set and monster ATK >= 1000
      if ((card.atk ?? 0) >= 1000) {
        const trapHoleIdx = state.player.spellTrapZones.findIndex(z => z?.card.name === "Trap Hole" && z.position === "facedown");
        if (trapHoleIdx >= 0) {
          state = addLog(state, `Trap Hole activates! ${card.name} is destroyed!`, "negate");
          state = activateSetCard(state, "player", trapHoleIdx);
          // Card was already removed from field by applySpellEffect... 
          // Actually Trap Hole doesn't have an effect body in applySpellEffect yet
          // Let's destroy the just-summoned monster
          const justSummonedZone = state.opponent.monsterZones.findIndex(z => z?.card.uid === card.uid);
          if (justSummonedZone >= 0) state = destroyMonster(state, "opponent", justSummonedZone);
        }
      }
    }
    oppS = state.opponent;
  }

  // ── Set traps from hand
  oppS = state.opponent;
  for (let i = oppS.hand.length - 1; i >= 0; i--) {
    const card = oppS.hand[i];
    if (card.cardType === "trap") {
      const freeSTZone = oppS.spellTrapZones.findIndex(z => z === null);
      if (freeSTZone >= 0) {
        const stZones = [...oppS.spellTrapZones];
        stZones[freeSTZone] = { card, position: "facedown", summonedThisTurn: false, attackedThisTurn: false };
        oppS = { ...oppS, hand: oppS.hand.filter((_, j) => j !== i), spellTrapZones: stZones };
        state = { ...state, opponent: oppS };
        state = addLog(state, `Opponent sets a card face-down.`, "info");
      }
    }
  }

  if (state.winner) return endTurn(state);

  // ── Battle Phase
  if (oppCanAttack) {
    state = { ...state, phase: "battle" };
    state = addLog(state, `→ Opponent Battle Phase`, "phase");
    oppS = state.opponent;

    const attackers = oppS.monsterZones
      .map((z, idx) => ({ slot: z, idx }))
      .filter(({ slot }) => slot && slot.position === "atk" && !slot.summonedThisTurn)
      .sort((a, b) => (b.slot!.card.atk ?? 0) - (a.slot!.card.atk ?? 0));

    for (const { slot, idx } of attackers) {
      if (state.winner) break;
      if (!slot) continue;

      const zones = [...state.opponent.monsterZones];
      zones[idx] = { ...slot, attackedThisTurn: true };
      state = { ...state, opponent: { ...state.opponent, monsterZones: zones } };

      const playerMonsters = [
        ...state.player.monsterZones.map((z, i) => z ? { slot: z, i, isEMZ: false } : null).filter(Boolean),
        ...state.extraMonsterZones.map((z, i) => z ? { slot: z, i, isEMZ: true } : null).filter(Boolean),
      ] as { slot: FieldSlot; i: number; isEMZ: boolean }[];

      if (playerMonsters.length === 0) {
        // Direct attack
        const dmg = slot.card.atk ?? 0;
        const newLP = Math.max(0, state.player.lp - dmg);
        state = { ...state, player: { ...state.player, lp: newLP } };
        state = addLog(state, `${slot.card.name} attacks directly! You take ${dmg} damage! (LP: ${newLP})`, "damage");
        state = checkWin(state);
      } else {
        // Attack weakest by ATK
        const target = [...playerMonsters].sort((a, b) => {
          const as_ = a.slot.position !== "atk" ? (a.slot.card.def ?? 0) : (a.slot.card.atk ?? 0);
          const bs_ = b.slot.position !== "atk" ? (b.slot.card.def ?? 0) : (b.slot.card.atk ?? 0);
          return as_ - bs_;
        })[0];

        state = addLog(state, `${slot.card.name} attacks ${target.slot.card.name}!`, "attack");
        const isDefPos = target.slot.position !== "atk";
        const defStat = isDefPos ? (target.slot.card.def ?? 0) : (target.slot.card.atk ?? 0);
        const attATK = slot.card.atk ?? 0;

        if (!isDefPos) {
          if (attATK > defStat) {
            const diff = attATK - defStat;
            const newLP = Math.max(0, state.player.lp - diff);
            if (target.isEMZ) state = destroyMonsterEMZ(state, target.i, "player");
            else state = destroyMonster(state, "player", target.i);
            state = { ...state, player: { ...state.player, lp: newLP } };
            state = addLog(state, `${target.slot.card.name} destroyed! You take ${diff} damage (LP: ${newLP})`, "damage");
          } else if (attATK < defStat) {
            const diff = defStat - attATK;
            const newLP = Math.max(0, state.opponent.lp - diff);
            const oppZones2 = [...state.opponent.monsterZones];
            oppZones2[idx] = null;
            state = { ...state, opponent: { ...state.opponent, monsterZones: oppZones2, lp: newLP, graveyard: [...state.opponent.graveyard, slot.card] } };
            state = addLog(state, `${slot.card.name} destroyed! Opponent takes ${diff} damage (LP: ${newLP})`, "damage");
          } else {
            if (target.isEMZ) state = destroyMonsterEMZ(state, target.i, "player");
            else state = destroyMonster(state, "player", target.i);
            state = destroyMonster(state, "opponent", idx);
            state = addLog(state, `Both destroyed!`, "destroy");
          }
        } else {
          if (attATK > defStat) {
            if (target.isEMZ) state = destroyMonsterEMZ(state, target.i, "player");
            else state = destroyMonster(state, "player", target.i);
            state = addLog(state, `${target.slot.card.name} destroyed (DEF battle)`, "destroy");
          } else if (attATK < defStat) {
            const diff = defStat - attATK;
            const newLP = Math.max(0, state.opponent.lp - diff);
            state = { ...state, opponent: { ...state.opponent, lp: newLP } };
            state = addLog(state, `Defense wall repels attack! Opp takes ${diff} (LP: ${newLP})`, "damage");
          }
        }
        state = checkWin(state);
      }
    }
  }

  return endTurn(state);
}
