// The top of a light's settings: a live picture of it (its barn doors, tilt, gel and what holds
// it) that is also the controls. Drag up or down to tilt it, sideways to look round it, and the
// dots on the barn doors to close them. Sliders below do the same without the picture.
import { useEffect, useRef, useState } from 'react';
import type { Item, LightProps } from '../model/types';
import { lightColor } from '../model/color';
import { beamEdges, canTilt, doorsOf, hasDoors, lightBeamDeg, TILT_DEG, tiltOf } from '../model/emitter';
import { lightHeightCm } from '../model/shadows';
import { LIGHT_HEIGHT_CM, standPlan, type StandPlan } from '../model/stands';
import { LengthInput } from './LengthInput';
import { dist } from './units';
import { autoTiltDeg, fixtureBody } from '../model/scene3d';
import { gelById } from '../library/gels';
import { postHeightCm } from '../model/goalPost';
import type { LightPreviewGl, Look } from './lightPreviewGl';

const DOORS = ['Top', 'Right', 'Bottom', 'Left'] as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Front three-quarters, a little from above. */
const START = { aroundDeg: 38, overDeg: 10 };

interface Props {
  item: Item;
  sceneItems: Item[];
  /** `slide`: the control it comes from, so one drag is one undo step. */
  setLight: (p: Partial<LightProps>, slide?: string) => void;
  onSlideEnd: () => void;
}

/** A canvas with the little renderer on it, once that has loaded; `fit` sizes it for drawing. */
export function usePreviewGl() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const gl = useRef<LightPreviewGl | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    let alive = true;
    void import('./lightPreviewGl')
      .then((m) => {
        if (!alive || !canvas.current) return;
        gl.current = new m.LightPreviewGl(canvas.current);
        setReady(true);
      })
      .catch(() => alive && setFailed(true));
    const c = canvas.current;
    const lost = () => setFailed(true);
    c?.addEventListener('webglcontextlost', lost);
    const ro = new ResizeObserver(() => c && setSize({ w: c.clientWidth, h: c.clientHeight }));
    if (c) ro.observe(c);
    return () => {
      alive = false;
      c?.removeEventListener('webglcontextlost', lost);
      ro.disconnect();
      gl.current?.dispose();
      gl.current = null;
    };
  }, []);
  const fit = () => {
    const [c, g] = [canvas.current, gl.current];
    if (!c || !g) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
    return g;
  };
  return { canvas, gl, ready, failed, size, fit };
}

/** The stand a light is on by name, with what it takes, and why when it isn't the one picked. */
function StandNote({ plan }: { plan: StandPlan }) {
  const { name, maxKg, maxCm, loadKg, estimated, unfit, short } = plan;
  return (
    <>
      <p className="stand-note" id="stand-name">
        On a <strong>{name}</strong>
        {maxKg != null && ` · holds ${maxKg} kg`}
        {maxCm != null && ` · up to ${dist(maxCm, 2)}`}
        <span>
          Carrying {estimated ? 'about ' : ''}
          {loadKg} kg
        </span>
      </p>
      {unfit && (
        <p className="hint-text">
          The {unfit.stand.model} picked for it {unfit.why === 'heavy' ? "can't carry this" : unfit.why === 'tall' ? "doesn't reach this high" : "doesn't go this low"}, so it's changed.
        </p>
      )}
      {short && (
        <p className="warn">
          {short === 'heavy' ? 'Too heavy for any stand: hang it from truss or a crane.' : short === 'tall' ? 'Higher than any stand that carries it goes.' : 'Lower than this stand goes: rig it on the floor or an apple box.'}
        </p>
      )}
    </>
  );
}

