import type { GameState } from "./gameEngine";

function relu(x: number): number { return Math.max(0, x); }
function sigmoid(x: number): number { return 1 / (1 + Math.exp(-x)); }
function dot(a: number[], b: number[]): number { return a.reduce((s, v, i) => s + v * b[i], 0); }
function layer(inputs: number[], weights: number[][], biases: number[], act: (x: number) => number): number[] {
  return weights.map((row, i) => act(dot(inputs, row) + biases[i]));
}

function makeWeights(inSize: number, hiddens: number[], seed = 42) {
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return (s / 233280) * 2 - 1; };
  const L = (i: number, o: number) => ({ w: Array.from({ length: o }, () => Array.from({ length: i }, r)), b: Array.from({ length: o }, r) });
  const l1 = L(inSize, hiddens[0]);
  const l2 = L(hiddens[0], hiddens[1]);
  const l3 = L(hiddens[1], 1);
  return { w1: l1.w, b1: l1.b, w2: l2.w, b2: l2.b, w3: l3.w, b3: l3.b };
}

const W = makeWeights(10, [32, 16]);

export function encodeState(state: GameState): number[] {
  const pm = state.player.monsterZones;
  const om = state.opponent.monsterZones;
  return [
    state.player.lp / 8000,
    state.opponent.lp / 8000,
    pm.filter(Boolean).length / 5,
    om.filter(Boolean).length / 5,
    state.player.hand.length / 10,
    state.opponent.hand.length / 10,
    state.player.deck.length / 20,
    state.opponent.deck.length / 20,
    pm.reduce((s, z) => s + (z?.card.atk ?? 0), 0) / 10000,
    om.reduce((s, z) => s + (z?.card.atk ?? 0), 0) / 10000,
  ];
}

export function evaluatePosition(state: GameState): number {
  const h1 = layer(encodeState(state), W.w1, W.b1, relu);
  const h2 = layer(h1, W.w2, W.b2, relu);
  const [out] = layer(h2, W.w3, W.b3, sigmoid);
  return out;
}
