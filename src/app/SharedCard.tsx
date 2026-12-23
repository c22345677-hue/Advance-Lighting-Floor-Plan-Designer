// On a shared plan: tap anything to read how it's set.
import { standPlan } from '../model/stands';
import { lightColor } from '../model/color';
import { itemFixture, itemModifiers } from '../model/gear';
import { DEFAULT_LENS_MM } from '../model/lens';
import { lightSource } from '../model/shadows';
import type { Actor, Item } from '../model/types';
import { IconClose } from './icons';
import { displayLabel, itemName } from './PlanCanvas';
import { small } from './units';

export function SharedCard({ item, items, actors, onClose }: { item: Item; items: Item[]; actors: Actor[]; onClose: () => void }) {
  const rows: [string, string][] = [];
  const l = item.light;
  if (item.kind === 'light') {
    const f = itemFixture(item);
    rows.push(['Light', f ? `${f.brand} ${f.model}` : itemName(item)]);
    const mods = itemModifiers(item);
    if (mods.length) rows.push(['On it', mods.map((m) => m.model).join(', ')]);
    rows.push(['Level', `${Math.round(l?.intensityPct ?? 100)}%`], ['Colour', lightColor(item).label]);
    const src = lightSource(item, items);
    if (src) rows.push(['Height', small(src.heightCm)]);
    const stand = standPlan(item);
    if (stand) rows.push(['Stand', stand.name]);
    if (l?.circuit) rows.push(['Circuit', l.circuit]);
  }
  if (item.kind === 'camera') rows.push(['Lens', `${item.camera?.focalMm ?? DEFAULT_LENS_MM} mm`], ['Height', small(item.camera?.heightCm ?? 150)]);
  if (item.note?.text) rows.push(['Note', item.note.text]);
  const name = displayLabel(item, actors) || itemName(item);
  return (
    <div className="shared-card card" role="status">
      <div className="card-title">
        <b>{l?.unitId && !name.startsWith(l.unitId) ? `${l.unitId} · ` : ''}{name}</b>
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>
      <dl className="specs">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
