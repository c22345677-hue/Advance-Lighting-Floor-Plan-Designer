// How people stand, sit and lie, and what they do it on. Someone dragged onto a bed, a sofa or a
// table gets onto it in the pose they're in: standing on top, sitting on its edge, lying along
// it. It holds on to them like a goal post does a light: they slide about on it, move and turn
// along with it, and only come off when pulled well clear.
import { libraryItem } from '../library/items';
import { itemLook } from './gear';
import { aimAt, normDeg, rotate } from './geometry';
import type { Item, Pose, Vec2 } from './types';

export const isLying = (i: Pick<Item, 'pose'>): boolean => i.pose === 'lying' || i.pose === 'side-left' || i.pose === 'side-right';

/** From the middle of someone lying down to their face, cm: up the body, and towards where they face. */
const FACE_UP_CM = 76;
const FACE_UP_SIDE_CM = 66;

/** Where someone's face is on the plan: over their feet, or well up from the middle when they lie. */
export function facePos(i: Item, pos: Vec2 = i.pos): Vec2 {
  if (i.kind !== 'person' || !isLying(i)) return pos;
  const r = rotate({ x: i.pose === 'side-right' ? 6 : i.pose === 'side-left' ? -6 : 0, y: i.pose === 'lying' ? -FACE_UP_CM : -FACE_UP_SIDE_CM }, i.rotationDeg);
  return { x: pos.x + r.x, y: pos.y + r.y };
}

/** Eyes over what someone stands, sits or lies on, cm. */
export const EYES_CM = { standing: 165, seated: 78, lying: 21, 'side-left': 46, 'side-right': 46 } as const satisfies Record<Pose, number>;

// ---- What holds people ----------------------------------------------------------------------

interface Holder {
  /** How high someone stands, sits and lies on it, cm (cushions and covers give a little). */
  stand: number;
  sit: number;
  lie?: number;
  /** A seat: they sit in its middle facing its front. Anything else: on an edge, legs over it. */
  seat?: 'chair' | 'sofa' | 'stool';
  /** Which sides can be sat on: front (0), right (1), back (2), left (3). */
  sides?: readonly number[];
  /** Soft edge: legs come down over it. A hard one: they stay level to the edge. */
  soft?: boolean;
}
const ALL = [0, 1, 2, 3];
const HOLDERS: Record<string, Holder> = {
  bed: { stand: 58, sit: 58, lie: 58, sides: [1, 2, 3], soft: true },
  'single-bed': { stand: 58, sit: 58, lie: 58, sides: [1, 2, 3], soft: true },
  sofa: { stand: 41, sit: 42, lie: 41.5, seat: 'sofa' },
  armchair: { stand: 41, sit: 42, seat: 'sofa' },
  chair: { stand: 45.7, sit: 46, seat: 'chair' },
  'office-chair': { stand: 47, sit: 48, seat: 'chair' },
  stool: { stand: 65, sit: 65, seat: 'stool' },
  bench: { stand: 45, sit: 45, lie: 45, seat: 'stool' },
  table: { stand: 75, sit: 75, lie: 75, sides: ALL },
  'round-table': { stand: 75, sit: 75, lie: 75, sides: ALL },
  'coffee-table': { stand: 45, sit: 45, sides: ALL },
  desk: { stand: 75, sit: 75, lie: 75, sides: ALL },
  counter: { stand: 90.5, sit: 90.5, lie: 90.5, sides: ALL },
  nightstand: { stand: 60, sit: 60, sides: ALL },
  dresser: { stand: 90, sit: 90, sides: ALL },
};
const nameOf = (i: Item) => libraryItem(i.catalogId)?.id.replace('generic.prop.', '') ?? '';
export const holderOf = (i: Item | undefined): Holder | undefined => (i ? HOLDERS[nameOf(i)] : undefined);

