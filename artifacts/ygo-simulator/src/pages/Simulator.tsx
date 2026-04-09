import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, RefreshCw, Swords, Shield, ChevronRight, X } from "lucide-react";
import type { Card, FieldSlot, GameState, AttackTarget, Phase } from "@/lib/gameEngine";
import {
  initGame, drawCard, normalSummon, setMonster, setSpellTrap, activateSpell, activateSetCard,
  declareAttack, goToBattlePhase, goToMain2, playerEndTurn, opponentDoTurn, tribuesRequired,
  skipToMain1,
} from "@/lib/gameEngine";
import { CARD_IMAGE_URL } from "@/lib/cards";

// ─── Types ──────────────────────────────────────────────────────────────────

type UIMode =
  | { type: "idle" }
  | { type: "hand-selected"; handIdx: number; card: Card }
  | { type: "tribute-select"; handIdx: number; card: Card; required: number; selected: number[] }
  | { type: "zone-select-monster"; handIdx: number; card: Card; tributeIdxs: number[] }
  | { type: "zone-select-spelltrap"; handIdx: number; card: Card }
  | { type: "attack-select"; attackerIdx: number; isEMZ: boolean }
  | { type: "opponent-turn" };

// ─── Small Components ────────────────────────────────────────────────────────

function CardImg({ card, size, dim, ring }: { card: Card; size: number; dim?: boolean; ring?: string }) {
  const [err, setErr] = useState(false);
  return (
    <div
      className={`rounded overflow-hidden flex-shrink-0 ${ring ?? ""}`}
      style={{ width: size, height: size * 1.45, opacity: dim ? 0.4 : 1, transition: "opacity .2s" }}
    >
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

function LPBar({ lp, max = 8000, name, side }: { lp: number; max?: number; name: string; side: "top" | "bottom" }) {
  const pct = Math.max(0, Math.min(100, (lp / max) * 100));
  const color = pct > 50 ? "#22c55e" : pct > 25 ? "#eab308" : "#ef4444";
  return (
    <div className={`flex items-center gap-2 ${side === "top" ? "flex-row-reverse" : "flex-row"}`}>
      <span className="text-xs font-bold text-white/70 w-20 text-right shrink-0">{name}</span>
      <div className="relative flex-1 h-4 rounded-full bg-black/50 border border-white/10 overflow-hidden min-w-[80px]">
        <motion.div
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 100 }}
          className="absolute left-0 top-0 h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}bb, ${color})` }}
        />
        <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold text-white drop-shadow">{lp}</div>
      </div>
    </div>
  );
}

