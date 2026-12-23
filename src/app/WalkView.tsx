// A walk around the set: a full screen 3D view at eye level that belongs to no camera. Walking
// changes nothing on the plan; things can be picked and moved about, though. Steered like a camera under manual control (see flyCamera.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { horizontalFovDeg } from '../model/lens';
import { carriedTo, carrier, holdAt, itemOf, type Aim, type Hold, type Patches } from '../model/carry';
import { poseOf } from '../model/project';
import { buildScene3D } from '../model/scene3d';
import type { Actor, Item, Vec2 } from '../model/types';
import { WALK_CROUCH_CM, WALK_EYES_CM, walkStart, WALK_LENS_MM } from '../model/walkStart';
import { FlyPad, saveView } from './CameraView';
import { View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { useFly, type Pose, type Spot } from './flyCamera';
import { displayLabel, itemName } from './PlanCanvas';
import { IconClose, IconExport } from './icons';

const ID = 'walk';
const HFOV = horizontalFovDeg(WALK_LENS_MM);
const FEET = { standCm: WALK_EYES_CM, crouchCm: WALK_CROUCH_CM };
const walker = (p: Pose): Item => ({
  id: ID,
  kind: 'camera',
  catalogId: 'generic.camera',
  pos: p.pos,
  rotationDeg: p.rotationDeg,
  camera: { focalMm: WALK_LENS_MM, heightCm: p.heightCm, pitchDeg: p.pitchDeg },
});

interface Props {
  items: Item[];
  actors: Actor[];
  onClose: () => void;
  onFail: () => void;
  /** Things may be moved (not when just looking at a shared plan). */
  edit: {
    fixed: (i: Item) => boolean;
    select: (id: string | null) => void;
    /** The set with something on the move, and what's kept once it's put down. */
    preview: (p: Patches) => Item[];
    keep: (p: Patches) => void;
    undo: () => void;
  } | null;
}

export function WalkView({ items, actors, onClose, onFail, edit }: Props) {
  const begin = () => {
    const shown = items.filter((i) => !i.hidden);
    const at = { pos: { x: 0, y: 0 }, rotationDeg: 0, heightCm: 165, pitchDeg: 0 };
    return walkStart(shown, buildScene3D(walker(at), shown, actors).solids, HFOV);
  };
  const [pose, setPose] = useState<Pose>(begin);
  const me = useMemo(() => walker(pose), [pose]);
  const viewer = useRef<CameraViewer | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  // What's picked, and while it's held, how.
  const [picked, setPicked] = useState<string | null>(null);
  const pickedItem = items.find((i) => i.id === picked);
  // (A wall stays: it's too easily caught when reaching for something in front of it.)
  const stays = (i: Item) => !edit || !!i.wall || edit.fixed(i);
  const now = useRef(pose);
  const held = useRef<{ hold: Hold; to: (pos: Vec2) => Patches; last: Patches | null; moved: boolean } | null>(null);
  // While something is carried it's shown straight away, past React and the plan (which nobody sees
  // now, and which would have to be drawn again each time): that hears of it when it's put down.
  const [moving, setMoving] = useState<Item[] | null>(null);
  const carried = useRef<Item[] | null>(null);
  const aimed = (at: Spot, p: Pose): Aim => ({ pos: p.pos, ...(at && viewer.current ? viewer.current.aim(at.x, at.y) : { rotationDeg: p.rotationDeg, pitchDeg: p.pitchDeg }) });
  const find = (at: Spot) => {
    const id = viewer.current?.pick(at?.x ?? 0.5, at?.y ?? 0.5);
    const item = id ? itemOf(id, items) : null;
    return item?.wall ? null : item;
  };
  const choose = (item: Item | null) => {
    setPicked(item?.id ?? null);
    edit?.select(item?.id ?? null);
  };
  useEffect(() => {
    viewer.current?.mark((id) => !!picked && itemOf(id, items)?.id === picked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  const walk = useFly(picture, {
    feet: FEET,
    hands: {
      grab: (at, sure) => {
        const item = find(at);
        if (sure && (!item || item.id !== picked)) return false;
        if (!sure) choose(item);
        if (!item || stays(item)) return false;
        held.current = { hold: holdAt(aimed(at, now.current), item.pos), to: carrier(item, items, poseOf(item, actors)), last: null, moved: false };
        return true;
      },
      drag: (at, p) => {
        const h = held.current;
        if (!h) return;
        const aim = aimed(at, p);
        // A click with a slight tremble isn't a move.
        const turn = Math.abs(((aim.rotationDeg - h.hold.aim.rotationDeg + 540) % 360) - 180) + Math.abs(aim.pitchDeg - h.hold.aim.pitchDeg);
        if (!h.moved && turn < 0.8 && Math.hypot(aim.pos.x - h.hold.aim.pos.x, aim.pos.y - h.hold.aim.pos.y) < 6) return;
        h.moved = true;
        h.last = h.to(carriedTo(h.hold, aim));
        const all = edit?.preview(h.last);
        if (!all) return;
        carried.current = all;
        viewer.current?.show(buildScene3D(walker(p), all, actors));
      },
      drop: () => {
        const last = held.current?.last;
        held.current = null;
        carried.current = null;
        setMoving(null);
        if (last?.size) edit?.keep(last);
      },
      tap: (at) => choose(find(at)),
    },
    pose: () => pose,
    hfovDeg: HFOV,
    move: (p) => {
      now.current = p;
      viewer.current?.fly(p);
    },
    keep: (p) => {
      setPose(p);
      setMoving(carried.current);
    },
    every: 250,
    settle: () => viewer.current?.fly(null),
  });
  const { on, setOn } = walk;
  if (!on) now.current = pose;
  const mouse = matchMedia('(pointer: fine)').matches;

  useEffect(() => setOn(true), [setOn]);
  // With the mouse free again: Esc closes, a walking key or a click on the picture carries on.
  useEffect(() => {
    if (on) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') onClose();
      else if (/^[wasdc]$/i.test(e.key) && !(e.target as HTMLElement).closest?.('select')) setOn(true);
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
  const undoNow = useRef(edit?.undo);
  undoNow.current = edit?.undo;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !held.current) {
        e.preventDefault();
        undoNow.current?.();
      }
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
              now.current = p;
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
          {walk.caught && <span className="walk-dot" aria-hidden="true" />}
          {pickedItem && (
            <span className="walk-picked" role="status">
              {displayLabel(pickedItem, actors, { unit: true }) || itemName(pickedItem)}
              {edit && stays(pickedItem) && ' · locked'}
            </span>
          )}
          <View3D cam={me} items={moving ?? items} actors={actors} onFail={onFail} viewerRef={(v) => (viewer.current = v)} />
        </div>
        <p className="walk-help">
          {!mouse ? (
            edit ? 'Drag to look around. Tap a thing, then drag it to move it.' : 'Drag the picture to look around. Hold the buttons to walk.'
          ) : on ? (
            <>
              <kbd>W A S D</kbd> walk · mouse to look{edit && ' · click a thing to select it, hold and drag to move it'} · <kbd>C</kbd> crouch · <kbd>Shift</kbd> faster · <kbd>P</kbd> screenshot · <kbd>Esc</kbd> frees the mouse
            </>
          ) : (
            <>
              Click the picture to walk on · <kbd>Esc</kbd> closes
            </>
          )}
        </p>
        <FlyPad hold={walk.hold} crouch="Crouch" />
      </div>
  );
}
