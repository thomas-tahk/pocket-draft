import type { InPlayView } from '../game/types';
import { CardBack, CardFace, EmptySlot, EnergyIcon } from './pieces';

// A Pokémon in play (L2): real card image, HP number and bar at the top right,
// attached energy as type icons along the bottom, status icons.

function hpColor(fraction: number): string {
  if (fraction > 0.5) return '#2fbf4a';
  if (fraction > 0.25) return '#f0a020';
  return '#e33a2a';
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

function StatusIcons({ mon }: { mon: InPlayView }) {
  if (!mon.poisoned && !mon.burned) return null;
  return (
    <div className="bt-status">
      {mon.poisoned && <span style={{ background: '#8a3cc4' }} title="Poisoned: takes 10 damage between turns" aria-label="Poisoned: takes 10 damage between turns">PSN</span>}
      {mon.burned && <span style={{ background: '#e2481f' }} title="Burned: takes 20 damage between turns, then a coin flip; heads cures it" aria-label="Burned: takes 20 damage between turns, then a coin flip; heads cures it">BRN</span>}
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
