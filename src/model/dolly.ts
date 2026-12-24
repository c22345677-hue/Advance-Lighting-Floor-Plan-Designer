// Cameras on dollies. A camera dragged onto one catches and rides it: on the doorway dolly on a
// column at the front, with a seat for the operator behind it; on the crane dolly at the end of the
// arm, which swings round the column in the middle.
import { attachmentFor, canAttach } from './attach';
import { itemLook } from './gear';
import { rotate } from './geometry';
import type { Item, Vec2 } from './types';

export const DOLLY_ID = 'generic.camera.dolly';
/** (Called the Western dolly once: plans made then carry this name.) */
export const CRANE_DOLLY_ID = 'generic.camera.dolly-western';
export const isDolly = (i: Item | undefined) => i?.catalogId === DOLLY_ID || i?.catalogId === CRANE_DOLLY_ID;
export const isCraneDolly = (i: Item | undefined) => i?.catalogId === CRANE_DOLLY_ID;

/** From the middle of the doorway dolly forward to its column, and of the crane dolly to its camera, cm. */
export const COLUMN_AHEAD_CM = 34;
export const ARM_CM = 135;
/** How far the arm draws in and out to a camera flown along with it. */
export const ARM_REACH_CM = [60, 260] as const;

/** Catches a camera this close to where it goes, or over the deck, and lets go when it's pulled this far off. */
const SNAP_CM = 45;
const RELEASE_CM = 95;
/** Near straight ahead the arm stays there. */
const AHEAD_DEG = 10;

/** Where a camera goes on `dolly` when it's held at `at` (as seen from the dolly), and how far off that is. */
function spotOn(dolly: Item, at: Vec2): { at: Vec2; far: number; over: boolean } {
  const { w, d } = itemLook(dolly);
  const over = Math.abs(at.x) <= w / 2 + 5 && Math.abs(at.y) <= d / 2 + 5;
  let to: Vec2 = { x: 0, y: -(isCraneDolly(dolly) ? ARM_CM : COLUMN_AHEAD_CM) };
  if (isCraneDolly(dolly) && !over) {
    const deg = (Math.atan2(at.x, -at.y) * 180) / Math.PI;
    if (Math.abs(deg) > AHEAD_DEG) to = rotate(to, deg);
  }
  return { at: to, far: Math.hypot(at.x - to.x, at.y - to.y), over };
}
const seenFrom = (dolly: Item, p: Vec2) => rotate({ x: p.x - dolly.pos.x, y: p.y - dolly.pos.y }, -dolly.rotationDeg);

/** The dolly a camera is attached to. */
export const dollyOf = (cam: Item, all: readonly Item[]): Item | undefined => (cam.kind === 'camera' && cam.attachedTo ? all.find((i) => i.id === cam.attachedTo!.to && isDolly(i)) : undefined);

/** Puts a camera where it goes on a dolly, wherever it is now. */
export function mountOn(cam: Item, dolly: Item): Pick<Item, 'pos' | 'attachedTo'> {
  const { at } = spotOn(dolly, seenFrom(dolly, cam.pos));
  const r = rotate(at, dolly.rotationDeg);
  const pos = { x: dolly.pos.x + r.x, y: dolly.pos.y + r.y };
  return { pos, attachedTo: attachmentFor({ ...cam, pos }, dolly) };
}

/**
 * A camera dragged to `pos`: onto a dolly there, along with its arm, or off it once it's pulled well
 * away. Null when no dolly has anything to do with it. (One camera to a dolly.)
 */
export function dragToDolly(cam: Item, pos: Vec2, all: readonly Item[]): Pick<Item, 'pos' | 'attachedTo'> | null {
  if (cam.kind !== 'camera') return null;
  const mine = dollyOf(cam, all);
  let best: { dolly: Item; far: number } | null = null;
  for (const dolly of all) {
    if (!isDolly(dolly) || dolly.hidden || !canAttach(cam, dolly, all)) continue;
    if (all.some((i) => i.id !== cam.id && i.kind === 'camera' && !i.hidden && i.attachedTo?.to === dolly.id)) continue;
    const { far, over } = spotOn(dolly, seenFrom(dolly, pos));
    if (!over && far > (dolly.id === mine?.id ? RELEASE_CM : SNAP_CM)) continue;
    const at = over ? 0 : far;
    if (!best || at < best.far) best = { dolly, far: at };
  }
  if (best) return mountOn({ ...cam, pos }, best.dolly);
  return mine ? { pos, attachedTo: undefined } : null;
}

/** What a dolly carries for the 3D models: the camera's place as seen from its middle (x right, z ahead), and how high the foot of its head is; the crane's arm is there without a camera too. */
export interface DollyMount {
  kind: 'column' | 'crane';
  x: number;
  z: number;
  footCm: number;
  camera: boolean;
}

/** The deck's top. */
export const DOLLY_DECK_CM = 27.5;
/** Down from the lens to the foot of the tripod head: under a teleprompter it's lower. */
export const HEAD_CM = 26;
export const HEAD_PROMPTER_CM = 46.2;
/** Lowest foot of a head there's room for. */
const LOW_CM = { column: DOLLY_DECK_CM + 24, crane: 34 };

/** `foot`: of the camera's head, as high as its lens asks for. */
export function mountOf(dolly: Item, cam: Item | undefined, footCm: number): DollyMount | undefined {
  const crane = isCraneDolly(dolly);
  const { w, d } = itemLook(dolly);
  const at = cam && seenFrom(dolly, cam.pos);
  const x = at ? Math.round(at.x * 10) / 10 : 0;
  const z = at ? Math.round(-at.y * 10) / 10 : 0;
  const far = Math.hypot(x, z);
  if (crane) return at && far >= ARM_REACH_CM[0] && far <= ARM_REACH_CM[1] ? { kind: 'crane', x, z, footCm: Math.max(LOW_CM.crane, footCm), camera: true } : { kind: 'crane', x: 0, z: ARM_CM, footCm: 150, camera: false };
  // Linked to it but standing beside it: on its own tripod.
  return at && Math.abs(x) <= w / 2 - 8 && Math.abs(z) <= d / 2 - 5 ? { kind: 'column', x, z, footCm: Math.max(LOW_CM.column, footCm), camera: true } : undefined;
}

/** Which way the crane's arm points as seen from the dolly, degrees clockwise from straight ahead, and how far. */
export function armOf(dolly: Item, all: readonly Item[]): { deg: number; cm: number } {
  const cam = all.find((i) => i.kind === 'camera' && !i.hidden && i.attachedTo?.to === dolly.id);
  const m = mountOf(dolly, cam, 100)!;
  return { deg: (Math.atan2(m.x, m.z) * 180) / Math.PI, cm: Math.hypot(m.x, m.z) };
}
