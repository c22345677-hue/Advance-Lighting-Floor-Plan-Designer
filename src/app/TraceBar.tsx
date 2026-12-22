// Tracing over a real place: the picture under the plan is moved, turned and brought to scale
// here; Done puts it away under the plan, ready to draw walls and place lights on.
import { useEffect, useState, type ReactNode } from 'react';
import { scaleTrace, type Trace } from '../model/trace';
import type { Vec2 } from '../model/types';
import { GestureSheet } from './GestureSheet';
import type { View } from './PlanCanvas';
import { dist, parseLength, units } from './units';

interface Props {
  trace: Trace;
  view: View;
  onView: (v: View) => void;
  /** `slide`: part of one drag or slide, a single undo step. */
  onTrace: (t: Trace | undefined, slide?: boolean) => void;
  onSlideEnd: () => void;
  /** Pages of the PDF it came from, while it's still open. */
  pages?: { count: number; at: number; go: (n: number) => void; busy: boolean };
  onDone: () => void;
}

export function TraceBar({ trace, view, onView, onTrace, onSlideEnd, pages, onDone }: Props) {
  /** Setting the scale: the points tapped so far; null when moving. */
  const [points, setPoints] = useState<Vec2[] | null>(trace.scaled ? null : []);
  const [length, setLength] = useState('');
  const cm = parseLength(length);
  const metres = units() === 'metric';
  // A plain number here is metres (or feet): that's what a wall is measured in.
  const real = cm != null && metres && /^[\d.,\s]+$/.test(length) ? cm * 100 : cm;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement).closest('input')) return;
      e.stopPropagation();
      if (points?.length) setPoints([]);
      else onDone();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  const at = (p: Vec2) => ({ x: view.x + p.x * view.scale, y: view.y + p.y * view.scale });
  const [a, b] = (points ?? []).map(at);
  const apply = () => {
    if (!points || points.length < 2 || !real) return;
    onTrace(scaleTrace(trace, points[0]!, points[1]!, real));
    setPoints(null);
    setLength('');
  };
  let says: ReactNode = 'Drag to line the picture up. Two fingers or the wheel zoom.';
  if (points?.length === 0) says = 'Set the scale: tap one end of something you know the length of, like a wall or a door.';
  if (points?.length === 1) says = 'Now tap its other end.';
  return (
    <>
      <GestureSheet
        label="The picture being traced"
        view={view}
        onView={onView}
        cursor={points ? 'crosshair' : 'move'}
        drag={points ? undefined : (d) => onTrace({ ...trace, pos: { x: trace.pos.x + d.x, y: trace.pos.y + d.y } }, true)}
        dragEnd={onSlideEnd}
        onTap={(p) => points && setPoints(points.length < 2 ? [...points, p] : [points[0]!, p])}
      />
      {a && (
        <svg className="trace-measure" aria-hidden="true">
          {b && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />}
          {[a, b].map((p, k) => p && <circle key={k} cx={p.x} cy={p.y} r={7} />)}
        </svg>
      )}
      <div className="trace-bar" role="toolbar" aria-label="Trace a picture">
        <p className="trace-says" role="status">
          {points?.length === 2 ? 'How long is that in real life?' : says}
        </p>
        {points?.length === 2 && (
          <form
            className="trace-length"
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <input className="text-input" autoFocus inputMode={metres ? 'decimal' : 'text'} aria-label="Real length" placeholder={metres ? 'e.g. 4.2' : `e.g. 13'9"`} value={length} onChange={(e) => setLength(e.target.value)} />
            <span className="unit">{metres ? 'm' : 'ft'}</span>
            <button className="btn primary" type="submit" disabled={!real}>
              Set scale
            </button>
          </form>
        )}
        {!points && (
          <div className="trace-sliders">
            <label className="view3d-slider">
              <span>Strength</span>
              <input type="range" min={5} max={100} value={Math.round(trace.opacity * 100)} onChange={(e) => onTrace({ ...trace, opacity: Number(e.target.value) / 100 }, true)} onPointerUp={onSlideEnd} onBlur={onSlideEnd} aria-label="Picture strength" />
            </label>
            <label className="view3d-slider">
              <span>Turn</span>
              <input type="range" min={-180} max={180} step={0.5} value={trace.rotationDeg} onChange={(e) => onTrace({ ...trace, rotationDeg: Number(e.target.value) }, true)} onPointerUp={onSlideEnd} onBlur={onSlideEnd} aria-label="Turn the picture" />
              <span className="num">{trace.rotationDeg}°</span>
            </label>
          </div>
        )}
        <div className="btn-row">
          {pages && pages.count > 1 && !points?.length && (
            <span className="trace-pages">
              <button className="btn small" disabled={pages.busy || pages.at <= 1} onClick={() => pages.go(pages.at - 1)} aria-label="Previous page">
                ‹
              </button>
              Page {pages.at} of {pages.count}
              <button className="btn small" disabled={pages.busy || pages.at >= pages.count} onClick={() => pages.go(pages.at + 1)} aria-label="Next page">
                ›
              </button>
            </span>
          )}
          {points ? (
            <button className="btn small" onClick={() => setPoints(points.length ? [] : null)}>
              {points.length ? 'Start again' : 'Skip, just move it'}
            </button>
          ) : (
            <button className="btn small" onClick={() => setPoints([])}>
              {trace.scaled ? 'Set scale again' : 'Set scale'}
            </button>
          )}
          <button className="btn small danger" onClick={() => { onTrace(undefined); onDone(); }}>
            Remove
          </button>
          <button className="btn small primary" onClick={onDone}>
            Done
          </button>
        </div>
        {!points && <p className="hint-text">The picture is {dist(trace.widthCm)} wide on the plan.</p>}
      </div>
    </>
  );
}
