import { useRef } from 'react';
import { filterOptions, NO_FILTERS, type Filters } from '../draft/collectionFilter';
import type { Card } from '../types/card';

type Props = { cards: Card[]; filters: Filters; onChange: (filters: Filters) => void };

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="filter-choice">
      <span className="sr-only">{label}</span>
      <select value={value} disabled={options.length === 0} onChange={(e) => onChange(e.target.value)}>
        <option value="">{label}: all</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

export function CollectionFilters({ cards, filters, onChange }: Props) {
  const { types, kinds } = filterOptions(cards, filters);
  const searchRef = useRef<HTMLInputElement>(null);
  const clearAll = () => {
    onChange(NO_FILTERS);
    searchRef.current?.focus(); // the button goes away with the filters
  };
  const active = filters.query !== '' || filters.type !== '' || filters.kind !== '';
  return (
    <div className="filters" role="search" aria-label="Your cards">
      <label className="filter-search">
        <span className="sr-only">Search by name</span>
        <input ref={searchRef} type="search" placeholder="Search by name" value={filters.query} onChange={(e) => onChange({ ...filters, query: e.target.value })} />
      </label>
      <Choice label="Type" value={filters.type} options={types} onChange={(type) => onChange({ ...filters, type })} />
      <Choice label="Kind" value={filters.kind} options={kinds} onChange={(kind) => onChange({ ...filters, kind })} />
      {active && <button type="button" className="btn-quiet" onClick={clearAll}>Clear all</button>}
    </div>
  );
}
