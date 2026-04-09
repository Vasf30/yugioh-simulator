import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, RefreshCw, Play, ChevronDown, Zap, Shield, Layers } from "lucide-react";
import type { GameState, Card } from "@/lib/gameEngine";
import { initGame, playCard, nextTurn, isWinState } from "@/lib/gameEngine";
import type { NNWeights } from "@/lib/neuralNet";
import { initNN, trainStep, aiChoose, forward, encodeState } from "@/lib/neuralNet";

function CardPill({ card, onClick, disabled }: { card: Card; onClick?: () => void; disabled?: boolean }) {
  const typeIcon =
    card.cardType === "monster" ? "M" :
    card.cardType === "spell" ? "S" :
    card.cardType === "trap" ? "T" : "F";
  const typeColor =
    card.cardType === "monster" ? "from-violet-600 to-purple-700" :
    card.cardType === "spell" ? "from-blue-600 to-cyan-700" :
    card.cardType === "trap" ? "from-rose-600 to-red-700" :
    "from-teal-600 to-cyan-700";

  return (
    <motion.button
      data-testid={`card-${card.id}`}
      whileHover={!disabled ? { scale: 1.06, y: -6 } : undefined}
      whileTap={!disabled ? { scale: 0.96 } : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`relative flex flex-col items-center w-24 rounded-xl border overflow-hidden cursor-pointer select-none
        ${disabled ? "opacity-50 cursor-not-allowed" : "hover:shadow-lg hover:shadow-black/40"}
        border-white/10 transition-shadow`}
      style={{ background: `linear-gradient(160deg, ${card.color}cc, ${card.color}44)` }}
    >
      <div className={`w-full py-1 px-2 bg-gradient-to-r ${typeColor} text-xs font-bold text-white flex items-center gap-1`}>
        <span className="text-[10px] font-black opacity-80">[{typeIcon}]</span>
        <span className="truncate text-[10px]">{card.cardType.toUpperCase()}</span>
      </div>
      <div className="p-2 text-center">
        <div className="text-[11px] font-bold text-white leading-tight">{card.name}</div>
      </div>
      <div className="w-full px-2 pb-2">
        <p className="text-[9px] text-white/60 leading-tight line-clamp-3">{card.description}</p>
      </div>
    </motion.button>
  );
}

function FieldCard({ card }: { card: Card }) {
  const typeColor =
    card.cardType === "monster" ? "from-violet-900 to-purple-800" :
    card.cardType === "spell" ? "from-blue-900 to-cyan-800" :
    card.cardType === "trap" ? "from-rose-900 to-red-800" :
    "from-teal-900 to-cyan-800";
  return (
    <motion.div
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={`relative flex flex-col items-center w-20 rounded-lg border border-white/15 overflow-hidden`}
      style={{ background: `linear-gradient(160deg, ${card.color}bb, ${card.color}33)` }}
    >
      <div className={`w-full py-0.5 px-1 bg-gradient-to-r ${typeColor} text-[9px] font-bold text-white/80`}>
        {card.cardType.toUpperCase()}
      </div>
      <div className="p-1.5 text-center">
        <div className="text-[10px] font-bold text-white leading-tight">{card.name}</div>
      </div>
      {card.cardType === "fusion" && (
        <div className="absolute top-0 right-0 w-2 h-2 bg-cyan-400 rounded-bl-lg" />
      )}
    </motion.div>
  );
}

