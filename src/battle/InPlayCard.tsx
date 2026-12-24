import type { InPlayView } from '../game/types';
import { CardBack, CardFace, EmptySlot, EnergyIcon } from './pieces';

// A Pokémon in play (L2): real card image, HP number and bar at the top right,
// attached energy as type icons along the bottom, status icons.

function hpColor(fraction: number): string {
  if (fraction > 0.5) return 'var(--hp-high)';
  if (fraction > 0.25) return 'var(--hp-mid)';
  return 'var(--hp-low)';
}

function HpBadge({ mon }: { mon: InPlayView }) {
  const fraction = Math.max(0, mon.remainingHp) / mon.card.hp;
  return (
    <div className="bt-hp">
      <span className="bt-hp-num" data-testid="hp">{Math.max(0, mon.remainingHp)}</span>
      <span className="bt-hp-bar"><span style={{ width: `${fraction * 100}%`, background: hpColor(fraction) }} /></span>
    </div>
  );
}

function AttachedEnergy({ energy, size }: { energy: Record<string, number>; size: number }) {
  const icons = Object.entries(energy).flatMap(([type, n]) => Array.from({ length: n }, () => type));
  return (
    <div className="bt-attached">
      {icons.map((type, i) => <span key={i} data-energy={type} style={{ display: 'inline-flex' }}><EnergyIcon type={type} size={size} /></span>)}
    </div>
  );
}

// What each condition does, from the engine: poison and burn in engine.go checkupPoisonBurn (569-584), sleep in
// checkupSleep (587-598), paralysis in wearOffParalysis (602-609), confusion in confusionFails (331-337); a sleeping or
// paralyzed Pokémon can't attack or retreat (legal.go 451, 489). Paralysis ends at the Checkup of its owner's turn once
// that turn began with it Paralyzed, so mid-turn it is "this turn" only when paralyzedEndsThisTurn says so.
const CONDITIONS = [
  { key: 'poisoned', label: 'Poisoned', color: 'var(--status-poisoned)', text: 'Poisoned: takes 10 damage between turns' },
  { key: 'burned', label: 'Burned', color: 'var(--status-burned)', text: 'Burned: takes 20 damage between turns, then a coin flip; heads cures it' },
  { key: 'asleep', label: 'Asleep', color: 'var(--status-asleep)', text: "Asleep: can't attack or retreat. A coin flip between turns; heads wakes it up" },
  { key: 'paralyzed', label: 'Paralyzed', color: 'var(--status-paralyzed)', text: "Paralyzed: can't attack or retreat. It wears off at the end of its owner's next turn" },
  { key: 'confused', label: 'Confused', color: 'var(--status-confused)', text: 'Confused: flip a coin when it attacks; tails, the attack fails' },
] as const;

const conditionText = (c: (typeof CONDITIONS)[number], mon: InPlayView) =>
  c.key === 'paralyzed' && mon.paralyzedEndsThisTurn ? "Paralyzed: can't attack or retreat. It wears off at the end of this turn" : c.text;

function StatusIcons({ mon }: { mon: InPlayView }) {
  const shown = CONDITIONS.filter((c) => mon[c.key]);
  if (shown.length === 0) return null;
  return (
    <div className="bt-status">
      {shown.map((c) => <span key={c.key} data-testid="status" data-status={c.key} style={{ background: c.color }} title={conditionText(c, mon)} aria-label={conditionText(c, mon)}>{c.label}</span>)}
    </div>
  );
}

// fx / toolFx: the keys motion.ts follows this card and its Tool by.
export function InPlayCard({ mon, width, fx, toolFx }: { mon: InPlayView | null; width: number; fx?: string; toolFx?: string }) {
  if (!mon) return <EmptySlot width={width} />;
  if (mon.faceDown) return <div data-fx={fx}><CardBack width={width} /></div>;
  return (
    <div style={{ position: 'relative' }} data-zoom={mon.card.id} data-fx={fx}>
      <CardFace card={mon.card} width={width} />
      <HpBadge mon={mon} />
      <StatusIcons mon={mon} />
      <AttachedEnergy energy={mon.energy} size={width > 90 ? 18 : 14} />
      {mon.tool && <div className="bt-tool" data-testid="tool" data-zoom={mon.tool.id} data-fx={toolFx} title={`Tool: ${mon.tool.name}`}>{mon.tool.name}</div>}
    </div>
  );
}
