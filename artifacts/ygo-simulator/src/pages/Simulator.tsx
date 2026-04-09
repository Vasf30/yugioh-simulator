import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, RefreshCw, Play, ChevronRight, Swords, Shield } from "lucide-react";
import type { GameState, Card } from "@/lib/gameEngine";
import { initGame, playCard, nextTurn, isWinState, CARD_IMAGE_URL } from "@/lib/gameEngine";
import type { NNWeights } from "@/lib/neuralNet";
import { initNN, trainStep, aiChoose, forward, encodeState } from "@/lib/neuralNet";

function CardImage({ card, size = "sm", glow }: { card: Card; size?: "xs" | "sm" | "md" | "lg"; glow?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const sizeMap = { xs: "w-10 h-14", sm: "w-14 h-20", md: "w-20 h-28", lg: "w-24 h-34" };
  const typeGlow = card.cardType === "monster" ? "shadow-violet-600/60"
    : card.cardType === "spell" ? "shadow-teal-500/60"
    : card.cardType === "fusion" ? "shadow-cyan-500/70"
    : "shadow-red-500/60";

  return (
    <div className={`${sizeMap[size]} relative rounded overflow-hidden ${glow ? `shadow-lg ${typeGlow}` : ""} flex-shrink-0`}>
      {!loaded && !error && (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900 animate-pulse rounded" />
      )}
      {error ? (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-700 rounded flex items-center justify-center">
          <span className="text-[8px] text-slate-400 text-center px-1 leading-tight">{card.name}</span>
        </div>
      ) : (
        <img
          src={CARD_IMAGE_URL(card.imageId)}
          alt={card.name}
          className={`w-full h-full object-cover rounded transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setLoaded(true)}
          onError={() => setError(true)}
          draggable={false}
        />
      )}
    </div>
  );
}

function FaceDownCard({ size = "sm" }: { size?: "xs" | "sm" | "md" }) {
  const sizeMap = { xs: "w-10 h-14", sm: "w-14 h-20", md: "w-20 h-28" };
  return (
    <div className={`${sizeMap[size]} rounded overflow-hidden flex-shrink-0`}
      style={{ background: "linear-gradient(135deg, #1a237e 0%, #0d1b6e 50%, #1a237e 100%)", border: "1px solid #3949ab" }}>
      <div className="w-full h-full flex items-center justify-center"
        style={{ backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(255,255,255,0.04) 3px, rgba(255,255,255,0.04) 6px)" }}>
        <div className="w-4/5 h-4/5 rounded border border-indigo-500/40 flex items-center justify-center">
          <div className="w-1/2 h-1/2 rounded-full border border-indigo-400/30" />
        </div>
      </div>
    </div>
  );
}

function ZoneSlot({ card, label, onClick, highlight, empty = true }: {
  card: Card | null;
  label?: string;
  onClick?: () => void;
  highlight?: boolean;
  empty?: boolean;
}) {
  return (
    <motion.div
      data-testid={`zone-${label}`}
      whileHover={onClick ? { scale: 1.05 } : undefined}
      whileTap={onClick ? { scale: 0.97 } : undefined}
      onClick={onClick}
      className={`relative w-[60px] h-[84px] rounded-lg flex items-center justify-center flex-shrink-0
        ${onClick ? "cursor-pointer" : "cursor-default"}
        ${highlight ? "ring-2 ring-yellow-400/60" : ""}
        ${!card ? "border-2 border-dashed border-white/10 bg-white/3" : ""}
        transition-all`}
    >
      {card ? (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative">
          <CardImage card={card} size="sm" glow />
          {card.atk !== undefined && (
            <div className="absolute bottom-0 left-0 right-0 bg-black/75 text-center text-[8px] font-bold text-yellow-300 py-0.5 rounded-b">
              {card.atk}/{card.def}
            </div>
          )}
        </motion.div>
      ) : (
        <div className="text-[9px] text-white/20 text-center leading-tight px-1">{label}</div>
      )}
    </motion.div>
  );
}

function HandCard({ card, onClick, disabled }: { card: Card; onClick: () => void; disabled?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return (
    <motion.div
      data-testid={`hand-${card.id}`}
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      whileHover={!disabled ? { y: -28, scale: 1.08, zIndex: 50 } : undefined}
      whileTap={!disabled ? { scale: 0.95 } : undefined}
      onClick={!disabled ? onClick : undefined}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={`relative cursor-pointer flex-shrink-0 ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      style={{ marginLeft: "-8px" }}
    >
      <div className={`rounded-lg overflow-hidden transition-shadow ${hovered ? "shadow-xl shadow-violet-500/40" : "shadow-md shadow-black/50"}`}
        style={{ width: 56, height: 80 }}>
        <img
          src={CARD_IMAGE_URL(card.imageId)}
          alt={card.name}
          className="w-full h-full object-cover"
          draggable={false}
          onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      </div>
      <AnimatePresence>
        {hovered && !disabled && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.9 }}
            className="absolute bottom-[90px] left-1/2 -translate-x-1/2 z-50 w-40 rounded-lg bg-slate-900 border border-white/20 p-2 pointer-events-none shadow-2xl"
          >
            <div className="text-[11px] font-bold text-white leading-tight mb-1">{card.name}</div>
            {card.atk !== undefined && (
              <div className="text-[10px] text-yellow-400 font-mono">ATK/{card.atk} DEF/{card.def}</div>
            )}
            <p className="text-[9px] text-white/50 mt-1 leading-snug">{card.description}</p>
            <div className="mt-1 text-[9px] font-semibold uppercase tracking-wider"
              style={{ color: card.cardType === "monster" ? "#a78bfa" : card.cardType === "spell" ? "#67e8f9" : card.cardType === "fusion" ? "#22d3ee" : "#f87171" }}>
              {card.cardType}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function LogPanel({ entries }: { entries: GameState["log"] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: "smooth" }); }, [entries]);
  const color = { play: "#4ade80", negate: "#f87171", special: "#67e8f9", info: "#94a3b8", ai: "#fbbf24", win: "#34d399" };
  return (
    <div className="h-full overflow-y-auto space-y-0.5 scrollbar-thin pr-1">
      {entries.map((e, i) => (
        <div key={i} className="flex gap-1.5 text-[10px] font-mono leading-relaxed">
          <span className="text-white/20 flex-shrink-0">›</span>
          <span style={{ color: color[e.type] }}>{e.message}</span>
        </div>
      ))}
      <div ref={ref} />
    </div>
  );
}

export default function Simulator() {
  const [game, setGame] = useState<GameState>(initGame);
  const [weights, setWeights] = useState<NNWeights>(initNN);
  const [aiThinking, setAiThinking] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);

  const finishTurn = useCallback((state: GameState, w: NNWeights) => {
    if (isWinState(state)) {
      setGameOver(true);
      setGame({ ...state, log: [...state.log, { message: "Optimal board complete! Mirrorjade with negate up!", type: "win", timestamp: Date.now() }] });
    } else {
      setGame(state);
    }
    setWeights(w);
  }, []);

  const handlePlayCard = useCallback((card: Card) => {
    if (gameOver) return;
    const newState = playCard(game, card);
    const w2 = trainStep(weights, newState);
    setSelectedCard(null);
    finishTurn(newState, w2);
  }, [game, weights, gameOver, finishTurn]);

  const handleAiTurn = useCallback(async () => {
    if (aiThinking || gameOver) return;
    setAiThinking(true);
    await new Promise(r => setTimeout(r, 600));

    let state = game;
    let w = weights;

    const chosen = aiChoose(w, state);
    if (chosen) {
      const score = forward(w, encodeState(state));
      state = { ...state, log: [...state.log, { message: `AI (score ${score.toFixed(0)}) plays: ${chosen.name}`, type: "ai", timestamp: Date.now() }] };
      state = playCard(state, chosen);
      w = trainStep(w, state);
    } else {
      state = { ...state, log: [...state.log, { message: "AI: No playable card. Advancing turn.", type: "ai", timestamp: Date.now() }] };
    }

    if (!isWinState(state)) state = nextTurn(state);
    setAiThinking(false);
    finishTurn(state, w);
  }, [game, weights, aiThinking, gameOver, finishTurn]);

  const handleReset = useCallback(() => {
    setGame(initGame());
    setGameOver(false);
    setSelectedCard(null);
  }, []);

  const handleFullReset = useCallback(() => {
    setGame(initGame());
    setWeights(initNN());
    setGameOver(false);
    setSelectedCard(null);
  }, []);

  const hasMirrorjade = game.monsterZones.some(c => c?.name === "Mirrorjade the Iceblade Dragon");
  const avgLoss = weights.trainSteps > 0 ? (weights.totalLoss / weights.trainSteps).toFixed(1) : "—";
  const boardScore = Math.round(forward(weights, encodeState(game)));

  return (
    <div className="min-h-screen flex flex-col bg-[#0a0c14] text-white select-none overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-white/8 bg-black/50 z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center">
            <Swords size={14} />
          </div>
          <div>
            <span className="text-sm font-bold">YGO AI Simulator</span>
            <span className="text-[10px] text-white/30 ml-2">Branded/Despia</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Pill label="Turn" value={String(game.turn)} color="white" />
          <Pill label="Negates" value={String(game.negates)} color="cyan" icon={<Shield size={10} />} />
          <Pill label="Deck" value={String(game.deck.length)} color="violet" />
          <Pill label="NN Score" value={String(boardScore)} color="yellow" />
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Main duel field */}
        <main className="flex-1 flex flex-col overflow-hidden p-3 gap-2">

          {/* Win banner */}
          <AnimatePresence>
            {gameOver && (
              <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="rounded-xl bg-gradient-to-r from-emerald-900/70 to-teal-900/70 border border-emerald-400/30 px-4 py-2 flex items-center justify-between flex-shrink-0">
                <div>
                  <div className="text-lg font-black text-emerald-400">Victory! Optimal Board Achieved</div>
                  <div className="text-xs text-emerald-300/70">Mirrorjade with {game.negates} negate(s) ready.</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={handleReset} data-testid="button-reset"
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors">New Round</button>
                  <button onClick={handleFullReset} data-testid="button-full-reset"
                    className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors">Full Reset</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Duel Mat */}
          <div className="flex-1 rounded-2xl overflow-hidden flex flex-col gap-px"
            style={{
              background: "radial-gradient(ellipse at 50% 50%, #0d2a2a 0%, #091820 40%, #06101a 100%)",
              border: "1px solid rgba(255,255,255,0.07)",
              boxShadow: "inset 0 0 80px rgba(0,100,150,0.08), 0 0 40px rgba(0,0,0,0.6)"
            }}>
            {/* Center divider line */}
            <div className="relative flex flex-col h-full">
              {/* OPPONENT FIELD — top half */}
              <div className="flex-1 flex flex-col justify-end px-4 pb-2 gap-1">
                {/* Opponent Spell/Trap Row (facing us — reversed order) */}
                <div className="flex items-center gap-1 justify-center">
                  <div className="w-[60px] h-[84px]" /> {/* spacer for field zone */}
                  {[0,1,2,3,4].map(i => (
                    <div key={i} className="w-[60px] h-[84px] rounded-lg border-2 border-dashed border-white/6 bg-white/2 flex items-center justify-center">
                      <span className="text-[8px] text-white/15">S/T</span>
                    </div>
                  ))}
                  <div className="flex flex-col gap-1 ml-2">
                    <div className="w-[60px] h-[40px] rounded border border-white/8 bg-white/3 flex items-center justify-center">
                      <span className="text-[8px] text-white/20">GY</span>
                    </div>
                    <div className="w-[60px] h-[40px] rounded border border-white/8 bg-white/3 flex items-center justify-center">
                      <span className="text-[8px] text-white/20">EX</span>
                    </div>
                  </div>
                </div>
                {/* Opponent Monster Row */}
                <div className="flex items-center gap-1 justify-center">
                  <div className="w-[60px] h-[84px]" /> {/* field zone placeholder */}
                  {[0,1,2,3,4].map(i => (
                    <div key={i} className="w-[60px] h-[84px] rounded-lg border-2 border-dashed border-white/6 bg-white/2 flex items-center justify-center">
                      <span className="text-[8px] text-white/15">MON</span>
                    </div>
                  ))}
                  <div className="w-[60px] h-[84px]" /> {/* spacer for extra deck side */}
                </div>
              </div>

              {/* Center line */}
              <div className="h-px w-full" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.06) 20%, rgba(99,179,237,0.15) 50%, rgba(255,255,255,0.06) 80%, transparent)" }} />

              {/* PLAYER FIELD — bottom half */}
              <div className="flex-1 flex flex-col justify-start px-4 pt-2 gap-1">
                {/* Player Monster Row */}
                <div className="flex items-center gap-1 justify-center">
                  {/* Field Zone */}
                  <div className="w-[60px] h-[84px] rounded-lg border-2 border-dashed border-amber-400/15 bg-amber-900/5 flex items-center justify-center flex-shrink-0">
                    <span className="text-[8px] text-amber-400/25 text-center leading-tight">FIELD<br/>ZONE</span>
                  </div>
                  {game.monsterZones.map((card, i) => (
                    <ZoneSlot key={i} card={card} label="MON" highlight={hasMirrorjade && card?.name === "Mirrorjade the Iceblade Dragon"} />
                  ))}
                  {/* Extra Deck + GY */}
                  <div className="flex flex-col gap-1 ml-2">
                    <div className="w-[60px] h-[40px] rounded border border-white/10 bg-white/4 flex items-center justify-center flex-shrink-0 relative">
                      {game.graveyard.length > 0 ? (
                        <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded">
                          <img
                            src={CARD_IMAGE_URL(game.graveyard[game.graveyard.length - 1].imageId)}
                            alt="GY"
                            className="w-full h-full object-cover opacity-70"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="text-[8px] font-bold text-white/80">GY {game.graveyard.length}</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[8px] text-white/25">GY</span>
                      )}
                    </div>
                    <div className="w-[60px] h-[40px] rounded border border-violet-500/20 bg-violet-900/10 flex items-center justify-center flex-shrink-0">
                      <span className="text-[8px] text-violet-300/40">EX {game.extraDeck.length}</span>
                    </div>
                  </div>
                </div>
                {/* Player Spell/Trap Row */}
                <div className="flex items-center gap-1 justify-center">
                  <div className="w-[60px] h-[84px]" /> {/* spacer */}
                  {game.spellTrapZones.map((card, i) => (
                    <ZoneSlot key={i} card={card} label="S/T" />
                  ))}
                  <div className="w-[60px] h-[84px]" /> {/* spacer */}
                </div>
              </div>
            </div>
          </div>

          {/* Hand Area */}
          <div className="flex-shrink-0">
            <div className="text-[10px] text-white/30 font-semibold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span>Your Hand</span>
              <span className="px-1.5 py-0.5 rounded bg-white/8 text-white/50">{game.hand.length}</span>
              {!gameOver && <span className="text-white/20 normal-case">— hover to preview, click to play</span>}
            </div>
            <div className="flex items-end justify-center min-h-[96px] pb-1 relative">
              <AnimatePresence mode="popLayout">
                {game.hand.map(card => (
                  <HandCard key={card.id} card={card} onClick={() => handlePlayCard(card)} disabled={gameOver} />
                ))}
                {game.hand.length === 0 && (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-white/20 text-sm italic self-center">
                    No cards in hand
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 flex-shrink-0">
            <motion.button
              data-testid="button-ai-turn"
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              onClick={handleAiTurn}
              disabled={aiThinking || gameOver}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 disabled:opacity-50 transition-all"
            >
              {aiThinking
                ? <><RefreshCw size={14} className="animate-spin" /> AI Thinking...</>
                : <><Cpu size={14} /> Run AI Turn</>}
            </motion.button>
            <motion.button
              data-testid="button-next-turn"
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              onClick={() => !gameOver && setGame(nextTurn(game))}
              disabled={gameOver}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm text-white bg-white/10 hover:bg-white/15 border border-white/10 disabled:opacity-50 transition-all"
            >
              <Play size={14} /> Next Turn
            </motion.button>
            <motion.button
              data-testid="button-reset-game"
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              onClick={handleReset}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm text-white/60 hover:text-white bg-white/5 hover:bg-white/10 border border-white/8 transition-all"
            >
              <RefreshCw size={14} /> Reset
            </motion.button>
          </div>
        </main>

        {/* Right panel */}
        <aside className="w-72 flex-shrink-0 border-l border-white/8 bg-black/30 flex flex-col overflow-hidden">
          {/* NN Stats */}
          <div className="p-3 border-b border-white/8">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-white/40 mb-2 flex items-center gap-1.5">
              <Cpu size={10} className="text-cyan-400" /> Neural Network
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <StatBox label="Steps" value={String(weights.trainSteps)} color="cyan" />
              <StatBox label="Avg Loss" value={avgLoss} color="yellow" />
              <StatBox label="Board" value={String(boardScore)} color="violet" />
            </div>
            <div className="mt-2 text-[9px] text-white/25 font-mono text-center">Architecture: 12→32→16→1 MLP</div>
          </div>

          {/* Graveyard preview */}
          {game.graveyard.length > 0 && (
            <div className="p-3 border-b border-white/8">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-white/30 mb-2">Graveyard ({game.graveyard.length})</div>
              <div className="flex gap-1 flex-wrap">
                {game.graveyard.slice(-5).map((c, i) => (
                  <CardImage key={`${c.id}-${i}`} card={c} size="xs" />
                ))}
              </div>
            </div>
          )}

          {/* Battle Log */}
          <div className="flex-1 p-3 overflow-hidden flex flex-col">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-white/30 mb-2 flex items-center gap-1.5">
              <ChevronRight size={10} /> Duel Log
            </div>
            <LogPanel entries={game.log} />
          </div>

          {/* Legend */}
          <div className="p-3 border-t border-white/8 space-y-1.5">
            <div className="text-[9px] text-white/20 font-semibold uppercase tracking-wider">Card Interactions</div>
            {[
              { name: "Aluber", color: "#a78bfa", desc: "30% Imperm negate → searches Branded Fusion" },
              { name: "Branded Fusion", color: "#67e8f9", desc: "30% Ash Blossom → Fusion Summons Mirrorjade" },
              { name: "Mirrorjade", color: "#22d3ee", desc: "3000 ATK Fusion. Goal card." },
            ].map(r => (
              <div key={r.name} className="flex gap-1.5 items-start">
                <span className="text-[9px] font-bold flex-shrink-0" style={{ color: r.color }}>{r.name}</span>
                <span className="text-[9px] text-white/30 leading-tight">{r.desc}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Pill({ label, value, color, icon }: { label: string; value: string; color: string; icon?: React.ReactNode }) {
  const colors: Record<string, string> = { white: "text-white", cyan: "text-cyan-400", violet: "text-violet-400", yellow: "text-yellow-400" };
  return (
    <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/8">
      {icon}
      <span className="text-[10px] text-white/40">{label}</span>
      <span className={`text-xs font-bold ${colors[color] || "text-white"}`}>{value}</span>
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color: string }) {
  const colors: Record<string, string> = { cyan: "text-cyan-400", yellow: "text-yellow-400", violet: "text-violet-400" };
  return (
    <div className="rounded-lg bg-white/5 p-2 text-center">
      <div className="text-[9px] text-white/35">{label}</div>
      <div className={`text-sm font-bold ${colors[color]}`}>{value}</div>
    </div>
  );
}
