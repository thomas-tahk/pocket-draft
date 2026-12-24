import { useEffect, useMemo, useRef, useState } from 'react';
import { announce } from '../announce';
import { EmptySlots } from './EmptySlots';
import { AbandonDraft } from './AbandonDraft';
import { EnergyIcon } from '../battle/energy';
import { TypesSoFar } from './TypesSoFar';
import { useStickyHeaderPadding } from './useStickyHeaderPadding';
import { defaultZoneTypes, MAX_ZONE_TYPES, ZONE_FALLBACK, ZONE_TYPES } from '../game/energy';
import type { Card, EnergyType } from '../types/card';
import { DECK_SIZE } from '../stores/draftStore';
import { deadCards, fixAllAdds, lineContext, lineAdds, lineStatus, swapMarks, type Deck } from '../draft/evolutionLines';
import { ChangeNotice, DeadCount, DeadList, FinalizeConfirm } from './EvolutionHelp';
import { SwapDialog } from './SwapDialog';
import { CardListPanel, CardListToggle, useCardList, useEscapeCloses } from './CardList';
import { CollectionCell } from './CollectionCell';
import { CollectionFilters } from './CollectionFilters';
import { DeckCardDialog } from './DeckCardDialog';
import { DeckPanelTiles } from './DeckPanelTiles';
import { matches, NO_FILTERS } from '../draft/collectionFilter';
import { nameList, useDeckChanges } from './useDeckChanges';
import {
  buildCollection,
  COPY_CAP_BY_NAME,
  deckCountByName,
  deckSize,
  type CollectionEntry,
  type CollectionSource,
} from '../draft/expansions';
import { tallyTypes } from '../draft/weights';
import { type HoverPayload } from './CardTile';
import { CardPreview, type HoverState } from './CardPreview';

type Props = {
  picks: Card[];
  purchases: Card[];
  fullPool: Card[];
  working: ReadonlySet<string>; // ids the engine can play; only these are offered
  deck: Record<string, number>;
  energy: string[]; // the player's Energy Zone choice; [] until they touch it
  onEnergy: (types: string[]) => void;
  onDeck: (deck: Deck) => void;
  onRemove: (cardId: string) => void;
  onFinalize: (energy: string[]) => void;
  onCancel: () => void;
};

const SOURCE_LABEL: Record<CollectionSource, string> = {
  drafted: 'Your draft',
  shop: 'Shop purchases',
  'under-evo': 'Free expansions (under-evolutions)',
};

const SOURCE_ORDER: CollectionSource[] = ['drafted', 'shop', 'under-evo'];

