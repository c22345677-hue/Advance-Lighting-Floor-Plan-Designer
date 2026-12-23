import { safeName } from './exportImage';
import { useMemo, useState } from 'react';
import {
  buildEquipment,
  DEPTS,
  equipmentCsv,
  equipmentText,
  equipmentWarnings,
  exportLines,
  powerPlan,
  standFacts,
  totalWeight,
  type Dept,
  type EquipmentLine,
  type EquipmentState,
} from '../model/equipment';
import { STANDS } from '../catalog/data';
import { STAND_TYPE_LABEL, type Stand, type StandType } from '../catalog/schema';
import type { GearList } from '../model/gearList';
import type { Project, SceneDoc } from '../model/project';

interface Props {
  project: Project;
  scene: SceneDoc;
  volts: number;
  gearList: GearList | null;
  onChange: (eq: EquipmentState) => void;
}

function sources(l: EquipmentLine): string {
  const parts: string[] = [];
  if (l.manual) parts.push('added by hand');
  else if (l.plan > 0) {
    const where = l.scenes.length > 1 ? ` (most in one scene: ${l.scenes.map((s) => `${s.name} ×${s.qty}`).join(', ')})` : '';
    parts.push(`plan ${l.plan}${where}`);
  }
  if (l.kit > 0) parts.push(`kits ${l.kit}`);
  if (l.edited) parts.push('quantity edited');
  return parts.join(' · ');
}

/** What a line draws and weighs, all together: "2 × 600 W = 1200 W · 14 kg". */
function figures(l: EquipmentLine): string {
  const many = l.qty > 1;
  const about = l.typical ? 'about ' : '';
  const kg = (n: number) => Math.round(n * 10) / 10;
  const w = l.unitW ? `${about}${many ? `${l.qty} × ${l.unitW} W = ` : ''}${l.unitW * l.qty} W` : '';
  const m = l.unitKg != null ? `${w ? '' : about}${kg(l.unitKg * l.qty)} kg` : '';
  return [w, m].filter(Boolean).join(' · ');
}