/** Something this long can be lain on (feet may hang over the end). */
const LIE_CM = 140;
const holds = (prop: Item, pose: Pose): Holder | undefined => {
  const h = prop.hidden ? undefined : holderOf(prop);
  if (!h) return undefined;
  if (pose === 'standing' || pose === 'seated') return h;
  const { w, d } = itemLook(prop);
  return h.lie !== undefined && Math.max(w, d) >= LIE_CM ? h : undefined;
};

type On = NonNullable<Item['onProp']>;

const mid = (v: number, half: number) => Math.min(Math.max(half, 0), Math.max(-Math.max(half, 0), v));
/** How deep the armrests of a sofa or armchair are. */
const arms = (w: number) => Math.min(w * 0.17, 18);

/** Where on `prop` someone ends up near `at` (in its own frame), and the edge they sit on. */
function spot(prop: Item, pose: Pose, at: Vec2, side?: number): { at: Vec2; side?: number } {
  const { w, d } = itemLook(prop);
  const h = holderOf(prop)!;
  const inner = h.seat === 'sofa' ? w / 2 - arms(w) : w / 2;
  if (pose === 'standing') {
    if (h.seat === 'sofa') return { at: { x: mid(at.x, inner - 22), y: Math.min(d / 2 - 20, Math.max(-d / 2 + 14, at.y)) } };
    if (h.seat === 'chair') return { at: { x: 0, y: -4 } };
    return { at: { x: mid(at.x, w / 2 - 20), y: mid(at.y, d / 2 - 18) } };
  }
  if (pose === 'seated') {
    if (h.seat === 'chair') return { at: { x: 0, y: -5 } };
    if (h.seat === 'sofa') return { at: { x: mid(at.x, inner - 23), y: -2 } };
    if (h.seat === 'stool') return { at: { x: mid(at.x, w / 2 - 22), y: 0 } };
    // The nearest edge; the one they're on keeps them a little longer.
    const gap = [d / 2 + at.y, w / 2 - at.x, d / 2 - at.y, w / 2 + at.x];
    const best = h.sides!.reduce((a, b) => (gap[b]! - (b === side ? 12 : 0) < gap[a]! - (a === side ? 12 : 0) ? b : a));
    const across = best % 2 === 1;
    const out = Math.max(0, (across ? w : d) / 2 - 21);
    // Clear of the pillows on a bed.
    const along = across ? (h.soft ? Math.min(d / 2 - 28, Math.max(-d / 2 + 55, at.y)) : mid(at.y, d / 2 - 24)) : mid(at.x, w / 2 - 24);
    return { at: across ? { x: best === 1 ? out : -out, y: along } : { x: along, y: best === 0 ? -out : out }, side: best };
  }
  // Lying: along its long side.
  const long = d >= w;
  if (h.soft) return { at: { x: mid(at.x, w / 2 - 34), y: Math.min(d / 2 - 88, Math.max(-d / 2 + 96, at.y)) } };
  if (h.seat === 'sofa') return { at: { x: mid(at.x, inner - 82), y: -12 } };
  return { at: long ? { x: mid(at.x, w / 2 - 26), y: mid(at.y, d / 2 - 80) } : { x: mid(at.x, w / 2 - 80), y: mid(at.y, d / 2 - 26) } };
}

/** Which way they turn as they get onto it (they can be turned by hand after that). */
function facing(prop: Item, pose: Pose, side: number | undefined, now: number): number {
  const h = holderOf(prop)!;
  const turned = (deg: number) => normDeg(prop.rotationDeg + deg);
  const nearest = (a: number, b: number) => (Math.abs(((turned(a) - now + 540) % 360) - 180) <= Math.abs(((turned(b) - now + 540) % 360) - 180) ? turned(a) : turned(b));
  if (pose === 'standing') return now;
  if (pose === 'seated') {
    if (h.seat === 'stool') return itemLook(prop).w > 60 ? nearest(0, 180) : now;
    return turned((side ?? 0) * 90);
  }
  // In bed: head on the pillows. On their side on a sofa: facing the room.
  if (h.soft) return turned(0);
  if (h.seat === 'sofa' && pose !== 'lying') return turned(pose === 'side-right' ? 270 : 90);
  const { w, d } = itemLook(prop);
  return d >= w ? nearest(0, 180) : nearest(90, 270);
}

