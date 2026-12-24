// View controls: show/hide and lock each category on the plan, and the light beams.
import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, type Category } from '../model/project';
import { IconLayers } from './icons';
import type { Trace } from '../model/trace';
import type { LayerState } from './PlanCanvas';

interface Props {
  layers: Partial<Record<Category, LayerState>>;
  beams: boolean;
  onLayers: (l: Partial<Record<Category, LayerState>>) => void;
  onBeams: (on: boolean) => void;
  /** The picture being traced, if there is one. */
  trace?: Trace;
  onTrace?: (t: Trace) => void;
  onAdjustTrace: () => void;
  /** Phones: what else can be shown, for want of room for a button each. */
  more: { label: string; on: boolean; set: (on: boolean) => void }[];
}

export function LayersMenu({ layers, beams, onLayers, onBeams, trace, onTrace, onAdjustTrace, more }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', out);
    return () => window.removeEventListener('pointerdown', out);
  }, [open]);
  const set = (m: Category, patch: LayerState) => onLayers({ ...layers, [m]: { ...layers[m], ...patch } });
  const changed = beams === false || Object.values(layers).some((l) => l?.hidden || l?.locked);
  return (
    <div className="layers" ref={box}>
      <button className={`icon-btn ${changed ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label="Layers" title="Show, hide or lock categories">
        <IconLayers />
      </button>
      {open && (
        <div className="layers-pop" role="dialog" aria-label="Layers">
          <table>
            <tbody>
              {CATEGORIES.map((m) => (
                <tr key={m.id}>
                  <td>{m.label}</td>
                  <td>
                    <label>
                      <input type="checkbox" checked={!layers[m.id]?.hidden} onChange={(e) => set(m.id, { hidden: !e.target.checked })} /> Show
                    </label>
                  </td>
                  <td>
                    <label>
                      <input type="checkbox" checked={!!layers[m.id]?.locked} onChange={(e) => set(m.id, { locked: e.target.checked })} /> Lock
                    </label>
                  </td>
                </tr>
              ))}
              <tr>
                <td>Beams</td>
                <td>
                  <label>
                    <input type="checkbox" checked={beams} onChange={(e) => onBeams(e.target.checked)} /> Show
                  </label>
                </td>
                <td />
              </tr>
              {more.map((m) => (
                <tr key={m.label} className="phone-only">
                  <td>{m.label}</td>
                  <td>
                    <label>
                      <input type="checkbox" checked={m.on} onChange={(e) => m.set(e.target.checked)} /> Show
                    </label>
                  </td>
                  <td />
                </tr>
              ))}
              {trace && onTrace && (
                <tr>
                  <td>Traced picture</td>
                  <td>
                    <label>
                      <input id="trace-show" type="checkbox" checked={!trace.hidden} onChange={(e) => onTrace({ ...trace, hidden: !e.target.checked || undefined })} /> Show
                    </label>
                  </td>
                  <td>
                    <button
                      id="trace-adjust"
                      className="btn small"
                      onClick={() => {
                        setOpen(false);
                        onAdjustTrace();
                      }}
                    >
                      Adjust
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="hint-text">Hidden layers still light the scene and cast shadows; they're just not drawn.</p>
        </div>
      )}
    </div>
  );
}