/** Every stand in the catalogue with its figures, to put on the list. */
function StandAdder({ onAdd }: { onAdd: (s: Stand) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [type, setType] = useState<StandType | ''>('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = STANDS.filter((s) => (!type || s.type === type) && words.every((w) => `${s.brand} ${s.model} ${s.notes ?? ''}`.toLowerCase().includes(w))).sort((a, b) => (a.maxHeightCm ?? 0) - (b.maxHeightCm ?? 0));
  return (
    <section className="section">
      <h3 className="section-title">Add a stand from the catalogue</h3>
      {!open ? (
        <button id="eq-stands" className="btn" onClick={() => setOpen(true)}>
          Browse {STANDS.length} stands
        </button>
      ) : (
        <div className="stack">
          <input type="search" className="text-input" placeholder="Search: Kupo combo, C-stand, wind-up…" aria-label="Search stands" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={type} onChange={(e) => setType(e.target.value as StandType | '')} aria-label="Kind of stand">
            <option value="">All kinds</option>
            {(Object.keys(STAND_TYPE_LABEL) as StandType[]).map((k) => (
              <option key={k} value={k}>
                {STAND_TYPE_LABEL[k]}
              </option>
            ))}
          </select>
          <ul className="row-list scroll" aria-label="Stands">
            {found.map((s) => (
              <li key={s.id}>
                <button className="row" onClick={() => onAdd(s)} title={s.notes}>
                  <span className="row-main">
                    <span className="row-title">
                      {s.model} <span className="muted">{s.brand}</span>
                    </span>
                    <span className="row-sub">{standFacts(s)}</span>
                  </span>
                  <span className="row-meta accent">+ Add</span>
                </button>
              </li>
            ))}
            {!found.length && <li className="hint-text">No stand by that name.</li>}
          </ul>
          <button className="btn" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      )}
    </section>
  );
}

/** The job's equipment list: built from the plan, plus stands from the catalogue and hand-added items. */
export function EquipmentPanel({ project, scene, volts, gearList, onChange }: Props) {
  const eq = project.equipment ?? {};
  const [scope, setScope] = useState<'all' | 'scene'>('all');
  const [rentalOnly, setRentalOnly] = useState(true);
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', dept: 'expendables' as Dept, qty: 1 });

  const ids = scope === 'scene' ? [scene.id] : undefined;
  const lines = useMemo(() => buildEquipment(project, ids), [project, scope, scene.id]);
  const warnings = equipmentWarnings(project, lines, gearList, ids);
  const weight = totalWeight(lines);
  const power = powerPlan(project, volts, ids);
  const exportOpts = { rentalOnly };
  const exported = exportLines(lines, exportOpts);

  const setOverride = (key: string, patch: { qty?: number | undefined; owned?: boolean }) => {
    const cur = { ...eq.overrides?.[key], ...patch };
    const overrides = { ...eq.overrides };
    if (cur.qty == null && !cur.owned) delete overrides[key];
    else overrides[key] = cur;
    onChange({ ...eq, overrides });
  };
  const removeManual = (key: string) => onChange({ ...eq, manual: (eq.manual ?? []).filter((m) => `manual:${m.id}` !== key) });

  const fileName = `${safeName(project.name) || 'equipment'}${scope === 'scene' ? ` - ${safeName(scene.name)}` : ''}.csv`;
  const downloadCsv = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + equipmentCsv(lines, exportOpts)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copyText = async () => {
    const t = equipmentText(lines, exportOpts);
    try {
      await navigator.clipboard.writeText(t);
      setText(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setText(t); // clipboard blocked: show it so it can be copied by hand
    }
  };
  return (
    <div className="stack-lg">
      <div className="eq-controls">
        <div className="segmented" role="radiogroup" aria-label="Scenes">
          <button role="radio" aria-checked={scope === 'all'} onClick={() => setScope('all')}>
            Whole project ({project.scenes.length} {project.scenes.length === 1 ? 'scene' : 'scenes'})
          </button>
          <button role="radio" aria-checked={scope === 'scene'} onClick={() => setScope('scene')}>
            {scene.name} only
          </button>
        </div>
        <label className="field toggle">
          <span className="field-label">Accessory rules</span>
          <input type="checkbox" checked={eq.rules ?? true} onChange={(e) => onChange({ ...eq, rules: e.target.checked })} />
        </label>
      </div>
      <p className="hint-text">
        Gear is reused between scenes, so each quantity is the most any one scene needs. Accessory rules add a stinger per light, a stand
        and 2 sandbags per light on a stand, and stands with sandbags for flags and frames.
      </p>

      <div className="eq-summary">
        <div className="stat-card">
          <span className="stat-label">Items</span>
          <b>{lines.reduce((n, l) => n + l.qty, 0)}</b>
          <span className="stat-sub">{lines.length} lines</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Weight</span>
          <b>
            {weight.typical ? 'about ' : ''}
            {weight.kg} kg
          </b>
          <span className="stat-sub">
            lights {weight.lightsKg} kg · stands {weight.standsKg} kg{weight.unknown ? ` · ${weight.unknown} items without a weight` : ''}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Peak power</span>
          <b>{(power.peakW / 1000).toFixed(2)} kW</b>
          <span className="stat-sub">
            {power.amps.toFixed(1)} A @ {volts} V{power.peakScene && scope === 'all' ? ` · ${power.peakScene}` : ''}
            {power.typical ? ` · ${power.typical} stand-in${power.typical > 1 ? 's' : ''}` : ''}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Generator</span>
          <b>{power.generatorKva ? `≥ ${power.generatorKva} kVA` : '—'}</b>
          <span className="stat-sub">peak + 25 % headroom</span>
        </div>
      </div>

      {warnings.length > 0 && (
        <ul className="warn-box">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      {DEPTS.map((d) => {
        const ls = lines.filter((l) => l.dept === d.id);
        if (!ls.length) return null;
        return (
          <section key={d.id} className="section">
            <h3 className="section-title">
              {d.label}
              <span className="count">{ls.reduce((n, l) => n + l.qty, 0)}</span>
            </h3>
            <ul className="row-list">
              {ls.map((l) => (
                <li key={l.key} className={`row static eq-row ${l.owned ? 'owned' : ''}`}>
                  <input
                    className="text-input num qty"
                    type="number"
                    min={0}
                    aria-label={`Quantity of ${l.name}`}
                    value={l.qty}
                    onChange={(e) => {
                      const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                      if (l.manual) onChange({ ...eq, manual: (eq.manual ?? []).map((m) => (`manual:${m.id}` === l.key ? { ...m, qty: v } : m)) });
                      else setOverride(l.key, { qty: v === l.plan + l.kit ? undefined : v });
                    }}
                  />
                  <span className="row-main">
                    <span className="row-title">
                      {l.name}
                      {l.detail && <span className="muted"> · {l.detail}</span>}
                      {l.notRented && <span className="chip dim">not rented</span>}
                    </span>
                    <span className="row-sub">{[figures(l), sources(l)].filter(Boolean).join(' · ')}</span>
                  </span>
                  {l.edited && (
                    <button className="btn small-btn" onClick={() => setOverride(l.key, { qty: undefined })} title="Back to the planned quantity">
                      Undo edit
                    </button>
                  )}
                  {l.manual ? (
                    <button className="btn small-btn" onClick={() => removeManual(l.key)}>
                      Remove
                    </button>
                  ) : (
                    <label className="owned-toggle" title="Owned gear drops off the rental list">
                      <input type="checkbox" checked={l.owned} onChange={(e) => setOverride(l.key, { owned: e.target.checked })} />
                      Owned
                    </label>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {lines.length === 0 && <p className="hint-text">Nothing yet. Place lights, grip and camera gear on the plan, or add stands and other items below.</p>}

      <StandAdder
        onAdd={(s) => {
          const had = (eq.manual ?? []).find((m) => m.standId === s.id);
          const manual = had
            ? (eq.manual ?? []).map((m) => (m === had ? { ...m, qty: m.qty + 1 } : m))
            : [...(eq.manual ?? []), { id: crypto.randomUUID(), dept: 'grip' as Dept, name: `${s.brand} ${s.model}`, qty: 1, standId: s.id }];
          onChange({ ...eq, manual });
        }}
      />

      <section className="section">
        <h3 className="section-title">Add an item by hand</h3>
        <form
          className="add-line"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newItem.name.trim()) return;
            onChange({ ...eq, manual: [...(eq.manual ?? []), { id: crypto.randomUUID(), ...newItem, name: newItem.name.trim() }] });
            setNewItem({ ...newItem, name: '', qty: 1 });
          }}
        >
          <input
            className="text-input"
            placeholder="e.g. Clothespins (bag)"
            aria-label="Item name"
            value={newItem.name}
            onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
          />
          <select value={newItem.dept} onChange={(e) => setNewItem({ ...newItem, dept: e.target.value as Dept })} aria-label="Department">
            {DEPTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <input
            className="text-input num"
            type="number"
            min={1}
            aria-label="Quantity"
            value={newItem.qty}
            onChange={(e) => setNewItem({ ...newItem, qty: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
          />
          <button className="btn" type="submit">
            Add
          </button>
        </form>
      </section>

      <section className="section">
        <h3 className="section-title">Export</h3>
        <label className="field toggle">
          <span className="field-label">Leave out owned gear (rental list)</span>
          <input type="checkbox" checked={rentalOnly} onChange={(e) => setRentalOnly(e.target.checked)} />
        </label>
        <div className="btn-row">
          <button id="eq-csv" className="btn primary" onClick={downloadCsv} disabled={!exported.length}>
            Download CSV ({exported.length} lines)
          </button>
          <button id="eq-copy" className="btn" onClick={copyText} disabled={!exported.length}>
            {copied ? 'Copied' : 'Copy as text'}
          </button>
        </div>
        {text && (
          <>
            <p className="hint-text">Copying is blocked here. Select the text below and copy it.</p>
            <textarea className="text-input eq-text" readOnly value={text} rows={10} onFocus={(e) => e.target.select()} />
          </>
        )}
      </section>
    </div>
  );
}
