// The side panel with nothing in it yet: the deck's 20 slots as dashed outlines, an empty zone.
export function EmptySlots({ count = 20 }: { count?: number }) {
  return (
    <div className="empty-slots" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => <i key={i} />)}
    </div>
  );
}
