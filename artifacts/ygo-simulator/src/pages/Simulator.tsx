import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, RefreshCw, Swords, ChevronRight, X, Eye } from "lucide-react";
import type { Card, FieldSlot, GameState, AttackTarget, Phase, Who } from "@/lib/gameEngine";
import {
  initGame, drawCard, normalSummon, setMonster, setSpellTrap, activateSpell, activateSetCard,
  declareAttack, goToBattlePhase, goToMain2, playerEndTurn, opponentDoTurn, tribuesRequired,
  skipToMain1, canPlayerAttack,
} from "@/lib/gameEngine";
import { CARD_IMAGE_URL } from "@/lib/cards";

// ─── Types ──────────────────────────────────────────────────────────────────

type UIMode =
  | { type: "idle" }
  | { type: "hand-selected"; handIdx: number; card: Card }
  | { type: "tribute-select"; handIdx: number; card: Card; required: number; selected: number[] }
  | { type: "zone-select-monster"; handIdx: number; card: Card; tributeIdxs: number[]; isSetting: boolean }
  | { type: "zone-select-spelltrap"; handIdx: number; card: Card }
  | { type: "attack-select"; attackerIdx: number; isEMZ: boolean }
  | { type: "opponent-turn" };

// ─── Card Image ──────────────────────────────────────────────────────────────

function CardImg({ card, size, dim }: { card: Card; size: number; dim?: boolean }) {
  const [err, setErr] = useState(false);
  return (
    <div className="rounded overflow-hidden flex-shrink-0"
      style={{ width: size, height: size * 1.45, opacity: dim ? 0.4 : 1, transition: "opacity .2s" }}>
      {err ? (
        <div className="w-full h-full bg-slate-800 flex items-center justify-center p-0.5">
          <span className="text-[7px] text-slate-400 text-center leading-tight">{card.name}</span>
        </div>
      ) : (
        <img src={CARD_IMAGE_URL(card.imageId)} alt={card.name}
          className="w-full h-full object-cover" draggable={false}
          onError={() => setErr(true)} />
      )}
    </div>
  );
}

