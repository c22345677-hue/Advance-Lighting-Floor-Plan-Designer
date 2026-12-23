// A walk around the set: a full screen 3D view at eye level that belongs to no camera and changes
// nothing on the plan. Steered like a camera under manual control (see flyCamera.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { horizontalFovDeg } from '../model/lens';
import { buildScene3D } from '../model/scene3d';
import type { Actor, Item } from '../model/types';
import { walkStart, WALK_LENS_MM } from '../model/walkStart';
import { FlyPad, saveView } from './CameraView';
import { View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { useFly, type Pose } from './flyCamera';
import { IconClose, IconExport } from './icons';

const ID = 'walk';
const HFOV = horizontalFovDeg(WALK_LENS_MM);
const walker = (p: Pose): Item => ({
  id: ID,
  kind: 'camera',
  catalogId: 'generic.camera',
  pos: p.pos,
  rotationDeg: p.rotationDeg,
  camera: { focalMm: WALK_LENS_MM, heightCm: p.heightCm, pitchDeg: p.pitchDeg },
});

export function WalkView({ items, actors, onClose, onFail }: { items: Item[]; actors: Actor[]; onClose: () => void; onFail: () => void }) {
  const begin = () => {
    const shown = items.filter((i) => !i.hidden);
    const at = { pos: { x: 0, y: 0 }, rotationDeg: 0, heightCm: 165, pitchDeg: 0 };
    return walkStart(shown, buildScene3D(walker(at), shown, actors).solids, HFOV);
  };
  const [pose, setPose] = useState<Pose>(begin);
  const me = useMemo(() => walker(pose), [pose]);
  const viewer = useRef<CameraViewer | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  const walk = useFly(picture, {
    pose: () => pose,
    hfovDeg: HFOV,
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

  // P (or the button) saves what's on screen, walking or not.
  const [saved, setSaved] = useState(0);
  const shoot = async () => {
    // Asked to confirm first? Then the mouse is needed.
    const asked = setTimeout(() => setOn(false), 500);
    const ok = await saveView(viewer.current, 'Walk around');
    clearTimeout(asked);
    if (ok) setSaved((n) => n + 1);
  };
  const shootNow = useRef(shoot);
  shootNow.current = shoot;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) void shootNow.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return (
      <div className={`walk ${on ? 'fly-on' : ''}`} role="dialog" aria-modal="true" aria-label="Walk around the set">
        <div className="walk-head">
          <h2>Walk around</h2>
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
          <button className="btn" onClick={() => void shoot()} title="Save what you see as an image (P)">
            <IconExport /> Screenshot{mouse && <kbd>P</kbd>}
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close the walk" title="Close">
            <IconClose />
          </button>
        </div>
        <div ref={picture} className="walk-picture" onClick={() => !on && setOn(true)}>
          {saved > 0 && (
            <span key={saved} className="walk-flash" role="status">
              Screenshot saved
            </span>
          )}
          <View3D cam={me} items={items} actors={actors} onFail={onFail} viewerRef={(v) => (viewer.current = v)} />
        </div>
        <p className="walk-help">
          {!mouse ? (
            'Drag the picture to look around. Hold the buttons to walk.'
          ) : on ? (
            <>
              <kbd>W A S D</kbd> walk · mouse to look · <kbd>Q</kbd> <kbd>E</kbd> lower, higher · <kbd>Shift</kbd> faster · <kbd>P</kbd> screenshot · <kbd>Esc</kbd> frees the mouse
            </>
          ) : (
            <>
              Click the picture to walk on · <kbd>Esc</kbd> closes
            </>
          )}
        </p>
        <FlyPad hold={walk.hold} lower="Lower" higher="Higher" />
      </div>
  );
}