export function LightPreview({ item, sceneItems, setLight, onSlideEnd }: Props) {
  const { canvas, gl, ready, failed, size, fit } = usePreviewGl();
  const [view, setView] = useState(START);
  const [dots, setDots] = useState<({ x: number; y: number } | null)[]>([]);
  const [held, setHeld] = useState<number | null>(null);

  const tilts = canTilt(item);
  const set = tiltOf(item);
  const tilt = tilts ? (set ?? clamp(autoTiltDeg(item, sceneItems), TILT_DEG[0], TILT_DEG[1])) : 0;
  const withDoors = hasDoors(item);
  const closed = (doorsOf(item) ?? [0, 0, 0, 0]).map((c) => Math.round(c * 100));
  const gels = (item.light?.gels ?? []).map(gelById).filter((g) => !!g);
  const post = sceneItems.find((i) => i.id === item.light?.onPole?.to);

  const height = lightHeightCm(item);
  const stand = standPlan(item);

  const setDoor = (n: number, pct: number) => setLight({ doors: closed.map((c, k) => (k === n ? Math.round(clamp(pct, 0, 100)) : c)) }, 'doors');
  const setTilt = (deg: number) => setLight({ tiltDeg: Math.round(clamp(deg, TILT_DEG[0], TILT_DEG[1])) }, 'tilt');

  useEffect(() => {
    if (!ready || !size.w) return;
    const frame = requestAnimationFrame(() => {
      const g = fit();
      if (!g) return;
      const body = fixtureBody(item);
      const look: Look = {
        body: post ? { ...body, poleCm: postHeightCm(post), poleDeg: post.rotationDeg } : body,
        tiltDeg: tilt,
        heightCm: height,
        rgb: lightColor(item).rgb,
        power: item.light?.intensityPct == null ? 1 : clamp(item.light.intensityPct / 100, 0, 1),
        edges: lightBeamDeg(item) < 300 ? beamEdges(item) : null,
        ...view,
      };
      g.render(look);
      setDots(g.doors ? DOORS.map((_, n) => g.handle(n, closed[n]! / 100)) : []);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, size, view, item, post, tilt, height]);

  /** The gesture going on: a door, the tilt, or looking round (decided by the way it starts out). */
  const drag = useRef<{ x: number; y: number; mode: 'door' | 'tilt' | 'look' | null; door: number; tilt: number; view: typeof START } | null>(null);
  const down = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const near = dots
      .map((d, n) => ({ n, far: d ? Math.hypot(d.x * box.width - x, d.y * box.height - y) : Infinity }))
      .sort((a, b) => a.far - b.far)[0];
    const door = near && near.far < (e.pointerType === 'touch' ? 30 : 18) ? near.n : -1;
    drag.current = { x: e.clientX, y: e.clientY, mode: door >= 0 ? 'door' : null, door, tilt, view };
    setHeld(door >= 0 ? door : null);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
    if (g.mode === 'door') {
      // Closed as far as brings the door's edge nearest to the pointer.
      const box = e.currentTarget.getBoundingClientRect();
      let best = { pct: 0, far: Infinity };
      for (let pct = 0; pct <= 100; pct += 2) {
        const at = gl.current?.handle(g.door, pct / 100);
        if (!at) return;
        const far = Math.hypot(at.x * box.width - (e.clientX - box.left), at.y * box.height - (e.clientY - box.top));
        if (far < best.far) best = { pct, far };
      }
      if (best.pct !== closed[g.door]) setDoor(g.door, best.pct);
      return;
    }
    if (!g.mode) {
      if (Math.hypot(dx, dy) < 5) return;
      g.mode = tilts && Math.abs(dy) > Math.abs(dx) ? 'tilt' : 'look';
    }
    if (g.mode === 'tilt') {
      const to = Math.round(clamp(g.tilt - dy * 0.6, TILT_DEG[0], TILT_DEG[1]));
      if (to !== set) setTilt(to);
    } else setView({ aroundDeg: g.view.aroundDeg + dx * 0.7, overDeg: tilts ? g.view.overDeg : clamp(g.view.overDeg + dy * 0.4, -30, 70) });
  };
  const up = () => {
    if (drag.current?.mode) onSlideEnd();
    drag.current = null;
    setHeld(null);
  };
  const ends = { onPointerUp: onSlideEnd, onBlur: onSlideEnd };

  return (
    <section className="section light-preview" aria-label="The light">
      {!failed && (
        <div className="light-preview-box">
          <canvas
            ref={canvas}
            id="light-preview"
            aria-label="Picture of the light"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onDoubleClick={() => setView(START)}
          />
          {dots.map((d, n) => d && <span key={n} className={`door-dot ${held === n ? 'on' : ''}`} style={{ left: `${d.x * 100}%`, top: `${d.y * 100}%` }} aria-hidden="true" />)}
          {tilts && <span className="light-preview-tag num">{Math.round(tilt)}°{set == null ? ' auto' : ''}</span>}
          {stand && <span className="light-preview-tag stand">{stand.picked?.model ?? stand.name}</span>}
          {gels.length > 0 && (
            <span className="light-preview-gels">
              {gels.map((g, k) => (
                <span key={k} className="light-preview-gel">
                  <span className="swatch" style={{ background: g.color }} aria-hidden="true" />
                  {g.name}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
      {!failed && (
        <p className="hint-text">
          {tilts ? 'Drag up or down to tilt, sideways to look round it.' : 'Drag to look round it.'}
          {withDoors ? ' Drag the dots to close the barn doors.' : ''}
        </p>
      )}
      {tilts && (
        <>
          <label className="field">
            <span className="field-label">Fixture tilt</span>
            <span className="spot-flood">
              <input type="range" aria-label="Fixture tilt" min={TILT_DEG[0]} max={TILT_DEG[1]} step={1} value={Math.round(tilt)} onChange={(e) => setTilt(Number(e.target.value))} {...ends} />
              <span className="num spot-deg">{Math.round(tilt)}°</span>
            </span>
          </label>
          <div className="btn-row">
            <button id="tilt-down" className="btn small" aria-pressed={set === -90} onClick={() => setLight({ tiltDeg: -90 })}>
              Straight down
            </button>
            <button className="btn small" aria-pressed={set === 0} onClick={() => setLight({ tiltDeg: 0 })}>
              Level
            </button>
            <button id="tilt-auto" className="btn small" aria-pressed={set == null} onClick={() => setLight({ tiltDeg: undefined })}>
              Auto
            </button>
          </div>
        </>
      )}
      <label className="field">
        <span className="field-label">Height</span>
        <span className="spot-flood light-height">
          <input
            type="range"
            aria-label="Light height"
            min={LIGHT_HEIGHT_CM[0]}
            max={Math.max(LIGHT_HEIGHT_CM[1], height)}
            step={5}
            value={Math.round(height)}
            disabled={!!item.light?.onPole}
            title={item.light?.onPole ? 'Set by the goal post it hangs on' : undefined}
            onChange={(e) => setLight({ heightCm: Number(e.target.value) }, 'height')}
            {...ends}
          />
          <LengthInput label="Exact height" cm={height} min={LIGHT_HEIGHT_CM[0]} step={10} disabled={!!item.light?.onPole} onCm={(v) => setLight({ heightCm: v })} />
        </span>
      </label>
      {stand && <StandNote plan={stand} />}
      {withDoors && (
        <>
          <div className="door-sliders" role="group" aria-label="Barn doors">
            {([0, 2, 3, 1] as const).map((n) => (
              <label key={n} className="field">
                <span className="field-label">{DOORS[n]} door</span>
                <span className="spot-flood">
                  <input type="range" aria-label={`${DOORS[n]} barn door`} min={0} max={100} step={1} value={closed[n]} onChange={(e) => setDoor(n, Number(e.target.value))} {...ends} />
                  <span className="num spot-deg">{closed[n]}%</span>
                </span>
              </label>
            ))}
          </div>
          <div className="btn-row">
            <button className="btn small" disabled={closed.every((c) => c === 0)} onClick={() => setLight({ doors: undefined })}>
              Open doors
            </button>
            <button className="btn small" disabled={closed.every((c) => c === 100)} onClick={() => setLight({ doors: [100, 100, 100, 100] })}>
              Close doors
            </button>
          </div>
        </>
      )}
    </section>
  );
}
