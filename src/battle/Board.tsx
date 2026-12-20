import { useRef, type CSSProperties, type ReactNode } from 'react';
import type { CardView, GameView, PlayerView } from '../game/types';
import { ActiveSheet, useActiveCard } from './ActiveCard';
import { ChoiceOverlay, litKey, type Choice } from './Choice';
import { History, useLogOpen } from './History';
import { HoverPreview, useHover } from './HoverPreview';
import { InPlayCard } from './InPlayCard';
import { CardBack, CardFace, EmptySlot, EnergyIcon, PointPips } from './pieces';
import { TurnBanner, TurnBar } from './TurnBanner';
import { ReadyButton } from './Setup';
import { offersPlay, usableCards } from './usable';
import { CardZoom, PlayLayer } from './PlayLayer';
import { PlayContext, usePlay, useHolding, type Spot } from './usePlay';
import { stadiumKey, viewKeys, type SideKeys } from './motion';
import { useBoardMotion } from './useBoardMotion';

// The battle board, laid out from the owner's Pocket screenshot (spec L1–L4).
// Positions are in 390 × 844 grid units (see battle.css). Opponent on top,
// mirrored; you at the bottom.

// Where a zone sits is battle.css's job (the 390 × 844 grid), keyed by its test id.
function Zone({ id, children, extra }: { id: string; children: ReactNode; extra?: Record<string, string | number> }) {
  return <div className="bt-zone" data-testid={id} {...extra}>{children}</div>;
}

const SLOT_NAMES = ['left', 'behind', 'right'] as const;
const BENCH_W = 74;
const ACTIVE_W = 108;
const PILE_W = 56;

// Marks a drop spot for press-and-drag play; it glows when the held card can go there (F3).
function useSpot(spot: Spot | null) {
  const holding = useHolding();
  if (!spot) return {};
  return { 'data-spot': spot, 'data-glow': holding?.moves.has(spot) ?? false };
}

type SlotProps = { i: number; mon: PlayerView['bench'][number]; fx: string; toolFx: string; mirrored: boolean; usable: boolean; choice?: Choice | null; onTap?: (slot: number) => void };

function SpotSlot({ i, mon, fx, toolFx, mirrored, usable, choice, onTap }: SlotProps) {
  const spot = useSpot(mirrored ? `opp-bench-${i}` as Spot : (`bench-${i}` as Spot));
  const p = pulse(usable);
  return (
    <div data-testid="bench-slot" data-slot={SLOT_NAMES[i]} data-pos={i + 1} data-pick={mirrored ? undefined : `spot:${i + 1}`} {...p} className={['bt-spot', p.className].filter(Boolean).join(' ')} {...spot} onClick={() => onTap?.(i)}>
      <Lit side={mirrored ? 1 : 0} pos={i + 1} choice={choice}><InPlayCard mon={mon ?? null} width={BENCH_W} fx={fx} toolFx={toolFx} /></Lit>
    </div>
  );
}

function ActiveSpot({ mon, fx, toolFx, spot = 'active' }: { mon: PlayerView['active']; fx: string; toolFx: string; spot?: Spot }) {
  return <div className="bt-spot" {...useSpot(spot)}><InPlayCard mon={mon} width={ACTIVE_W} fx={fx} toolFx={toolFx} /></div>;
}

function StadiumSpot({ card, fx }: { card: CardView | null; fx: string }) {
  return <div className="bt-spot bt-stadium" {...useSpot('stadium')}>{card && <div data-zoom={card.id} data-fx={fx} style={{ position: 'relative' }}><CardFace card={card} width={66} /></div>}</div>;
}

function HandCard({ card, index, fx }: { card: CardView; index: number; fx: string }) {
  const holding = useHolding();
  const lifted = holding?.held.kind === 'hand' && holding.held.index === index;
  return <div data-pick={`hand:${index}`} data-card-id={card.id} data-lifted={lifted} data-fx={fx} style={{ position: 'relative' }}><CardFace card={card} width={80} /></div>;
}

// The hand is also a drop spot: a card placed at setup goes back to it.
function HandSpot({ children }: { children: ReactNode }) {
  return <div className="bt-spot" style={{ position: 'absolute', inset: 0 }} {...useSpot('hand')}>{children}</div>;
}

// Bench slots in screen order. Yours read left, behind, right; the opponent
// faces you, so their left is on your right.
function Bench({ bench, keys, mirrored, usable, choice, onTap }: { bench: PlayerView['bench']; keys: SideKeys; mirrored: boolean; usable?: Set<number>; choice?: Choice | null; onTap?: (slot: number) => void }) {
  const order = mirrored ? [2, 1, 0] : [0, 1, 2];
  return (
    <div style={{ display: 'flex', gap: 'calc(var(--u) * 8)' }}>
      {order.map((i) => <SpotSlot key={i} i={i} mon={bench[i]} fx={keys.bench[i]} toolFx={keys.benchTool[i]} mirrored={mirrored} usable={!!usable?.has(i)} choice={choice} onTap={onTap} />)}
    </div>
  );
}

