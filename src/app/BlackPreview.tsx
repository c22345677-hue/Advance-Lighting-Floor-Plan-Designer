// The top of a flag's settings: a live picture of it on its stand to look round, its cloth and
// size, how it's turned, and a floppy's flap.
import { useEffect, useRef, useState } from 'react';
import { takesFabric } from '../library/fabrics';
import { BLACK_TURNS, flagCloth, blackTurn, FLAG_CLOTHS, flagClothId, flagSize, floppyOut, isFloppy, sizesFor, type FlagSize } from '../model/blacks';
import type { Item } from '../model/types';
import { usePreviewGl } from './LightPreview';

/** Front three-quarters, about level. */
const START = { aroundDeg: 28, overDeg: 6 };
/** A floppy from behind, where its frame, flap and stand all show. */
const BEHIND = { aroundDeg: 208, overDeg: 6 };

export function BlackPreview({ item, onUpdate }: { item: Item; onUpdate: (p: Partial<Item>) => void }) {
  const { canvas, ready, failed, size, fit } = usePreviewGl();
  const [view, setView] = useState(() => (floppyOut(item) ? BEHIND : START));
  const drag = useRef<{ x: number; y: number; view: typeof START } | null>(null);
  const cloth = flagCloth(item);
  const turn = blackTurn(item);
  const out = floppyOut(item);

  useEffect(() => {
    if (!ready || !size.w || !cloth) return;
    const frame = requestAnimationFrame(() => fit()?.renderBlack(cloth, view));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, size, view, item]);

  const end = () => (drag.current = null);
  return (
    <section className="section light-preview" aria-label="The flag">
      {!failed && (
        <>
          <div className="light-preview-box black">
            <canvas
              ref={canvas}
              id="black-preview"
              aria-label="Picture of the flag on its stand"
              onPointerDown={(e) => {
                drag.current = { x: e.clientX, y: e.clientY, view };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const g = drag.current;
                if (g) setView({ aroundDeg: g.view.aroundDeg + (e.clientX - g.x) * 0.7, overDeg: Math.min(70, Math.max(-5, g.view.overDeg + (e.clientY - g.y) * 0.4)) });
              }}
              onPointerUp={end}
              onPointerCancel={end}
              onDoubleClick={() => setView(out ? BEHIND : START)}
            />
          </div>
          <p className="hint-text">Drag to look round it.</p>
        </>
      )}
      {!takesFabric(item.catalogId) && !isFloppy(item) && (
        <>
          <label className="field">
            <span className="field-label">Cloth</span>
            <select
              aria-label="Cloth"
              value={flagClothId(item)}
              onChange={(e) => {
                const fabric = e.target.value;
                // One it isn't made in goes back to a 24×36.
                const sizes = sizesFor(fabric);
                const size = sizes.some((s) => s.id === flagSize(item).id) ? item.grip?.size : '24×36';
                onUpdate({ grip: { ...item.grip, fabric, size, floppy: undefined } });
              }}
            >
              {FLAG_CLOTHS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Size, inches</span>
            <select aria-label="Flag size" value={flagSize(item).id} onChange={(e) => onUpdate({ grip: { ...item.grip, size: e.target.value, floppy: undefined } })}>
              {(['Flags', 'Cutters', 'Dots and fingers'] as FlagSize['group'][]).map((g) => {
                const of = sizesFor(flagClothId(item)).filter((s) => s.group === g);
                return (
                  of.length > 0 && (
                    <optgroup key={g} label={g}>
                      {of.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id}
                        </option>
                      ))}
                    </optgroup>
                  )
                );
              })}
            </select>
          </label>
        </>
      )}
      {!cloth?.round && (
      <div className="btn-row" role="group" aria-label="Position">
        {BLACK_TURNS.map((t) => (
          <button key={t.id} className="btn small" aria-pressed={turn === t.id} onClick={() => onUpdate({ grip: { ...item.grip, turn: t.id } })}>
            {t.label}
          </button>
        ))}
      </div>
      )}
      {isFloppy(item) && (
        <label className="field toggle">
          <span className="field-label">Flap open (4×8)</span>
          <input type="checkbox" checked={out} onChange={(e) => onUpdate({ grip: { ...item.grip, floppy: e.target.checked, turn: turn === 'diagonal' ? turn : undefined } })} />
        </label>
      )}
    </section>
  );
}
