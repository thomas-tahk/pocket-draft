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

// Engine startTurn (engine.go 630-641): a draw per turn, skipped when the deck is empty or the hand holds 10.
function deckHint(count: number, mine: boolean): string {
  if (count === 0) return mine ? 'Your deck: empty' : "Opponent's deck: empty";
  const left = `${count} ${count === 1 ? 'card' : 'cards'} left`;
  return mine
    ? `Your deck: ${left}. You draw one at the start of your turn, unless you already hold 10 cards.`
    : `Opponent's deck: ${left}. They draw one at the start of their turn, unless they already hold 10 cards.`;
}

function DeckPile({ count, mine }: { count: number; mine: boolean }) {
  return (
    <div className="bt-pile" title={deckHint(count, mine)} aria-label={`deck, ${count} ${count === 1 ? 'card' : 'cards'}`}>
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
// What the Energy Zone shows, from the engine (engine.go rollEnergyZone): one Energy per turn for its owner; one left
// unattached is discarded when that player's next turn starts.
type ZoneWho = { mine: boolean; ownTurn: boolean; firstInSetup: boolean }; // firstInSetup: moves first and gets no Energy on turn 1
function zoneHint(p: PlayerView, who: ZoneWho): string {
  const owner = who.mine ? 'Your' : "Opponent's";
  const next = who.mine ? 'your next turn' : 'their next turn';
  const spent = p.energyUsed || !p.energyZone;
  const now = spent
    ? (who.ownTurn ? `${owner} Energy Zone: nothing left to attach this turn.` : `${owner} Energy Zone: empty.`)
    : who.ownTurn
      ? `${owner} Energy Zone: ${p.energyZone} Energy to attach this turn. If left, it is discarded at the start of ${next}.`
      : `${owner} Energy Zone: ${p.energyZone} Energy, left unattached. It is discarded at the start of ${next}.`;
  return p.energyNext ? `${now} ${nextHint(p, who)}` : now;
}

function nextHint(p: PlayerView, who: ZoneWho): string {
  const next = who.firstInSetup ? (who.mine ? 'your second turn' : 'their second turn') : who.mine ? 'your next turn' : 'their next turn';
  return p.energyNext ? `Next Energy: ${p.energyNext}, it arrives at the start of ${next}.` : 'No Energy is queued for the next turn yet.';
}

function EnergyZone({ player, scale, who }: { player: PlayerView; scale: number; who: ZoneWho }) {
  const spent = player.energyUsed || !player.energyZone;
  return (
    <div style={{ position: 'relative' }} role="group" aria-label={zoneHint(player, who)}>
      <div className="bt-ez-ring" style={{ '--r': 50 * scale } as CSSProperties}>
        <EnergyIcon type={player.energyZone} size={34 * scale} spent={spent} testId="energy-current" hint={zoneHint(player, who)} />
      </div>
      <div style={{ position: 'absolute', left: `calc(var(--u) * ${46 * scale})`, top: `calc(var(--u) * ${30 * scale})` }}>
        <EnergyIcon type={player.energyNext} size={20 * scale} spent={!player.energyNext} testId="energy-next" hint={nextHint(player, who)} />
      </div>
    </div>
  );
}

function Points({ name, points }: { name: string; points: number }) {
  return <div className="bt-points" title={`${name}: ${points} of 3 points. The first to 3 points wins.`}>{name} <PointPips points={points} /></div>;
}

// Where the right edge of a fan's last card sits, so a count can stay on the cards it counts.
function fanEnd(count: number, width: number, cardW: number): number {
  const step = count > 1 ? Math.min(cardW + 4, (width - cardW) / (count - 1)) : 0;
  return (width - (cardW + step * (count - 1))) / 2 + step * (count - 1) + cardW;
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

function OpponentSide({ p, keys, choice, ownTurn, firstInSetup }: { p: PlayerView; keys: SideKeys; choice: Choice | null; ownTurn: boolean; firstInSetup: boolean }) {
  return (
    <>
      <Zone id="opp-points"><Points name="Opponent" points={p.points} /></Zone>
      <Zone id="opp-hand" extra={{ 'data-count': p.handCount }}>
        <Fan count={p.handCount} width={150} cardW={50} render={(i) => <div data-fx={keys.hand[i]} style={{ position: 'relative' }}><CardBack width={50} /></div>} />
        <span className="bt-count" style={{ left: `calc(var(--u) * ${fanEnd(p.handCount, 150, 50) - 12})`, right: 'auto', bottom: 0, transform: 'none' }}>{p.handCount}</span>
      </Zone>
      <Zone id="opp-energy"><EnergyZone player={p} scale={0.8} who={{ mine: false, ownTurn, firstInSetup }} /></Zone>
      <Zone id="opp-bench"><Bench bench={p.bench} keys={keys} mirrored choice={choice} /></Zone>
      <Zone id="opp-discard"><DiscardPile count={p.discardCount} /></Zone>
      <Zone id="opp-deck"><DeckPile count={p.deckCount} mine={false} /></Zone>
      <Zone id="opp-active"><Lit side={1} pos={0} choice={choice}><ActiveSpot mon={p.active} fx={keys.active} toolFx={keys.activeTool} spot="opp-active" /></Lit></Zone>
    </>
  );
}

function YourSide({ p, keys, choice, ownTurn, firstInSetup, onTapActive, onTapBench }: { p: PlayerView; keys: SideKeys; choice: Choice | null; ownTurn: boolean; firstInSetup: boolean; onTapActive: () => void; onTapBench: (slot: number) => void }) {
  const usable = usableCards(p.legalMoves);
  return (
    <>
      <Zone id="my-active">
        <div data-testid="active-card" data-pick="spot:0" {...pulse(usable.active)} onClick={onTapActive}><Lit pos={0} choice={choice}><ActiveSpot mon={p.active} fx={keys.active} toolFx={keys.activeTool} /></Lit></div>
      </Zone>
      <Zone id="my-deck"><DeckPile count={p.deckCount} mine /></Zone>
      <Zone id="my-discard"><DiscardPile count={p.discardCount} /></Zone>
      <Zone id="my-bench"><Bench bench={p.bench} keys={keys} mirrored={false} usable={usable.bench} choice={choice} onTap={onTapBench} /></Zone>
      <Zone id="my-hand">
        <HandSpot>
          <Fan count={p.hand.length} width={274} cardW={80} render={(i) => (
            <div data-testid="hand-card" {...pulse(usable.hand.has(p.hand[i].id))}><HandCard card={p.hand[i] as CardView} index={i} fx={keys.hand[i]} /></div>
          )} />
        </HandSpot>
      </Zone>
      <Zone id="my-energy" extra={{ 'data-pick': 'energy' }}><EnergyZone player={p} scale={1} who={{ mine: true, ownTurn, firstInSetup }} /></Zone>
      <Zone id="my-points"><Points name="You" points={p.points} /></Zone>
    </>
  );
}

// `logKey` names the battle for the History log's remembered open/closed choice; `readOnly` is the replay.
// Why End Turn is on or off.
function endTurnHint(view: GameView, yourTurn: boolean): string {
  if (yourTurn) return 'End your turn';
  if (view.phase !== 'main') return 'The battle is not in progress';
  if (view.pending?.player === 0) return 'Answer the choice first';
  if (view.pending) return 'Waiting for the opponent to choose';
  return 'Wait for your turn';
}

type BoardProps = { view: GameView; instant?: boolean; bannerWaits?: boolean; cardOnShow?: CardView | null; onEndTurn: () => void; onReady?: () => void; choice?: Choice | null; logKey?: string; readOnly?: boolean; children?: ReactNode };

export function Board({ view, instant = false, bannerWaits = false, cardOnShow, onEndTurn, onReady = () => {}, choice = null, logKey = 'practice', readOnly = false, children }: BoardProps) {
  const [you, opp] = view.players;
  const yourTurn = view.phase === 'main' && view.active === 0 && !view.pending;
  // Nothing to play but End Turn (Concede doesn't count): End Turn glows like any playable target.
  const onlyEndTurn = yourTurn && !offersPlay(you.legalMoves);
  const boardRef = useRef<HTMLDivElement>(null);
  const { holding, flash, zoom, zoomOpened, onPointerDown } = usePlay(view, cardOnShow);
  const activeCard = useActiveCard(view);
  const hover = useHover(view, (!!holding && holding.mode !== 'tap') || !!zoom, readOnly);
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
      <OpponentSide p={opp} keys={keys[1]} choice={shownChoice} ownTurn={view.phase === 'main' && view.active === 1} firstInSetup={view.phase === 'setup' && view.firstPlayer === 1} />
      <Zone id="stadium"><StadiumSpot card={view.stadium ?? null} fx={stadiumKey(view)} /></Zone>
      <Zone id="end-turn">
        {view.phase === 'setup'
          ? <ReadyButton view={view} onReady={onReady} />
          : <button className={onlyEndTurn ? 'bt-endturn bt-usable' : 'bt-endturn'} title={endTurnHint(view, yourTurn)} disabled={!yourTurn} onClick={onEndTurn}>End Turn</button>}
      </Zone>
      <YourSide p={you} keys={keys[0]} choice={shownChoice} ownTurn={view.phase === 'main' && view.active === 0} firstInSetup={view.phase === 'setup' && view.firstPlayer === 0} onTapActive={onTapActive} onTapBench={onTapBench} />
      </div>
      </PlayContext.Provider>
      <History actions={view.actions} open={logShown} onToggle={setLogOpen} replay={readOnly} />
      <PlayLayer holding={holding} flash={flash} boardRef={boardRef} />
      <CardZoom card={zoom} />
      <HoverPreview hover={hover} />
      {!bannerWaits && <TurnBanner view={view} />}
      {activeCard.sheet && <ActiveSheet sheet={activeCard.sheet} />}
      {shownChoice && <ChoiceOverlay choice={shownChoice} />}
      {children}
    </div>
  );
}
