// A walk around the set: a full screen 3D view at eye level that belongs to no camera. Walking
// changes nothing on the plan; things can be picked and moved about, though, and the light read anywhere. Steered like a camera under manual control (see flyCamera.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { horizontalFovDeg } from '../model/lens';
import { carriedTo, carrier, holdAt, itemOf, type Aim, type Hold, type Patches } from '../model/carry';
import { poseOf } from '../model/project';
import { HAND_METER, placedMeters, readHere, type HangingMeter, type HeldMeter } from '../model/handMeter';
import type { CameraSettings } from '../model/exposure';
import { buildScene3D, type Meter3D } from '../model/scene3d';
import type { Sun } from '../model/sun';
import type { Actor, Item, Vec2 } from '../model/types';
import { WALK_CROUCH_CM, WALK_EYES_CM, walkStart, WALK_LENS_MM } from '../model/walkStart';
import { saveView } from './CameraView';
import { FlyStick } from './FlyStick';
import { meterFace } from './meterCard';
import { sceneFor, View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { useFly, type Pose, type Spot } from './flyCamera';
import { displayLabel, itemName, meterName } from './PlanCanvas';
import { IconClose, IconExport, IconMeter } from './icons';

const ID = 'walk';
const HFOV = horizontalFovDeg(WALK_LENS_MM);
/** The meter is held a little off what it reads, cm, or this far ahead in the empty air. */
const OFF_CM = 12;
const REACH_CM = 200;
const FLOOR_CM = 1200;
const FEET = { standCm: WALK_EYES_CM, crouchCm: WALK_CROUCH_CM };
const walker = (p: Pose): Item => ({
  id: ID,
  kind: 'camera',
  catalogId: 'generic.camera',
  pos: p.pos,
  rotationDeg: p.rotationDeg,
  camera: { focalMm: WALK_LENS_MM, heightCm: p.heightCm, pitchDeg: p.pitchDeg },
});

const inAir = (m: HangingMeter, title?: string): Meter3D => ({ id: m.id, pos: m.pos, rotationDeg: m.rotationDeg, heightCm: m.heightCm, overCm: m.overCm, face: meterFace(m.reading, title) });

interface Props {
  /** What light meters go by when they have no settings of their own, and the daylight. */
  camera?: CameraSettings;
  sun?: Sun;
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

/** The aim moved more than a click with a slight tremble does. */
const strayed = (a: Aim, b: Aim) => Math.abs(((b.rotationDeg - a.rotationDeg + 540) % 360) - 180) + Math.abs(b.pitchDeg - a.pitchDeg) >= 0.8 || Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y) >= 6;
/** Whose meter it is, when it's someone's or has a name. */
const meterTitle = (id: string, items: readonly Item[], actors: readonly Actor[]) => {
  const m = items.find((i) => i.id === id);
  return m && (m.label || m.attachedTo) ? meterName(m, items, actors).replace(/^Meter · /, '') : undefined;
};

export function WalkView({ camera, sun, items, actors, onClose, onFail, edit }: Props) {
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
  // Light meters: those on the plan, and one pulled out. While that one's on the move it's shown
  // straight away too.
  const [hand, setHand] = useState<HeldMeter | null>(null);
  const handNow = useRef<HeldMeter | null>(null);
  const [tool, setTool] = useState(false);
  const shown = moving ?? items;
  const placed = useMemo(() => placedMeters(shown, actors, camera, sun).map((m) => inAir(m, meterTitle(m.id, shown, actors))), [shown, actors, camera, sun]);
  const inHand = (h: HeldMeter | null, all: readonly Item[]) => (h ? [inAir(readHere(h, all, camera, sun))] : []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meters = useMemo(() => [...placed, ...inHand(hand, shown)], [placed, hand, shown, camera, sun]);
  const read = useRef<{ from: Aim; putAway: boolean; at: number } | null>(null);
  const point = (does: 'press' | 'move' | 'release', at: Spot, p: Pose) => {
    const v = viewer.current;
    if (!v) return;
    const aim = aimed(at, p);
    if (does === 'press') read.current = { from: aim, putAway: v.pick(at?.x ?? 0.5, at?.y ?? 0.5) === HAND_METER, at: 0 };
    const r = read.current;
    if (!r) return;
    if (does === 'release') read.current = null;
    // Clicked on the meter itself: it's put away, unless it's pulled along.
    if (r.putAway && !strayed(r.from, aim)) {
      if (does === 'release') {
        handNow.current = null;
        setHand(null);
      }
      return;
    }
    r.putAway = false;
    // (Some twenty readings a second.)
    if (does === 'move' && performance.now() - r.at < 45) return;
    r.at = performance.now();
    const hit = v.reach(p, aim);
    const far = !hit || (!hit.id && hit.farCm > FLOOR_CM) ? REACH_CM : Math.max(30, hit.farCm - OFF_CM);
    const [turn, up] = [(aim.rotationDeg * Math.PI) / 180, (aim.pitchDeg * Math.PI) / 180];
    const h: HeldMeter = {
      pos: { x: p.pos.x + Math.sin(turn) * Math.cos(up) * far, y: p.pos.y - Math.cos(turn) * Math.cos(up) * far },
      heightCm: Math.max(8, p.heightCm + Math.sin(up) * far),
      from: p.pos,
      ...(hit?.id && far !== REACH_CM ? { on: itemOf(hit.id, items)?.id } : {}),
    };
    handNow.current = h;
    if (does === 'release') setHand(h);
    else v.show({ ...sceneFor(me, shown, actors), meters: [...placed, ...inHand(h, shown)] });
  };
  const find = (at: Spot) => {
    // (Past the meter in hand: it hangs right in front of what was just read.)
    const id = viewer.current?.pick(at?.x ?? 0.5, at?.y ?? 0.5, HAND_METER);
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
        if (sure && tool) return false;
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
        if (!h.moved && !strayed(h.hold.aim, aim)) return;
        h.moved = true;
        h.last = h.to(carriedTo(h.hold, aim));
        const all = edit?.preview(h.last);
        if (!all) return;
        carried.current = all;
        const meters = placedMeters(all, actors, camera, sun).map((m) => inAir(m, meterTitle(m.id, all, actors)));
        viewer.current?.show({ ...buildScene3D(walker(p), all, actors), meters: [...meters, ...inHand(handNow.current, all)] });
      },
      drop: () => {
        const last = held.current?.last;
        held.current = null;
        carried.current = null;
        setMoving(null);
        if (last?.size) edit?.keep(last);
      },
      tap: (at) => {
        if (!tool) return choose(find(at));
        point('press', at, now.current);
        point('release', at, now.current);
      },
      point,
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
      setHand(handNow.current);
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
          {!mouse && (
            <button
              className={`icon-btn ${tool ? 'on' : ''}`}
              aria-pressed={tool}
              onClick={() => {
                setTool(!tool);
                handNow.current = null;
                setHand(null);
              }}
              aria-label="Light meter"
              title="Light meter: tap where you want a reading"
            >
              <IconMeter />
            </button>
          )}
          <button className="btn" onClick={() => void shoot()} title="Save what you see as an image (P)">
            <IconExport /> Screenshot{mouse && <kbd>P</kbd>}
          </button>
          <button className="icon-btn walk-close" onClick={onClose} aria-label="Close the walk" title="Close">
            <IconClose />
          </button>
        </div>
        <div ref={picture} className="walk-picture" onContextMenu={(e) => e.preventDefault()} onClick={() => !on && setOn(true)}>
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
          <View3D cam={me} items={shown} meters={meters} actors={actors} onFail={onFail} viewerRef={(v) => (viewer.current = v)} />
        </div>
        <p key={String(tool)} className="walk-help">
          {!mouse ? (
            tool ? 'Tap anything for a light reading there. Tap the meter to put it away.' : edit ? 'Drag to look around. Tap a thing, then drag it to move it.' : 'Drag the picture to look around.'
          ) : on ? (
            <>
              <kbd>W A S D</kbd> walk · mouse to look · left-click for a light reading{edit && ' · right-click a thing to select it, hold and drag to move it'} · <kbd>C</kbd> crouch · <kbd>Shift</kbd> faster · <kbd>P</kbd> screenshot · <kbd>Esc</kbd> frees the mouse
            </>
          ) : (
            <>
              Click the picture to walk on · <kbd>Esc</kbd> closes
            </>
          )}
        </p>
        <FlyStick hold={walk.hold} steer={walk.steer} walking />
      </div>
  );
}
