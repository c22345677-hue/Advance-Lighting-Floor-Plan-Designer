// Manual control of a camera from its live view, like a first-person game: W A S D to move,
// Q and E for height, the mouse (or a finger on the picture) to pan and tilt.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CameraProps, Vec2 } from '../model/types';

/** Where a camera is and looks: plan position, turn, lens height (cm) and tilt (up is positive). */
export interface Pose {
  pos: Vec2;
  rotationDeg: number;
  heightCm: number;
  pitchDeg: number;
}
export type FlyKey = 'w' | 'a' | 's' | 'd' | 'q' | 'e';
const KEYS = new Set<string>(['w', 'a', 's', 'd', 'q', 'e']);

export const MIN_CAMERA_CM = 10;
export const MAX_CAMERA_CM = 800;
const WALK = 150; // cm a second
const RUN = 3;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The pose after `dt` seconds with these keys down and the view turned by (pan, tilt) degrees. */
export function flyStep(p: Pose, keys: ReadonlySet<string>, dt: number, fast: boolean, pan: number, tilt: number): Pose {
  const rotationDeg = (((p.rotationDeg + pan) % 360) + 360) % 360;
  const on = (k: FlyKey) => (keys.has(k) ? 1 : 0);
  const ahead = on('w') - on('s');
  const side = on('d') - on('a');
  const far = (WALK * (fast ? RUN : 1) * dt) / Math.max(1, Math.hypot(ahead, side));
  const r = (rotationDeg * Math.PI) / 180;
  return {
    pos: { x: p.pos.x + (Math.sin(r) * ahead + Math.cos(r) * side) * far, y: p.pos.y + (-Math.cos(r) * ahead + Math.sin(r) * side) * far },
    rotationDeg,
    heightCm: clamp(p.heightCm + (on('e') - on('q')) * WALK * 0.6 * (fast ? RUN : 1) * dt, MIN_CAMERA_CM, MAX_CAMERA_CM),
    pitchDeg: clamp(p.pitchDeg + tilt, -85, 85),
  };
}

/** The camera's settings once it's flown by hand: it follows nobody and keeps its height and tilt. */
export const flownCamera = (c: CameraProps | undefined, p: Pose): CameraProps => ({
  ...c,
  focusActorId: undefined,
  focusItemId: undefined,
  twoShot: undefined,
  heightCm: p.heightCm,
  pitchDeg: p.pitchDeg,
});

/**
 * How much of a turn still to come is made in this frame: the view glides after the hand
 * instead of jumping with each report from the mouse. The same at any frame rate.
 */
export function glide(left: number, dt: number): number {
  return Math.abs(left) < 0.01 ? left : left * (1 - Math.exp(-dt / GLIDE_S));
}
const GLIDE_S = 0.07;

/** Only one camera is flown at a time. */
let stopOther: (() => void) | null = null;

/**
 * Manual control for the view in `picture`. `pose` is where the camera is now, `move` puts it
 * somewhere else (every frame), `keep` does so on the plan, `every` ms at most and wherever it stops,
 * and `settle` is called at the end (a whole flight is one undo step).
 */
