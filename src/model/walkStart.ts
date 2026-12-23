// Where a walk around the set begins: the spot a visitor would be shown to, with the whole set-up
// in front of them. Worked out from where the cameras stand:
//  1. What's being filmed is the middle: the people; without any, the set pieces and props.
//  2. One camera: behind it and off to a side, so it doesn't stand in the way.
//     Several on one side: the same, from the direction they share. Facing each other (a dialogue
//     from both ends): from the side, across the line between them. None: from the bottom of the plan.
//  3. Far enough back for everything to fit the lens, but inside the walls and not in any furniture.
//  4. Of the places round the set, the one that sees most of it wins; the nearer to rule 2 the better.
import { aimAt, normDeg } from './geometry';
import { isRug } from './rugs';
import type { Solid } from './scene3d';
import { pointInPolygon } from './shadows';
import type { Item, Vec2 } from './types';

export const WALK_EYES_CM = 165;
/** Lenses for walking about, mm: the wide one first. */
export const WALK_LENSES_MM = [28, 35] as const;
const NEAR = 250;
const FAR = 1400;
const ASIDE = 25;
/** Room kept to walls and things. */
const ELBOW = 45;

const RAD = Math.PI / 180;
const dirOf = (deg: number): Vec2 => ({ x: Math.sin(deg * RAD), y: -Math.cos(deg * RAD) });
const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where between a and b (0–1) a solid's outline is first met; Infinity if it isn't. */
function meets(a: Vec2, b: Vec2, s: Solid): number {
  let first = Infinity;
  const d = { x: b.x - a.x, y: b.y - a.y };
  s.points.forEach((p, k) => {
    const q = s.points[(k + 1) % s.points.length]!;
    const e = { x: q.x - p.x, y: q.y - p.y };
    const det = d.x * e.y - d.y * e.x;
    if (Math.abs(det) < 1e-9) return;
    const w = { x: p.x - a.x, y: p.y - a.y };
    const t = (w.x * e.y - w.y * e.x) / det;
    const u = (w.x * d.y - w.y * d.x) / det;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) first = Math.min(first, t);
  });
  return first;
}

const middle = (ps: Vec2[]): Vec2 => {
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};

/** The directions to look from (degrees from the middle outwards), best first. */
function sidesFor(cams: Vec2[], centre: Vec2): number[] {
  const at = cams.filter((c) => apart(c, centre) > 1).map((c) => aimAt(centre, c));
  if (!at.length) return [180];
  const sum = at.map(dirOf).reduce((a, d) => ({ x: a.x + d.x, y: a.y + d.y }), { x: 0, y: 0 });
  if (Math.hypot(sum.x, sum.y) / at.length > 0.35) {
    const back = aimAt({ x: 0, y: 0 }, sum);
    return [back + ASIDE, back - ASIDE];
  }
  // They face each other: the line they share (angles doubled, so both ends count as one).
  const line = at.map((a) => dirOf(a * 2)).reduce((a, d) => ({ x: a.x + d.x, y: a.y + d.y }), { x: 0, y: 0 });
  const along = Math.hypot(line.x, line.y) < 1e-6 ? 0 : aimAt({ x: 0, y: 0 }, line) / 2;
  return [along + 90, along - 90].sort((a, b) => dirOf(a).y - dirOf(b).y).reverse();
}

export interface WalkStart {
  pos: Vec2;
  rotationDeg: number;
  heightCm: number;
  pitchDeg: number;
}

export function walkStart(all: readonly Item[], solids: readonly Solid[], hfovDeg: number): WalkStart {
  const things = all.filter((i) => !i.hidden && i.kind !== 'note' && !i.wall && !i.inWall && !isRug(i));
  const people = things.filter((i) => i.kind === 'person');
  const cams = things.filter((i) => i.kind === 'camera');
  const staged = things.filter((i) => i.kind === 'set' || i.kind === 'prop');
  const walls = solids.filter((s) => s.kind === 'wall');
  const main = [people, staged, things].find((l) => l.length)?.map((i) => i.pos) ?? walls.flatMap((s) => s.points);
  const centre = main.length ? middle(main) : { x: 0, y: 0 };
  const sides = sidesFor(cams.map((c) => c.pos), centre);
  const half = Math.min(80, hfovDeg / 2) * RAD;
  // Taller than eye level: hides what's behind it.
  const tall = solids.filter((s) => s.h1 > WALK_EYES_CM - 10 && s.h0 < 100);
  const low = solids.filter((s) => s.h0 < WALK_EYES_CM);
  const free = (p: Vec2) =>
    !low.some((s) => pointInPolygon(p, s.points)) &&
    !low.some((s) => [0, 45, 90, 135].some((a) => meets({ x: p.x - dirOf(a).x * ELBOW, y: p.y - dirOf(a).y * ELBOW }, { x: p.x + dirOf(a).x * ELBOW, y: p.y + dirOf(a).y * ELBOW }, s) <= 1)) &&
    !things.some((i) => i.kind !== 'set' && i.kind !== 'prop' && apart(i.pos, p) < ELBOW + 25);

  let best: { pos: Vec2; score: number } | null = null;
  for (let deg = 0; deg < 360; deg += 5) {
    const angle = sides[0]! + deg;
    const out = dirOf(angle);
    // Back until everything is between the edges of the frame.
    let far = NEAR;
    for (const i of things) {
      const d = { x: i.pos.x - centre.x, y: i.pos.y - centre.y };
      const side = Math.abs(d.x * out.y - d.y * out.x) + 40;
      far = Math.max(far, d.x * out.x + d.y * out.y + Math.max(120, side / Math.tan(half)));
    }
    far = Math.min(far, FAR);
    const end = { x: centre.x + out.x * far, y: centre.y + out.y * far };
    const wall = Math.min(...walls.map((s) => meets(centre, end, s)), Infinity);
    if (wall <= 1) far = far * wall - ELBOW - 5;
    let pos: Vec2 | null = null;
    for (let d = far; d >= 60 && !pos; d -= 20) {
      const p = { x: centre.x + out.x * d, y: centre.y + out.y * d };
      if (free(p)) pos = p;
    }
    if (!pos) continue;
    let seen = 0;
    let of = 0;
    for (const i of things) {
      const weight = i.kind === 'person' ? 3 : i.kind === 'camera' ? 2 : 1;
      of += weight;
      const d = { x: i.pos.x - pos.x, y: i.pos.y - pos.y };
      const ahead = -(d.x * out.x + d.y * out.y);
      if (ahead < 60 || Math.abs(d.x * out.y - d.y * out.x) > ahead * Math.tan(half)) continue;
      if (tall.some((s) => meets(pos!, i.pos, s) < 0.97 && !pointInPolygon(i.pos, s.points))) continue;
      seen += weight;
    }
    const off = Math.min(...sides.map((s, k) => Math.abs(((normDeg(angle - s) + 180) % 360) - 180) + k * 2));
    const score = seen / Math.max(1, of) - (off / 180) * 0.6;
    if (!best || score > best.score + 1e-9) best = { pos, score };
  }
  const pos = best?.pos ?? { x: centre.x, y: centre.y + NEAR };
  return { pos, rotationDeg: aimAt(pos, centre), heightCm: WALK_EYES_CM, pitchDeg: (Math.atan2(115 - WALK_EYES_CM, Math.max(100, apart(pos, centre))) / RAD) };
}
