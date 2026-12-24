import { useMemo, useState } from 'react';
import { AbandonDraft } from './AbandonDraft';
import { CardListPanel, CardListToggle, useCardList, useEscapeCloses } from './CardList';
import type { Card } from '../types/card';
import { SHOP_TICKETS } from '../stores/draftStore';
import { COPY_CAP_BY_NAME, copiesOwned } from '../draft/expansions';
import { buildShopInventory, withBought } from '../shop/inventory';
import { useStickyHeaderPadding } from './useStickyHeaderPadding';
import { CardTile, FocusPreview, type HoverPayload } from './CardTile';
import { CardPreview, type HoverState } from './CardPreview';

type Props = {
  picks: Card[];
  doubled: Card[]; // second copies from a draft saved before 2026-12-24
  fullPool: Card[];
  purchasedIds: string[];
  onPurchase: (cardId: string) => void;
  onUnpurchase: (cardId: string) => void;
  onFinalize: () => void;
  onCancel: () => void;
};

export function ShopView({
  picks,
  doubled,
  fullPool,
  purchasedIds,
  onPurchase,
  onUnpurchase,
  onFinalize,
  onCancel,
}: Props) {
  const [hover, setHover] = useState<HoverState>(null);
  useStickyHeaderPadding();
  const list = useCardList();
  useEscapeCloses(list, 'card-list');
  const handleHover = (p: HoverPayload | null) => setHover(p);

  const inventory = useMemo(() => buildShopInventory(fullPool), [fullPool]);
  const byId = useMemo(() => new Map(fullPool.map((c) => [c.id, c])), [fullPool]);
  const purchased = purchasedIds.map((id) => byId.get(id)).filter((c): c is Card => Boolean(c));
  const ticketsLeft = SHOP_TICKETS - purchasedIds.length;

  const countById = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of purchasedIds) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [purchasedIds]);

  const owned = copiesOwned([...picks, ...doubled, ...purchased], fullPool);

  const renderShelf = (cards: Card[]) => {
    if (cards.length === 0) {
      return <p className="muted-sm">No candidates.</p>;
    }
    return (
      <div className="shelf-grid">
        {cards.map((c) => {
          const count = countById.get(c.id) ?? 0;
          const held = owned.get(c.name) ?? 0;
          const atPerCardCap = held >= COPY_CAP_BY_NAME;
          const heldLabel = atPerCardCap ? 'Owned 2/2' : held > 0 ? 'Have 1' : '1 ticket';
          const noTickets = ticketsLeft === 0;
          const retired = !inventory.staples.includes(c); // refund only
          const addDisabled = atPerCardCap || noTickets || retired;
          return (
            <FocusPreview
              key={c.id}
              card={c}
              onHover={handleHover}
              className={`shelf-cell${count > 0 ? ' is-picked' : ''}${addDisabled && count === 0 ? ' is-dim' : ''}`}
            >
              <CardTile card={c} size="lg" onHover={handleHover} />
              <div className="step-row">
                <button
                  onClick={() => onUnpurchase(c.id)}
                  disabled={count === 0}
                  className="btn-step"
                  aria-label={`− Remove ${c.name}`}
                >
                  −
                </button>
                <span className="muted-xs" style={{ minWidth: 36, textAlign: 'center' }}>
                  {count > 0 ? `×${count}` : heldLabel}
                </span>
                <button
                  onClick={() => onPurchase(c.id)}
                  disabled={addDisabled}
                  className="btn-step"
                  aria-label={`+ Add ${c.name}`}
                  title={
                    atPerCardCap
                      ? `Max ${COPY_CAP_BY_NAME} of any card`
                      : noTickets
                        ? 'No tickets left'
                        : ''
                  }
                >
                  +
                </button>
              </div>
            </FocusPreview>
          );
        })}
      </div>
    );
  };

  return (
    <div className="screen">
      <main className="screen-main">
        <header className="screen-header">
          <h1 className="screen-title">Shop</h1>
          <div className="screen-header-actions">
            <div className="muted">
              <span role="status">Tickets: {ticketsLeft} / {SHOP_TICKETS}</span>
            </div>
            <CardListToggle list={list} panelId="card-list">
              Drafted ({picks.length}){purchased.length > 0 && ` + ${purchased.length} bought`}
            </CardListToggle>
            <button className="btn-primary" onClick={onFinalize}>
              {purchasedIds.length === 0 ? 'Skip shop' : 'Continue to deckbuild'}
            </button>
          </div>
        </header>
        <div className="screen-toolbar">
          <AbandonDraft loses="all picks and purchases" onAbandon={onCancel} />
        </div>
        <p className="muted-sm" style={{ marginTop: 0 }}>
          Each ticket buys one copy of a card. You can hold up to {COPY_CAP_BY_NAME} of a card,
          drafted copies included. Tickets don't carry over.
        </p>

        <section style={{ marginTop: 16 }}>
          <h2 className="section-title">
            Generic staple Trainers ({inventory.staples.length})
          </h2>
          {renderShelf(withBought(inventory.staples, purchased))}
        </section>
      </main>

      <CardListPanel list={list} id="card-list" className="screen-aside" role="complementary" aria-label="Your cards">
        <h2 id="shop-drafted" className="aside-title">
          Drafted ({picks.length})
        </h2>
        <div className="tile-grid-sm" role="group" aria-labelledby="shop-drafted" style={{ marginBottom: 16 }}>
          {picks.map((c, i) => (
            <CardTile key={`d-${c.id}-${i}`} card={c} size="sm" onHover={handleHover} />
          ))}
        </div>

        {purchased.length > 0 && (
          <>
            <h2 id="shop-purchased" className="aside-title">
              Purchased ({purchased.length})
            </h2>
            <div className="tile-grid-sm" role="group" aria-labelledby="shop-purchased">
              {purchased.map((c, i) => (
                <CardTile key={`p-${c.id}-${i}`} card={c} size="sm" onHover={handleHover} />
              ))}
            </div>
          </>
        )}
      </CardListPanel>

      <CardPreview hover={hover} />
    </div>
  );
}