export function DeckbuildView({
  picks,
  purchases,
  fullPool,
  working,
  deck,
  energy,
  onEnergy,
  onDeck,
  onRemove,
  onFinalize,
  onCancel,
}: Props) {
  const [hover, setHover] = useState<HoverState>(null);
  const handleHover = (p: HoverPayload | null) => setHover(p);
  const list = useCardList();
  useEscapeCloses(list, 'card-list');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const collection = useMemo(
    () =>
      buildCollection(picks, purchases, fullPool).filter((e) => working.has(e.card.id)),
    [picks, purchases, fullPool, working],
  );

  const idToCard = useMemo(() => {
    const m = new Map<string, Card>();
    for (const c of fullPool) m.set(c.id, c);
    return m;
  }, [fullPool]);

  const size = deckSize(deck);
  const remaining = DECK_SIZE - size;
  const hasBasic = Object.keys(deck).some((id) => idToCard.get(id)?.stage === 'Basic');
  const finalizeBlocker =
    size !== DECK_SIZE ? `Add ${remaining} more cards to finalize` : !hasBasic ? 'Add a Basic Pokémon to finalize' : '';

  const deckCards: { card: Card; count: number }[] = useMemo(() => {
    const out: { card: Card; count: number }[] = [];
    for (const [cardId, count] of Object.entries(deck)) {
      const c = idToCard.get(cardId);
      if (c) out.push({ card: c, count });
    }
    return out;
  }, [deck, idToCard]);

  const shopCountById = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of purchases) m.set(p.id, (m.get(p.id) ?? 0) + 1);
    return m;
  }, [purchases]);

  // Shop entries cap their deck contribution at the per-card ticket count
  // (so 1 Erika ticket = max 1 Erika in deck, not 2). Other sources just
  // observe the global 2x-by-name cap.
  const capFor = (entry: CollectionEntry): number => {
    if (entry.source === 'shop') {
      return Math.min(COPY_CAP_BY_NAME, shopCountById.get(entry.card.id) ?? 0);
    }
    return COPY_CAP_BY_NAME;
  };

  // Which cards can't be played, what would fix them, and every add.
  const lines = useMemo(() => {
    const caps = new Map(collection.map((e) => [e.card.id, capFor(e)]));
    return lineContext(idToCard, collection.map((e) => e.card), (c) => caps.get(c.id) ?? 0);
  }, [idToCard, collection, shopCountById]); // eslint-disable-line react-hooks/exhaustive-deps
  const dead = useMemo(() => deadCards(deck, lines), [deck, lines]);
  const allFixes = useMemo(() => fixAllAdds(deck, lines), [deck, lines]);
  const needed = new Set(allFixes.map((c) => c.id));
  const changes = useDeckChanges(deck, lines, onDeck);
  const full = size >= DECK_SIZE;
  // A Fix all needs its adds plus a copy of each card it fixes; past that it can't work.
  const fixAllFits = allFixes.length + dead.filter((d) => d.fix).length <= DECK_SIZE;
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [deck]); // it spoke about the deck as it was
  const addCard = (card: Card) =>
    changes.request({ adds: [...lineAdds(card, deck, lines), card], tapped: card, fix: needed.has(card.id) });
  const finalize = () => (dead.length > 0 ? setConfirming(true) : onFinalize(zone));

  // The types you drafted, not of the deck so far (it starts empty).
  const tally = useMemo(() => tallyTypes(picks), [picks]);
  const sortedTally = (Object.entries(tally) as [EnergyType, number][]).sort(
    (a, b) => b[1] - a[1],
  );

  // Until the player picks, the zone defaults to the energy the deck's attacks cost
  // (engine DefaultEnergyTypes, mirrored by defaultZoneTypes).
  const defaultEnergy = useMemo(() => {
    const flat: Card[] = [];
    for (const { card, count } of deckCards) for (let i = 0; i < count; i++) flat.push(card);
    return defaultZoneTypes(flat);
  }, [deckCards]);
  const zone = energy.length > 0 ? energy : defaultEnergy;
  // No typed energy yet: an empty deck says so; a deck with only Colorless costs gets Colorless, as the engine does.
  useStickyHeaderPadding();
  const zoneText = zone.length > 0 ? zone.join(', ') : deckCards.length === 0 ? 'None yet' : ZONE_FALLBACK;
  const toggleZone = (t: string) => {
    if (zone.includes(t)) {
      if (zone.length > 1) onEnergy(zone.filter((z) => z !== t));
    } else if (zone.length < MAX_ZONE_TYPES) {
      onEnergy([...zone, t]);
      if (zone.length + 1 === MAX_ZONE_TYPES) announce('Up to 3: deselect one to change.');
    }
  };

  // The header's energy summary leads to the picker: scroll to it and put the keyboard on a chip.
  const pickerRef = useRef<HTMLDivElement>(null);
  const showPicker = () => {
    const picker = pickerRef.current;
    if (!picker) return;
    picker.scrollIntoView({ block: 'center', behavior: 'auto' });
    const chip = picker.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? picker.querySelector<HTMLElement>('button:not(:disabled)');
    chip?.focus({ preventScroll: true });
  };

  const fixedBy = (id: string) =>
    nameList([...new Set(dead.filter((d) => d.fix?.some((c) => c.id === id)).map((d) => d.card.name))]);

  // Before a card is in the deck: what "+" will have to bring with it.
  const noteFor = (card: Card): string | undefined => {
    if (needed.has(card.id)) return `Fixes ${fixedBy(card.id)}`;
    const brings = deck[card.id] ? [] : lineAdds(card, deck, lines);
    return brings.length > 0 ? `Needs ${[...new Set(brings.map((c) => c.name))].join(', ')}` : undefined;
  };

  const renderEntry = (entry: CollectionEntry) => (
    <CollectionCell
      key={`${entry.source}-${entry.card.id}`}
      card={entry.card}
      inDeck={deck[entry.card.id] ?? 0}
      named={deckCountByName(deck, idToCard, entry.card.name)}
      cap={capFor(entry)}
      dead={dead.find((d) => d.card.id === entry.card.id)?.reason}
      note={noteFor(entry.card)}
      onAdd={() => addCard(entry.card)}
      onRemove={() => onRemove(entry.card.id)}
      onHover={handleHover}
    />
  );

  const renderSection = (key: string, title: string, entries: CollectionEntry[]) => {
    if (entries.length === 0) return null;
    return (
      <section key={key} style={{ marginTop: 16 }}>
        <h2 className="section-title">
          {title} ({entries.length})
        </h2>
        <div className="shelf-grid">
          {entries.map(renderEntry)}
        </div>
      </section>
    );
  };

  // Missing cards are listed first whatever the filters say.
  const shown = collection.filter((e) => !needed.has(e.card.id) && matches(e.card, filters));
  const closeCard = () => {
    setSelectedId(null);
    // Its tile may be gone with its last copy: focus goes to the list's button then.
    window.setTimeout(() => document.activeElement === document.body && list.toggleRef.current?.focus(), 0);
  };
  const renderSelected = () => {
    const entry = collection.find((e) => e.card.id === selectedId);
    if (!entry) return null;
    const { card } = entry;
    const stuck = dead.find((d) => d.card.id === card.id);
    return (
      <DeckCardDialog
        card={card}
        count={deck[card.id] ?? 0}
        named={deckCountByName(deck, idToCard, card.name)}
        cap={capFor(entry)}
        line={lineStatus(card, deck, lines)}
        dead={stuck?.reason}
        fix={stuck?.fix}
        message={changes.notice?.text}
        onAdd={() => addCard(card)}
        onRemove={() => onRemove(card.id)}
        onFix={(adds) => changes.request({ adds, fix: true })}
        onClose={closeCard}
      />
    );
  };

  return (
    <div className={changes.notice ? 'screen has-notice' : 'screen'}>
      <main className="screen-main">
        <header className="screen-header">
          <h1 className="screen-title">Deckbuilding</h1>
          <div className="screen-header-actions">
            <div className="deck-status">
              <div role="status" className="muted deck-status">
                <span>Deck: {size} / {DECK_SIZE}</span>
                <span className="screen-header-note">{finalizeBlocker}</span>
              </div>
              <DeadCount dead={dead} onShow={() => list.setOpen(true)} />
            </div>
            <CardListToggle list={list} panelId="card-list">
              Deck ({size}/{DECK_SIZE})
            </CardListToggle>
            <button
              type="button"
              className="energy-summary"
              data-testid="energy-summary"
              aria-label={`Energy Zone: ${zoneText}. ${zone.length === 0 ? 'Choose' : 'Change'}`}
              onClick={showPicker}
            >
              <span className="energy-summary-label" aria-hidden="true">Energy</span>
              {zone.length === 0 ? (
                <span className="energy-summary-type" aria-hidden="true">{zoneText}</span>
              ) : (
                zone.map((t) => (
                  <span key={t} className="energy-summary-type" aria-hidden="true">
                    <EnergyIcon type={t} size={20} testId="summary-icon" />
                    {t}
                  </span>
                ))
              )}
              <span className="energy-summary-change" aria-hidden="true">{zone.length === 0 ? 'Choose' : 'Change'}</span>
            </button>
            {allFixes.length > 0 && fixAllFits && (
              <button type="button" className="btn-primary" onClick={() => changes.request({ adds: allFixes, fix: true })}>
                Fix all
              </button>
            )}
            <button
              id="finalize-open"
              className={dead.length > 0 ? undefined : 'btn-primary'}
              onClick={finalize}
              disabled={finalizeBlocker !== ''}
              title={finalizeBlocker}
            >
              {dead.length > 0 && finalizeBlocker === '' ? 'Finalize anyway' : 'Finalize deck'}
            </button>
            {confirming && dead.length > 0 && finalizeBlocker === '' && (
              <FinalizeConfirm dead={dead} onConfirm={() => onFinalize(zone)} onCancel={() => setConfirming(false)} />
            )}
          </div>
        </header>
        <div className="screen-toolbar">
          <span className="muted-sm">
            <TypesSoFar entries={sortedTally} cards={picks} label="Types you drafted" />
          </span>
          <AbandonDraft loses="all picks and deck choices" onAbandon={onCancel} />
        </div>
        <p className="muted-sm" style={{ marginTop: 0 }}>
          Build a deck of exactly {DECK_SIZE} cards. Max 2 of any card by name. Drafted Pokémon
          unlock their under-evolutions (all functional variants) for free. Trainers come only from
          your draft and the shop.
        </p>

        {renderSection('needed', 'Your deck needs', collection.filter((e) => needed.has(e.card.id)))}

        <div ref={pickerRef} className="zone-picker" role="group" data-testid="energy-picker" aria-labelledby="zone-title">
          <h2 id="zone-title" className="section-title">
            Choose up to {MAX_ZONE_TYPES} energies to use{' '}
            <span data-testid="energy-count" className="muted-xs">
              {zone.length}/{MAX_ZONE_TYPES}
            </span>
          </h2>
          <div className="zone-picker-row" role="group" aria-label="Energy Zone types">
            {ZONE_TYPES.map((t) => {
              const on = zone.includes(t);
              const blocked = !on && zone.length >= MAX_ZONE_TYPES;
              return (
                <button
                  key={t}
                  type="button"
                  className="zone-chip"
                  aria-pressed={on}
                  disabled={blocked}
                  aria-label={t}
                  data-type={t}
                  onClick={() => toggleZone(t)}
                >
                  <EnergyIcon type={t} size={22} testId="zone-chip-icon" />
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <CollectionFilters cards={collection.map((e) => e.card)} filters={filters} onChange={setFilters} />
        {shown.length === 0 && <p className="filters-empty" role="status">No cards match.</p>}
        {SOURCE_ORDER.map((source) =>
          renderSection(source, SOURCE_LABEL[source], shown.filter((e) => e.source === source)),
        )}
      </main>

      <CardListPanel list={list} id="card-list" className="screen-aside" role="complementary" aria-labelledby="deck-aside-title">
        <h2 id="deck-aside-title" className="aside-title">
          Deck ({size} / {DECK_SIZE})
        </h2>
        <DeadList dead={dead} full={full} tooMany={!fixAllFits} onFix={(adds) => changes.request({ adds, fix: true })} onDrop={(d) => changes.drop(d.card.id)} />
        {deckCards.length === 0 ? (
          <>
            <p className="muted-xs">No cards yet.</p>
            <EmptySlots />
          </>
        ) : (
          <DeckPanelTiles cards={deckCards} dead={dead} onSelect={setSelectedId} onHover={handleHover} />
        )}
      </CardListPanel>

      {renderSelected()}
      {changes.notice && <ChangeNotice notice={changes.notice} onUndo={changes.undo} onDismiss={changes.dismiss} />}
      {changes.pending && changes.needOut > 0 && (
        <SwapDialog
          copies={deckCards.flatMap(({ card, count }) => Array<Card>(count).fill(card))}
          adds={changes.pending.adds}
          marks={swapMarks(deck, changes.pending.adds, lines)}
          needOut={changes.needOut}
          onConfirm={changes.confirm}
          onCancel={changes.cancel}
        />
      )}
      <CardPreview hover={hover} />
    </div>
  );
}