export function useFly(picture: RefObject<HTMLElement | null>, o: { pose: () => Pose; hfovDeg: number; move: (p: Pose) => void; keep: (p: Pose) => void; every: number; settle: () => void }) {
  const [on, setOn] = useState(false);
  const opts = useRef(o);
  opts.current = o;
  /** Keys held, from the keyboard or the buttons on touch screens. */
  const held = useRef(new Set<string>());
  /** Pressed since the last frame: counts even if already let go, as on a slow device. */
  const tapped = useRef(new Set<string>());

  useEffect(() => {
    const el = picture.current;
    if (!on || !el) return;
    const keys = held.current;
    const taps = tapped.current;
    taps.clear();
    let fast = false;
    let pan = 0;
    let tilt = 0;
    let moving: Pose | null = null;
    /** Not on the plan yet. */
    let ahead: Pose | null = null;
    let kept = 0;
    /** Where it last came to rest: the plan may take a moment to say the same. */
    let rest: { pose: Pose; at: number } | null = null;
    const keep = () => {
      if (!ahead) return;
      opts.current.keep(ahead);
      ahead = null;
      kept = performance.now();
    };
    let last = performance.now();
    let frame = 0;
    let locked = false;
    let caught = 0;
    const stop = () => setOn(false);
    stopOther?.();
    stopOther = stop;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!keys.size && !taps.size && !pan && !tilt) {
        if (moving) {
          keep();
          rest = { pose: moving, at: now };
        }
        moving = null;
        return;
      }
      const turn = glide(pan, dt);
      const nod = glide(tilt, dt);
      moving = flyStep(moving ?? (rest && now - rest.at < 400 ? rest.pose : opts.current.pose()), new Set([...keys, ...taps]), dt, fast, turn, nod);
      taps.clear();
      pan -= turn;
      tilt -= nod;
      opts.current.move(moving);
      ahead = moving;
      // (Less often on a slow device, so most frames are the picture's alone.)
      if (now - kept >= Math.max(opts.current.every, Math.min(400, dt * 5000))) keep();
    };
    const look = (dx: number, dy: number) => {
      // Slower on long lenses, so the picture moves with the hand.
      const k = opts.current.hfovDeg / 600;
      pan += dx * k;
      tilt -= dy * k;
    };
    const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select');
    // Ahead of the app's own shortcuts (W is also the Move tool).
    const down = (e: KeyboardEvent) => {
      // Esc always ends it, whatever was clicked last.
      if (typing(e) && e.key !== 'Escape') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      fast = e.shiftKey;
      if (e.key === 'Escape') stop();
      else if (KEYS.has(e.key.toLowerCase())) {
        keys.add(e.key.toLowerCase());
        if (!e.repeat) taps.add(e.key.toLowerCase());
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const up = (e: KeyboardEvent) => {
      fast = e.shiftKey;
      keys.delete(e.key.toLowerCase());
    };
    const letGo = () => keys.clear();
    const lockChange = () => {
      const now = document.pointerLockElement === el;
      // Esc lets go of the mouse, and of the camera.
      if (locked && !now) stop();
      locked = now;
      caught = performance.now();
    };
    const mouse = (e: MouseEvent) => {
      // Catching the mouse can report a jump to the middle of the picture: not a turn of the camera.
      // (On a busy device it can come late: so also by when it was made, and big leaps early on.)
      if (!locked || e.timeStamp - caught < 150) return;
      if (e.timeStamp - caught < 1500 && Math.hypot(e.movementX, e.movementY) > 120) return;
      look(e.movementX, e.movementY);
    };
    // Without the mouse captured (touch, or not allowed here): drag on the picture.
    let drag: { id: number; x: number; y: number } | null = null;
    const press = (e: PointerEvent) => {
      if (locked) return;
      if (e.pointerType === 'mouse') capture();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.preventDefault();
    };
    const pull = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId || locked) return;
      look(drag.x - e.clientX, drag.y - e.clientY);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const release = (e: PointerEvent) => {
      if (drag?.id === e.pointerId) drag = null;
    };
    const capture = () => {
      try {
        void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
      } catch {
        // Dragging still works.
      }
    };
    if (matchMedia('(pointer: fine)').matches) capture();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', letGo);
    window.addEventListener('mousemove', mouse);
    document.addEventListener('pointerlockchange', lockChange);
    el.addEventListener('pointerdown', press);
    window.addEventListener('pointermove', pull);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', letGo);
      window.removeEventListener('mousemove', mouse);
      document.removeEventListener('pointerlockchange', lockChange);
      el.removeEventListener('pointerdown', press);
      window.removeEventListener('pointermove', pull);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      if (document.pointerLockElement === el) document.exitPointerLock();
      if (stopOther === stop) stopOther = null;
      keys.clear();
      keep();
      opts.current.settle();
    };
  }, [on, picture]);

  const hold = (k: FlyKey, isDown: boolean) => {
    if (isDown) {
      held.current.add(k);
      tapped.current.add(k);
    } else held.current.delete(k);
  };
  return { on, setOn, hold };
}