const pointOn = (prop: Item, at: Vec2): Vec2 => {
  const r = rotate(at, prop.rotationDeg);
  return { x: prop.pos.x + r.x, y: prop.pos.y + r.y };
};

/** Whether something is linked to someone, so it goes where they go (it can't hold them as well). */
function carried(prop: Item, who: Item, all: readonly Item[]): boolean {
  let up: Item | undefined = prop;
  for (let n = 0; up?.attachedTo && n < 20; n++) {
    const to: string = up.attachedTo.to;
    if (to === who.id) return true;
    up = all.find((i) => i.id === to);
  }
  return false;
}

/** How far outside a seat still counts as on it, and how far out someone has to be pulled to get off, cm. */
const SEAT_CM = 12;
const RELEASE_CM = 40;

/**
 * What dragging `who` to `pos` makes of them: on the prop there, or off the one they were on
 * (null: nothing to do with any prop). `pose`: the pose they're in.
 */
export function dragToProp(who: Item, pose: Pose, pos: Vec2, all: readonly Item[]): Partial<Item> | null {
  if (who.kind !== 'person') return null;
  let best: { prop: Item; at: Vec2; rank: number } | null = null;
  for (const prop of all) {
    const h = holds(prop, pose);
    if (!h || carried(prop, who, all)) continue;
    const at = rotate({ x: pos.x - prop.pos.x, y: pos.y - prop.pos.y }, -prop.rotationDeg);
    const { w, d } = itemLook(prop);
    const out = Math.hypot(Math.max(0, Math.abs(at.x) - w / 2), Math.max(0, Math.abs(at.y) - d / 2));
    const mine = who.onProp?.to === prop.id;
    if (out > (mine ? RELEASE_CM : pose === 'seated' && h.seat ? SEAT_CM : 0)) continue;
    // Seats before tables for someone sitting; then what they're over; then what they're on.
    const rank = out + (pose === 'seated' && !h.seat ? 1 : 0) - (mine && !out ? 0.5 : 0);
    if (!best || rank < best.rank) best = { prop, at, rank };
  }
  if (!best) return who.onProp ? { pos, onProp: undefined } : null;
  const { prop } = best;
  const was = who.onProp?.to === prop.id && who.pose === pose ? who.onProp : undefined;
  const to = spot(prop, pose, best.at, was?.side);
  // Their own turn is kept while they slide about; round a corner they face the new way.
  const stays = was && was.side === to.side;
  const onProp: On = { to: prop.id, at: to.at, deg: prop.rotationDeg, ...(to.side === undefined ? {} : { side: to.side }) };
  return { pose, pos: pointOn(prop, to.at), rotationDeg: stays ? who.rotationDeg : facing(prop, pose, to.side, who.rotationDeg), attachedTo: undefined, onProp };
}

/** Another pose, right where they are: also on whatever they're on, if it can hold them that way. */
export function takePose(who: Item, pose: Pose, all: readonly Item[]): Partial<Item> {
  const prop = all.find((i) => i.id === who.onProp?.to);
  // From one side to the other they only turn over.
  if (prop && isLying(who) && isLying({ pose }) && holderOf(prop)?.seat !== 'sofa') return { pose };
  const there = who.attachedTo ? null : dragToProp(who, pose, who.pos, all);
  if (there?.onProp) return there;
  return { pose, ...(who.onProp ? offProp(who, all) : {}) };
}