function LogPanel({ entries }: { entries: GameState["log"] }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  const colorMap = {
    play: "text-green-400",
    negate: "text-red-400",
    special: "text-cyan-400",
    info: "text-slate-300",
    ai: "text-yellow-400",
    win: "text-emerald-400 font-bold",
  };

  return (
    <div className="h-48 overflow-y-auto rounded-xl bg-black/40 border border-white/10 p-3 space-y-1 scrollbar-thin">
      {entries.map((e, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          className={`text-xs ${colorMap[e.type]} font-mono`}
        >
          <span className="text-white/30 mr-1">&gt;</span>{e.message}
        </motion.div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}

function NNDisplay({ weights }: { weights: NNWeights }) {
  const avgLoss = weights.trainSteps > 0 ? (weights.totalLoss / weights.trainSteps).toFixed(2) : "—";
  return (
    <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-2">
      <div className="flex items-center gap-2 text-xs text-white/70 font-semibold uppercase tracking-wider">
        <Cpu size={12} className="text-cyan-400" /> Neural Network
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-white/5 p-2 text-center">
          <div className="text-[10px] text-white/50">Train Steps</div>
          <div className="text-sm font-bold text-cyan-400">{weights.trainSteps}</div>
        </div>
        <div className="rounded-lg bg-white/5 p-2 text-center">
          <div className="text-[10px] text-white/50">Avg Loss</div>
          <div className="text-sm font-bold text-yellow-400">{avgLoss}</div>
        </div>
        <div className="rounded-lg bg-white/5 p-2 text-center">
          <div className="text-[10px] text-white/50">Architecture</div>
          <div className="text-sm font-bold text-purple-400">10→32→16→1</div>
        </div>
      </div>
    </div>
  );
}

export default function Simulator() {
  const [game, setGame] = useState<GameState>(initGame);
  const [weights, setWeights] = useState<NNWeights>(initNN);
  const [aiThinking, setAiThinking] = useState(false);
  const [gameOver, setGameOver] = useState(false);

  const handlePlayCard = useCallback((card: Card) => {
    if (gameOver) return;
    const { newState } = playCard(game, card);
    const w2 = trainStep(weights, newState);
    setWeights(w2);
    if (isWinState(newState)) {
      setGameOver(true);
      setGame({ ...newState, log: [...newState.log, { message: "Optimal board achieved! Mirrorjade with negates!", type: "win", timestamp: Date.now() }] });
    } else {
      setGame(newState);
    }
  }, [game, weights, gameOver]);

  const handleAiTurn = useCallback(async () => {
    if (aiThinking || gameOver) return;
    setAiThinking(true);

    await new Promise(r => setTimeout(r, 500));

    let state = game;
    let w = weights;
    let moved = false;

    const chosen = aiChoose(w, state);
    if (chosen) {
      const score = forward(w, encodeState(state));
      state = { ...state, log: [...state.log, { message: `AI evaluates board score: ${score.toFixed(1)}. Playing: ${chosen.name}`, type: "ai", timestamp: Date.now() }] };
      const { newState } = playCard(state, chosen);
      w = trainStep(w, newState);
      state = newState;
      moved = true;
    }

    if (!moved) {
      state = { ...state, log: [...state.log, { message: "AI: No playable card found. Passing turn.", type: "ai", timestamp: Date.now() }] };
    }

    if (isWinState(state)) {
      setGameOver(true);
      state = { ...state, log: [...state.log, { message: "Optimal board achieved! Mirrorjade with negates!", type: "win", timestamp: Date.now() }] };
    } else {
      state = nextTurn(state);
    }

    setWeights(w);
    setGame(state);
    setAiThinking(false);
  }, [game, weights, aiThinking, gameOver]);

  const handleReset = useCallback(() => {
    setGame(initGame());
    setGameOver(false);
  }, []);

  const handleNewGame = useCallback(() => {
    setGame(initGame());
    setWeights(initNN());
    setGameOver(false);
  }, []);

  const hasMirrorjade = game.field.some(c => c.name === "Mirrorjade the Iceblade Dragon");

  return (
    <div className="min-h-screen bg-[#0d0f1a] text-white flex flex-col">
      <header className="border-b border-white/10 px-6 py-3 flex items-center justify-between bg-black/40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center">
            <Layers size={16} className="text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white">YGO AI Simulator</h1>
            <p className="text-[10px] text-white/40">Branded/Despia · Neural Network AI</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
            <span className="text-[10px] text-white/50">Turn</span>
            <span className="text-sm font-bold text-white">{game.turn}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
            <Shield size={12} className="text-cyan-400" />
            <span className="text-sm font-bold text-white">{game.negates}</span>
            <span className="text-[10px] text-white/50">negates</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
            <ChevronDown size={12} className="text-purple-400" />
            <span className="text-sm font-bold text-white">{game.deck.length}</span>
            <span className="text-[10px] text-white/50">deck</span>
          </div>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-0">
        <main className="p-6 space-y-6 overflow-auto">
          {gameOver && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl bg-gradient-to-r from-emerald-900/60 to-teal-900/60 border border-emerald-500/30 p-4 text-center"
            >
              <div className="text-2xl font-black text-emerald-400">Victory!</div>
              <div className="text-sm text-emerald-300/80 mt-1">Optimal board achieved. The AI conquered the field.</div>
              <div className="flex justify-center gap-2 mt-3">
                <button onClick={handleReset} data-testid="button-reset" className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors">
                  New Round
                </button>
                <button onClick={handleNewGame} data-testid="button-new-game" className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors">
                  Full Reset
                </button>
              </div>
            </motion.div>
          )}

          <section>
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
              Field ({game.field.length} cards)
              {hasMirrorjade && <span className="ml-2 px-2 py-0.5 rounded-full bg-teal-900/60 border border-teal-500/30 text-[10px] text-teal-300 font-bold">MIRRORJADE ACTIVE</span>}
            </h2>
            <div className="min-h-[120px] rounded-xl border border-white/8 bg-white/3 flex flex-wrap gap-2 p-3 items-start">
              <AnimatePresence>
                {game.field.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-white/20 text-sm italic">Field is empty</div>
                ) : (
                  game.field.map(card => <FieldCard key={card.id} card={card} />)
                )}
              </AnimatePresence>
            </div>
          </section>

          <section>
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
              Hand ({game.hand.length} cards)
              <span className="text-[10px] text-white/25 normal-case ml-1">— click a card to play it manually</span>
            </h2>
            <div className="flex flex-wrap gap-3">
              <AnimatePresence>
                {game.hand.length === 0 ? (
                  <div className="text-white/20 text-sm italic p-3">No cards in hand</div>
                ) : (
                  game.hand.map(card => (
                    <CardPill
                      key={card.id}
                      card={card}
                      onClick={() => handlePlayCard(card)}
                      disabled={gameOver}
                    />
                  ))
                )}
              </AnimatePresence>
            </div>
          </section>

          {game.graveyard.length > 0 && (
            <section>
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                Graveyard ({game.graveyard.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {game.graveyard.map((c, i) => (
                  <div key={`${c.id}-${i}`} className="text-[10px] text-white/40 px-2 py-1 rounded bg-white/5 border border-white/8">{c.name}</div>
                ))}
              </div>
            </section>
          )}

          <div className="flex gap-3">
            <motion.button
              data-testid="button-ai-turn"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleAiTurn}
              disabled={aiThinking || gameOver}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {aiThinking ? <><RefreshCw size={14} className="animate-spin" /> AI Thinking...</> : <><Cpu size={14} /> Run AI Turn</>}
            </motion.button>
            <motion.button
              data-testid="button-next-turn"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => !gameOver && setGame(nextTurn(game))}
              disabled={gameOver}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition-all border border-white/10 disabled:opacity-50"
            >
              <Play size={14} /> Next Turn
            </motion.button>
            <motion.button
              data-testid="button-reset-game"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-sm font-semibold transition-all border border-white/10"
            >
              <RefreshCw size={14} /> Reset
            </motion.button>
          </div>
        </main>

        <aside className="border-l border-white/8 p-4 space-y-4 overflow-auto bg-black/20">
          <NNDisplay weights={weights} />

          <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs text-white/70 font-semibold uppercase tracking-wider">
              <Zap size={12} className="text-yellow-400" /> Board Score
            </div>
            <div className="text-3xl font-black text-yellow-400">
              {Math.round(forward(weights, encodeState(game)))}
            </div>
            <p className="text-[10px] text-white/40">NN-evaluated board position</p>
          </div>

          <div className="rounded-xl bg-black/40 border border-white/10 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-3">Battle Log</div>
            <LogPanel entries={game.log} />
          </div>

          <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40 mb-2">How It Works</div>
            <div className="space-y-1.5 text-[10px] text-white/50 leading-relaxed">
              <p><span className="text-violet-400 font-semibold">Aluber</span> — 30% chance of Imperm negate. On success, searches Branded Fusion.</p>
              <p><span className="text-blue-400 font-semibold">Branded Fusion</span> — 30% Ash Blossom negate. On success, summons Mirrorjade and grants a negate.</p>
              <p><span className="text-cyan-400 font-semibold">Mirrorjade</span> — Fusion monster. Contributes to the optimal end board.</p>
              <p><span className="text-yellow-400 font-semibold">Neural Net</span> — 10→32→16→1 MLP trained on board evaluations each turn.</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