// A card on your side involved in the current choice is drawn above the dim
// layer; if tapping it answers the choice, it glows and takes the tap.
function Lit({ side = 0, pos, choice, children }: { side?: number; pos: number; choice?: Choice | null; children: ReactNode }) {
  const spot = choice?.lit.get(litKey(side, pos));
  if (!spot) return <>{children}</>;
  return <div className="bt-lit" data-lit="true" data-pickable={!!spot.pick} onClick={spot.pick}>{children}</div>;
}

function DeckPile({ count }: { count: number }) {
  return (
    <div className="bt-pile" title={`Deck: ${count} ${count === 1 ? 'card' : 'cards'} left. You draw at the start of your turn.`} aria-label={`deck, ${count} ${count === 1 ? 'card' : 'cards'}`}>
      {count > 0 ? <CardBack width={PILE_W} /> : <EmptySlot width={PILE_W} />}
      <span className="bt-count">{count}</span>
    </div>
  );
}

function DiscardPile({ count }: { count: number }) {
  return (
    <div className="bt-pile" title={`Discard pile: ${count} ${count === 1 ? 'card' : 'cards'}`} aria-label={`discard pile, ${count} ${count === 1 ? 'card' : 'cards'}`}>
      <div className="bt-card bt-discard" style={{ '--w': PILE_W } as CSSProperties}>Discard</div>
      <span className="bt-count">{count}</span>
    </div>
  );
}

// L5: a usable card pulses (battle.css .bt-usable).
function pulse(usable = false) {
  return { className: usable ? 'bt-usable' : undefined, 'data-usable': String(usable) };
}

// Current energy big, next energy small. Once the current one is attached it
// leaves an empty grey circle (owner's L1 answer).
// What the Energy Zone shows, from the engine: one Energy per turn, and one left unattached is discarded when the next turn starts.
function zoneHint(p: PlayerView): string {
  const now = p.energyUsed || !p.energyZone ? 'Energy Zone: none to attach this turn.' : `Energy Zone: ${p.energyZone} Energy to attach this turn. Left unattached, it is discarded next turn.`;
  return p.energyNext ? `${now} Next turn: ${p.energyNext}.` : now;
}

function nextHint(p: PlayerView): string {
  return p.energyNext ? `Next turn's Energy: ${p.energyNext}` : 'No Energy is queued for next turn yet';
}

function EnergyZone({ player, scale }: { player: PlayerView; scale: number }) {
  const spent = player.energyUsed || !player.energyZone;
  return (
    <div style={{ position: 'relative' }}>
      <div className="bt-ez-ring" style={{ '--r': 50 * scale } as CSSProperties}>
        <EnergyIcon type={player.energyZone} size={34 * scale} spent={spent} testId="energy-current" hint={zoneHint(player)} />
      </div>
      <div style={{ position: 'absolute', left: `calc(var(--u) * ${46 * scale})`, top: `calc(var(--u) * ${30 * scale})` }}>
        <EnergyIcon type={player.energyNext} size={20 * scale} spent={!player.energyNext} testId="energy-next" hint={nextHint(player)} />
      </div>
    </div>
  );
}

function Points({ name, points }: { name: string; points: number }) {
  return <div className="bt-points" title={`${name}: ${points} of 3 points. The first to 3 points wins.`}>{name} <PointPips points={points} /></div>;
}

// A row of overlapping cards inside a fixed width, fanned slightly.
function Fan({ count, width, cardW, render }: { count: number; width: number; cardW: number; render: (i: number) => ReactNode }) {
  const step = count > 1 ? Math.min(cardW + 4, (width - cardW) / (count - 1)) : 0;
  const start = (width - (cardW + step * (count - 1))) / 2;
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const tilt = (i - (count - 1) / 2) * 3;
        return (
          <div key={i} className="bt-hand-card" style={{ left: `calc(var(--u) * ${start + step * i})`, top: 0, transform: `rotate(${tilt}deg)` }}>
            {render(i)}
          </div>
        );
      })}
    </>
  );
}

function OpponentSide({ p, keys, choice }: { p: PlayerView; keys: SideKeys; choice: Choice | null }) {
  return (
    <>
      <Zone id="opp-points"><Points name="Opponent" points={p.points} /></Zone>
      <Zone id="opp-hand" extra={{ 'data-count': p.handCount }}>
        <Fan count={p.handCount} width={150} cardW={50} render={(i) => <div data-fx={keys.hand[i]} style={{ position: 'relative' }}><CardBack width={50} /></div>} />
        <span className="bt-count" style={{ left: 'auto', right: 0, bottom: 0, transform: 'none' }}>{p.handCount}</span>
      </Zone>
      <Zone id="opp-energy"><EnergyZone player={p} scale={0.8} /></Zone>
      <Zone id="opp-bench"><Bench bench={p.bench} keys={keys} mirrored choice={choice} /></Zone>
      <Zone id="opp-discard"><DiscardPile count={p.discardCount} /></Zone>
      <Zone id="opp-deck"><DeckPile count={p.deckCount} /></Zone>
      <Zone id="opp-active"><Lit side={1} pos={0} choice={choice}><ActiveSpot mon={p.active} fx={keys.active} toolFx={keys.activeTool} spot="opp-active" /></Lit></Zone>
    </>
  );
}