function FaceDown({ size }: { size: number }) {
  return (
    <div className="rounded overflow-hidden flex-shrink-0"
      style={{ width: size, height: size * 1.45, background: "linear-gradient(145deg,#1a237e,#0d1456)", border: "1px solid #3949ab" }}>
      <div className="w-full h-full" style={{ backgroundImage: "repeating-linear-gradient(45deg,transparent,transparent 4px,rgba(255,255,255,.03) 4px,rgba(255,255,255,.03) 8px)" }}>
        <div className="w-full h-full flex items-center justify-center">
          <div className="rounded border border-indigo-500/30" style={{ width: size * 0.7, height: size * 0.7 * 1.45 }}>
            <div className="w-full h-full flex items-center justify-center">
              <div className="rounded-full border border-indigo-400/20" style={{ width: size * 0.35, height: size * 0.35 }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Deck Viewer Modal ───────────────────────────────────────────────────────

function DeckViewerModal({ cards, title, faceDown, onClose }: {
  cards: Card[]; title: string; faceDown?: boolean; onClose: () => void;
}) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}>
      <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9 }}
        onClick={e => e.stopPropagation()}
        className="bg-slate-900 border border-white/20 rounded-2xl p-4 max-w-[600px] w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-white">{title}</h2>
            <p className="text-[10px] text-white/40">{cards.length} card{cards.length !== 1 ? "s" : ""}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors">
            <X size={14} />
          </button>
        </div>
        <div className="overflow-y-auto flex-1">
          {cards.length === 0 ? (
            <div className="text-center py-8 text-white/30 text-sm">No cards</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {cards.map((card, i) => (
                <div key={card.uid ?? i} className="relative group">
                  {faceDown ? <FaceDown size={50} /> : <CardImg card={card} size={50} />}
                  {!faceDown && (
                    <motion.div initial={{ opacity: 0, y: 4 }} whileHover={{ opacity: 1, y: 0 }}
                      className="absolute bottom-[calc(100%+4px)] left-1/2 -translate-x-1/2 z-10 w-36 bg-slate-800 border border-white/20 rounded-lg p-2 pointer-events-none shadow-xl">
                      <div className="text-[10px] font-bold text-white leading-tight">{card.name}</div>
                      {card.level && <div className="text-[9px] text-yellow-400">Lv {card.level}</div>}
                      {card.atk !== undefined && (
                        <div className="text-[9px] text-yellow-300 font-mono">ATK/{card.atk} DEF/{card.def}</div>
                      )}
                      <div className="text-[8px] text-white/40 mt-0.5 leading-tight">{card.description}</div>
                    </motion.div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Life Points Bar ────────────────────────────────────────────────────────

function LPBar({ lp, max = 8000, name, side }: { lp: number; max?: number; name: string; side: "top" | "bottom" }) {
  const pct = Math.max(0, Math.min(100, (lp / max) * 100));
  const color = pct > 50 ? "#22c55e" : pct > 25 ? "#eab308" : "#ef4444";
  return (
    <div className={`flex items-center gap-2 ${side === "top" ? "flex-row-reverse" : "flex-row"}`}>
      <span className="text-[10px] font-bold text-white/60 w-16 shrink-0 text-right">{name}</span>
      <div className="relative flex-1 h-4 rounded-full bg-black/50 border border-white/10 overflow-hidden min-w-[60px]">
        <motion.div animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 100 }}
          className="absolute left-0 top-0 h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}bb, ${color})` }} />
        <div className="absolute inset-0 flex items-center justify-center text-[9px] font-mono font-bold text-white drop-shadow">{lp}</div>
      </div>
    </div>
  );
}

// ─── Log Panel ───────────────────────────────────────────────────────────────

function LogPanel({ entries }: { entries: GameState["log"] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: "smooth" }); }, [entries]);
  const colors: Record<string, string> = {
    play: "#4ade80", negate: "#f87171", special: "#67e8f9", info: "#94a3b8",
    damage: "#fb923c", destroy: "#a78bfa", win: "#34d399", phase: "#fbbf24", attack: "#f472b6",
  };
  return (
    <div className="flex-1 overflow-y-auto space-y-0.5 scrollbar-thin">
      {entries.slice(-80).map((e, i) => (
        <div key={i} className="flex gap-1 text-[10px] font-mono leading-snug">
          <span className="text-white/15 flex-shrink-0">›</span>
          <span style={{ color: colors[e.type] ?? "#94a3b8" }}>{e.message}</span>
        </div>
      ))}
      <div ref={ref} />
    </div>
  );
}

// ─── Zone Slot ───────────────────────────────────────────────────────────────

type ZoneLabel = "MON" | "S/T" | "FZ" | "GY" | "EX" | "DECK" | "EMZ";

function ZoneSlot({
  slot, label, size = 54,
  highlight, highlightColor = "green",
  selected, onClick,
}: {
  slot: FieldSlot | null; label: ZoneLabel; size?: number;
  highlight?: boolean; highlightColor?: "green" | "blue" | "red" | "yellow" | "cyan";
  selected?: boolean; onClick?: () => void;
}) {
  const ringColors = {
    green: "ring-2 ring-green-400 shadow-lg shadow-green-400/30",
    blue: "ring-2 ring-blue-400 shadow-lg shadow-blue-400/30",
    red: "ring-2 ring-red-400 shadow-lg shadow-red-400/30",
    yellow: "ring-2 ring-yellow-400 shadow-lg shadow-yellow-400/30",
    cyan: "ring-2 ring-cyan-400 shadow-lg shadow-cyan-400/30",
  };
  const h = size * 1.45;
  const [hovered, setHovered] = useState(false);
  return (
    <motion.div
      whileHover={onClick ? { scale: 1.06 } : undefined}
      whileTap={onClick ? { scale: 0.95 } : undefined}
      onClick={onClick}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={`relative flex-shrink-0 rounded cursor-${onClick ? "pointer" : "default"}
        ${highlight ? ringColors[highlightColor] : ""}
        ${selected ? "ring-2 ring-yellow-300" : ""}
        transition-all duration-150`}
      style={{ width: size, height: h }}
    >
      {slot ? (
        <>
          {slot.position === "facedown" ? (
            <FaceDown size={size} />
          ) : (
            <CardImg card={slot.card} size={size} />
          )}
          {slot.position === "atk" && slot.card.atk !== undefined && (
            <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-[7px] font-bold text-yellow-300 rounded-b py-px">
              {slot.card.atk}
            </div>
          )}
          {slot.position === "def" && slot.card.def !== undefined && (
            <div className="absolute bottom-0 left-0 right-0 bg-blue-900/80 text-center text-[7px] font-bold text-blue-200 rounded-b py-px">
              DEF {slot.card.def}
            </div>
          )}
          {/* Tooltip on hover */}
          <AnimatePresence>
            {hovered && slot.position !== "facedown" && (
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="absolute bottom-[calc(100%+4px)] left-1/2 -translate-x-1/2 z-50 w-36 bg-slate-900 border border-white/20 rounded-lg p-2 pointer-events-none shadow-2xl">
                <div className="text-[10px] font-bold text-white leading-tight">{slot.card.name}</div>
                {slot.card.level && <div className="text-[9px] text-yellow-400">Level {slot.card.level}</div>}
                {slot.card.atk !== undefined && <div className="text-[9px] font-mono text-yellow-300">ATK/{slot.card.atk} DEF/{slot.card.def}</div>}
                <div className="text-[8px] text-white/40 mt-0.5 leading-snug">{slot.card.description}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      ) : (
        <div className={`w-full h-full rounded border-2 border-dashed flex items-center justify-center
          ${highlight ? "border-current bg-current/5" : "border-white/10"}`}
          style={{ color: highlight ? (highlightColor === "green" ? "#4ade80" : highlightColor === "blue" ? "#60a5fa" : "#f87171") : undefined }}>
          <span className="text-[8px] text-inherit opacity-60">{label}</span>
        </div>
      )}
    </motion.div>
  );
}

// ─── Deck Pile (hoverable, shows viewer) ─────────────────────────────────────

function DeckPileZone({ cards, label, size = 54, title }: { cards: Card[]; label: string; size: number; title: string }) {
  const [showViewer, setShowViewer] = useState(false);
  const h = size * 1.45;
  return (
    <>
      <motion.div
        className="flex-shrink-0 rounded relative cursor-pointer group"
        style={{ width: size, height: h }}
        whileHover={{ scale: 1.06 }}
        onClick={() => cards.length > 0 && setShowViewer(true)}
      >
        {cards.length > 0 ? (
          <>
            <FaceDown size={size} />
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
              <span className="text-[8px] font-bold text-white/70 bg-black/60 px-1 rounded">{cards.length}</span>
            </div>
            {/* Eye icon on hover */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-all rounded">
              <Eye size={14} className="text-white/0 group-hover:text-white/80 transition-all" />
            </div>
          </>
        ) : (
          <div className="w-full h-full rounded border-2 border-dashed border-white/10 flex items-center justify-center">
            <span className="text-[8px] text-white/20">{label}</span>
          </div>
        )}
      </motion.div>
      <AnimatePresence>
        {showViewer && (
          <DeckViewerModal cards={cards} title={title} faceDown={false} onClose={() => setShowViewer(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

function ExDeckPileZone({ cards, size = 54 }: { cards: Card[]; size: number }) {
  const [showViewer, setShowViewer] = useState(false);
  const h = size * 1.45;
  return (
    <>
      <motion.div
        className="flex-shrink-0 rounded relative cursor-pointer group"
        style={{ width: size, height: h }}
        whileHover={{ scale: 1.06 }}
        onClick={() => cards.length > 0 && setShowViewer(true)}
      >
        {cards.length > 0 ? (
          <>
            <FaceDown size={size} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-[7px] text-violet-300 font-bold bg-violet-900/70 px-1 rounded">EX</div>
              <div className="text-[9px] font-bold text-white/80">{cards.length}</div>
            </div>
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-all rounded">
              <Eye size={14} className="text-violet-300/0 group-hover:text-violet-300/80 transition-all" />
            </div>
          </>
        ) : (
          <div className="w-full h-full rounded border-2 border-dashed border-violet-500/20 flex items-center justify-center">
            <span className="text-[7px] text-violet-300/30">EX</span>
          </div>
        )}
      </motion.div>
      <AnimatePresence>
        {showViewer && (
          <DeckViewerModal cards={cards} title="Extra Deck" onClose={() => setShowViewer(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

function GYPile({ cards, size }: { cards: Card[]; size: number }) {
  const h = size * 1.45;
  const [showViewer, setShowViewer] = useState(false);
  return (
    <>
      <motion.div className="flex-shrink-0 rounded relative cursor-pointer group"
        style={{ width: size, height: h }}
        whileHover={{ scale: 1.04 }}
        onClick={() => cards.length > 0 && setShowViewer(true)}>
        {cards.length > 0 ? (
          <>
            <CardImg card={cards[cards.length - 1]} size={size} />
            <div className="absolute inset-0 rounded bg-black/40 flex items-center justify-center">
              <span className="text-[9px] font-bold text-white/80 bg-black/60 px-1 rounded">GY {cards.length}</span>
            </div>
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-all rounded">
              <Eye size={14} className="text-white/0 group-hover:text-white/80 transition-all" />
            </div>
          </>
        ) : (
          <div className="w-full h-full rounded border-2 border-dashed border-white/10 flex items-center justify-center">
            <span className="text-[8px] text-white/20">GY</span>
          </div>
        )}
      </motion.div>
      <AnimatePresence>
        {showViewer && (
          <DeckViewerModal cards={cards} title="Graveyard" onClose={() => setShowViewer(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Phase button ─────────────────────────────────────────────────────────────

function PhaseBtn({ label, onClick, variant = "primary" }: { label: string; onClick: () => void; variant?: "primary" | "secondary" | "danger" }) {
  const cls = variant === "primary"
    ? "bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white"
    : variant === "danger"
      ? "bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white"
      : "bg-white/10 hover:bg-white/15 border border-white/10 text-white/80";
  return (
    <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
      onClick={onClick} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${cls}`}>
      {label}
    </motion.button>
  );
}

// ─── Hand Card ───────────────────────────────────────────────────────────────

function HandCard({ card, onSelect, selected, dimmed, size = 58 }: {
  card: Card; onSelect: () => void; selected?: boolean; dimmed?: boolean; size?: number;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <motion.div
      initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
      whileHover={{ y: -18, scale: 1.07 }}
      style={{ marginLeft: -10, zIndex: hovered ? 50 : 1 }}
      onClick={onSelect}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={`relative flex-shrink-0 cursor-pointer transition-opacity
        ${selected ? "ring-2 ring-yellow-400 rounded shadow-lg shadow-yellow-400/30" : ""}
        ${dimmed ? "opacity-40" : ""}`}
    >
      <div className="rounded overflow-hidden shadow-lg" style={{ width: size, height: size * 1.45 }}>
        <img src={CARD_IMAGE_URL(card.imageId)} alt={card.name}
          className="w-full h-full object-cover" draggable={false} />
      </div>
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
            className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 z-50 w-44 rounded-lg bg-slate-900 border border-white/20 p-2 pointer-events-none shadow-2xl">
            <div className="text-[11px] font-bold text-white">{card.name}</div>
            {card.level && <div className="text-[9px] text-yellow-400 mt-0.5">Level {card.level}</div>}
            {card.atk !== undefined && <div className="text-[9px] text-yellow-300 font-mono">ATK/{card.atk} DEF/{card.def}</div>}
            <p className="text-[9px] text-white/50 mt-1 leading-snug">{card.description}</p>
            <div className="mt-1 text-[8px] font-semibold uppercase" style={{
              color: card.cardType === "monster" ? "#a78bfa" : card.cardType === "spell" ? "#67e8f9" : card.cardType === "fusion" ? "#22d3ee" : "#f87171"
            }}>{card.cardType}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Action Panel ─────────────────────────────────────────────────────────────

function ActionPanel({ card, state, onAction, onCancel }: {
  card: Card; state: GameState;
  onAction: (a: "summon" | "set-monster" | "set-st" | "activate") => void;
  onCancel: () => void;
}) {
  const level = card.level ?? 0;
  const required = tribuesRequired(level);
  const monstersOnField = state.player.monsterZones.filter(Boolean).length;
  const canTribute = monstersOnField >= required;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="flex items-center gap-2 bg-slate-900/95 border border-white/20 rounded-xl px-3 py-2 shadow-2xl flex-wrap">
      <div className="flex items-center gap-2 mr-2">
        <div className="w-8 h-11 rounded overflow-hidden flex-shrink-0">
          <img src={CARD_IMAGE_URL(card.imageId)} alt="" className="w-full h-full object-cover" />
        </div>
        <span className="text-xs font-bold text-white max-w-[120px] leading-tight">{card.name}</span>
      </div>
      {card.cardType === "monster" && required === 0 && (
        <>
          <PhaseBtn label="Normal Summon (ATK)" onClick={() => onAction("summon")} />
          <PhaseBtn label="Set (DEF)" onClick={() => onAction("set-monster")} variant="secondary" />
        </>
      )}
      {card.cardType === "monster" && required > 0 && (
        canTribute
          ? <PhaseBtn label={`Tribute (${required}) → Summon`} onClick={() => onAction("summon")} variant="danger" />
          : <span className="text-[10px] text-red-400">Need {required} tribute(s) on field</span>
      )}
      {card.cardType === "spell" && (
        <>
          <PhaseBtn label="Activate" onClick={() => onAction("activate")} />
          <PhaseBtn label="Set face-down" onClick={() => onAction("set-st")} variant="secondary" />
        </>
      )}
      {card.cardType === "trap" && (
        <PhaseBtn label="Set face-down" onClick={() => onAction("set-st")} variant="secondary" />
      )}
      <button onClick={onCancel} className="p-1 rounded-lg hover:bg-white/10 text-white/50 hover:text-white">
        <X size={14} />
      </button>
    </motion.div>
  );
}

// ─── Start Screen ─────────────────────────────────────────────────────────────

function StartScreen({ onStart }: { onStart: (goingFirst: Who) => void }) {
  return (
    <div className="h-screen flex items-center justify-center bg-[#08090f]">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
        className="text-center">
        <div className="mb-8">
          <div className="text-4xl font-black text-white mb-2" style={{ textShadow: "0 0 30px rgba(139,92,246,.6)" }}>
            ⚔ YGO Duel Simulator
          </div>
          <div className="text-white/40 text-sm">Branded / Despia vs. Classic</div>
        </div>
        <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-6 max-w-sm mx-auto">
          <h2 className="text-white font-bold text-base mb-1">Choose Turn Order</h2>
          <p className="text-white/40 text-xs mb-5">Going first: skip Draw Phase, no Battle Phase on turn 1.<br />Going second: opponent plays first, but you can attack on your first turn.</p>
          <div className="flex flex-col gap-3">
            <motion.button
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              onClick={() => onStart("player")}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white font-bold text-sm transition-all shadow-lg">
              🔷 Go First
              <div className="text-[10px] font-normal text-white/70 mt-0.5">You start — no attack turn 1</div>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              onClick={() => onStart("opponent")}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-slate-700 to-slate-600 hover:from-slate-600 hover:to-slate-500 text-white font-bold text-sm transition-all border border-white/10">
              🔶 Go Second
              <div className="text-[10px] font-normal text-white/70 mt-0.5">Opponent starts — you can attack turn 1</div>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Main Simulator ────────────────────────────────────────────────────────────

const ZONE_SZ = 52;

export default function Simulator() {
  const [started, setStarted] = useState(false);
  const [game, setGame] = useState<GameState | null>(null);
  const [ui, setUI] = useState<UIMode>({ type: "idle" });
  const [oppProcessing, setOppProcessing] = useState(false);

  const resetUI = useCallback(() => setUI({ type: "idle" }), []);

  const handleStart = useCallback((goingFirst: Who) => {
    let g = initGame(goingFirst);
    if (goingFirst === "player") g = skipToMain1(g);
    setGame(g);
    setStarted(true);
  }, []);

  // Auto-run opponent turn
  useEffect(() => {
    if (!game) return;
    if (game.currentTurn === "opponent" && !game.winner && !oppProcessing) {
      setOppProcessing(true);
      setUI({ type: "opponent-turn" });
      const timer = setTimeout(() => {
        setGame(prev => prev ? opponentDoTurn(prev) : prev);
        setOppProcessing(false);
        setUI({ type: "idle" });
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [game?.currentTurn, game?.winner, oppProcessing]);

  // After opponent finishes, auto-advance player to Main 1
  useEffect(() => {
    if (!game) return;
    if (game.currentTurn === "player" && game.phase === "draw" && !oppProcessing) {
      setGame(prev => prev ? skipToMain1(prev) : prev);
    }
  }, [game?.currentTurn, game?.phase, oppProcessing]);

  if (!started || !game) return <StartScreen onStart={handleStart} />;

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleHandSelect = (handIdx: number) => {
    if (game.currentTurn !== "player" || game.winner) return;
    if (game.phase !== "main1" && game.phase !== "main2") return;
    const card = game.player.hand[handIdx];
    if (!card) return;
    setUI({ type: "hand-selected", handIdx, card });
  };

  const handleAction = (action: "summon" | "set-monster" | "set-st" | "activate") => {
    if (ui.type !== "hand-selected") return;
    const { handIdx, card } = ui;
    if (action === "activate") {
      setGame(activateSpell(game, handIdx));
      resetUI();
      return;
    }
    if (action === "set-st") {
      setUI({ type: "zone-select-spelltrap", handIdx, card });
      return;
    }
    if (action === "set-monster") {
      setUI({ type: "zone-select-monster", handIdx, card, tributeIdxs: [], isSetting: true });
      return;
    }
    if (action === "summon") {
      const required = tribuesRequired(card.level ?? 0);
      if (required > 0) {
        setUI({ type: "tribute-select", handIdx, card, required, selected: [] });
      } else {
        setUI({ type: "zone-select-monster", handIdx, card, tributeIdxs: [], isSetting: false });
      }
    }
  };

  const handleTributeClick = (zoneIdx: number) => {
    if (ui.type !== "tribute-select") return;
    const alreadySelected = ui.selected.includes(zoneIdx);
    const newSelected = alreadySelected ? ui.selected.filter(i => i !== zoneIdx) : [...ui.selected, zoneIdx];
    if (newSelected.length >= ui.required) {
      setUI({ type: "zone-select-monster", handIdx: ui.handIdx, card: ui.card, tributeIdxs: newSelected, isSetting: false });
    } else {
      setUI({ ...ui, selected: newSelected });
    }
  };

  const handleMonsterZoneClick = (zoneIdx: number) => {
    if (ui.type === "tribute-select") { handleTributeClick(zoneIdx); return; }
    if (ui.type !== "zone-select-monster") return;
    const { handIdx, card, tributeIdxs, isSetting } = ui;
    if (isSetting) {
      setGame(setMonster(game, handIdx, zoneIdx));
    } else {
      setGame(normalSummon(game, handIdx, zoneIdx, tributeIdxs, "atk"));
    }
    resetUI();
  };

  const handleSTZoneClick = (zoneIdx: number) => {
    if (ui.type !== "zone-select-spelltrap") return;
    setGame(setSpellTrap(game, ui.handIdx, zoneIdx));
    resetUI();
  };

  const handleMonsterAttackClick = (zoneIdx: number, isEMZ: boolean) => {
    if (game.phase !== "battle" || game.currentTurn !== "player") return;
    if (!canPlayerAttack(game)) return;
    const slot = isEMZ ? game.extraMonsterZones[zoneIdx] : game.player.monsterZones[zoneIdx];
    if (!slot || slot.position !== "atk" || slot.attackedThisTurn) return;
    setUI({ type: "attack-select", attackerIdx: zoneIdx, isEMZ });
  };

  const handleAttackTarget = (target: AttackTarget) => {
    if (ui.type !== "attack-select") return;
    setGame(declareAttack(game, ui.attackerIdx, ui.isEMZ, target));
    resetUI();
  };

  const handleActivateSet = (zoneIdx: number) => {
    if (game.phase !== "main1" && game.phase !== "main2" && game.phase !== "battle") return;
    setGame(activateSetCard(game, "player", zoneIdx));
  };

  const handleReset = () => {
    setStarted(false);
    setGame(null);
    resetUI();
    setOppProcessing(false);
  };

  // ── Highlight logic ──────────────────────────────────────────────────────

  type HL = { highlight: boolean; color: "green" | "blue" | "red" | "yellow" | "cyan"; onClick?: () => void; selected?: boolean };

  const playerMonsterHL = (i: number): HL => {
    const slot = game.player.monsterZones[i];
    if (ui.type === "tribute-select") {
      if (!slot) return { highlight: false, color: "green" };
      return { highlight: true, color: "red", onClick: () => handleTributeClick(i), selected: ui.selected.includes(i) };
    }
    if (ui.type === "zone-select-monster") {
      if (slot) return { highlight: false, color: "green" };
      return { highlight: true, color: "green", onClick: () => handleMonsterZoneClick(i) };
    }
    const inBattle = game.phase === "battle" && game.currentTurn === "player" && canPlayerAttack(game);
    if (inBattle && slot && slot.position === "atk" && !slot.attackedThisTurn) {
      const isSel = ui.type === "attack-select" && ui.attackerIdx === i && !ui.isEMZ;
      return { highlight: true, color: "yellow", onClick: () => handleMonsterAttackClick(i, false), selected: isSel };
    }
    return { highlight: false, color: "green" };
  };

  const oppMonsterHL = (i: number): HL => {
    if (ui.type !== "attack-select") return { highlight: false, color: "red" };
    if (!game.opponent.monsterZones[i]) return { highlight: false, color: "red" };
    return { highlight: true, color: "red", onClick: () => handleAttackTarget({ type: "monster", zoneIdx: i }) };
  };

  const emzHL = (i: number): HL => {
    const slot = game.extraMonsterZones[i];
    if (ui.type === "attack-select" && slot) {
      return { highlight: true, color: "red", onClick: () => handleAttackTarget({ type: "emz", emzIdx: i }) };
    }
    const inBattle = game.phase === "battle" && game.currentTurn === "player" && canPlayerAttack(game);
    if (inBattle && slot && slot.position === "atk" && !slot.attackedThisTurn) {
      const isSel = ui.type === "attack-select" && ui.attackerIdx === i && ui.isEMZ;
      return { highlight: true, color: "yellow", onClick: () => handleMonsterAttackClick(i, true), selected: isSel };
    }
    return { highlight: false, color: "green" };
  };

  const playerSTHL = (i: number): { highlight: boolean; onClick?: () => void } => {
    if (ui.type === "zone-select-spelltrap" && !game.player.spellTrapZones[i]) {
      return { highlight: true, onClick: () => handleSTZoneClick(i) };
    }
    const slot = game.player.spellTrapZones[i];
    if (slot?.position === "facedown" && game.currentTurn === "player") {
      return { highlight: false, onClick: () => handleActivateSet(i) };
    }
    return { highlight: false };
  };

  const isOppTurn = game.currentTurn === "opponent" || oppProcessing;
  const inBattle = game.phase === "battle" && game.currentTurn === "player";
  const attackAllowed = canPlayerAttack(game);
  const canGoToBattle = game.currentTurn === "player" && (game.phase === "main1" || game.phase === "main2") && !game.winner;
  const allAttacked = game.player.monsterZones.every(z => !z || z.attackedThisTurn)
    && game.extraMonsterZones.every(z => !z || z.attackedThisTurn);

  const phaseColor: Record<Phase, string> = {
    draw: "text-cyan-400", standby: "text-blue-400", main1: "text-green-400",
    battle: "text-red-400", main2: "text-yellow-400", end: "text-slate-400",
  };

  return (
    <div className="h-screen flex flex-col bg-[#08090f] text-white overflow-hidden select-none">
      {/* Header */}
      <header className="flex-shrink-0 px-3 py-1.5 border-b border-white/8 bg-black/60 flex items-center gap-3 z-20">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center">
            <Swords size={12} />
          </div>
          <span className="text-xs font-bold">YGO Duel Simulator</span>
        </div>
        <div className="flex-1 grid grid-cols-2 gap-2 max-w-[420px] mx-auto">
          <LPBar lp={game.opponent.lp} name="Opponent" side="top" />
          <LPBar lp={game.player.lp} name="You" side="bottom" />
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="text-white/30">Turn {game.turn}</span>
          <span className={`font-bold ${phaseColor[game.phase]}`}>{game.phase.replace(/(\d)/, " $1").toUpperCase()}</span>
          {!attackAllowed && game.currentTurn === "player" && (
            <span className="text-orange-400 font-semibold">No Attack (Turn 1)</span>
          )}
          <button onClick={handleReset} title="New Duel"
            className="p-1 rounded hover:bg-white/10 text-white/30 hover:text-white transition-colors">
            <RefreshCw size={12} />
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Duel mat */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Win overlay */}
          <AnimatePresence>
            {game.winner && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
                <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }}
                  className={`rounded-2xl p-8 text-center border ${game.winner === "player" ? "bg-emerald-900/80 border-emerald-400/50" : "bg-red-900/80 border-red-400/50"}`}>
                  <div className={`text-4xl font-black mb-2 ${game.winner === "player" ? "text-emerald-400" : "text-red-400"}`}>
                    {game.winner === "player" ? "🏆 You Win!" : "💀 You Lose!"}
                  </div>
                  <button onClick={handleReset}
                    className="mt-4 px-6 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold">New Duel</button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Opponent hand */}
          <div className="flex-shrink-0 flex items-center justify-center gap-1 px-4 py-1.5 bg-black/30">
            <span className="text-[10px] text-white/30 mr-2">Opp Hand ({game.opponent.hand.length})</span>
            <div className="flex">
              {game.opponent.hand.map((_, i) => (
                <div key={i} style={{ marginLeft: i > 0 ? -8 : 0 }}>
                  <FaceDown size={30} />
                </div>
              ))}
            </div>
          </div>

          {/* ── DUEL MAT ── */}
          <div className="flex-1 flex flex-col justify-center items-center px-2 overflow-hidden"
            style={{ background: "radial-gradient(ellipse at 50% 50%, #0a1e1e 0%, #070e14 60%, #050a0f 100%)" }}>

            {/* Opponent field */}
            <div className="flex flex-col gap-1">
              {/* Opp S/T row: [EX] [ST4][ST3][ST2][ST1][ST0] [DECK] */}
              <div className="flex items-center gap-1">
                <ExDeckPileZone cards={game.opponent.extraDeck} size={ZONE_SZ} />
                {[4, 3, 2, 1, 0].map(i => (
                  <ZoneSlot key={i} slot={game.opponent.spellTrapZones[i]} label="S/T" size={ZONE_SZ} />
                ))}
                <DeckPileZone cards={game.opponent.deck} label="DECK" size={ZONE_SZ} title="Opponent Deck" />
              </div>
              {/* Opp Monster row: [FZ] [M4][M3][M2][M1][M0] [GY] */}
              <div className="flex items-center gap-1">
                <ZoneSlot slot={game.opponent.fieldZone} label="FZ" size={ZONE_SZ} />
                {[4, 3, 2, 1, 0].map(i => {
                  const h = oppMonsterHL(i);
                  return <ZoneSlot key={i} slot={game.opponent.monsterZones[i]} label="MON" size={ZONE_SZ}
                    highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} />;
                })}
                <GYPile cards={game.opponent.graveyard} size={ZONE_SZ} />
              </div>
            </div>

            {/* Center divider + EMZ */}
            <div className="my-1 w-full flex items-center" style={{ maxWidth: (ZONE_SZ + 4) * 7 + 2 }}>
              <div className="flex-1 h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(99,179,237,.2) 30%,rgba(99,179,237,.3) 50%,rgba(99,179,237,.2) 70%,transparent)" }} />
            </div>
            <div className="flex items-center gap-1 mb-1" style={{ width: (ZONE_SZ + 4) * 7 }}>
              <div style={{ width: ZONE_SZ }} />
              {(() => { const h = emzHL(0); return <ZoneSlot slot={game.extraMonsterZones[0]} label="EMZ" size={ZONE_SZ}
                highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected} />; })()}
              <div style={{ width: ZONE_SZ * 3 + 12 }} className="flex items-center justify-center">
                <span className="text-[9px] text-white/10 tracking-widest uppercase">Extra Monster Zones</span>
              </div>
              {(() => { const h = emzHL(1); return <ZoneSlot slot={game.extraMonsterZones[1]} label="EMZ" size={ZONE_SZ}
                highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected} />; })()}
              <div style={{ width: ZONE_SZ }} />
            </div>

            {/* Player field */}
            <div className="flex flex-col gap-1">
              {/* Player Monster row: [FZ] [M0][M1][M2][M3][M4] [GY] */}
              <div className="flex items-center gap-1">
                <ZoneSlot slot={game.player.fieldZone} label="FZ" size={ZONE_SZ} />
                {[0, 1, 2, 3, 4].map(i => {
                  const h = playerMonsterHL(i);
                  return <ZoneSlot key={i} slot={game.player.monsterZones[i]} label="MON" size={ZONE_SZ}
                    highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected} />;
                })}
                <GYPile cards={game.player.graveyard} size={ZONE_SZ} />
              </div>
              {/* Player S/T row: [EX] [ST0][ST1][ST2][ST3][ST4] [DECK] */}
              <div className="flex items-center gap-1">
                <ExDeckPileZone cards={game.player.extraDeck} size={ZONE_SZ} />
                {[0, 1, 2, 3, 4].map(i => {
                  const h = playerSTHL(i);
                  const slot = game.player.spellTrapZones[i];
                  return <ZoneSlot key={i} slot={slot} label="S/T" size={ZONE_SZ}
                    highlight={h.highlight} highlightColor="blue" onClick={h.onClick} />;
                })}
                <DeckPileZone cards={game.player.deck} label="DECK" size={ZONE_SZ} title="Your Deck" />
              </div>
            </div>
          </div>

          {/* Player hand */}
          <div className="flex-shrink-0 bg-black/40 border-t border-white/8 px-4 py-2">
            <div className="text-[10px] text-white/30 mb-1">
              Your Hand ({game.player.hand.length})
              {(game.phase === "main1" || game.phase === "main2") && <span className="text-white/15 ml-1">— click a card to play it</span>}
            </div>
            <div className="flex items-end justify-center min-h-[76px]">
              <AnimatePresence mode="popLayout">
                {game.player.hand.map((card, idx) => (
                  <HandCard
                    key={card.uid} card={card} size={54}
                    selected={ui.type === "hand-selected" && ui.handIdx === idx}
                    dimmed={ui.type !== "idle" &&
                      !(ui.type === "hand-selected" && ui.handIdx === idx) &&
                      ui.type !== "tribute-select" && ui.type !== "zone-select-monster" && ui.type !== "zone-select-spelltrap"}
                    onSelect={() => handleHandSelect(idx)}
                  />
                ))}
                {game.player.hand.length === 0 && (
                  <div key="empty" className="text-white/20 text-xs italic self-center">Empty hand</div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Action bar */}
          <div className="flex-shrink-0 bg-black/60 border-t border-white/8 px-3 py-2 flex items-center gap-2 flex-wrap z-10 min-h-[52px]">
            <AnimatePresence mode="wait">
              {ui.type === "hand-selected" && (
                <ActionPanel key="action" card={ui.card} state={game} onAction={handleAction} onCancel={resetUI} />
              )}
              {ui.type === "tribute-select" && (
                <motion.div key="tribute" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-yellow-400 bg-yellow-900/30 border border-yellow-400/30 rounded-lg px-3 py-2">
                  <span>Select {ui.required - ui.selected.length} more tribute(s) from your field</span>
                  <button onClick={resetUI}><X size={12} /></button>
                </motion.div>
              )}
              {ui.type === "zone-select-monster" && (
                <motion.div key="zone-mon" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-green-400 bg-green-900/30 border border-green-400/30 rounded-lg px-3 py-2">
                  <span>Click a {ui.isSetting ? "free Monster Zone to Set" : "Monster Zone to Summon"} {ui.card.name}</span>
                  <button onClick={resetUI}><X size={12} /></button>
                </motion.div>
              )}
              {ui.type === "zone-select-spelltrap" && (
                <motion.div key="zone-st" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-blue-400 bg-blue-900/30 border border-blue-400/30 rounded-lg px-3 py-2">
                  <span>Click a Spell/Trap Zone to set {ui.card.name}</span>
                  <button onClick={resetUI}><X size={12} /></button>
                </motion.div>
              )}
              {ui.type === "attack-select" && (
                <motion.div key="attack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs text-red-400 bg-red-900/30 border border-red-400/30 rounded-lg px-3 py-2">
                    <Swords size={12} />
                    <span>Click opponent's monster to attack, or Direct Attack</span>
                    <button onClick={resetUI}><X size={12} /></button>
                  </div>
                  {!game.opponent.monsterZones.some(z => z !== null) && !game.extraMonsterZones.some(z => z !== null) && (
                    <PhaseBtn label="⚡ Direct Attack!" onClick={() => handleAttackTarget({ type: "direct" })} variant="danger" />
                  )}
                </motion.div>
              )}
              {ui.type === "opponent-turn" && (
                <motion.div key="opp" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-violet-400 bg-violet-900/30 border border-violet-400/30 rounded-lg px-3 py-2">
                  <Cpu size={12} className="animate-pulse" />
                  <span>Opponent is thinking...</span>
                </motion.div>
              )}
              {ui.type === "idle" && !isOppTurn && !game.winner && (
                <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 flex-wrap">
                  {canGoToBattle && attackAllowed && (
                    <PhaseBtn label="⚔ Battle Phase" onClick={() => setGame(goToBattlePhase(game))} variant="danger" />
                  )}
                  {canGoToBattle && !attackAllowed && (
                    <span className="text-[10px] text-orange-400/70 bg-orange-900/20 border border-orange-400/20 rounded-lg px-3 py-1.5">
                      ⛔ Cannot attack on first turn
                    </span>
                  )}
                  {inBattle && attackAllowed && allAttacked && (
                    <PhaseBtn label="→ Main Phase 2" onClick={() => setGame(goToMain2(game))} />
                  )}
                  {inBattle && attackAllowed && !allAttacked && (
                    <span className="text-[10px] text-red-300/50 flex items-center gap-1">
                      <Swords size={10} /> Tap your monster to attack, or end turn
                    </span>
                  )}
                  {game.currentTurn === "player" && !game.winner && (
                    <PhaseBtn label="End Turn →" onClick={() => setGame(playerEndTurn(game))} variant="secondary" />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>

        {/* Right panel */}
        <aside className="w-52 flex-shrink-0 border-l border-white/8 bg-black/40 flex flex-col overflow-hidden">
          <div className="px-3 pt-2 pb-1 border-b border-white/8">
            <div className="flex items-center gap-1 text-[10px] text-white/40 font-semibold uppercase tracking-wider">
              <ChevronRight size={10} /> Duel Log
            </div>
          </div>
          <div className="flex-1 overflow-hidden p-2">
            <LogPanel entries={game.log} />
          </div>
          <div className="p-2 border-t border-white/8 space-y-1">
            <div className="text-[9px] text-white/20 uppercase font-semibold tracking-wider mb-1">Rules</div>
            {[
              "Lv 1–4: Normal Summon free",
              "Lv 5–6: 1 Tribute",
              "Lv 7+: 2 Tributes",
              "1st turn = no Battle Phase",
              "Click GY/Deck to view",
              "Set traps: tap to activate",
            ].map((r, i) => (
              <div key={i} className="text-[9px] text-white/25 flex gap-1"><span className="text-white/15">•</span>{r}</div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
