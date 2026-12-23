// A walk around the set: a full screen 3D view at eye level that belongs to no camera and changes
// nothing on the plan. Steered like a camera under manual control (see flyCamera.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { horizontalFovDeg } from '../model/lens';
import { buildScene3D } from '../model/scene3d';
import type { Actor, CameraExposure, Item } from '../model/types';
import { walkStart, WALK_LENSES_MM } from '../model/walkStart';
import { ExposureControls, FlyPad, saveView } from './CameraView';
import { Camera3DSettings, useCamera3D, View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { useFly, type Pose } from './flyCamera';
import { IconClose, IconExport } from './icons';

const ID = 'walk';
const walker = (p: Pose, focalMm: number, exposure?: CameraExposure): Item => ({
  id: ID,
  kind: 'camera',
  catalogId: 'generic.camera',
  pos: p.pos,
  rotationDeg: p.rotationDeg,
  camera: { focalMm, heightCm: p.heightCm, pitchDeg: p.pitchDeg, exposure },
});

export function WalkView({ items, actors, onClose, onFail }: { items: Item[]; actors: Actor[]; onClose: () => void; onFail: () => void }) {
  const app = useCamera3D();
  const [lens, setLens] = useState<number>(WALK_LENSES_MM[0]);
  const [exposure, setExposure] = useState<CameraExposure>();
  const begin = () => {
    const shown = items.filter((i) => !i.hidden);
    const at = { pos: { x: 0, y: 0 }, rotationDeg: 0, heightCm: 165, pitchDeg: 0 };
    return walkStart(shown, buildScene3D(walker(at, lens), shown, actors).solids, horizontalFovDeg(lens));
  };
  const [pose, setPose] = useState<Pose>(begin);
  const me = useMemo(() => walker(pose, lens, exposure), [pose, lens, exposure]);
  const viewer = useRef<CameraViewer | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  const walk = useFly(picture, {
    pose: () => pose,
    hfovDeg: horizontalFovDeg(lens),
    move: (p) => viewer.current?.fly(p),
    keep: setPose,
    every: 250,
    settle: () => viewer.current?.fly(null),
  });
  const { on, setOn } = walk;
  const mouse = matchMedia('(pointer: fine)').matches;

  useEffect(() => setOn(true), [setOn]);
  // With the mouse free again: Esc closes, a walking key or a click on the picture carries on.
  useEffect(() => {
    if (on) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') onClose();
      else if (/^[wasdqe]$/i.test(e.key) && !(e.target as HTMLElement).closest?.('select')) setOn(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [on, setOn, onClose]);

  const own = useMemo(() => ({ ...app, setExposure: (_: string, e: CameraExposure) => setExposure(e), slideEnd: () => {} }), [app]);
  return (
    <Camera3DSettings.Provider value={own}>
      <div className={`walk ${on ? 'fly-on' : ''}`} role="dialog" aria-modal="true" aria-label="Walk around the set">
        <div className="walk-head">
          <h2>Walk around</h2>
          <div className="walk-lens" role="radiogroup" aria-label="Lens">
            {WALK_LENSES_MM.map((mm) => (
              <button key={mm} className={`btn ${lens === mm ? 'on' : ''}`} role="radio" aria-checked={lens === mm} onClick={() => setLens(mm)}>
                {mm} mm
              </button>
            ))}
          </div>
          <ExposureControls cam={me} items={items} actors={actors} />
          <button
            className="btn"
            onClick={() => {
              const p = begin();
              viewer.current?.fly(p);
              setPose(p);
            }}
            title="Go back to where the walk began"
          >
            Back to start
          </button>
          <button className="icon-btn" onClick={() => saveView(viewer.current, 'Walk around')} aria-label="Save this view as an image" title="Save view">
            <IconExport />
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close the walk" title="Close">
            <IconClose />
          </button>
        </div>
        <div ref={picture} className="walk-picture" onClick={() => !on && setOn(true)}>
          <View3D cam={me} items={items} actors={actors} onFail={onFail} viewerRef={(v) => (viewer.current = v)} />
        </div>
        <p className="walk-help">
          {!mouse ? (
            'Drag the picture to look around. Hold the buttons to walk.'
          ) : on ? (
            <>
              <kbd>W A S D</kbd> walk · mouse to look · <kbd>Q</kbd> <kbd>E</kbd> lower, higher · <kbd>Shift</kbd> faster · <kbd>Esc</kbd> frees the mouse
            </>
          ) : (
            <>
              Click the picture to walk on · <kbd>Esc</kbd> closes
            </>
          )}
        </p>
        <FlyPad hold={walk.hold} lower="Lower" higher="Higher" />
      </div>
    </Camera3DSettings.Provider>
  );
}
