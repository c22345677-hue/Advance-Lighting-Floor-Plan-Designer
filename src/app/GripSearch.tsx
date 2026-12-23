// Grip from the library: free-text search plus a filter by kind, the same way lights are searched.
// Tap to add in the middle of the view, or drag. (Stands come with what they carry.)
import { footprint } from './units';
import { useMemo, useState } from 'react';
import { LIBRARY, type LibraryItem } from '../library/items';
import { DRAG_TYPE, type PlaceRequest } from './CategoryPanel';

type Kind = '' | 'frames' | 'backdrops' | 'boards' | 'rigs' | 'bags';

const KINDS: { id: Kind; label: string }[] = [
  { id: '', label: 'All grip' },
  { id: 'frames', label: 'Flags & frames' },
  { id: 'backdrops', label: 'Backdrops' },
  { id: 'boards', label: 'Boards' },
  { id: 'rigs', label: 'Goal posts' },
  { id: 'bags', label: 'Sandbags' },
];

const kindOfLib = (i: LibraryItem): Kind => (i.shape === 'backdrop' ? 'backdrops' : i.shape === 'goal-post' ? 'rigs' : i.shape === 'sandbag' ? 'bags' : i.shape === 'polyboard' || i.shape === 'mirror' ? 'boards' : 'frames');

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (text: string, q: string[]) => q.every((w) => text.toLowerCase().includes(w));

export function GripSearch({ onPlace }: { onPlace: (req: PlaceRequest) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind>('');
  const active = query.trim() !== '' || kind !== '';
  const q = words(query);
  const lib = useMemo(
    () => (active ? LIBRARY.filter((i) => i.category === 'grip' && !i.unlisted && (!kind || kindOfLib(i) === kind) && matches(i.name, q)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, kind, query],
  );
  const row = (key: string, drag: string, onClick: () => void, title: React.ReactNode, sub: string) => (
    <li key={key}>
      <button
        className="row"
        onClick={onClick}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, drag);
          e.dataTransfer.effectAllowed = 'copy';
        }}
      >
        <span className="row-main">
          <span className="row-title">{title}</span>
          <span className="row-sub">{sub}</span>
        </span>
      </button>
    </li>
  );
  return (
    <div className="stack">
      <input type="search" className="text-input" placeholder="Search: flag, 8×8, poly board, goal post…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search grip" />
      <div className="filter-grid">
        <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} aria-label="Kind of grip">
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </div>
      {active && (
        <ul className="row-list scroll">
          {lib.length === 0 && <li className="row-empty">No match.</li>}
          {lib.map((i) => row(i.id, `lib:${i.id}`, () => onPlace({ library: i }), i.name, footprint(i.sizeCm.w, i.sizeCm.d)))}
        </ul>
      )}
    </div>
  );
}
