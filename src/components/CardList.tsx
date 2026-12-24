import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react';

// The one collapsible card list of draft, shop and deckbuild: closed at the start, opened and
// closed from a button that carries the count. Closed, it takes no room from the choices.

export type CardListState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggleRef: RefObject<HTMLButtonElement>;
};

export function useCardList(): CardListState {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  return { open, setOpen, toggleRef };
}

// Escape closes the list, unless a dialog on top of it is the one to close.
export function useEscapeCloses(list: CardListState, panelId: string) {
  const { open, setOpen, toggleRef } = list;
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="alertdialog"], dialog[open]')) return;
      const inside = !!document.getElementById(panelId)?.contains(document.activeElement);
      setOpen(false);
      if (inside) toggleRef.current?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open, setOpen, toggleRef, panelId]);
}

export function CardListToggle({ list, panelId, children }: { list: CardListState; panelId: string; children: ReactNode }) {
  return (
    <button
      ref={list.toggleRef}
      type="button"
      className="card-list-toggle"
      aria-expanded={list.open}
      aria-controls={panelId}
      onClick={() => list.setOpen(!list.open)}
    >
      {children} <span aria-hidden="true">{list.open ? '▴' : '▾'}</span>
    </button>
  );
}

type PanelProps = HTMLAttributes<HTMLDivElement> & { list: CardListState; id: string };

export function CardListPanel({ list, className = '', ...rest }: PanelProps) {
  return <div {...rest} className={`card-list-panel ${className}`} hidden={!list.open} />;
}
