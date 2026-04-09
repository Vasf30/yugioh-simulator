import type { GameState, Card } from "./gameEngine";
import { evaluateState } from "./gameEngine";

type Matrix = number[][];
type Vector = number[];

function relu(x: number): number {
  return Math.max(0, x);
}

function dotVec(w: Matrix, x: Vector): Vector {
  return w.map(row => row.reduce((sum, wi, i) => sum + wi * x[i], 0));
}

function addBias(v: Vector, b: Vector): Vector {
  return v.map((x, i) => x + b[i]);
}

function applyRelu(v: Vector): Vector {
  return v.map(relu);
}

function randn(size: number): number[] {
  return Array.from({ length: size }, () => (Math.random() - 0.5) * 0.1);
}

function randMatrix(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => randn(cols));
}

export interface NNWeights {
  w1: Matrix; b1: Vector;
  w2: Matrix; b2: Vector;
  w3: Matrix; b3: Vector;
  trainSteps: number;
  totalLoss: number;
}

export function initNN(): NNWeights {
  return {
    w1: randMatrix(32, 10), b1: randn(32),
    w2: randMatrix(16, 32), b2: randn(16),
    w3: randMatrix(1, 16), b3: randn(1),
    trainSteps: 0,
    totalLoss: 0,
  };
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
  const vec = new Array(10).fill(0);
  for (const c of state.hand) {
    const idx = CARD_MAP[c.name];
    if (idx !== undefined) vec[idx] = (vec[idx] || 0) + 1;
  }
  for (const c of state.field) {
    const idx = CARD_MAP[c.name];
    if (idx !== undefined) vec[idx + 3] = (vec[idx + 3] || 0) + 1;
  }
  vec[9] = state.negates;
  return vec;
}

export function forward(weights: NNWeights, x: Vector): number {
  const h1 = applyRelu(addBias(dotVec(weights.w1, x), weights.b1));
  const h2 = applyRelu(addBias(dotVec(weights.w2, h1), weights.b2));
  const out = addBias(dotVec(weights.w3, h2), weights.b3);
  return out[0];
}

export function trainStep(weights: NNWeights, state: GameState): NNWeights {
  const target = evaluateState(state);
  const pred = forward(weights, encodeState(state));
  const loss = (pred - target) ** 2;
  const lr = 0.001;

  const x = encodeState(state);
  const h1_pre = addBias(dotVec(weights.w1, x), weights.b1);
  const h1 = applyRelu(h1_pre);
  const h2_pre = addBias(dotVec(weights.w2, h1), weights.b2);
  const h2 = applyRelu(h2_pre);

  const dOut = 2 * (pred - target);

  const dW3 = weights.w3.map((row, i) => row.map((_, j) => dOut * weights.b3[i] * h2[j]));
  const db3 = [dOut];

  const dH2 = weights.w3[0].map((_, j) => dOut * weights.w3[0][j]);
  const dH2_act = dH2.map((d, j) => h2_pre[j] > 0 ? d : 0);

  const dW2 = weights.w2.map((_, i) => h1.map((h, j) => dH2_act[i] * h));
  const db2 = [...dH2_act];

  const dH1 = weights.w2[0].map((_, j) => dH2_act.reduce((sum, d, i) => sum + d * weights.w2[i][j], 0));
  const dH1_act = dH1.map((d, j) => h1_pre[j] > 0 ? d : 0);

  const dW1 = weights.w1.map((_, i) => x.map((xi) => dH1_act[i] * xi));
  const db1 = [...dH1_act];

  const newW1 = weights.w1.map((row, i) => row.map((w, j) => w - lr * dW1[i][j]));
  const newB1 = weights.b1.map((b, i) => b - lr * db1[i]);
  const newW2 = weights.w2.map((row, i) => row.map((w, j) => w - lr * dW2[i][j]));
  const newB2 = weights.b2.map((b, i) => b - lr * db2[i]);
  const newW3 = dW3.map((row, i) => row.map((dw, j) => weights.w3[i][j] - lr * dw));
  const newB3 = weights.b3.map((b, i) => b - lr * db3[i]);

  return {
    w1: newW1, b1: newB1,
    w2: newW2, b2: newB2,
    w3: newW3, b3: newB3,
    trainSteps: weights.trainSteps + 1,
    totalLoss: weights.totalLoss + loss,
  };
}

export function aiChoose(weights: NNWeights, state: GameState): Card | null {
  if (state.hand.length === 0) return null;

  let bestScore = -Infinity;
  let bestCard: Card | null = null;

  for (const card of state.hand) {
    const tempState: GameState = {
      ...state,
      hand: state.hand.filter(c => c.id !== card.id),
      field: [...state.field],
    };
    const score = forward(weights, encodeState(tempState));
    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  return bestCard;
}
