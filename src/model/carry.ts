// Moving things about from inside a walk (see app/WalkView.tsx): what the thing you clicked is,
// where it goes as you carry it, and what that makes of it. The same rules as dragging on the plan:
// lights catch on poles, people on furniture, cameras on dollies, doors and windows slide along the walls, and
// what hangs together moves together.
import { assemblyOf, descendantsOf } from './attach';
import { itemLook } from './gear';
import { aimAt } from './geometry';
import { dollyOf, dragToDolly } from './dolly';
import { dragToPole } from './goalPost';
import { dragToProp } from './poses';
import { rigOf } from './rig';
import type { Item, Pose, Vec2 } from './types';
import { clampHit, nearestWall, seatOpening } from './walls';

/** The item a piece of the 3D scene belongs to (a stand to its flag, a wall's part to the wall). */
export function itemOf(id: string, items: readonly Item[]): Item | null {
  const by = (x: string) => items.find((i) => i.id === x) ?? null;
  return by(id) ?? by(id.replace(/-(stand|seat)$/, '')) ?? by(id.split('#')[0]!);
}

/** From where, and which way, someone points at things: plan position, degrees. */
export interface Aim {
  pos: Vec2;
  rotationDeg: number;
  pitchDeg: number;
}
/** How something is held: how far off, to which side of the aim, and how far below the eye it stands. */
export interface Hold {
  aim: Aim;
  farCm: number;
  asideDeg: number;
  downDeg: number;
}
const EYE = 165;
const NEAR = 60;
const FAR = 1500;
const DEG = 180 / Math.PI;

export function holdAt(aim: Aim, pos: Vec2): Hold {
  const farCm = Math.max(1, Math.hypot(pos.x - aim.pos.x, pos.y - aim.pos.y));
  return { aim, farCm, asideDeg: aimAt(aim.pos, pos) - aim.rotationDeg, downDeg: Math.atan(EYE / farCm) * DEG };
}

/** Where it stands now: round with the aim, further off as it goes up and nearer as it comes down, along on a walk. */
export function carriedTo(h: Hold, aim: Aim): Vec2 {
  const down = Math.min(89, Math.max(0.5, h.downDeg - (aim.pitchDeg - h.aim.pitchDeg)));
  const far = Math.min(Math.max(FAR, h.farCm), Math.max(Math.min(NEAR, h.farCm), EYE / Math.tan(down / DEG)));
  const r = (aim.rotationDeg + h.asideDeg) / DEG;
  return { x: aim.pos.x + Math.sin(r) * far, y: aim.pos.y - Math.cos(r) * far };
}

export type Patches = ReadonlyMap<string, Partial<Item>>;

/**
 * Carries `item` about: each call gives the changes that put it at `pos`. `all`: the scene as it was
 * when it was picked up. It remembers what the thing is on, so it doesn't slip off at once.
 */
export function carrier(item: Item, all: readonly Item[], pose: Pose): (pos: Vec2) => Patches {
  const opening = (i: Item) => !!i.inWall;
  if (opening(item)) {
    const w = itemLook(item).w;
    return (pos) => {
      const near = nearestWall(pos, all, Infinity);
      const hit = near && clampHit(near, all, w);
      return new Map(hit ? [[item.id, seatOpening(item, hit, w)]] : []);
    };
  }
  let along = assemblyOf(item, all).filter((i) => i.id !== item.id && !opening(i));
  if (item.kind === 'person') {
    // Only their own things on them (a light meter): those follow by themselves.
    const own = new Set(descendantsOf(item, all).map((i) => i.id));
    if (along.every((i) => own.has(i.id))) along = [];
  }
  // A camera comes off its dolly by itself (what hangs on the camera follows it).
  if (dollyOf(item, all)) along = [];
  let now = item;
  return (pos) => {
    if (!along.length) {
      const on = item.kind === 'person' ? dragToProp(now, now === item ? pose : (now.pose ?? pose), pos, all) : item.kind === 'light' && !rigOf(item) ? dragToPole(now, pos, all) : dragToDolly(now, pos, all);
      if (on) {
        // (Off a car they sat down in: back on their feet.)
        const patch = { ...on, pos: on.pos ?? pos, ...(item.kind === 'person' && !(on as Partial<Item>).onProp ? { pose: item.pose } : {}) };
        now = { ...now, ...patch };
        return new Map([[item.id, patch]]);
      }
      if (now !== item) {
        // It was on something on the way: not any more.
        const patch: Partial<Item> = item.kind === 'person' ? { pos, onProp: undefined, pose: item.pose, rotationDeg: now.rotationDeg } : item.kind === 'camera' ? { pos, attachedTo: undefined } : { pos, light: { ...item.light, onPole: undefined } };
        now = { ...now, ...patch };
        return new Map([[item.id, patch]]);
      }
    }
    const d = { x: pos.x - item.pos.x, y: pos.y - item.pos.y };
    return new Map([item, ...along].map((i) => [i.id, { pos: { x: i.pos.x + d.x, y: i.pos.y + d.y } }]));
  };
}