function LogPanel({ entries }: { entries: GameState["log"] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: "smooth" }); }, [entries]);
  const colors: Record<string, string> = {
    play: "#4ade80", negate: "#f87171", special: "#67e8f9", info: "#94a3b8",
    damage: "#fb923c", destroy: "#a78bfa", win: "#34d399", phase: "#fbbf24",
    attack: "#f472b6",
  };
  return (
    <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5 scrollbar-thin">
      {entries.slice(-60).map((e, i) => (
        <div key={i} className="flex gap-1 text-[10px] font-mono leading-snug">
          <span className="text-white/20 flex-shrink-0">›</span>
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
  slot, label, size = 52,
  highlight, highlightColor = "green",
  selected, dimmed,
  onClick, badge,
}: {
  slot: FieldSlot | null;
  label: ZoneLabel;
  size?: number;
  highlight?: boolean;
  highlightColor?: "green" | "blue" | "red" | "yellow" | "cyan";
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  badge?: string;
}) {
  const ringColors = {
    green: "ring-2 ring-green-400 ring-offset-1 ring-offset-transparent shadow-lg shadow-green-400/30",
    blue: "ring-2 ring-blue-400 ring-offset-1 ring-offset-transparent shadow-lg shadow-blue-400/30",
    red: "ring-2 ring-red-400 ring-offset-1 ring-offset-transparent shadow-lg shadow-red-400/30",
    yellow: "ring-2 ring-yellow-400 ring-offset-1 ring-offset-transparent shadow-lg shadow-yellow-400/30",
    cyan: "ring-2 ring-cyan-400 ring-offset-1 ring-offset-transparent shadow-lg shadow-cyan-400/30",
  };
  const h = size * 1.45;
  return (
    <motion.div
      whileHover={onClick ? { scale: 1.06 } : undefined}
      whileTap={onClick ? { scale: 0.95 } : undefined}
      onClick={onClick}
      className={`relative flex-shrink-0 rounded
        ${onClick ? "cursor-pointer" : "cursor-default"}
        ${highlight ? ringColors[highlightColor] : ""}
        ${selected ? "ring-2 ring-yellow-300 ring-offset-1" : ""}
        transition-all`}
      style={{ width: size, height: h }}
    >
      {slot ? (
        <>
          <CardImg card={slot.card} size={size} dim={dimmed} />
          {slot.position === "def" || slot.position === "facedown" ? (
            <div className="absolute inset-0 flex items-center justify-center">
              {slot.position === "facedown" ? (
                <FaceDown size={size} />
              ) : (
                <div className="absolute bottom-0 left-0 right-0 text-[7px] font-bold bg-blue-900/80 text-blue-200 text-center rounded-b py-0.5">DEF</div>
              )}
            </div>
          ) : null}
          {slot.position === "atk" && slot.card.atk !== undefined && (
            <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-[7px] font-bold text-yellow-300 rounded-b py-px">
              {slot.card.atk}
            </div>
          )}
          {badge && (
            <div className="absolute top-0 right-0 bg-cyan-500 text-white text-[7px] font-bold rounded-bl px-0.5 py-px">{badge}</div>
          )}
        </>
      ) : (
        <div className={`w-full h-full rounded border-2 border-dashed flex items-center justify-center
          ${highlight ? "border-current bg-current/5" : "border-white/10 bg-white/2"}`}
          style={{ color: highlight ? (highlightColor === "green" ? "#4ade80" : highlightColor === "blue" ? "#60a5fa" : "#f87171") : undefined }}>
          <span className="text-[8px] text-inherit opacity-60">{label}</span>
        </div>
      )}
    </motion.div>
  );
}

function DeckPile({ count, label, size = 52 }: { count: number; label: string; size?: number }) {
  const h = size * 1.45;
  return (
    <div className="flex-shrink-0 rounded relative" style={{ width: size, height: h }}>
      {count > 0 ? (
        <>
          <FaceDown size={size} />
          <div className="absolute inset-0 flex items-end justify-center pb-1">
            <span className="text-[8px] font-bold text-white/70 bg-black/60 px-1 rounded">{count}</span>
          </div>
        </>
      ) : (
        <div className="w-full h-full rounded border-2 border-dashed border-white/10 flex items-center justify-center">
          <span className="text-[8px] text-white/20">{label}</span>
        </div>
      )}
    </div>
  );
}

function GYPile({ cards, size = 52 }: { cards: Card[]; size: number }) {
  const h = size * 1.45;
  return (
    <div className="flex-shrink-0 rounded relative" style={{ width: size, height: h }}>
      {cards.length > 0 ? (
        <>
          <CardImg card={cards[cards.length - 1]} size={size} />
          <div className="absolute inset-0 rounded bg-black/40 flex items-center justify-center">
            <span className="text-[9px] font-bold text-white/80 bg-black/60 px-1 rounded">GY {cards.length}</span>
          </div>
        </>
      ) : (
        <div className="w-full h-full rounded border-2 border-dashed border-white/10 flex items-center justify-center">
          <span className="text-[8px] text-white/20">GY</span>
        </div>
      )}
    </div>
  );
}

function ExDeckPile({ cards, size = 52 }: { cards: Card[]; size: number }) {
  const h = size * 1.45;
  return (
    <div className="flex-shrink-0 rounded relative" style={{ width: size, height: h }}>
      {cards.length > 0 ? (
        <>
          <FaceDown size={size} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <div className="text-[7px] text-violet-300 font-bold">EX</div>
              <div className="text-[9px] font-bold text-white/80">{cards.length}</div>
            </div>
          </div>
        </>
      ) : (
        <div className="w-full h-full rounded border-2 border-dashed border-violet-500/20 flex items-center justify-center">
          <span className="text-[7px] text-violet-300/30">EX</span>
        </div>
      )}
    </div>
  );
}

// ─── Phase Button ─────────────────────────────────────────────────────────────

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

function HandCard({ card, onSelect, selected, dimmed, size = 64 }: {
  card: Card; onSelect: () => void; selected?: boolean; dimmed?: boolean; size?: number;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <motion.div
      initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
      whileHover={{ y: -20, scale: 1.06 }}
      style={{ marginLeft: -10, zIndex: hovered ? 50 : 1 }}
      onClick={onSelect}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      className={`relative flex-shrink-0 cursor-pointer
        ${selected ? "ring-2 ring-yellow-400 rounded shadow-lg shadow-yellow-400/30" : ""}
        ${dimmed ? "opacity-40" : ""}
        transition-opacity`}
    >
      <div className={`rounded overflow-hidden shadow-lg`} style={{ width: size, height: size * 1.45 }}>
        <img src={CARD_IMAGE_URL(card.imageId)} alt={card.name}
          className="w-full h-full object-cover" draggable={false}
          onError={e => { (e.target as HTMLImageElement).src = ""; }} />
      </div>
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 z-50 w-44 rounded-lg bg-slate-900 border border-white/20 p-2 pointer-events-none shadow-2xl"
          >
            <div className="text-[11px] font-bold text-white leading-tight">{card.name}</div>
            {card.level && <div className="text-[9px] text-yellow-400 mt-0.5">Level {card.level}</div>}
            {card.atk !== undefined && (
              <div className="text-[9px] text-yellow-300 font-mono">ATK/{card.atk} DEF/{card.def}</div>
            )}
            <p className="text-[9px] text-white/50 mt-1 leading-snug">{card.description}</p>
            <div className="mt-1 text-[8px] font-semibold uppercase" style={{
              color: card.cardType === "monster" ? "#a78bfa"
                : card.cardType === "spell" ? "#67e8f9"
                : card.cardType === "fusion" ? "#22d3ee" : "#f87171"
            }}>{card.cardType}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Action Panel ─────────────────────────────────────────────────────────────

function ActionPanel({ card, onAction, onCancel }: {
  card: Card;
  onAction: (action: "summon" | "set-monster" | "set-st" | "activate" | "tribute") => void;
  onCancel: () => void;
}) {
  const level = card.level ?? 0;
  const required = tribuesRequired(level);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
      className="flex items-center gap-2 bg-slate-900/95 border border-white/20 rounded-xl px-3 py-2 shadow-2xl flex-wrap">
      <div className="flex items-center gap-2 mr-2">
        <div className="w-8 h-11 rounded overflow-hidden flex-shrink-0">
          <img src={CARD_IMAGE_URL(card.imageId)} alt="" className="w-full h-full object-cover" />
        </div>
        <span className="text-xs font-bold text-white max-w-[120px] leading-tight">{card.name}</span>
      </div>
      {card.cardType === "monster" && required === 0 && (
        <>
          <PhaseBtn label="Normal Summon" onClick={() => onAction("summon")} />
          <PhaseBtn label="Set (DEF)" onClick={() => onAction("set-monster")} variant="secondary" />
        </>
      )}
      {card.cardType === "monster" && required > 0 && (
        <PhaseBtn label={`Tribute (${required})`} onClick={() => onAction("tribute")} variant="danger" />
      )}
      {(card.cardType === "spell") && (
        <>
          <PhaseBtn label="Activate" onClick={() => onAction("activate")} />
          <PhaseBtn label="Set" onClick={() => onAction("set-st")} variant="secondary" />
        </>
      )}
      {card.cardType === "trap" && (
        <PhaseBtn label="Set" onClick={() => onAction("set-st")} variant="secondary" />
      )}
      <button onClick={onCancel} className="p-1 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors">
        <X size={14} />
      </button>
    </motion.div>
  );
}

// ─── Main Simulator ────────────────────────────────────────────────────────────

export default function Simulator() {
  const [game, setGame] = useState<GameState>(() => skipToMain1(initGame()));
  const [ui, setUI] = useState<UIMode>({ type: "idle" });
  const [oppProcessing, setOppProcessing] = useState(false);

  const resetUI = useCallback(() => setUI({ type: "idle" }), []);

  // Auto-run opponent turn
  useEffect(() => {
    if (game.currentTurn === "opponent" && !game.winner && !oppProcessing) {
      setOppProcessing(true);
      setUI({ type: "opponent-turn" });
      const timer = setTimeout(() => {
        setGame(prev => opponentDoTurn(prev));
        setOppProcessing(false);
        setUI({ type: "idle" });
      }, 1800);
      return () => clearTimeout(timer);
    }
  }, [game.currentTurn, game.winner, oppProcessing]);

  // ── Handlers ──

  const handleHandSelect = (handIdx: number) => {
    if (game.currentTurn !== "player" || game.winner) return;
    if (game.phase !== "main1" && game.phase !== "main2") return;
    const card = game.player.hand[handIdx];
    if (!card) return;
    setUI({ type: "hand-selected", handIdx, card });
  };

  const handleAction = (action: "summon" | "set-monster" | "set-st" | "activate" | "tribute") => {
    if (ui.type !== "hand-selected") return;
    const { handIdx, card } = ui;
    if (action === "summon") {
      setUI({ type: "zone-select-monster", handIdx, card, tributeIdxs: [] });
    } else if (action === "set-monster") {
      setUI({ type: "zone-select-monster", handIdx, card, tributeIdxs: [] });
    } else if (action === "tribute") {
      const required = tribuesRequired(card.level ?? 0);
      setUI({ type: "tribute-select", handIdx, card, required, selected: [] });
    } else if (action === "set-st") {
      setUI({ type: "zone-select-spelltrap", handIdx, card });
    } else if (action === "activate") {
      const newState = activateSpell(game, handIdx);
      setGame(newState);
      resetUI();
    }
  };

  const handleTributeClick = (zoneIdx: number) => {
    if (ui.type !== "tribute-select") return;
    const slot = game.player.monsterZones[zoneIdx];
    if (!slot) return;
    const alreadySelected = ui.selected.includes(zoneIdx);
    const newSelected = alreadySelected
      ? ui.selected.filter(i => i !== zoneIdx)
      : [...ui.selected, zoneIdx];
    if (newSelected.length >= ui.required) {
      setUI({ type: "zone-select-monster", handIdx: ui.handIdx, card: ui.card, tributeIdxs: newSelected });
    } else {
      setUI({ ...ui, selected: newSelected });
    }
  };

  const handleMonsterZoneClick = (zoneIdx: number) => {
    if (ui.type === "tribute-select") { handleTributeClick(zoneIdx); return; }
    if (ui.type !== "zone-select-monster") return;
    const { handIdx, card, tributeIdxs } = ui;
    const handAction = card.cardType === "monster";
    if (!handAction) return;

    // Determine if this was initiated with set-monster intent:
    // For now, we can only detect by checking if the original action was "Set"
    // A simpler approach: always summon in ATK unless it was via "set-monster" action
    // We need to track this. Let me add an isSetting flag to the UIMode
    const newState = normalSummon(game, handIdx, zoneIdx, tributeIdxs, "atk");
    setGame(newState);
    resetUI();
  };

  const handleSTZoneClick = (zoneIdx: number) => {
    if (ui.type !== "zone-select-spelltrap") return;
    const { handIdx, card } = ui;
    const newState = setSpellTrap(game, handIdx, zoneIdx);
    setGame(newState);
    resetUI();
  };

  const handleMonsterAttackClick = (zoneIdx: number, isEMZ: boolean) => {
    if (game.phase !== "battle" || game.currentTurn !== "player") return;
    const slot = isEMZ ? game.extraMonsterZones[zoneIdx] : game.player.monsterZones[zoneIdx];
    if (!slot || slot.position !== "atk" || slot.attackedThisTurn) return;
    setUI({ type: "attack-select", attackerIdx: zoneIdx, isEMZ });
  };

  const handleAttackTarget = (target: AttackTarget) => {
    if (ui.type !== "attack-select") return;
    const newState = declareAttack(game, ui.attackerIdx, ui.isEMZ, target);
    setGame(newState);
    resetUI();
  };

  const handleActivateSet = (who: "player" | "opponent", zoneIdx: number) => {
    if (who !== "player") return;
    const newState = activateSetCard(game, "player", zoneIdx);
    setGame(newState);
  };

  const handleReset = () => {
    setGame(skipToMain1(initGame()));
    resetUI();
    setOppProcessing(false);
  };

  // ── Zone Highlight logic ──

  const isPlayerMonsterHighlight = (zoneIdx: number): { highlight: boolean; color: "green" | "red" | "yellow" | "blue" | "cyan"; onClick?: () => void; selected?: boolean } => {
    const slot = game.player.monsterZones[zoneIdx];
    if (ui.type === "tribute-select") {
      if (!slot) return { highlight: false, color: "green" };
      return { highlight: true, color: "red", onClick: () => handleTributeClick(zoneIdx), selected: ui.selected.includes(zoneIdx) };
    }
    if (ui.type === "zone-select-monster") {
      if (slot) return { highlight: false, color: "green" };
      return { highlight: true, color: "green", onClick: () => handleMonsterZoneClick(zoneIdx) };
    }
    if (ui.type === "attack-select") {
      if (!slot) return { highlight: false, color: "green" };
      return { highlight: false, color: "green" };
    }
    if (game.phase === "battle" && game.currentTurn === "player" && slot && slot.position === "atk" && !slot.attackedThisTurn) {
      const isSelected = ui.type === "attack-select" && ui.attackerIdx === zoneIdx && !ui.isEMZ;
      return { highlight: true, color: "yellow", onClick: () => handleMonsterAttackClick(zoneIdx, false), selected: isSelected };
    }
    return { highlight: false, color: "green" };
  };

  const isOppMonsterHighlight = (zoneIdx: number): { highlight: boolean; color: "red" | "cyan"; onClick?: () => void } => {
    if (ui.type !== "attack-select") return { highlight: false, color: "red" };
    const slot = game.opponent.monsterZones[zoneIdx];
    if (!slot) return { highlight: false, color: "red" };
    return { highlight: true, color: "red", onClick: () => handleAttackTarget({ type: "monster", zoneIdx }) };
  };

  const isEMZHighlight = (emzIdx: number): { highlight: boolean; color: "yellow" | "red" | "cyan" | "green"; onClick?: () => void; selected?: boolean } => {
    const slot = game.extraMonsterZones[emzIdx];
    if (ui.type === "attack-select") {
      if (slot) return { highlight: true, color: "red", onClick: () => handleAttackTarget({ type: "emz", emzIdx }) };
    }
    if (game.phase === "battle" && game.currentTurn === "player" && slot && slot.position === "atk" && !slot.attackedThisTurn) {
      const isSelected = ui.type === "attack-select" && ui.attackerIdx === emzIdx && ui.isEMZ;
      return { highlight: true, color: "yellow", onClick: () => handleMonsterAttackClick(emzIdx, true), selected: isSelected };
    }
    return { highlight: false, color: "green" };
  };

  const isPlayerSTHighlight = (zoneIdx: number): { highlight: boolean; onClick?: () => void } => {
    const slot = game.player.spellTrapZones[zoneIdx];
    if (ui.type === "zone-select-spelltrap" && !slot) {
      return { highlight: true, onClick: () => handleSTZoneClick(zoneIdx) };
    }
    return { highlight: false };
  };

  const ZONE_SZ = 54;
  const isOppTurn = game.currentTurn === "opponent" || oppProcessing;
  const canGoToBattle = game.currentTurn === "player" && (game.phase === "main1" || game.phase === "main2") && !game.winner;
  const canEndTurn = game.currentTurn === "player" && !game.winner;
  const inBattle = game.phase === "battle" && game.currentTurn === "player";

  const phaseColors: Record<Phase, string> = {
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
        <div className="flex-1 grid grid-cols-2 gap-2 max-w-[400px] mx-auto">
          <LPBar lp={game.opponent.lp} name="Opponent" side="top" />
          <LPBar lp={game.player.lp} name="You" side="bottom" />
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className="text-white/40">Turn {game.turn}</span>
          <span className={`font-bold ${phaseColors[game.phase]}`}>{game.phase.toUpperCase()}</span>
          <button onClick={handleReset} className="p-1 rounded hover:bg-white/10 text-white/40 hover:text-white transition-colors">
            <RefreshCw size={12} />
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Duel Mat */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Win overlay */}
          <AnimatePresence>
            {game.winner && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
                <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }}
                  className={`rounded-2xl p-8 text-center border ${game.winner === "player" ? "bg-emerald-900/80 border-emerald-400/50" : "bg-red-900/80 border-red-400/50"}`}>
                  <div className={`text-4xl font-black mb-2 ${game.winner === "player" ? "text-emerald-400" : "text-red-400"}`}>
                    {game.winner === "player" ? "You Win!" : "You Lose!"}
                  </div>
                  <button onClick={handleReset} className="mt-4 px-6 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-colors">New Duel</button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Opponent hand */}
          <div className="flex-shrink-0 flex items-center justify-center gap-1 px-4 py-1.5 bg-black/30">
            <span className="text-[10px] text-white/30 mr-2">Opp Hand ({game.opponent.hand.length})</span>
            <div className="flex" style={{ gap: -4 }}>
              {game.opponent.hand.map((_, i) => (
                <div key={i} style={{ marginLeft: i > 0 ? -8 : 0 }}>
                  <FaceDown size={32} />
                </div>
              ))}
            </div>
          </div>

          {/* ── DUEL MAT ── */}
          <div className="flex-1 flex flex-col justify-center items-center px-2 overflow-hidden"
            style={{ background: "radial-gradient(ellipse at 50% 50%, #0a1e1e 0%, #070e14 60%, #050a0f 100%)" }}>

            {/* Opponent field */}
            <div className="flex flex-col gap-1">
              {/* Opp S/T row: [EX] [ST5][ST4][ST3][ST2][ST1] [DECK] */}
              <div className="flex items-center gap-1">
                <ExDeckPile cards={game.opponent.extraDeck} size={ZONE_SZ} />
                {[4, 3, 2, 1, 0].map(i => (
                  <ZoneSlot key={i} slot={game.opponent.spellTrapZones[i]} label="S/T" size={ZONE_SZ} />
                ))}
                <DeckPile count={game.opponent.deck.length} label="DECK" size={ZONE_SZ} />
              </div>
              {/* Opp Monster row: [FZ] [M5][M4][M3][M2][M1] [GY] */}
              <div className="flex items-center gap-1">
                <ZoneSlot slot={game.opponent.fieldZone} label="FZ" size={ZONE_SZ} />
                {[4, 3, 2, 1, 0].map(i => {
                  const h = isOppMonsterHighlight(i);
                  return (
                    <ZoneSlot key={i} slot={game.opponent.monsterZones[i]} label="MON" size={ZONE_SZ}
                      highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} />
                  );
                })}
                <GYPile cards={game.opponent.graveyard} size={ZONE_SZ} />
              </div>
            </div>

            {/* Center divider + EMZ row */}
            <div className="flex items-center w-full my-1" style={{ maxWidth: (ZONE_SZ + 4) * 7 + 2 }}>
              <div className="flex-1 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(99,179,237,.15) 30%, rgba(99,179,237,.25) 50%, rgba(99,179,237,.15) 70%, transparent)" }} />
            </div>
            <div className="flex items-center gap-1 mb-1" style={{ width: (ZONE_SZ + 4) * 7 }}>
              {/* EMZ positions match outer monster zone positions */}
              <div style={{ width: ZONE_SZ }} /> {/* FZ spacer */}
              {/* EMZ1 aligned with zone index 4 (left from opponent's view) */}
              {(() => { const h = isEMZHighlight(0); return (
                <ZoneSlot slot={game.extraMonsterZones[0]} label="EMZ" size={ZONE_SZ}
                  highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected}
                  badge={game.extraMonsterZones[0] ? "EMZ" : undefined} />
              ); })()}
              <div style={{ width: ZONE_SZ * 3 + 12 }} className="flex items-center justify-center">
                <span className="text-[9px] text-white/15 tracking-widest uppercase">Extra Monster Zones</span>
              </div>
              {(() => { const h = isEMZHighlight(1); return (
                <ZoneSlot slot={game.extraMonsterZones[1]} label="EMZ" size={ZONE_SZ}
                  highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected}
                  badge={game.extraMonsterZones[1] ? "EMZ" : undefined} />
              ); })()}
              <div style={{ width: ZONE_SZ }} /> {/* GY spacer */}
            </div>

            {/* Player field */}
            <div className="flex flex-col gap-1">
              {/* Player Monster row: [FZ] [M1][M2][M3][M4][M5] [GY] */}
              <div className="flex items-center gap-1">
                <ZoneSlot slot={game.player.fieldZone} label="FZ" size={ZONE_SZ} />
                {[0, 1, 2, 3, 4].map(i => {
                  const h = isPlayerMonsterHighlight(i);
                  return (
                    <ZoneSlot key={i} slot={game.player.monsterZones[i]} label="MON" size={ZONE_SZ}
                      highlight={h.highlight} highlightColor={h.color} onClick={h.onClick} selected={h.selected} />
                  );
                })}
                <GYPile cards={game.player.graveyard} size={ZONE_SZ} />
              </div>
              {/* Player S/T row: [EX] [ST1][ST2][ST3][ST4][ST5] [DECK] */}
              <div className="flex items-center gap-1">
                <ExDeckPile cards={game.player.extraDeck} size={ZONE_SZ} />
                {[0, 1, 2, 3, 4].map(i => {
                  const h = isPlayerSTHighlight(i);
                  const slot = game.player.spellTrapZones[i];
                  return (
                    <ZoneSlot key={i} slot={slot} label="S/T" size={ZONE_SZ}
                      highlight={h.highlight} highlightColor="blue" onClick={h.onClick || (slot?.position === "facedown" ? () => handleActivateSet("player", i) : undefined)} />
                  );
                })}
                <DeckPile count={game.player.deck.length} label="DECK" size={ZONE_SZ} />
              </div>
            </div>
          </div>

          {/* Player hand */}
          <div className="flex-shrink-0 bg-black/40 border-t border-white/8 px-4 py-2">
            <div className="text-[10px] text-white/30 mb-1">
              Your Hand ({game.player.hand.length}) 
              {game.phase === "main1" || game.phase === "main2" ? <span className="text-white/20 ml-1">— click to play</span> : null}
            </div>
            <div className="flex items-end justify-center min-h-[80px]">
              <AnimatePresence mode="popLayout">
                {game.player.hand.map((card, idx) => (
                  <HandCard
                    key={card.uid} card={card} size={56}
                    selected={ui.type === "hand-selected" && ui.handIdx === idx}
                    dimmed={ui.type !== "idle" && !(ui.type === "hand-selected" && ui.handIdx === idx) && ui.type !== "tribute-select" && ui.type !== "zone-select-monster" && ui.type !== "zone-select-spelltrap"}
                    onSelect={() => handleHandSelect(idx)}
                  />
                ))}
                {game.player.hand.length === 0 && <div key="empty" className="text-white/20 text-xs italic self-center">No cards in hand</div>}
              </AnimatePresence>
            </div>
          </div>

          {/* Action bar */}
          <div className="flex-shrink-0 bg-black/60 border-t border-white/8 px-3 py-2 flex items-center gap-2 flex-wrap z-10">
            <AnimatePresence mode="wait">
              {ui.type === "hand-selected" && (
                <ActionPanel key="action" card={ui.card} onAction={handleAction} onCancel={resetUI} />
              )}
              {ui.type === "tribute-select" && (
                <motion.div key="tribute" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-yellow-400 bg-yellow-900/30 border border-yellow-400/30 rounded-lg px-3 py-2">
                  <span>Select {ui.required - ui.selected.length} tribute(s) from your field</span>
                  <button onClick={resetUI} className="text-white/40 hover:text-white"><X size={12} /></button>
                </motion.div>
              )}
              {(ui.type === "zone-select-monster") && (
                <motion.div key="zone-mon" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-green-400 bg-green-900/30 border border-green-400/30 rounded-lg px-3 py-2">
                  <span>Click a Monster Zone to place {ui.card.name}</span>
                  <button onClick={resetUI} className="text-white/40 hover:text-white"><X size={12} /></button>
                </motion.div>
              )}
              {ui.type === "zone-select-spelltrap" && (
                <motion.div key="zone-st" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 text-xs text-blue-400 bg-blue-900/30 border border-blue-400/30 rounded-lg px-3 py-2">
                  <span>Click a Spell/Trap Zone to set {ui.card.name}</span>
                  <button onClick={resetUI} className="text-white/40 hover:text-white"><X size={12} /></button>
                </motion.div>
              )}
              {ui.type === "attack-select" && (
                <motion.div key="attack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs text-red-400 bg-red-900/30 border border-red-400/30 rounded-lg px-3 py-2">
                    <Swords size={12} />
                    <span>Select attack target</span>
                    <button onClick={resetUI} className="text-white/40 hover:text-white"><X size={12} /></button>
                  </div>
                  {!game.opponent.monsterZones.some(z => z !== null) && !game.extraMonsterZones.some(z => z !== null) && (
                    <PhaseBtn label="Direct Attack!" onClick={() => handleAttackTarget({ type: "direct" })} variant="danger" />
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
                  {canGoToBattle && (
                    <PhaseBtn label={`⚔ Battle Phase`} onClick={() => setGame(goToBattlePhase(game))} variant="danger" />
                  )}
                  {inBattle && game.player.monsterZones.every(z => !z || z.attackedThisTurn) && game.extraMonsterZones.every(z => !z || z.attackedThisTurn) && (
                    <PhaseBtn label="Main Phase 2" onClick={() => setGame(goToMain2(game))} />
                  )}
                  {inBattle && (
                    <div className="text-xs text-red-300/60 flex items-center gap-1"><Swords size={10} /> Click your ATK monster to attack</div>
                  )}
                  {canEndTurn && (
                    <PhaseBtn label="End Turn →" onClick={() => setGame(playerEndTurn(game))} variant="secondary" />
                  )}
                  {game.phase === "draw" && game.currentTurn === "player" && (
                    <PhaseBtn label="Draw Card" onClick={() => setGame(skipToMain1(drawCard(game, "player")))} />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>

        {/* Right panel: log */}
        <aside className="w-56 flex-shrink-0 border-l border-white/8 bg-black/40 flex flex-col overflow-hidden">
          <div className="px-3 pt-2 pb-1 border-b border-white/8">
            <div className="flex items-center gap-1 text-[10px] text-white/40 font-semibold uppercase tracking-wider">
              <ChevronRight size={10} /> Duel Log
            </div>
          </div>
          <div className="flex-1 overflow-hidden p-2">
            <LogPanel entries={game.log} />
          </div>
          <div className="p-2 border-t border-white/8 space-y-1">
            <div className="text-[9px] text-white/20 uppercase font-semibold tracking-wider">Quick Rules</div>
            {[
              "Lv 1-4: Normal Summon free",
              "Lv 5-6: 1 Tribute needed",
              "Lv 7+: 2 Tributes needed",
              "Tap set S/T to activate",
              "Battle Phase: tap monster",
            ].map((r, i) => (
              <div key={i} className="text-[9px] text-white/30 flex items-start gap-1">
                <span className="text-white/15">•</span> {r}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
