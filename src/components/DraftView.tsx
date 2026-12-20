import { useEffect, useRef, useState } from 'react';
import { AbandonDraft } from './AbandonDraft';
import { TypesSoFar } from './TypesSoFar';
import type { Card, EnergyType } from '../types/card';
import { TOTAL_PACKS } from '../stores/draftStore';
import { tallyTypes } from '../draft/weights';
import { OfferRow } from './OfferRow';
import { CardTile, blockHoverUntilMouseMoves, type HoverPayload } from './CardTile';
import { useMediaQuery } from './useMediaQuery';
import { CardPreview, type HoverState } from './CardPreview';

type Props = {
  packIndex: number;
  offer: Card[];
  picks: Card[];
  onPick: (card: Card) => void;
  onCancel: () => void;
};

// A new pack ignores a touch tap for this long after it appears: a double-tap's second tap (or a slow
// finger lifting) would otherwise land on the new pack's tile at the same spot. Keyboard and mouse are exempt.
// The phone layout (three over two, the tray as a dropdown) runs up to a tablet in portrait.
export const PHONE_QUERY = '(max-width: 811px)';
export const PACK_SETTLE_MS = 350;

export function DraftView({ packIndex, offer, picks, onPick, onCancel }: Props) {
  const [hover, setHover] = useState<HoverState>(null);
  // The Drafted list is closed until asked for; on a desktop it floats over the page's bottom edge.
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // The one enlarged offer. A preview or an enlarged card is a layer above the tray, which is above the page.
  const [grownId, setGrownId] = useState<string | null>(null);
  const handleGrow = (id: string, on: boolean) => setGrownId((cur) => (on ? id : cur === id ? null : cur));
  const phone = useMediaQuery(PHONE_QUERY);
  const headerRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  // An enlarged card stays below the sticky header and the heading, and above the footer (Abandon, on a phone).
  const growBounds = () => {
    const top = Math.max(headerRef.current?.getBoundingClientRect().bottom ?? 0, headingRef.current?.getBoundingClientRect().bottom ?? 0) + 6;
    const foot = footRef.current?.getBoundingClientRect().top ?? Infinity;
    return { top, bottom: Math.min(foot - 6, window.innerHeight - 8) };
  };
  // The first pack starts under a mouse that rested on "Start draft": nothing enlarges until it moves.
  useEffect(() => {
    blockHoverUntilMouseMoves();
  }, []);
  // Escape closes one thing: the confirm first, then a preview or enlarged card, then the tray.
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="alertdialog"]')) return;
      if (grownId || hover) {
        setGrownId(null);
        setHover(null);
        blockHoverUntilMouseMoves(); // a resting pointer must not enlarge the card again
        return;
      }
      if (!open) return;
      const inTray = !!document.getElementById('drafted-panel')?.contains(document.activeElement);
      setOpen(false);
      if (inTray) toggleRef.current?.focus();
    };
    document.addEventListener('keydown', close, true);
    return () => document.removeEventListener('keydown', close, true);
  }, [open, grownId, hover]);
  // When this pack appeared, and the last kind of input ('touch' | 'pen' | 'mouse' | 'key').
  const shownAt = useRef(-Infinity); // the pack that opens the screen is not guarded, only the ones a pick brings
  const lastInput = useRef('mouse');
  const handlePick = (card: Card) => {
    const touch = lastInput.current === 'touch' || lastInput.current === 'pen';
    if (touch && performance.now() - shownAt.current < PACK_SETTLE_MS) return;
    onPick(card);
  };
  // A plain mouse wheel scrolls the tray's one row sideways.
  const trayRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = trayRowRef.current;
    if (!row) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || row.scrollWidth <= row.clientWidth) return;
      const before = row.scrollLeft;
      row.scrollLeft += e.deltaY;
      if (row.scrollLeft !== before) e.preventDefault();
    };
    row.addEventListener('wheel', wheel, { passive: false });
    return () => row.removeEventListener('wheel', wheel);
  }, [open, picks.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const handleHover = (p: HoverPayload | null) => setHover(p);
  // A new pack replaces the tiles; drop any preview or zoom left from the old ones.
  const packKey = offer.map((c) => c.id).join();
  const firstPack = useRef(packKey);
  useEffect(() => {
    if (firstPack.current !== packKey) shownAt.current = performance.now();
    setHover(null);
    setGrownId(null);
  }, [packKey]);
  // After a pick the tile that had focus is gone: keep the keyboard on the new pack.
  const packRef = useRef<HTMLElement>(null);
  const openingPack = useRef(packKey);
  useEffect(() => {
    if (openingPack.current === packKey) return; // the pack that opened the screen: the heading has focus
    // A frame later, so it lands after development's double effect run on the new tiles (which clears a preview).
    const frame = requestAnimationFrame(() => {
      packRef.current?.querySelector<HTMLElement>('.offer-grid button')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [packKey]);

  const tally = tallyTypes(picks);
  const sortedTally = (Object.entries(tally) as [EnergyType, number][]).sort(
    (a, b) => b[1] - a[1],
  );

  return (
    <div className={`screen screen-draft${open ? ' tray-open' : ''}`}>
      <main className="screen-main">
        <header className="screen-header" ref={headerRef}>
          <h1 className="screen-title">Pocket Draft</h1>
          <div className="screen-header-actions">
            <div className="muted">
              Pack {packIndex + 1} / {TOTAL_PACKS}
            </div>
            {!phone && <AbandonDraft loses="all picks so far" onAbandon={onCancel} />}
            <button
              ref={toggleRef}
              type="button"
              className="drafted-toggle"
              aria-expanded={open}
              aria-controls="drafted-panel"
              onClick={() => setOpen((o) => !o)}
            >
              Drafted ({picks.length}) <span aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>
          </div>
          <div
            id="drafted-panel"
            data-testid="drafted-panel"
            className="drafted-panel"
            role="group"
            aria-label={`Drafted cards (${picks.length})`}
            hidden={!open}
          >
            {picks.length === 0 ? (
              <p className="muted-xs drafted-empty">No cards yet. Each pick lands here.</p>
            ) : (
              <div className="drafted-row" ref={trayRowRef}>
                {picks.map((c, i) => (
                  <CardTile key={`${c.id}-${i}`} card={c} size="sm" onHover={handleHover} focusable />
                ))}
              </div>
            )}
          </div>
          {/* The same count as "Pack n / 20", drawn as segments; filled up to the pack on screen. */}
          <div className="pack-progress" aria-hidden="true">
            {Array.from({ length: TOTAL_PACKS }, (_, i) => (
              <i key={i} className={i <= packIndex ? 'on' : undefined} />
            ))}
          </div>
        </header>

        <div className="screen-toolbar">
          <span className="muted-sm"><TypesSoFar entries={sortedTally} cards={picks} /></span>
        </div>

        <section
          className="offer-stage"
          ref={packRef}
          onPointerDownCapture={(e) => (lastInput.current = e.pointerType)}
          onKeyDownCapture={() => (lastInput.current = 'key')}
        >
          <h2 className="offer-heading" ref={headingRef}>Choose a card</h2>
          <OfferRow packIndex={packIndex} offer={offer} onPick={handlePick} onHover={handleHover} grownId={grownId} onGrow={handleGrow} bounds={growBounds} />
        </section>
        {phone && (
          <div className="draft-foot" ref={footRef}>
            <AbandonDraft loses="all picks so far" onAbandon={onCancel} />
          </div>
        )}
      </main>

      <CardPreview hover={hover} />
    </div>
  );
}
