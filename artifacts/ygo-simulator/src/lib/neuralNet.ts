import type { GameState, Card } from "./gameEngine";
import { evaluateState, playCard } from "./gameEngine";

type Matrix = number[][];
type Vector = number[];

function relu(x: number): number { return Math.max(0, x); }
function dotVec(w: Matrix, x: Vector): Vector { return w.map(row => row.reduce((s, wi, i) => s + wi * x[i], 0)); }
function addBias(v: Vector, b: Vector): Vector { return v.map((x, i) => x + b[i]); }
function applyRelu(v: Vector): Vector { return v.map(relu); }
function randn(n: number): number[] { return Array.from({ length: n }, () => (Math.random() - 0.5) * 0.1); }
function randMatrix(r: number, c: number): Matrix { return Array.from({ length: r }, () => randn(c)); }

export interface NNWeights {
  w1: Matrix; b1: Vector;
  w2: Matrix; b2: Vector;
  w3: Matrix; b3: Vector;
  trainSteps: number;
  totalLoss: number;
}

export function initNN(): NNWeights {
  return { w1: randMatrix(32, 12), b1: randn(32), w2: randMatrix(16, 32), b2: randn(16), w3: randMatrix(1, 16), b3: randn(1), trainSteps: 0, totalLoss: 0 };
}

const CARD_MAP: Record<string, number> = {
  "Aluber the Jester of Despia": 1,
  "Branded Fusion": 2,
  "Mirrorjade the Iceblade Dragon": 3,
  "Fallen of Albaz": 4,
  "Despian Tragedy": 5,
  "Branded in Red": 6,
};

export function encodeState(state: GameState): Vector {
  const vec = new Array(12).fill(0);
  for (const c of state.hand) { const i = CARD_MAP[c.name]; if (i) vec[i] = (vec[i] || 0) + 1; }
  for (const c of state.monsterZones) { if (c) { const i = CARD_MAP[c.name]; if (i) vec[i + 5] = (vec[i + 5] || 0) + 1; } }
  vec[11] = state.negates;
  return vec;
}

export function forward(w: NNWeights, x: Vector): number {
  const h1 = applyRelu(addBias(dotVec(w.w1, x), w.b1));
  const h2 = applyRelu(addBias(dotVec(w.w2, h1), w.b2));
  return addBias(dotVec(w.w3, h2), w.b3)[0];
}

export function trainStep(w: NNWeights, state: GameState): NNWeights {
  const target = evaluateState(state);
  const x = encodeState(state);
  const pred = forward(w, x);
  const loss = (pred - target) ** 2;
  const lr = 0.001;

  const h1_pre = addBias(dotVec(w.w1, x), w.b1);
  const h1 = applyRelu(h1_pre);
  const h2_pre = addBias(dotVec(w.w2, h1), w.b2);
  const h2 = applyRelu(h2_pre);

  const dOut = 2 * (pred - target);
  const dH2 = w.w3[0].map((_, j) => dOut * w.w3[0][j]);
  const dH2a = dH2.map((d, j) => h2_pre[j] > 0 ? d : 0);
  const dH1 = w.w2[0].map((_, j) => dH2a.reduce((s, d, i) => s + d * w.w2[i][j], 0));
  const dH1a = dH1.map((d, j) => h1_pre[j] > 0 ? d : 0);

  return {
    w1: w.w1.map((row, i) => row.map((v, j) => v - lr * dH1a[i] * x[j])),
    b1: w.b1.map((b, i) => b - lr * dH1a[i]),
    w2: w.w2.map((row, i) => row.map((v, j) => v - lr * dH2a[i] * h1[j])),
    b2: w.b2.map((b, i) => b - lr * dH2a[i]),
    w3: w.w3.map((row, i) => row.map((v, j) => v - lr * dOut * h2[j])),
    b3: [w.b3[0] - lr * dOut],
    trainSteps: w.trainSteps + 1,
    totalLoss: w.totalLoss + loss,
  };
}

export function aiChoose(w: NNWeights, state: GameState): Card | null {
  if (state.hand.length === 0) return null;
  let best = -Infinity, bestCard: Card | null = null;
  for (const card of state.hand) {
    const next = playCard(state, card);
    const score = forward(w, encodeState(next));
    if (score > best) { best = score; bestCard = card; }
  }
  return bestCard;
}
