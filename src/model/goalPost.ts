// The goal post: two combo stands with a pole clamped between them. A light dragged to it snaps
// onto the pole, slides along it and gives up its own stand; dragged far enough away it lets go
// and stands on its own again. Only dragging a light does that: a goal post put over lights that
// are already there leaves them alone.
import { faceHeight } from './emitter';
import { normDeg, rotate } from './geometry';
import type { Item, Vec2 } from './types';

export const GOAL_POST_ID = 'generic.grip.goal-post';
export const isGoalPost = (i: Item | undefined): boolean => i?.catalogId === GOAL_POST_ID;

/** Pole length and height off the floor that can be set, cm. */
export const POLE_CM = [150, 600] as const;
export const POST_HEIGHT_CM = [120, 500] as const;
const DEFAULT_POLE_CM = 300;
const DEFAULT_HEIGHT_CM = 300;

/** How near a dragged light has to come to snap on, and how far it has to be pulled to come off, cm. */
const SNAP_CM = 45;
const RELEASE_CM = 80;
/** Room kept for the clamp and stand at each end of the pole. */
const END_CM = 20;

const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
export const poleCm = (post: Item): number => within(post.sizeCm?.w || DEFAULT_POLE_CM, POLE_CM);
export const postHeightCm = (post: Item): number => within(Number(post.grip?.heightCm) || DEFAULT_HEIGHT_CM, POST_HEIGHT_CM);

type OnPole = NonNullable<NonNullable<Item['light']>['onPole']>;

/** The light hangs under the pole from its own yoke: its middle is this far below it, cm. */
const hangCm = (light: Item) => Math.round(faceHeight(light) / 2 + 16);

const slide = (post: Item, atCm: number) => {
  const half = poleCm(post) / 2 - END_CM;
  return Math.min(half, Math.max(-half, atCm));
};

/** Where on the plan the light is, `atCm` from the middle of the pole. */
function polePoint(post: Item, atCm: number): Vec2 {
  const r = rotate({ x: atCm, y: 0 }, post.rotationDeg);
  return { x: post.pos.x + r.x, y: post.pos.y + r.y };
}

const seat = (light: Item, post: Item, atCm: number): OnPole => ({
  to: post.id,
  atCm: slide(post, atCm),
  postDeg: post.rotationDeg,
  heightCm: Math.max(30, postHeightCm(post) - hangCm(light)),
});

/**
 * What dragging `light` to `pos` makes of it: on the pole next to it, or off the one it was on.
 * The light it already hangs on holds on a little longer, so it slides without slipping off.
 */
export function dragToPole(light: Item, pos: Vec2, all: readonly Item[]): Partial<Item> | null {
  if (light.kind !== 'light') return null;
  let best: { post: Item; atCm: number; far: number } | null = null;
  for (const post of all) {
    if (!isGoalPost(post) || post.hidden) continue;
    const at = rotate({ x: pos.x - post.pos.x, y: pos.y - post.pos.y }, -post.rotationDeg);
    const far = Math.hypot(at.x - slide(post, at.x), at.y);
    if (far <= (light.light?.onPole?.to === post.id ? RELEASE_CM : SNAP_CM) && (!best || far < best.far)) best = { post, atCm: at.x, far };
  }
  if (best) {
    const onPole = seat(light, best.post, best.atCm);
    return { pos: polePoint(best.post, onPole.atCm), attachedTo: undefined, light: { ...light.light, onPole } };
  }
  return light.light?.onPole ? { pos, light: { ...light.light, onPole: undefined } } : null;
}

/** Takes a light off its pole and stands it in front of it, clear of the magnet. */
export function offPole(light: Item, all: readonly Item[]): Partial<Item> {
  const post = all.find((i) => i.id === light.light?.onPole?.to);
  const out = rotate({ x: 0, y: 110 }, post?.rotationDeg ?? 0);
  return { pos: { x: light.pos.x + out.x, y: light.pos.y + out.y }, light: { ...light.light, onPole: undefined } };
}

/**
 * Lights moved in an edit without a word about their pole (nudged, or dragged as part of a
 * selection): they slide along it or come off, unless the pole moved along.
 */
export function regrip<T extends { setItems: Item[]; items: Item[] }>(before: T, after: T, moved: ReadonlySet<string>): T {
  if (!moved.size) return after;
  const was = new Map([...before.setItems, ...before.items].map((i) => [i.id, i]));
  const all = [...after.setItems, ...after.items];
  let changed = false;
  const items = after.items.map((i) => {
    const on = i.light?.onPole;
    const old = was.get(i.id);
    if (!on || !moved.has(i.id) || moved.has(on.to) || old?.light?.onPole !== on || (old.pos.x === i.pos.x && old.pos.y === i.pos.y)) return i;
    const patch = dragToPole(i, i.pos, all);
    changed ||= !!patch;
    return patch ? { ...i, ...patch } : i;
  });
  return changed ? { ...after, items } : after;
}

/** Keeps every light on a pole where it hangs as the pole moves, turns, or is raised; one whose goal post is gone gets its stand back. */
export function settlePoles<T extends { setItems: Item[]; items: Item[] }>(s: T, aims: (i: Item) => boolean): T {
  if (!s.items.some((i) => i.light?.onPole)) return s;
  const posts = new Map([...s.setItems, ...s.items].filter(isGoalPost).map((i) => [i.id, i]));
  let changed = false;
  const items = s.items.map((i) => {
    const on = i.light?.onPole;
    if (!on) return i;
    const post = posts.get(on.to);
    if (!post) {
      changed = true;
      return { ...i, light: { ...i.light, onPole: undefined } };
    }
    const now = seat(i, post, on.atCm);
    const pos = polePoint(post, now.atCm);
    // The pole turned: what hangs on it turns too, unless it keeps facing someone.
    const turn = aims(i) ? 0 : post.rotationDeg - on.postDeg;
    if (!turn && now.atCm === on.atCm && now.postDeg === on.postDeg && now.heightCm === on.heightCm && Math.abs(pos.x - i.pos.x) < 1e-6 && Math.abs(pos.y - i.pos.y) < 1e-6) return i;
    changed = true;
    return { ...i, pos, rotationDeg: turn ? normDeg(i.rotationDeg + turn) : i.rotationDeg, light: { ...i.light, onPole: now } };
  });
  return changed ? { ...s, items } : s;
}
