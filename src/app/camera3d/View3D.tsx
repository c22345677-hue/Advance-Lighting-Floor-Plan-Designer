// The camera's view in 3D. The 3D engine is fetched the first time a view is shown, so the
// plan never loads it; if the device can't do 3D the plain sketch is shown instead.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildScene3D, type Meter3D, type Scene3D } from '../../model/scene3d';
import type { Actor, CameraExposure, Item } from '../../model/types';
import type { CameraViewer } from './viewer';

/** App-wide 3D view settings (the main menu turns the 3D view off; haze belongs to the scene, exposure to each camera). */
export const Camera3DSettings = createContext<{
  on: boolean;
  haze: number;
  /** The plan's grid is showing (then it's on the 3D floor too). */
  grid: boolean;
  /** Lengths and the grid in feet. */
  feet: boolean;
  setHaze: (h: number) => void;
  setExposure: (cameraId: string, e: CameraExposure) => void;
  /** Manual control moves a camera. */
  fly: (cameraId: string, patch: Partial<Omit<Item, 'id'>>) => void;
  /** A slider was let go: what follows is a new undo step. */
  slideEnd: () => void;
  /** Keeps a camera's set-up in the shot list, with its picture (null when just looking at a shared plan). */
  keepShot: ((cam: Item, picture: Promise<HTMLCanvasElement | null>) => void) | null;
  /** Cameras whose views are kept open in the dock beside the plan (all live). */
  docked: string[];
  dock: (id: string) => void;
  undock: (id: string) => void;
}>({ on: true, haze: 0.35, grid: true, feet: false, setHaze: () => {}, setExposure: () => {}, fly: () => {}, slideEnd: () => {}, keepShot: null, docked: [], dock: () => {}, undock: () => {} });
export const useCamera3D = () => useContext(Camera3DSettings);

/** No graphics chip at work (none, or its driver is blocked): the processor draws the picture, slowly. */
let software: boolean | undefined;
const drawnInSoftware = () => {
  if (software !== undefined) return software;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    software = /swiftshader|llvmpipe|softpipe|basic render/i.test(String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    software = false;
  }
  return software;
};

/** Phones, small tablets and computers without a graphics chip get lighter shadows and haze (`?quality=high`, `low` or `plain` in the address forces one). */
const quality = (): 'high' | 'low' | 'plain' => {
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'high' || forced === 'low' || forced === 'plain') return forced;
  if (drawnInSoftware()) return 'plain';
  return (window.matchMedia?.('(pointer: coarse)').matches ?? false) && Math.min(window.screen.width, window.screen.height) < 900 ? 'low' : 'high';
};

/** The scene a camera sees, worked out once for the view and its exposure controls. */
const built = new WeakMap<Item, { items: Item[]; actors: Actor[]; scene: Scene3D }>();
export function sceneFor(cam: Item, items: Item[], actors: Actor[]): Scene3D {
  const had = built.get(cam);
  if (had && had.items === items && had.actors === actors) return had.scene;
  const scene = buildScene3D(cam, items, actors);
  built.set(cam, { items, actors, scene });
  return scene;
}

export function View3D({ cam, items, actors, onFail, viewerRef, falseColor = false, meters }: { falseColor?: boolean; meters?: Meter3D[]; cam: Item; items: Item[]; actors: Actor[]; onFail: () => void; viewerRef?: (v: CameraViewer | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<CameraViewer | null>(null);
  const [ready, setReady] = useState(false);
  const { haze, grid, feet } = useCamera3D();
  const seen = sceneFor(cam, items, actors);
  const scene = useMemo(() => (meters ? { ...seen, meters } : seen), [seen, meters]);

  useEffect(() => {
    let alive = true;
    void import('./viewer')
      .then((m) => {
        if (!alive || !canvas.current) return;
        if (!m.webglAvailable()) return onFail();
        const v = new m.CameraViewer(canvas.current, m.QUALITY[quality()]);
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
    const f = requestAnimationFrame(() => viewer.current?.show(scene));
    return () => cancelAnimationFrame(f);
  }, [scene, ready]);
  useEffect(() => viewer.current?.setHaze(haze), [haze, ready]);
  useEffect(() => viewer.current?.setFalseColor(falseColor), [falseColor, ready]);
  useEffect(() => viewer.current?.setGrid(grid, feet), [grid, feet, ready]);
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