function YourSide({ p, keys, choice, onTapActive, onTapBench }: { p: PlayerView; keys: SideKeys; choice: Choice | null; onTapActive: () => void; onTapBench: (slot: number) => void }) {
  const usable = usableCards(p.legalMoves);
  return (
    <>
      <Zone id="my-active">
        <div data-testid="active-card" data-pick="spot:0" {...pulse(usable.active)} onClick={onTapActive}><Lit pos={0} choice={choice}><ActiveSpot mon={p.active} fx={keys.active} toolFx={keys.activeTool} /></Lit></div>
      </Zone>
      <Zone id="my-deck"><DeckPile count={p.deckCount} /></Zone>
      <Zone id="my-discard"><DiscardPile count={p.discardCount} /></Zone>
      <Zone id="my-bench"><Bench bench={p.bench} keys={keys} mirrored={false} usable={usable.bench} choice={choice} onTap={onTapBench} /></Zone>
      <Zone id="my-hand">
        <HandSpot>
          <Fan count={p.hand.length} width={274} cardW={80} render={(i) => (
            <div data-testid="hand-card" {...pulse(usable.hand.has(p.hand[i].id))}><HandCard card={p.hand[i] as CardView} index={i} fx={keys.hand[i]} /></div>
          )} />
        </HandSpot>
      </Zone>
      <Zone id="my-energy" extra={{ 'data-pick': 'energy' }}><EnergyZone player={p} scale={1} /></Zone>
      <Zone id="my-points"><Points name="You" points={p.points} /></Zone>
    </>
  );
}

// `logKey` names the battle for the History log's remembered open/closed choice; `readOnly` is the replay.
type BoardProps = { view: GameView; instant?: boolean; onEndTurn: () => void; onReady?: () => void; choice?: Choice | null; logKey?: string; readOnly?: boolean; children?: ReactNode };

export function Board({ view, instant = false, onEndTurn, onReady = () => {}, choice = null, logKey = 'practice', readOnly = false, children }: BoardProps) {
  const [you, opp] = view.players;
  const yourTurn = view.phase === 'main' && view.active === 0 && !view.pending;
  // Nothing to play but End Turn (Concede doesn't count): End Turn glows like any playable target.
  const onlyEndTurn = yourTurn && !offersPlay(you.legalMoves);
  const boardRef = useRef<HTMLDivElement>(null);
  const { holding, flash, zoom, zoomOpened, onPointerDown } = usePlay(view);
  const activeCard = useActiveCard(view);
  const hover = useHover(view, !!holding || !!zoom);
  const [logOpen, setLogOpen] = useLogOpen(logKey);
  // The log gives way to the end screen; a replay has none, so its log stays.
  const logShown = logOpen && (readOnly || view.phase !== 'over');
  useBoardMotion(boardRef, view, instant);
  const keys = viewKeys(view);
  const shownChoice = choice ?? activeCard.retreat;
  // A tap on the Active while a card is tap-held is that card's drop, and a
  // long press is a zoom (F2); neither opens the card (F9).
  const heldAtPress = useRef(false);
  const onTapActive = () => { if (!heldAtPress.current && !zoomOpened.current) activeCard.open(); };
  const onTapBench = (slot: number) => { if (!heldAtPress.current && !zoomOpened.current) activeCard.openBench(slot); };
  return (
    <div className="bt-board" data-testid="battle-board" data-instant={instant} data-log={logShown ? 'open' : 'closed'} ref={boardRef}
      onPointerDownCapture={() => { heldAtPress.current = !!holding; }} onPointerDown={onPointerDown}>
      <PlayContext.Provider value={holding}>
      <div className="bt-grid">
      <TurnBar view={view} />
      <OpponentSide p={opp} keys={keys[1]} choice={shownChoice} />
      <Zone id="stadium"><StadiumSpot card={view.stadium ?? null} fx={stadiumKey(view)} /></Zone>
      <Zone id="end-turn">
        {view.phase === 'setup'
          ? <ReadyButton view={view} onReady={onReady} />
          : <button className={onlyEndTurn ? 'bt-endturn bt-usable' : 'bt-endturn'} title={yourTurn ? 'End your turn' : 'You can end your turn on your own turn'} disabled={!yourTurn} onClick={onEndTurn}>End Turn</button>}
      </Zone>
      <YourSide p={you} keys={keys[0]} choice={shownChoice} onTapActive={onTapActive} onTapBench={onTapBench} />
      </div>
      </PlayContext.Provider>
      <History actions={view.actions} open={logShown} onToggle={setLogOpen} replay={readOnly} />
      <PlayLayer holding={holding} flash={flash} boardRef={boardRef} />
      <CardZoom card={zoom} />
      <HoverPreview hover={hover} />
      <TurnBanner view={view} />
      {activeCard.sheet && <ActiveSheet sheet={activeCard.sheet} />}
      {shownChoice && <ChoiceOverlay choice={shownChoice} />}
      {children}
    </div>
  );
}
