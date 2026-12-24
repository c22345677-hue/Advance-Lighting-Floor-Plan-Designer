// Things of the scene that only moved or turned are slid to their new place instead of being made
// again. For that, what each looks like (`key`) is told apart from where it stands (`at`).
import type { Scene3D } from '../../model/scene3d';
import type { Vec2 } from '../../model/types';

/** Where something stands on the plan, and which way it faces. */
export interface Stand {
  pos: Vec2;
  deg: number;
}
export interface Rigid {
  key: string;
  /** Lights: how far they're tilted, thousandths (the sine of it). Not in the key: see the viewer. */
  tilt?: number;
  at: Stand;
}

const turn = (p: Vec2, deg: number): Vec2 => {
  const r = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};
/** A plan point as seen from there, to the millimetre. */
const from = (p: Vec2, at: Stand): number[] => {
  const q = turn({ x: p.x - at.pos.x, y: p.y - at.pos.y }, -at.deg);
  return [Math.round(q.x * 10) / 10 + 0, Math.round(q.y * 10) / 10 + 0];
};

/** What has to be done, all in all, to something made at `was` to have it stand at `now`: first turned round the plan's origin, then moved. */
export function shift(was: Stand, now: Stand): { by: Vec2; deg: number } {
  const deg = now.deg - was.deg;
  const p = turn(was.pos, deg);
  return { by: { x: now.pos.x - p.x, y: now.pos.y - p.y }, deg };
}

/** Everything in the scene but the cameras, by the name of its piece in the viewer. */
export function rigids(d: Scene3D): Map<string, Rigid> {
  const out = new Map<string, Rigid>();
  const put = (name: string, at: Stand, look: unknown, tilt?: number) => out.set(name, { key: JSON.stringify(look), at, tilt });
  d.solids.forEach((s, k) => {
    if (s.unseen) return;
    const at = s.model ? { pos: s.model.pos, deg: s.model.rotationDeg } : { pos: s.points[0]!, deg: 0 };
    // (A wall is several solids with one name.)
    put(`solid ${s.id} ${k}`, at, { ...s, points: s.points.map((p) => from(p, at)), model: s.model && { ...s.model, pos: 0, rotationDeg: 0 } });
  });
  d.rugs.forEach((r, k) => put(`rug ${r.id}`, { pos: r.pos, deg: r.rotationDeg }, [Math.round(r.w), Math.round(r.d), r.pattern, r.color, k]));
  for (const b of d.backdrops) put(`backdrop ${b.id}`, { pos: b.pos, deg: b.rotationDeg }, { ...b, pos: 0, rotationDeg: 0 });
  for (const p of d.people) {
    const at = { pos: p.pos, deg: p.rotationDeg };
    put(`person ${p.id}`, at, { ...p, pos: 0, rotationDeg: 0, face: 0 });
    if (p.seated?.own) put(`seat ${p.id}`, at, p.seated);
  }
  for (const p of d.props) if (p.model !== 'camera') put(`gear ${p.id}`, { pos: p.pos, deg: p.rotationDeg }, { ...p, pos: 0, rotationDeg: 0 });
  // (How high it hovers and what it reads are set on it as it is: see the viewer.)
  for (const m of d.meters ?? []) put(`meter ${m.id}`, { pos: m.pos, deg: m.rotationDeg }, m.overCm);
  for (const l of d.lights) {
    if (!l.body) continue;
    const { rig, poleDeg } = l.body;
    const at = { pos: l.body.pos, deg: (Math.atan2(l.dir[0], -l.dir[1]) * 180) / Math.PI };
    put(`light ${l.id}`, at, [
      l.heightCm,
      l.rgb,
      { ...l.body, pos: 0, rotationDeg: 0, rig: rig && { ...rig, stand: from(rig.stand, at) }, poleDeg: poleDeg === undefined ? 0 : Math.round((((poleDeg - at.deg) % 360) + 360) * 10) % 3600 },
    ], Math.round(l.dir[2] * 1000));
  }
  return out;
}
