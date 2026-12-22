// The camera's view in 3D. The 3D engine is fetched the first time a view is shown, so the
// plan never loads it; if the device can't do 3D the plain sketch is shown instead.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildScene3D } from '../../model/scene3d';
import type { Actor, Item } from '../../model/types';
import type { CameraViewer } from './viewer';

/** App-wide 3D view settings (the main menu turns the 3D view off; the haze slider is shared). */
export const Camera3DSettings = createContext<{
  on: boolean;
  haze: number;
  setHaze: (h: number) => void;
  /** Cameras whose views are kept open in the dock beside the plan (all live). */
  docked: string[];
  dock: (id: string) => void;
  undock: (id: string) => void;
}>({ on: true, haze: 0.35, setHaze: () => {}, docked: [], dock: () => {}, undock: () => {} });
export const useCamera3D = () => useContext(Camera3DSettings);

/** Phones and small tablets get lighter shadows and haze (`?quality=low` or `high` in the address forces one). */
const lowPower = () => {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'low' || forced === 'high') return forced === 'low';
  return (window.matchMedia?.('(pointer: coarse)').matches ?? false) && Math.min(window.screen.width, window.screen.height) < 900;
};

export function View3D({ cam, items, actors, onFail, viewerRef }: { cam: Item; items: Item[]; actors: Actor[]; onFail: () => void; viewerRef?: (v: CameraViewer | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<CameraViewer | null>(null);
  const [ready, setReady] = useState(false);
  const { haze } = useCamera3D();
  const scene = useMemo(() => buildScene3D(cam, items, actors), [cam, items, actors]);

  useEffect(() => {
    let alive = true;
    void import('./viewer')
      .then((m) => {
        if (!alive || !canvas.current) return;
        if (!m.webglAvailable()) return onFail();
        const v = new m.CameraViewer(canvas.current, m.QUALITY[lowPower() ? 'low' : 'high']);
        viewer.current = v;
        viewerRef?.(v);
        setReady(true);
      })
      .catch(() => alive && onFail());
    return () => {
      alive = false;
      viewerRef?.(null);
      viewer.current?.dispose();
      viewer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the plan as it changes (at most once a frame while something is dragged).
  useEffect(() => {
    if (!ready) return;
    const f = requestAnimationFrame(() => viewer.current?.update(scene));
    return () => cancelAnimationFrame(f);
  }, [scene, ready]);
  useEffect(() => viewer.current?.setHaze(haze), [haze, ready]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !ready) return;
    const ro = new ResizeObserver(() => {
      viewer.current?.resize();
      viewer.current?.update(scene);
    });
    ro.observe(c);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <div className="view3d">
      <canvas ref={canvas} className="view3d-canvas" aria-label="What this camera sees, in 3D" />
      {!ready && <div className="view3d-loading">Loading 3D view…</div>}
    </div>
  );
}