/** Gets someone off what they're on, onto the floor beside it, clear of its hold. */
export function offProp(who: Item, all: readonly Item[]): Partial<Item> {
  const prop = all.find((i) => i.id === who.onProp?.to);
  if (!prop) return { onProp: undefined };
  const { w, d } = itemLook(prop);
  const at = who.onProp!.at;
  const seat = holderOf(prop)?.seat;
  // Off the front of a seat, else over the nearest edge that isn't a headboard.
  const side = seat ? 0 : (who.onProp!.side ?? [1, 2, 3].reduce((a, b) => ([0, w / 2 - at.x, d / 2 - at.y, w / 2 + at.x][b]! < [0, w / 2 - at.x, d / 2 - at.y, w / 2 + at.x][a]! ? b : a)));
  const clear = RELEASE_CM + 15;
  const to = side === 0 ? { x: at.x, y: -d / 2 - clear } : side === 2 ? { x: at.x, y: d / 2 + clear } : { x: (side === 1 ? 1 : -1) * (w / 2 + clear), y: at.y };
  return { pos: pointOn(prop, to), onProp: undefined };
}

type Doc = { setItems: Item[]; items: Item[] };

/** People moved in an edit without a word about their prop (nudged, sent to a mark, dragged in a selection). */
export function restep<T extends Doc>(before: T, after: T, moved: ReadonlySet<string>): T {
  if (!moved.size || !after.items.some((i) => i.onProp)) return after;
  const was = new Map([...before.setItems, ...before.items].map((i) => [i.id, i]));
  const all = [...after.setItems, ...after.items];
  let changed = false;
  const items = after.items.map((i) => {
    const on = i.onProp;
    const old = was.get(i.id);
    if (!on || !moved.has(i.id) || moved.has(on.to) || old?.onProp !== on || (old.pos.x === i.pos.x && old.pos.y === i.pos.y)) return i;
    const patch = dragToProp(i, i.pose ?? 'standing', i.pos, all);
    changed ||= !!patch;
    return patch ? { ...i, ...patch } : i;
  });
  return changed ? { ...after, items } : after;
}

/** Keeps everyone where they are on their prop as it moves, turns or changes size; whoever's prop is gone is back on the floor. */
export function settlePeople<T extends Doc>(s: T, aims: (i: Item) => boolean): T {
  if (!s.items.some((i) => i.onProp)) return s;
  const props = new Map([...s.setItems, ...s.items].map((i) => [i.id, i]));
  let changed = false;
  const items = s.items.map((i) => {
    const on = i.onProp;
    if (!on) return i;
    const prop = props.get(on.to);
    const pose = i.pose ?? 'standing';
    if (!prop || !(prop.hidden ? holderOf(prop) : holds(prop, pose))) {
      changed = true;
      return { ...i, onProp: undefined };
    }
    const now = spot(prop, pose, on.at, on.side);
    const pos = pointOn(prop, now.at);
    const turn = aims(i) ? 0 : prop.rotationDeg - on.deg;
    if (Math.abs(pos.x - i.pos.x) < 1e-6 && Math.abs(pos.y - i.pos.y) < 1e-6 && prop.rotationDeg === on.deg) return i;
    changed = true;
    return { ...i, pos, rotationDeg: turn ? normDeg(i.rotationDeg + turn) : i.rotationDeg, onProp: { ...on, at: now.at, deg: prop.rotationDeg } };
  });
  return changed ? { ...s, items } : s;
}

/** The prop someone is on, unless it's hidden. */
export const propUnder = (who: Item, all: readonly Item[]): Item | undefined => (who.onProp ? all.find((i) => i.id === who.onProp!.to && !i.hidden) : undefined);

/** How high off the floor they stand, sit or lie, cm (0: on the floor; sitting on a chair of their own: null). */
export function restCm(who: Item, pose: Pose, all: readonly Item[]): number | null {
  const h = holderOf(propUnder(who, all));
  if (pose === 'seated') return h ? h.sit : null;
  return h ? (pose === 'standing' ? h.stand : (h.lie ?? 0)) : 0;
}
/** A chair of their own. */
export const OWN_SEAT_CM = 46;

/** Eyes over the floor, cm. */
export const eyesCm = (who: Item, pose: Pose, all: readonly Item[]): number => (restCm(who, pose, all) ?? OWN_SEAT_CM) + EYES_CM[pose];

/** The bearing from `from` to someone's face, or the middle of a thing. */
export const aimAtFace = (from: Vec2, to: Item): number => aimAt(from, facePos(to));
