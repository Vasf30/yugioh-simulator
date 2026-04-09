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
  monsterZones: (FieldSlot | null)[];   // 5 main zones
  spellTrapZones: (FieldSlot | null)[]; // 5 s/t zones
  fieldZone: FieldSlot | null;
  graveyard: Card[];
  extraDeck: Card[];
  banished: Card[];
  normalSummonUsed: boolean;
}

export interface GameState {
  player: SideState;
  opponent: SideState;
  extraMonsterZones: (FieldSlot | null)[]; // 2 shared EMZ
  turn: number;
  currentTurn: Who;
  phase: Phase;
  log: LogEntry[];
  winner: Who | null;
  turnCount: number;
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

function freeMonsterZones(s: SideState): number[] {
  return s.monsterZones.reduce<number[]>((acc, z, i) => (z === null ? [...acc, i] : acc), []);
}

function freeSTZones(s: SideState): number[] {
  return s.spellTrapZones.reduce<number[]>((acc, z, i) => (z === null ? [...acc, i] : acc), []);
}

function freeEMZIndices(state: GameState): number[] {
  return state.extraMonsterZones.reduce<number[]>((acc, z, i) => (z === null ? [...acc, i] : acc), []);
}

export function tribuesRequired(level: number): number {
  if (level <= 4) return 0;
  if (level <= 6) return 1;
  return 2;
}

function checkWin(state: GameState): GameState {
  if (state.player.lp <= 0 && state.winner === null) {
    state = addLog({ ...state, winner: "opponent" }, "Your Life Points hit 0! Opponent wins!", "win");
  }
  if (state.opponent.lp <= 0 && state.winner === null) {
    state = addLog({ ...state, winner: "player" }, "Opponent's Life Points hit 0! You win!", "win");
  }
  return state;
}

function sendToGY(state: GameState, who: Who, slot: FieldSlot): GameState {
  let s = { ...side(state, who) };
  s = { ...s, graveyard: [...s.graveyard, slot.card] };
  return setSide(state, who, s);
}

export function destroyMonster(state: GameState, who: Who, zoneIdx: number): GameState {
  const s = side(state, who);
  const slot = s.monsterZones[zoneIdx];
  if (!slot) return state;
  state = addLog(state, `${slot.card.name} is destroyed!`, "destroy");
  state = sendToGY(state, who, slot);
  const zones = [...side(state, who).monsterZones];
  zones[zoneIdx] = null;
  return setSide(state, who, { ...side(state, who), monsterZones: zones });
}

export function destroyMonsterEMZ(state: GameState, emzIdx: number): GameState {
  const slot = state.extraMonsterZones[emzIdx];
  if (!slot) return state;
  // determine owner — for simplicity track as player-owned for now
  state = addLog(state, `${slot.card.name} is destroyed in the Extra Monster Zone!`, "destroy");
  const s = { ...state.player, graveyard: [...state.player.graveyard, slot.card] };
  const emz = [...state.extraMonsterZones];
  emz[emzIdx] = null;
  return { ...state, player: s, extraMonsterZones: emz };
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

export function initGame(): GameState {
  const base: GameState = {
    player: buildSide(makePlayerMainDeck(), makePlayerExtraDeck()),
    opponent: buildSide(makeOpponentMainDeck(), makeOpponentExtraDeck()),
    extraMonsterZones: [null, null],
    turn: 1,
    currentTurn: "player",
    phase: "draw",
    log: [],
    winner: null,
    turnCount: 1,
  };
  // Auto-run draw phase on turn 1 for player (no draw on very first turn)
  return addLog(base, "Duel start! Both players draw 5 cards. Your turn! Phase: Draw", "phase");
}

// ─── Draw Phase ────────────────────────────────────────────────────────────

export function drawCard(state: GameState, who: Who): GameState {
  const s = side(state, who);
  if (s.deck.length === 0) {
    const winner = who === "player" ? "opponent" : "player";
    return addLog({ ...state, winner }, `${who === "player" ? "You" : "Opponent"} has no cards to draw! Deck Out!`, "win");
  }
  const [drawn, ...remaining] = s.deck;
  const newS = { ...s, deck: remaining, hand: [...s.hand, drawn] };
  state = setSide(state, who, newS);
  if (who === "player") {
    state = addLog(state, `Drew: ${drawn.name}.`, "info");
  } else {
    state = addLog(state, `Opponent draws a card.`, "info");
  }
  return state;
}

// ─── Phase transition ──────────────────────────────────────────────────────

const PHASE_NAMES: Record<Phase, string> = {
  draw: "Draw Phase", standby: "Standby Phase",
  main1: "Main Phase 1", battle: "Battle Phase",
  main2: "Main Phase 2", end: "End Phase",
};

export function advancePhase(state: GameState): GameState {
  const order: Phase[] = ["draw", "standby", "main1", "battle", "main2", "end"];
  const idx = order.indexOf(state.phase);
  if (idx >= order.length - 1) {
    return endTurn(state);
  }
  const next = order[idx + 1];
  state = { ...state, phase: next };
  state = addLog(state, `→ ${PHASE_NAMES[next]}`, "phase");
  if (next === "draw" && state.currentTurn === "player") {
    state = drawCard(state, "player");
  }
  return state;
}

function endTurn(state: GameState): GameState {
  // discard to 6
  let s = side(state, state.currentTurn);
  if (s.hand.length > 6) {
    const discarded = s.hand.slice(6);
    s = { ...s, hand: s.hand.slice(0, 6), graveyard: [...s.graveyard, ...discarded] };
    state = setSide(state, state.currentTurn, s);
    state = addLog(state, `Discarded ${discarded.length} card(s) to reach hand limit.`, "info");
  }

  // reset summon flags and attack flags
  const resetSide = (ss: SideState): SideState => ({
    ...ss,
    normalSummonUsed: false,
    monsterZones: ss.monsterZones.map(z => z ? { ...z, summonedThisTurn: false, attackedThisTurn: false } : null),
  });
  state = { ...state, player: resetSide(state.player), opponent: resetSide(state.opponent) };

  // switch turn
  const nextWho: Who = state.currentTurn === "player" ? "opponent" : "player";
  const nextTurnCount = state.turnCount + 1;
  const nextTurn = nextWho === "player" ? state.turn + 1 : state.turn;
  state = {
    ...state,
    currentTurn: nextWho,
    phase: "draw",
    turn: nextTurn,
    turnCount: nextTurnCount,
  };
  state = addLog(state, `─── Turn ${state.turn} — ${nextWho === "player" ? "Your" : "Opponent's"} Turn ───`, "phase");

  if (nextWho === "opponent") {
    state = drawCard(state, "opponent");
  } else {
    state = drawCard(state, "player");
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

  // Validate tributes
  if (tributeZoneIdxs.length < required) {
    return addLog(state, `${card.name} needs ${required} tribute(s)!`, "info");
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

  // Place in zone
  const zones = [...newS.monsterZones];
  zones[zoneIdx] = { card, position, summonedThisTurn: true, attackedThisTurn: false };
  const newHand = newS.hand.filter((_, i) => i !== handIdx);
  newS = { ...newS, monsterZones: zones, hand: newHand, normalSummonUsed: true };
  state = setSide(state, "player", newS);
  const action = required > 0 ? "Tribute Summoned" : "Normal Summoned";
  state = addLog(state, `${action}: ${card.name} (ATK ${card.atk ?? 0})`, "play");
  return state;
}

// ─── Set monster ───────────────────────────────────────────────────────────

export function setMonster(state: GameState, handIdx: number, zoneIdx: number): GameState {
  const s = side(state, "player");
  if (s.normalSummonUsed) return addLog(state, "Already used your Normal Summon this turn!", "info");
  const card = s.hand[handIdx];
  if (!card || card.cardType !== "monster") return state;
  if ((card.level ?? 0) > 4) return addLog(state, "Cannot Set a high-level monster without tribute!", "info");

  const zones = [...s.monsterZones];
  zones[zoneIdx] = { card, position: "facedown", summonedThisTurn: true, attackedThisTurn: false };
  const newHand = s.hand.filter((_, i) => i !== handIdx);
  const newS = { ...s, monsterZones: zones, hand: newHand, normalSummonUsed: true };
  state = setSide(state, "player", newS);
  return addLog(state, `Set a monster in Defense Position.`, "play");
}

// ─── Set spell/trap ────────────────────────────────────────────────────────

export function setSpellTrap(state: GameState, handIdx: number, zoneIdx: number): GameState {
  const s = side(state, "player");
  const card = s.hand[handIdx];
  if (!card || (card.cardType !== "spell" && card.cardType !== "trap")) return state;

  const zones = [...s.spellTrapZones];
  zones[zoneIdx] = { card, position: "facedown", summonedThisTurn: false, attackedThisTurn: false };
  const newHand = s.hand.filter((_, i) => i !== handIdx);
  const newS = { ...s, spellTrapZones: zones, hand: newHand };
  state = setSide(state, "player", newS);
  return addLog(state, `Set ${card.name} face-down.`, "play");
}

// ─── Activate spell ────────────────────────────────────────────────────────

export function activateSpell(state: GameState, handIdx: number): GameState {
  const s = side(state, "player");
  const card = s.hand[handIdx];
  if (!card) return state;

  const newHand = s.hand.filter((_, i) => i !== handIdx);
  let newS = { ...s, hand: newHand, graveyard: [...s.graveyard, card] };
  state = setSide(state, "player", newS);
  state = addLog(state, `Activated: ${card.name}`, "play");

  // Handle specific card effects
  if (card.name === "Raigeki") {
    const oppS = side(state, "opponent");
    const destroyed: string[] = [];
    const newZones = oppS.monsterZones.map(z => {
      if (z) { destroyed.push(z.card.name); return null; }
      return z;
    });
    const newGY = [...oppS.graveyard, ...oppS.monsterZones.flatMap(z => z ? [z.card] : [])];
    state = setSide(state, "opponent", { ...oppS, monsterZones: newZones, graveyard: newGY });
    if (destroyed.length) state = addLog(state, `Raigeki destroyed: ${destroyed.join(", ")}`, "destroy");
  } else if (card.name === "Dark Hole") {
    for (let i = 0; i < 5; i++) {
      if (state.player.monsterZones[i]) state = destroyMonster(state, "player", i);
      if (state.opponent.monsterZones[i]) state = destroyMonster(state, "opponent", i);
    }
  } else if (card.name === "Branded Fusion") {
    state = activateBrandedFusion(state);
  } else if (card.name === "Fissure") {
    // Destroy lowest ATK monster opponent controls
    const oppS = side(state, "opponent");
    let lowestIdx = -1, lowestATK = Infinity;
    oppS.monsterZones.forEach((z, i) => {
      if (z && z.position === "atk" && (z.card.atk ?? 0) < lowestATK) {
        lowestATK = z.card.atk ?? 0; lowestIdx = i;
      }
    });
    if (lowestIdx >= 0) state = destroyMonster(state, "opponent", lowestIdx);
    else state = addLog(state, "No valid target for Fissure.", "info");
  }

  return state;
}

function activateBrandedFusion(state: GameState): GameState {
  // Find Mirrorjade in player's extra deck
  const mjIdx = state.player.extraDeck.findIndex(c => c.name === "Mirrorjade the Iceblade Dragon");
  if (mjIdx < 0) return addLog(state, "No Mirrorjade in Extra Deck!", "info");

  // Find Albaz in deck (or any DARK monster)
  const albazIdx = state.player.deck.findIndex(c => c.name === "Fallen of Albaz");
  if (albazIdx < 0) return addLog(state, "No materials in Deck for Branded Fusion!", "info");

  const mirrorjade = state.player.extraDeck[mjIdx];
  const albaz = state.player.deck[albazIdx];

  // Find any DARK monster in deck as 2nd material
  const darkIdx = state.player.deck.findIndex((c, i) => i !== albazIdx && c.cardType === "monster" && c.attribute === "DARK");
  const material2 = darkIdx >= 0 ? state.player.deck[darkIdx] : null;

  // Remove from extra deck and deck
  let newExtra = state.player.extraDeck.filter((_, i) => i !== mjIdx);
  let newDeck = state.player.deck.filter((_, i) => i !== albazIdx);
  if (material2 && darkIdx >= 0) {
    newDeck = newDeck.filter(c => c.uid !== material2.uid);
  }

  // Send to GY
  let newGY = [...state.player.graveyard, albaz];
  if (material2) newGY = [...newGY, material2];

  // Find a free zone (EMZ first, then main monster zone)
  const emzFree = state.extraMonsterZones.findIndex(z => z === null);
  const monFree = state.player.monsterZones.findIndex(z => z === null);

  let newState = {
    ...state,
    player: { ...state.player, extraDeck: newExtra, deck: newDeck, graveyard: newGY },
  };

  const mjSlot: FieldSlot = { card: mirrorjade, position: "atk", summonedThisTurn: true, attackedThisTurn: false };

  if (emzFree >= 0) {
    const emz = [...newState.extraMonsterZones];
    emz[emzFree] = mjSlot;
    newState = { ...newState, extraMonsterZones: emz };
    newState = addLog(newState, `Fusion Summoned: ${mirrorjade.name} to Extra Monster Zone! (ATK ${mirrorjade.atk})`, "special");
  } else if (monFree >= 0) {
    const zones = [...newState.player.monsterZones];
    zones[monFree] = mjSlot;
    newState = { ...newState, player: { ...newState.player, monsterZones: zones } };
    newState = addLog(newState, `Fusion Summoned: ${mirrorjade.name}! (ATK ${mirrorjade.atk})`, "special");
  } else {
    return addLog(state, "No zone available for Mirrorjade!", "info");
  }

  const matNames = [albaz.name, material2?.name].filter(Boolean).join(" + ");
  newState = addLog(newState, `Materials sent to GY: ${matNames}`, "info");
  return newState;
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

  // Get attacker slot
  let attackerSlot: FieldSlot | null = null;
  if (attackerIsEMZ) {
    attackerSlot = state.extraMonsterZones[attackerZoneIdx];
  } else {
    attackerSlot = state.player.monsterZones[attackerZoneIdx];
  }
  if (!attackerSlot) return state;
  if (attackerSlot.position !== "atk") return addLog(state, "Only ATK position monsters can attack!", "info");
  if (attackerSlot.attackedThisTurn) return addLog(state, `${attackerSlot.card.name} already attacked this turn!`, "info");
  if (attackerSlot.summonedThisTurn && attackerSlot.card.cardType === "monster") {
    // Allow attack if special summoned via fusion, restrict only normal summoned
    // Check if it was a regular monster normal summoned
    // Simplified: allow all to attack (special summons may attack)
  }

  const attackerATK = attackerSlot.card.atk ?? 0;
  state = addLog(state, `${attackerSlot.card.name} declares attack!`, "attack");

  // Mark as attacked
  const markAttacked = (slot: FieldSlot): FieldSlot => ({ ...slot, attackedThisTurn: true });
  if (attackerIsEMZ) {
    const emz = [...state.extraMonsterZones];
    emz[attackerZoneIdx] = markAttacked(attackerSlot);
    state = { ...state, extraMonsterZones: emz };
  } else {
    const zones = [...state.player.monsterZones];
    zones[attackerZoneIdx] = markAttacked(attackerSlot);
    state = { ...state, player: { ...state.player, monsterZones: zones } };
  }

  if (target.type === "direct") {
    const oppS = side(state, "opponent");
    const hasMonsters = oppS.monsterZones.some(z => z !== null);
    if (hasMonsters) return addLog(state, "Cannot attack directly while opponent controls monsters!", "info");
    const newLP = oppS.lp - attackerATK;
    state = setSide(state, "opponent", { ...oppS, lp: Math.max(0, newLP) });
    state = addLog(state, `Direct attack! Opponent takes ${attackerATK} damage! (LP: ${Math.max(0, newLP)})`, "damage");
    return checkWin(state);
  }

  if (target.type === "emz") {
    const defSlot = state.extraMonsterZones[target.emzIdx];
    if (!defSlot) return state;
    return resolveBattle(state, attackerATK, attackerIsEMZ, attackerZoneIdx, defSlot, "emz", target.emzIdx);
  }

  if (target.type === "monster") {
    const defSlot = state.opponent.monsterZones[target.zoneIdx];
    if (!defSlot) return state;
    return resolveBattle(state, attackerATK, attackerIsEMZ, attackerZoneIdx, defSlot, "monster", target.zoneIdx);
  }

  return state;
}

function resolveBattle(
  state: GameState,
  attackerATK: number,
  attackerIsEMZ: boolean,
  attackerZoneIdx: number,
  defSlot: FieldSlot,
  defType: "monster" | "emz",
  defIdx: number
): GameState {
  const defCard = defSlot.card;
  const isDefPos = defSlot.position === "def" || defSlot.position === "facedown";
  const defStat = isDefPos ? (defCard.def ?? 0) : (defCard.atk ?? 0);

  // Reveal face-down
  if (defSlot.position === "facedown") {
    if (defType === "monster") {
      const zones = [...state.opponent.monsterZones];
      zones[defIdx] = { ...defSlot, position: "def" };
      state = { ...state, opponent: { ...state.opponent, monsterZones: zones } };
    }
    state = addLog(state, `Flip! ${defCard.name} revealed! (DEF ${defCard.def ?? 0})`, "info");
  }

  state = addLog(state, `${attackerATK} ATK vs ${isDefPos ? defCard.def + " DEF" : defCard.atk + " ATK"}`, "attack");

  if (!isDefPos) {
    // ATK vs ATK
    if (attackerATK > defStat) {
      const diff = attackerATK - defStat;
      const oppLP = Math.max(0, state.opponent.lp - diff);
      state = setSide(state, "opponent", { ...state.opponent, lp: oppLP });
      state = addLog(state, `${defCard.name} destroyed! Opponent takes ${diff} damage! (LP: ${oppLP})`, "damage");
      if (defType === "monster") state = destroyMonster(state, "opponent", defIdx);
      else state = destroyMonsterEMZ(state, defIdx);
    } else if (attackerATK < defStat) {
      const diff = defStat - attackerATK;
      const plrLP = Math.max(0, state.player.lp - diff);
      state = setSide(state, "player", { ...state.player, lp: plrLP });
      state = addLog(state, `Your monster is overpowered! You take ${diff} damage! (LP: ${plrLP})`, "damage");
      if (attackerIsEMZ) state = destroyMonsterEMZ(state, attackerZoneIdx);
      else state = destroyMonster(state, "player", attackerZoneIdx);
    } else {
      state = addLog(state, `Equal ATK — both monsters are destroyed!`, "destroy");
      if (defType === "monster") state = destroyMonster(state, "opponent", defIdx);
      else state = destroyMonsterEMZ(state, defIdx);
      if (attackerIsEMZ) state = destroyMonsterEMZ(state, attackerZoneIdx);
      else state = destroyMonster(state, "player", attackerZoneIdx);
    }
  } else {
    // ATK vs DEF
    if (attackerATK > defStat) {
      state = addLog(state, `${defCard.name} destroyed! No damage in Defense Position battle.`, "destroy");
      if (defType === "monster") state = destroyMonster(state, "opponent", defIdx);
      else state = destroyMonsterEMZ(state, defIdx);
    } else if (attackerATK < defStat) {
      const diff = defStat - attackerATK;
      const plrLP = Math.max(0, state.player.lp - diff);
      state = setSide(state, "player", { ...state.player, lp: plrLP });
      state = addLog(state, `Your attack fails! You take ${diff} damage from Defense wall! (LP: ${plrLP})`, "damage");
    } else {
      state = addLog(state, `Attack and Defense are equal — a stalemate.`, "info");
    }
  }

  return checkWin(state);
}

// ─── Activate set spell/trap ───────────────────────────────────────────────

export function activateSetCard(state: GameState, who: Who, zoneIdx: number): GameState {
  const s = side(state, who);
  const slot = s.spellTrapZones[zoneIdx];
  if (!slot || slot.position !== "facedown") return state;

  const card = slot.card;
  const zones = [...s.spellTrapZones];
  zones[zoneIdx] = null;
  const newGY = [...s.graveyard, card];
  state = setSide(state, who, { ...s, spellTrapZones: zones, graveyard: newGY });
  state = addLog(state, `Activated set card: ${card.name}`, "play");

  if (card.name === "Mirror Force") {
    const oppS = side(state, "opponent");
    const destroyed: string[] = [];
    const newZones = oppS.monsterZones.map(z => {
      if (z && z.position === "atk") { destroyed.push(z.card.name); return null; }
      return z;
    });
    const newGY2 = [...oppS.graveyard, ...oppS.monsterZones.flatMap(z => (z && z.position === "atk") ? [z.card] : [])];
    state = setSide(state, "opponent", { ...oppS, monsterZones: newZones, graveyard: newGY2 });
    if (destroyed.length) state = addLog(state, `Mirror Force destroyed: ${destroyed.join(", ")}`, "destroy");
  }

  return state;
}

// ─── End phase helper ──────────────────────────────────────────────────────

export function playerEndPhase(state: GameState): GameState {
  if (state.currentTurn !== "player") return state;
  const phases: Phase[] = ["draw", "standby", "main1", "battle", "main2", "end"];
  const idx = phases.indexOf(state.phase);
  if (idx >= phases.length - 1) return endTurn(state);
  const next = phases[idx + 1];
  state = { ...state, phase: next };
  return addLog(state, `→ ${PHASE_NAMES[next]}`, "phase");
}

export function skipToMain1(state: GameState): GameState {
  // Auto-handle draw and standby for player
  if (state.phase === "draw" && state.currentTurn === "player") {
    if (state.turnCount > 1) {
      state = drawCard(state, "player");
    }
    state = { ...state, phase: "standby" };
    state = { ...state, phase: "main1" };
    state = addLog(state, `→ Main Phase 1`, "phase");
  }
  return state;
}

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

  // Main Phase - try to summon
  let oppS = state.opponent;

  // Try normal summon: pick highest ATK monster that can be summoned
  const canTribute = oppS.monsterZones.filter(Boolean).length;
  const candidates = oppS.hand
    .map((card, i) => ({ card, i }))
    .filter(({ card }) => {
      if (card.cardType !== "monster") return false;
      const req = tribuesRequired(card.level ?? 0);
      return req <= canTribute;
    })
    .sort((a, b) => (b.card.atk ?? 0) - (a.card.atk ?? 0));

  if (candidates.length > 0 && !oppS.normalSummonUsed) {
    const { card, i } = candidates[0];
    const required = tribuesRequired(card.level ?? 0);
    const freeZones = freeMonsterZones(oppS);

    let tributeIdxs: number[] = [];
    if (required > 0) {
      tributeIdxs = oppS.monsterZones
        .map((z, idx) => z ? idx : -1)
        .filter(idx => idx >= 0)
        .slice(0, required);
    }

    // Process tributes
    for (const ti of tributeIdxs) {
      const slot = oppS.monsterZones[ti];
      if (slot) {
        state = addLog(state, `Opponent tributes ${slot.card.name}.`, "info");
        const zones = [...state.opponent.monsterZones];
        zones[ti] = null;
        state = { ...state, opponent: { ...state.opponent, monsterZones: zones, graveyard: [...state.opponent.graveyard, slot.card] } };
        oppS = state.opponent;
      }
    }

    // Find a free zone after tributes
    const freeAfter = state.opponent.monsterZones.findIndex(z => z === null);
    if (freeAfter >= 0) {
      const zones = [...state.opponent.monsterZones];
      zones[freeAfter] = { card, position: "atk", summonedThisTurn: true, attackedThisTurn: false };
      const newHand = oppS.hand.filter((_, idx) => idx !== i);
      state = { ...state, opponent: { ...state.opponent, monsterZones: zones, hand: newHand, normalSummonUsed: true } };
      state = addLog(state, `Opponent Normal Summons ${card.name} (ATK ${card.atk ?? 0}).`, "play");
      oppS = state.opponent;
    }
  }

  // Activate spells from hand
  for (let i = oppS.hand.length - 1; i >= 0; i--) {
    const card = oppS.hand[i];
    if (card.cardType === "spell") {
      const newHand = oppS.hand.filter((_, idx) => idx !== i);
      state = { ...state, opponent: { ...state.opponent, hand: newHand, graveyard: [...state.opponent.graveyard, card] } };
      state = addLog(state, `Opponent activates ${card.name}!`, "play");
      oppS = state.opponent;

      if (card.name === "Raigeki") {
        for (let mi = 0; mi < 5; mi++) {
          if (state.player.monsterZones[mi]) state = destroyMonster(state, "player", mi);
        }
        oppS = state.opponent;
      } else if (card.name === "Dark Hole") {
        for (let mi = 0; mi < 5; mi++) {
          if (state.player.monsterZones[mi]) state = destroyMonster(state, "player", mi);
          if (state.opponent.monsterZones[mi]) state = destroyMonster(state, "opponent", mi);
        }
        oppS = state.opponent;
      } else if (card.name === "Fissure") {
        let lowestIdx = -1, lowestATK = Infinity;
        state.player.monsterZones.forEach((z, i) => {
          if (z && (z.card.atk ?? 0) < lowestATK) { lowestATK = z.card.atk ?? 0; lowestIdx = i; }
        });
        if (lowestIdx >= 0) state = destroyMonster(state, "player", lowestIdx);
        oppS = state.opponent;
      }
    }
  }

  if (state.winner) return state;

  // Battle Phase
  state = addLog(state, `Opponent enters Battle Phase.`, "phase");
  oppS = state.opponent;

  const attackers = oppS.monsterZones
    .map((z, idx) => ({ slot: z, idx }))
    .filter(({ slot }) => slot && slot.position === "atk" && !slot.attackedThisTurn)
    .sort((a, b) => (b.slot!.card.atk ?? 0) - (a.slot!.card.atk ?? 0));

  for (const { slot, idx } of attackers) {
    if (state.winner) break;
    if (!slot) continue;

    // Mark attacked
    const zones = [...state.opponent.monsterZones];
    zones[idx] = { ...slot, attackedThisTurn: true };
    state = { ...state, opponent: { ...state.opponent, monsterZones: zones } };

    const playerMonsters = state.player.monsterZones
      .map((z, i) => ({ slot: z, i }))
      .filter(({ slot }) => slot !== null);

    const emzPlayerMonsters = state.extraMonsterZones
      .map((z, i) => ({ slot: z, i }))
      .filter(({ slot }) => slot !== null);

    const allPlayerMonsters = [...playerMonsters.map(m => ({ ...m, isEMZ: false })), ...emzPlayerMonsters.map(m => ({ ...m, isEMZ: true }))];

    if (allPlayerMonsters.length === 0) {
      // Direct attack
      const newLP = Math.max(0, state.player.lp - (slot.card.atk ?? 0));
      state = { ...state, player: { ...state.player, lp: newLP } };
      state = addLog(state, `${slot.card.name} attacks directly! You take ${slot.card.atk ?? 0} damage! (Your LP: ${newLP})`, "damage");
      state = checkWin(state);
    } else {
      // Attack lowest DEF player monster
      const target = allPlayerMonsters.sort((a, b) => {
        const aS = a.slot!.position !== "atk" ? (a.slot!.card.def ?? 0) : (a.slot!.card.atk ?? 0);
        const bS = b.slot!.position !== "atk" ? (b.slot!.card.def ?? 0) : (b.slot!.card.atk ?? 0);
        return aS - bS;
      })[0];

      state = addLog(state, `${slot.card.name} attacks ${target.slot!.card.name}!`, "attack");
      const defSlot = target.slot!;
      const isDefPos = defSlot.position !== "atk";
      const defStat = isDefPos ? (defSlot.card.def ?? 0) : (defSlot.card.atk ?? 0);
      const attATK = slot.card.atk ?? 0;

      if (!isDefPos) {
        if (attATK > defStat) {
          const diff = attATK - defStat;
          const plrLP = Math.max(0, state.player.lp - diff);
          state = { ...state, player: { ...state.player, lp: plrLP } };
          state = addLog(state, `${defSlot.card.name} destroyed! You take ${diff} damage! (LP: ${plrLP})`, "damage");
          if (target.isEMZ) state = destroyMonsterEMZ(state, target.i);
          else state = destroyMonster(state, "player", target.i);
        } else if (attATK < defStat) {
          const diff = defStat - attATK;
          const oppLP = Math.max(0, state.opponent.lp - diff);
          state = { ...state, opponent: { ...state.opponent, lp: oppLP } };
          const zones2 = [...state.opponent.monsterZones];
          const oppAttackerSlot = zones2[idx];
          if (oppAttackerSlot) {
            state = destroyMonster(state, "opponent", idx);
            state = addLog(state, `${slot.card.name} is destroyed! Opponent takes ${diff} damage! (Opp LP: ${oppLP})`, "damage");
          }
        } else {
          if (target.isEMZ) state = destroyMonsterEMZ(state, target.i);
          else state = destroyMonster(state, "player", target.i);
          state = destroyMonster(state, "opponent", idx);
          state = addLog(state, `Both monsters destroyed in battle!`, "destroy");
        }
      } else {
        if (attATK > defStat) {
          state = addLog(state, `${defSlot.card.name} destroyed (DEF battle, no damage).`, "destroy");
          if (target.isEMZ) state = destroyMonsterEMZ(state, target.i);
          else state = destroyMonster(state, "player", target.i);
        } else if (attATK < defStat) {
          const diff = defStat - attATK;
          const oppLP = Math.max(0, state.opponent.lp - diff);
          state = { ...state, opponent: { ...state.opponent, lp: oppLP } };
          state = addLog(state, `Attack fails vs Defense Wall! Opponent takes ${diff} damage! (Opp LP: ${oppLP})`, "damage");
        }
      }
      state = checkWin(state);
    }
  }

  // End turn
  state = endTurn(state);
  return state;
}
