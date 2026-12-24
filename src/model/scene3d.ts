// The plan as a 3D scene for the camera view: solid shapes standing on the floor, people, the
// lights with their real direction, cone, colour and strength, and the camera itself. Plain
// data in plan centimetres (x right, y down the plan, heights up from the floor), so it can be
// tested without a 3D engine; the renderer turns it into meshes and lights.
import { libraryItem } from '../library/items';
import { lightColor, type RGB } from './color';
import { GENERIC, hasPrompter } from '../catalog/generic';
import { rotate } from './geometry';
import { headroomPitchDeg } from './framing';
import { rigOf, RIGS, standPos } from './rig';
import { beamEdges, doorsOf, faceHeight, isDome, isUprightTube, lightBeamDeg, lightStyle, modSize, tiltOf, type LightStyle } from './emitter';
import { gelById } from '../library/gels';
import { isGoalPost, poleCm, postHeightCm } from './goalPost';
import { gripStands, standKind, type StandKind } from './stands';
import { resolveExposure, type Settings } from './cameraExposure';
import { fabricOf, type FabricKind } from '../library/fabrics';
import { flagCloth, clothHeights, type FlagCloth } from './blacks';
import type { ModifierType } from '../catalog/schema';
import { luxFrom, withBounces } from './exposure';
import { type DollyMount, HEAD_CM, HEAD_PROMPTER_CM, isDolly, mountOf } from './dolly';
import { openingOf, type Opening } from './openings';
import { itemLook, itemModifiers } from './gear';
import { DEFAULT_LENS_MM, horizontalFovDeg } from './lens';
import { propSpan } from './propHeights';
import { lightSource, occluders, pointInPolygon } from './shadows';
import { poseOf } from './project';
import { type Backdrop, backdropOf, isBackdrop } from './backdrops';
import { isRug, rugOf, type RugPattern } from './rugs';
import { atWheel, CAR_FLOOR_CM, EYES_CM, facePos, holderOf, isLying, onCarSeat, OWN_SEAT_CM, propUnder, restCm } from './poses';
import type { Actor, Item, Vec2 } from './types';
import { DEFAULT_WALL_COLOR } from './walls';

export const EYE_HEIGHT_CM = 150;
export const WALL_HEIGHT_CM = 280;
const FACE_CM = 160;

export type SolidKind = 'wall' | 'set' | 'prop' | 'flag' | 'board' | 'mirror' | 'screen';

/** An upright prism: a convex footprint from `h0` to `h1` cm. */
export interface Solid {
  id: string;
  kind: SolidKind;
  points: Vec2[];
  h0: number;
  h1: number;
  color: string;
  /** Only blocks light; what's seen is a model in `props` (a frame with its fabric). */
  unseen?: boolean;
  /** Walls: sides (from point `side` to the next) that show only between these heights, in a door's or window's hole. */
  cuts?: { side: number; h0: number; h1: number }[];
  /** A prop with a model of its own: which one, and how it stands on the plan. */
  model?: { id: string; pos: Vec2; rotationDeg: number; w: number; d: number };
}

/** Gear that isn't a light: cameras, stands, frames with their fabric, what holds flags up. */
export interface Gear3D {
  id: string;
  model: 'camera' | 'c-stand' | 'combo-stand' | 'frame' | 'flag-stand' | 'board-stand' | 'goal-post' | 'backdrop' | 'opening' | 'dolly';
  /** On a dolly: its camera, without legs, and the dolly's column or crane under it. */
  mounted?: boolean;
  mount?: DollyMount;
  pos: Vec2;
  rotationDeg: number;
  w: number;
  /** Bottom and top, cm. */
  h0: number;
  h1: number;
  /** Frames: held by one C-stand, or a combo stand at each side. */
  stands?: 1 | 2;
  fabric?: FabricKind;
  /** A net: a double one. */
  double?: boolean;
  /** Cameras: behind a teleprompter. */
  prompter?: boolean;
  /** A C-stand with its arm swung out. */
  armOut?: boolean;
  /** Flags: the cloth, and how it's turned. */
  cloth?: FlagCloth;
  /** Doors and windows, and the colour of the wall they're in. */
  opening?: Opening;
  color?: string;
}


export interface Person3D {
  id: string;
  pos: Vec2;
  rotationDeg: number;
  /** Clothing. */
  color: string;
  female?: boolean;
  /** Sitting: on the chair, sofa or stool from the plan they sit in, or on a chair of their own. */
  seated?: { seatCm: number; own: boolean; model: string;
    /** Up on a hard edge: the thighs stay level and the feet hang. */
    hang?: boolean;
    /** Holding the steering wheel in front of them. */
    wheel?: boolean;
    /** In a car: how high its floor is, cm. */
    floorCm?: number };
  /** Lying on their back, or on a side with their face to the right or left of their head. */
  lying?: 'back' | 'right' | 'left';
  /** What they stand or lie on, cm off the floor. */
  baseCm: number;
  /** Their face: where on the plan, and how high. */
  face: Vec2;
  eyesCm: number;
}

export interface Light3D {
  id: string;
  /** Where the light leaves from, plan cm, and its height. */
  pos: Vec2;
  heightCm: number;
  /** Unit direction it points: plan x, plan y, up. Unused for all-round lights. */
  dir: [number, number, number];
  /** Full cone, degrees; 360 for all-round lights (lanterns, balloons, bare bulbs). */
  coneDeg: number;
  rgb: RGB;
  /** Luminous intensity on the beam's axis, candela. */
  candela: number;
  /** Size of what gives the light, cm (soft shadows from big sources). */
  sizeCm: number;
  /** The fixture itself, drawn in the scene (bounce boards are already there as boards):
   *  a head facing its way, a tube, a slab (panels, mats) or a ball (lanterns, balloons, bulbs). */
  body?: { w: number; d: number; rotationDeg: number;
    /** Where the fixture is (its light may leave from a diffusion frame in front of it). */
    pos: Vec2;
    style: LightStyle;
    /** How tall its face is, cm. */
    h: number;
    mods: { type: ModifierType; w: number; depth: number; dome?: boolean }[];
    form: 'head' | 'tube' | 'slab' | 'ball'; upright?: boolean;
    /** Hung from an arm: where its stand is, how steeply the arm climbs, how far it goes past the stand. */
    rig?: { stand: Vec2; slope: number; tailCm: number; weight: boolean };
    /** The stand under it, or under its arm (null: it has none of its own). */
    stand: StandKind | null;
    /** Hung on a goal post: how high the pole is, cm, and which way it runs. */
    poleCm?: number;
    poleDeg?: number;
    /** How far each barn door is closed, 0–1: top, right, bottom, left. */
    doors?: [number, number, number, number];
    /** The gels in front of it, as one colour. */
    gel?: string;
    /** Its maker's colour, and whether it's one of a kind (see gear3d.ts). */
    tone?: 'red' | 'blue';
    make?: 'bar' | 'spacelight' | 'leko' };
  /** Barn doors in the beam: where each side of it ends, degrees off its axis. */
  edges?: { up: number; right: number; down: number; left: number };
}

export interface Camera3D {
  pos: Vec2;
  heightCm: number;
  rotationDeg: number;
  /** Horizontal angle of view, degrees (16:9 frame). */
  hfovDeg: number;
  /** Tilt, degrees (up +): framed so the subject's eyes sit on the upper third. */
  pitchDeg: number;
}

/** A rug on the floor (`pattern` and `color`: see rugs.ts). */
export interface Rug3D {
  id: string;
  pos: Vec2;
  rotationDeg: number;
  w: number;
  d: number;
  pattern: RugPattern;
  color: string;
}

export interface Backdrop3D extends Backdrop {
  id: string;
  pos: Vec2;
  rotationDeg: number;
}

/** A light meter in the air. `face`: what its readout says. */
export interface Meter3D {
  id: string;
  pos: Vec2;
  rotationDeg: number;
  heightCm: number;
  overCm: number;
  face: { title: string; big: string; frac: string; level: string; needle: number | null };
}

export interface Scene3D {
  solids: Solid[];
  rugs: Rug3D[];
  /** The paper of backdrops (their stands and bar are among the props). */
  backdrops: Backdrop3D[];
  people: Person3D[];
  lights: Light3D[];
  /** Other cameras, stands and frames. */
  props: Gear3D[];
  /** Light meters hovering with their readings (in a walk only: cameras don't see them). */
  meters?: Meter3D[];
  camera: Camera3D;
  /** The camera's exposure settings: its own, or worked out from `keyLux` when on auto. */
  settings: Settings & { auto: boolean };
  /** What the camera meters, lux: the light on its subject, or (with nobody in front of it) the frame's average. */
  keyLux: number;
  /** The light on each face in the frame, left to right (worked out only when it's asked for). */
  faces: () => FaceReading[];
}

export interface FaceReading {
  id: string;
  /** On the side the camera sees, lux. */
  lux: number;
  /** Key and fill together against the fill alone; null when nothing fills. */
  ratio: number | null;
}

const toRad = (d: number) => (d * Math.PI) / 180;
const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / n, y: v.y / n };
};
const dirOf = (deg: number): Vec2 => ({ x: Math.sin(toRad(deg)), y: -Math.cos(toRad(deg)) });

/** Who the camera is on: its framing target if it has one, else the person nearest the middle of the frame. */
function subjectOf(cam: Item, items: readonly Item[], hfovDeg: number): Vec2 | null {
  const c = cam.camera;
  const byActor = c?.focusActorId ? items.find((i) => i.actorId === c.focusActorId) : undefined;
  const target = byActor ?? items.find((i) => i.id === (c?.focusItemId ?? c?.twoShot?.[0]));
  if (target) return facePos(target);
  const f = dirOf(cam.rotationDeg);
  let best: { p: Vec2; off: number } | null = null;
  for (const i of items) {
    if (i.kind !== 'person' || i.hidden) continue;
    const p = facePos(i);
    const d = { x: p.x - cam.pos.x, y: p.y - cam.pos.y };
    const along = d.x * f.x + d.y * f.y;
    if (along < 50) continue;
    const off = Math.abs(Math.atan2(d.x * -f.y + d.y * f.x, along)) * (180 / Math.PI);
    if (off > hfovDeg / 2) continue;
    if (!best || off < best.off) best = { p, off };
  }
  return best?.p ?? null;
}

/** The floor's colour. */
export const FLOOR = '#84868a';
const luminance = (hex: string) => {
  const c = (k: number) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2;
  return 0.2126 * c(1) + 0.7152 * c(3) + 0.0722 * c(5);
};
type V3 = [number, number, number];

/** What a ray (plan x, y and height, cm) meets first within `max`: how far, which way it faces, its colour. */
function hit(from: V3, d: V3, solids: readonly Solid[], max: number): { t: number; n: V3; color: string } | null {
  let best: { t: number; n: V3; color: string } | null = null;
  const take = (t: number, n: V3, color: string) => {
    if (t > 1 && t < max && (!best || t < best.t)) best = { t, n, color };
  };
  if (d[2] < 0) take(-from[2] / d[2], [0, 0, 1], FLOOR);
  for (const s of solids) {
    for (let k = 0; k < s.points.length; k++) {
      const a = s.points[k]!;
      const b = s.points[(k + 1) % s.points.length]!;
      const e = { x: b.x - a.x, y: b.y - a.y };
      const det = d[0] * e.y - d[1] * e.x;
      if (Math.abs(det) < 1e-9) continue;
      const w = { x: a.x - from[0], y: a.y - from[1] };
      const t = (w.x * e.y - w.y * e.x) / det;
      const u = (w.x * d[1] - w.y * d[0]) / det;
      const h = from[2] + d[2] * t;
      if (u < 0 || u > 1 || h < s.h0 || h > s.h1) continue;
      const l = Math.hypot(e.x, e.y) || 1;
      const side = det > 0 ? -1 : 1;
      take(t, [(side * e.y) / l, (-side * e.x) / l, 0], s.color);
    }
    if (d[2] < 0) {
      const t = (s.h1 - from[2]) / d[2];
      if (t > 0 && pointInPolygon({ x: from[0] + d[0] * t, y: from[1] + d[1] * t }, s.points)) take(t, [0, 0, 1], s.color);
    }
  }
  return best;
}

/**
 * The camera's own meter, for when nobody is in front of it: the brightness of what the frame
 * shows, sampled across it, the middle counting most; as the lux that would light mid grey so.
 */
function frameLux(c: Camera3D, all: readonly Solid[], lights: readonly Light3D[]): number {
  // Walls count as plain plaster: a black wall should look black, not have the iris opened until it's grey.
  const solids = all.map((s) => (s.kind === 'wall' ? { ...s, color: SOLID_COLOR.wall } : s));
  const f = dirOf(c.rotationDeg);
  const r = { x: -f.y, y: f.x };
  const [cp, sp] = [Math.cos(toRad(c.pitchDeg)), Math.sin(toRad(c.pitchDeg))];
  const half = Math.tan(toRad(c.hfovDeg) / 2);
  const eye: V3 = [c.pos.x, c.pos.y, c.heightCm];
  let sum = 0;
  let weight = 0;
  let seen = 0;
  for (let i = -4; i <= 4; i++)
    for (let j = -2; j <= 2; j++) {
      const [u, v] = [i / 4.5, j / 2.5];
      const w = Math.exp(-(u * u + v * v) * 2.5);
      weight += w;
      const [x, y] = [u * half, (v * half * 9) / 16];
      const along = cp - y * sp;
      const l = Math.hypot(1, x, y);
      const d: V3 = [(f.x * along + r.x * x) / l, (f.y * along + r.y * x) / l, (sp + y * cp) / l];
      const at = hit(eye, d, solids, 6000);
      // Empty air and black cloth say nothing about how bright the rest should be.
      if (!at || at.color === SOLID_COLOR.flag) continue;
      seen += w;
      const p: V3 = [eye[0] + d[0] * at.t + at.n[0], eye[1] + d[1] * at.t + at.n[1], eye[2] + d[2] * at.t + at.n[2]];
      let lux = 0;
      for (const q of lights) {
        const to: V3 = [q.pos.x - p[0], q.pos.y - p[1], q.heightCm - p[2]];
        const far = Math.hypot(...to);
        const cos = (to[0] * at.n[0] + to[1] * at.n[1] + to[2] * at.n[2]) / far;
        if (far < 5 || cos <= 0) continue;
        const off = q.coneDeg >= 300 ? 0 : (Math.acos(Math.max(-1, Math.min(1, -(to[0] * q.dir[0] + to[1] * q.dir[1] + to[2] * q.dir[2]) / far))) * 180) / Math.PI;
        if (off > q.coneDeg / 2) continue;
        if (hit(p, [to[0] / far, to[1] / far, to[2] / far], solids, far)) continue;
        lux += (q.candela * cos * (q.coneDeg >= 300 ? 1 : 1 - 0.5 * (off / (q.coneDeg / 2)) ** 2)) / (far / 100) ** 2;
      }
      sum += w * lux * luminance(at.color);
    }
  // (A sliver of floor doesn't set the exposure all by itself.)
  return sum / Math.max(seen, weight / 4) / 0.18;
}

const FORM: Partial<Record<LightStyle, 'head' | 'tube' | 'slab' | 'ball'>> = {
  tube: 'tube',
  'air-tube': 'tube',
  panel: 'slab',
  ring: 'slab',
  pocket: 'slab',
  mat: 'slab',
  'air-panel': 'slab',
  lantern: 'ball',
  balloon: 'ball',
  bulb: 'ball',
  practical: 'ball',
};

/** The modifiers on a light at the sizes they're drawn at, back to front. */
function fittedMods(l: Item, lightW: number) {
  const out: { type: ModifierType; w: number; depth: number; dome?: boolean }[] = [];
  let front = lightW;
  for (const m of itemModifiers(l)) {
    const size = modSize(m, front);
    if (!size) continue;
    out.push({ type: m.type, w: size.w, depth: size.depth, dome: m.type === 'softbox' && isDome(m) });
    if (m.type !== 'grid' && m.type !== 'diffusion' && m.type !== 'barndoors') front = size.w;
  }
  return out;
}

/** A light's gels, one in front of the other, as one colour. */
export function gelColor(l: Item): string | undefined {
  const gels = (l.light?.gels ?? []).map(gelById).filter((g) => !!g);
  if (!gels.length) return undefined;
  const mix = [0, 1, 2].map((k) => gels.reduce((v, g) => (v * parseInt(g.color.slice(1 + k * 2, 3 + k * 2), 16)) / 255, 255));
  return `#${mix.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** What the models need to know about a light's fixture. */
export function fixtureBody(l: Item): NonNullable<Light3D['body']> {
  const look = itemLook(l);
  const rig = rigOf(l);
  return {
    w: look.w, d: Math.max(look.d, 4), rotationDeg: l.rotationDeg, pos: l.pos, style: lightStyle(l), h: faceHeight(l), mods: fittedMods(l, look.w), form: FORM[lightStyle(l)] ?? 'head', upright: isUprightTube(l),
    rig: rig ? { stand: standPos(l), slope: RIGS[rig.type].slope, tailCm: rig.tailCm, weight: rig.type !== 'c-arm' } : undefined,
    stand: standKind(l),
    doors: doorsOf(l) ?? undefined,
    gel: gelColor(l),
    tone: /^(aputure|amaran)\./.test(l.catalogId ?? '') ? 'red' : /^generic\.light\.(fresnel|hmi)/.test(l.catalogId ?? '') ? 'blue' : undefined,
    make: l.catalogId === 'generic.light.spacelight' ? 'spacelight' : l.catalogId === 'generic.light.leko' ? 'leko' : /infinibar/.test(l.catalogId ?? '') ? 'bar' : undefined,
  };
}

/** The tilt a light has when it aims by itself, degrees: at faces, or at the thing it's pointed at. */
export function autoTiltDeg(l: Item, items: readonly Item[]): number {
  const src = lightSource(l, items);
  if (!src) return 0;
  const aimed = items.find((i) => i.id === l.light?.aimItemId);
  const tall = aimed && occluders([aimed])[0]?.heightCm;
  const [mark, far] = aimed && tall ? [Math.min(tall, WALL_HEIGHT_CM) / 2, Math.max(50, Math.hypot(aimed.pos.x - src.pos.x, aimed.pos.y - src.pos.y))] : [FACE_CM, Math.max(100, Math.min(src.subjectCm ?? src.throwCm * 0.5, 600))];
  return (Math.atan2(mark - src.heightCm, far) * 180) / Math.PI;
}

const SOLID_COLOR: Record<SolidKind, string> = {
  wall: DEFAULT_WALL_COLOR,
  set: '#9c9790',
  prop: '#8a7660',
  flag: '#151618',
  board: '#f2f2ef',
  mirror: '#d9e3ec',
  screen: '#2a2d31',
};

export function buildScene3D(cam: Item, sceneItems: readonly Item[], actors: readonly Actor[]): Scene3D {
  const items = sceneItems.filter((i) => !i.hidden);
  const lit = withBounces(items);
  const hfovDeg = horizontalFovDeg(cam.camera?.focalMm ?? DEFAULT_LENS_MM);
  const camera: Camera3D = { pos: cam.pos, heightCm: cam.camera?.heightCm ?? EYE_HEIGHT_CM, rotationDeg: cam.rotationDeg, hfovDeg, pitchDeg: 0 };

  // Solids: everything that blocks light in the plan, given a sensible height.
  // Who sits, and on what: a seat from the plan under them, or a chair of their own.
  const people: Person3D[] = [];
  const inFootprint = (p: Vec2, t: Item, over = 0) => {
    const { w, d } = itemLook(t);
    const q = rotate({ x: p.x - t.pos.x, y: p.y - t.pos.y }, -t.rotationDeg);
    return Math.abs(q.x) <= w / 2 + over && Math.abs(q.y) <= d / 2 + over;
  };
  const cars = items.filter((i) => i.catalogId === 'generic.prop.car');
  const usedSeats = new Set<string>();
  for (const i of items) {
    if (i.kind !== 'person') continue;
    const actor = actors.find((a) => a.id === i.actorId);
    const color = actor?.color ?? '#6f757c';
    const female = actor?.gender === 'female';
    const pose = poseOf(i, actors);
    const who = { id: i.id, pos: i.pos, rotationDeg: i.rotationDeg, color, female };
    if (pose !== 'seated') {
      const baseCm = restCm(i, pose, items) ?? 0;
      people.push({ ...who, ...(isLying(i) ? { lying: pose === 'lying' ? 'back' : pose === 'side-right' ? 'right' : 'left' } : {}), baseCm, face: facePos(i), eyesCm: baseCm + EYES_CM[pose] });
      continue;
    }
    // At the wheel of a car, right where their hands reach it.
    const drive = i.handsOff ? undefined : atWheel(i, pose, items);
    if (drive) {
      people.push({ ...who, pos: drive.pos, rotationDeg: drive.rotationDeg, seated: { seatCm: drive.seatCm, own: false, model: '', wheel: true, floorCm: CAR_FLOOR_CM }, baseCm: 0, face: drive.pos, eyesCm: drive.seatCm + EYES_CM.seated });
      continue;
    }
    // On the prop that holds them, else on a seat that's right there (one each; a sofa takes more).
    const seat =
      propUnder(i, items) ??
      items.find((o) => {
        const kind = holderOf(o)?.seat;
        return !!kind && kind !== 'car' && !usedSeats.has(o.id) && inFootprint(i.pos, o, 15);
      });
    const h = holderOf(seat);
    if (seat && h?.seat && itemLook(seat).w < 120) usedSeats.add(seat.id);
    const car = cars.find((c) => inFootprint(i.pos, c));
    const seated = h ? { seatCm: h.sit!, own: false, model: '', ...(h.seat === 'car' ? { floorCm: CAR_FLOOR_CM } : {}), ...(!h.seat && !h.soft ? { hang: true } : {}) } : car && onCarSeat(car, i.pos) ? { seatCm: OWN_SEAT_CM, own: false, model: '', floorCm: CAR_FLOOR_CM } : { seatCm: OWN_SEAT_CM, own: true, model: car ? 'car-seat' : 'chair' };
    people.push({ ...who, seated, baseCm: 0, face: i.pos, eyesCm: seated.seatCm + EYES_CM.seated });
  }

  const solids: Solid[] = [];
  const props: Gear3D[] = [];
  for (const o of occluders(items)) {
    const item = items.find((i) => i.id === o.id.split('#')[0]);
    if (!item || item.kind === 'person') continue;
    const look = itemLook(item);
    const lib = libraryItem(item.catalogId);
    let kind: SolidKind;
    let h0 = 0;
    let h1 = Math.min(o.heightCm, WALL_HEIGHT_CM);
    const cloth = flagCloth(item);
    if (item.wall) kind = 'wall';
    else if (item.kind === 'set') kind = 'set';
    else if (isBackdrop(item)) {
      kind = 'board';
      h1 = backdropOf(item).h;
    } else if (item.kind === 'grip') {
      if (cloth) {
        kind = 'flag';
        [h0, h1] = clothHeights(cloth, WALL_HEIGHT_CM);
      } else {
        kind = look.shape === 'mirror' ? 'mirror' : look.shape === 'polyboard' ? 'board' : 'flag';
        h1 = Math.min(244, Math.max(60, look.w));
        if (kind === 'board' || kind === 'mirror') {
          // Held by its C-stand off the floor, its middle where the light bounced off it comes from.
          h0 = Math.max(0, Math.max(100, h1 / 2 + 40) - h1 / 2);
          h1 += h0;
          props.push({ id: `${item.id}-stand`, model: 'board-stand', pos: item.pos, rotationDeg: item.rotationDeg, w: look.w, h0, h1 });
        }
      }
    } else if (look.shape === 'video-village' || look.shape === 'monitor') kind = 'screen';
    else kind = 'prop';
    // A car: only its body below the windows, so the camera sees who's inside.
    if (item.catalogId === 'generic.prop.car') h1 = Math.min(h1, 90);
    // A product stands on the table under it.
    if (kind === 'prop') h0 = propSpan(item, items)[0];
    const fabric = item.kind === 'grip' ? fabricOf(item)?.kind : undefined;
    const color = item.catalogId === GENERIC.greenScreen || fabric === 'green' ? '#35d868' : fabric === 'blue' ? '#2456d8' : fabric === 'bounce' ? '#f2f2ef' : isBackdrop(item) ? backdropOf(item).color : (item.wall?.color ?? SOLID_COLOR[kind]);
    const model =
      lib?.category === 'props' || kind === 'screen'
        ? { id: lib!.id.replace(/^generic\.(prop|camera)\./, ''), pos: item.pos, rotationDeg: item.rotationDeg, w: look.w, d: look.d }
        : undefined;
    solids.push({ id: o.id, kind, points: o.points, h0, h1, color, ...(model ? { model } : {}),
      ...(cloth || isBackdrop(item) || (item.kind === 'grip' && look.shape === 'frame' && !lib?.id.endsWith('vflat')) ? { unseen: true } : {}) });
  }


  // Doors and windows, and the wall over and under them (the plan leaves the whole height open).
  const fills: Solid[] = [];
  for (const i of items) {
    const o = openingOf(i, items);
    if (!o) continue;
    const { w, d } = o.opening;
    const color = items.find((q) => q.id === i.inWall?.wallId)?.wall?.color ?? SOLID_COLOR.wall;
    props.push({ id: i.id, model: 'opening', pos: i.pos, rotationDeg: i.rotationDeg, w, h0: o.h0, h1: o.h1, opening: o.opening, color });
    if (!i.inWall) continue;
    // The wall's cut ends show only in the hole: a face behind the parts that fill it in would glint through the joint.
    const joined = { left: false, right: false };
    for (const q of solids) {
      if (!q.id.startsWith(`${i.inWall.wallId}#`)) continue;
      q.points.forEach((a, k) => {
        const b = q.points[(k + 1) % q.points.length]!;
        const mid = rotate({ x: (a.x + b.x) / 2 - i.pos.x, y: (a.y + b.y) / 2 - i.pos.y }, -i.rotationDeg);
        if (Math.abs(Math.abs(mid.x) - w / 2) > 0.5 || Math.abs(mid.y) > 0.5) return;
        joined[mid.x < 0 ? 'left' : 'right'] = true;
        (q.cuts ??= []).push({ side: k, h0: o.h0, h1: o.h1 });
      });
    }
    // Flush with the wall and running on a little over it, without end faces there, so no joint shows.
    const x0 = -w / 2 - (joined.left ? 0.5 : 0);
    const x1 = w / 2 + (joined.right ? 0.5 : 0);
    const points = [[x0, -d / 2], [x1, -d / 2], [x1, d / 2], [x0, d / 2]].map(([px, py]) => {
      const r = rotate({ x: px!, y: py! }, i.rotationDeg);
      return { x: i.pos.x + r.x, y: i.pos.y + r.y };
    });
    const cuts = [...(joined.right ? [{ side: 1, h0: 0, h1: 0 }] : []), ...(joined.left ? [{ side: 3, h0: 0, h1: 0 }] : [])];
    for (const [h0, h1] of [[0, o.h0], [o.h1, WALL_HEIGHT_CM]] as const)
      if (h1 - h0 > 1) fills.push({ id: `${i.inWall.wallId}#${i.id}`, kind: 'wall', points, h0, h1, color, cuts });
  }
  solids.push(...fills);

  // Lights, with their strength from the same light model the meter uses (cone, dimmer,
  // modifiers, gels), measured without anything in the way.
  const noBlock = new Set(occluders(lit).map((o) => o.id));
  const lights: Light3D[] = [];
  for (const l of lit) {
    if (l.kind !== 'light') continue;
    const src = lightSource(l, lit);
    if (!src) continue;
    const coneDeg = Math.min(360, src.coneDeg ?? lightBeamDeg(l));
    const flat = dirOf(l.rotationDeg);
    const tilt = tiltOf(l);
    // Aimed at face height a little way out, so beams tilt down towards people like real lights.
    const reach = Math.min(src.subjectCm ?? src.throwCm * 0.5, 600);
    // Pointed at a thing: down (or up) at its middle.
    const aimed = solids.find((s) => s.id === l.light?.aimItemId);
    const mark = aimed && items.find((i) => i.id === aimed.id)?.pos;
    const drop =
      tilt != null
        ? Math.tan(toRad(Math.max(-89.5, tilt)))
        : aimed && mark
        ? ((aimed.h0 + aimed.h1) / 2 - src.heightCm) / Math.max(50, Math.hypot(mark.x - src.pos.x, mark.y - src.pos.y))
        : (FACE_CM - src.heightCm) / Math.max(100, reach);
    const n = Math.hypot(1, drop);
    const dir: [number, number, number] = [flat.x / n, flat.y / n, drop / n];
    // Candela: illuminance on the axis times distance squared.
    const at = { x: src.pos.x + flat.x * 300, y: src.pos.y + flat.y * 300 };
    const level = tilt == null && !doorsOf(l) ? l : { ...l, light: { ...l.light, tiltDeg: undefined, doors: undefined } };
    const lux = luxFrom(level, at, level === l ? lit : lit.map((i) => (i === l ? level : i)), noBlock)?.lux ?? 0;
    const dM = Math.hypot(300, src.heightCm - FACE_CM) / 100;
    const candela = lux * dM * dM;
    if (candela <= 0) continue;
    const post = l.light?.onPole && items.find((i) => i.id === l.light!.onPole!.to);
    lights.push({
      id: l.id,
      pos: src.pos,
      heightCm: src.heightCm,
      dir,
      coneDeg,
      rgb: lightColor(l).rgb,
      candela,
      sizeCm: src.sizeCm,
      body: l.light?.bounce ? undefined : { ...fixtureBody(l), poleCm: post ? postHeightCm(post) : undefined, poleDeg: post?.rotationDeg },
      edges: doorsOf(l) ? beamEdges(l) : undefined,
    });
  }

  /** How high a camera's head stands, and what it's on when it rides a dolly. */
  const headOf = (i: Item) => (hasPrompter(i) ? HEAD_PROMPTER_CM : HEAD_CM);
  const lensOf = (i: Item) => Math.round((i.camera?.heightCm ?? EYE_HEIGHT_CM) / 5) * 5;
  const mountFor = (dolly: Item | undefined, i: Item | undefined) => (dolly && isDolly(dolly) ? mountOf(dolly, i, i ? lensOf(i) - headOf(i) : 0) : undefined);
  for (const i of items) {
    if (i.id === cam.id) continue;
    const look = itemLook(i);
    const at = { id: i.id, pos: i.pos, rotationDeg: i.rotationDeg, w: look.w };
    if (i.kind === 'camera') {
      // On a dolly only its head is its own: that stands on the dolly's column or arm.
      const mount = mountFor(items.find((o) => o.id === i.attachedTo?.to), i);
      const h1 = mount?.camera ? mount.footCm + headOf(i) : lensOf(i);
      props.push({ ...at, model: 'camera', h0: 0, h1, ...(hasPrompter(i) ? { prompter: true } : {}), ...(mount?.camera ? { mounted: true } : {}) });
    } else if (isDolly(i)) props.push({ ...at, model: 'dolly', h0: 0, h1: 100, mount: mountFor(i, items.find((c) => c.kind === 'camera' && c.attachedTo?.to === i.id)) });
    else if (i.kind !== 'grip') continue;
    else if (flagCloth(i)) {
      const cloth = flagCloth(i)!;
      const [h0, h1] = clothHeights(cloth, WALL_HEIGHT_CM);
      props.push({ ...at, id: `${i.id}-stand`, model: 'flag-stand', h0, h1, fabric: cloth.kind, cloth });
    }
    else if (look.shape === 'stand') props.push({ ...at, model: libraryItem(i.catalogId)?.id.endsWith('c-stand') ? 'c-stand' : 'combo-stand', h0: 0, h1: 180, ...(i.grip?.arm === 'out' ? { armOut: true } : {}) });
    else if (isGoalPost(i)) props.push({ ...at, w: poleCm(i), model: 'goal-post', h0: 0, h1: postHeightCm(i) });
    else if (isBackdrop(i)) props.push({ ...at, w: backdropOf(i).w, model: 'backdrop', h0: 0, h1: backdropOf(i).h });
    else if (look.shape === 'frame' && !libraryItem(i.catalogId)?.id.endsWith('vflat')) {
      // Off the floor when there's room for it, like a real frame on its stands.
      const h = Math.min(244, Math.max(60, look.w));
      const h0 = Math.min(60, Math.max(0, WALL_HEIGHT_CM - h - 10));
      props.push({ ...at, model: 'frame', stands: gripStands(i)?.count, h0, h1: h0 + h, fabric: fabricOf(i)?.kind, ...(fabricOf(i)?.id === 'net-double' ? { double: true } : {}) });
    }
  }

  // Exposure: the light on the subject's face as the camera sees it, shadows included. Lights
  // from behind (rims, backlights) light the side turned away, so they barely count, as when a
  // DP meters the key: spotting a backlight doesn't darken the picture.
  const aimed = subjectOf(cam, items, hfovDeg);
  const ahead = dirOf(cam.rotationDeg);
  const subject = aimed ?? { x: cam.pos.x + ahead.x * 300, y: cam.pos.y + ahead.y * 300 };
  // Frame the subject like an operator would, with a small gap above their head (in a two shot,
  // above the taller of the two).
  const dist = Math.hypot(subject.x - cam.pos.x, subject.y - cam.pos.y);
  const thing = solids.find((s) => s.id === cam.camera?.focusItemId);
  const eyesOf = (q: Person3D | undefined) => q?.eyesCm ?? EYES_CM.standing;
  const sitter = people.find((q) => Math.hypot(q.face.x - subject.x, q.face.y - subject.y) < 1);
  const eyes = sitter || !thing ? eyesOf(sitter) : (thing.h0 + thing.h1) / 2;
  if (dist > 50 && sitter) {
    const pair = cam.camera?.twoShot?.map((a) => people.find((q) => q.id === items.find((i) => i.actorId === a)?.id));
    const tallest = pair ? Math.max(eyes, ...pair.map(eyesOf)) : eyes;
    camera.pitchDeg = headroomPitchDeg(camera.heightCm, tallest, dist, hfovDeg);
  } else if (dist > 50 && thing) {
    // Focused on a thing: its middle in the middle of the frame.
    camera.pitchDeg = (Math.atan(((thing.h0 + thing.h1) / 2 - camera.heightCm) / dist) * 180) / Math.PI;
  }
  // Set by hand: it stays as it was left.
  const { pitchDeg: byHand, focusActorId, focusItemId, twoShot } = cam.camera ?? {};
  if (byHand != null && !focusActorId && !focusItemId && !twoShot) camera.pitchDeg = byHand;
  /** What each light gives a face there, and how much of it lands on the side the camera sees. */
  const faceLight = (subject: Vec2, eyes: number) => {
    const toCam = unit({ x: cam.pos.x - subject.x, y: cam.pos.y - subject.y });
    // What's metered doesn't stand in its own light.
    const self = new Set([...items.filter((i) => Math.hypot(i.pos.x - subject.x, i.pos.y - subject.y) < 1), ...people.filter((q) => Math.hypot(q.face.x - subject.x, q.face.y - subject.y) < 1)].map((i) => i.id));
    const lying = people.find((q) => q.lying && self.has(q.id))?.lying;
    const out: { lux: number; seen: number }[] = [];
    for (const l of lit) {
      if (l.kind !== 'light') continue;
      const toLight = unit({ x: l.pos.x - subject.x, y: l.pos.y - subject.y });
      const facing = Math.max(0.08, 0.5 + 0.5 * (toLight.x * toCam.x + toLight.y * toCam.y));
      // The meter reads at a standing face; here at the subject's own height, and light from
      // high above only grazes a face.
      const h = lights.find((x) => x.id === l.id)?.heightCm ?? eyes;
      const flat = Math.max(5, Math.hypot(l.pos.x - subject.x, l.pos.y - subject.y));
      const far = Math.hypot(flat, h - eyes);
      // A face turned up takes what comes from above in full, and so does a thing the camera is on.
      const graze = thing && !sitter && subject === aimed ? Math.max(flat, h - eyes) / far : lying ? Math.max(0.15, (lying === 'back' ? h - eyes : flat) / far) : Math.max(0.15, (flat / far) * ((flat * flat + (h - FACE_CM) ** 2) / (far * far)));
      const lux = (luxFrom(l, subject, lit, self, [eyes], lying && eyes)?.lux ?? 0) * graze;
      out.push({ lux, seen: lux * (lying === 'back' ? Math.max(0.6, facing) : facing) });
    }
    return out;
  };
  const keyAt = (subject: Vec2, eyes: number) => {
    const on = faceLight(subject, eyes);
    const keyLux = on.reduce((n, l) => n + l.seen, 0);
    const all = on.reduce((n, l) => n + l.lux, 0);
    // With nothing lighting the front, don't open up so far that the haze and background burn out.
    return Math.max(keyLux, all * 0.35);
  };
  let keyLux: number;
  if (aimed || !lights.length) keyLux = keyAt(subject, eyes);
  else {
    // Nobody in frame: the frame itself is metered. But the exposure stays within two stops of
    // the nearest person's, or a camera panning off them would open up until all is white.
    const away = (q: Person3D) => Math.hypot(q.face.x - cam.pos.x, q.face.y - cam.pos.y);
    const near = people.length ? people.reduce((a, b) => (away(b) < away(a) ? b : a)) : undefined;
    keyLux = Math.max(frameLux(camera, solids, lights), near ? keyAt(near.face, near.eyesCm) / 4 : 0);
  }
  keyLux = lights.length ? Math.max(5, keyLux) : 20;
  const faces = () => {
    const f = dirOf(cam.rotationDeg);
    return people
      .map((q) => {
        const d = { x: q.face.x - cam.pos.x, y: q.face.y - cam.pos.y };
        const along = d.x * f.x + d.y * f.y;
        const across = d.x * -f.y + d.y * f.x;
        return { q, across, seen: along > 30 && (Math.abs(Math.atan2(across, along)) * 180) / Math.PI < hfovDeg / 2 };
      })
      .filter((x) => x.seen)
      .sort((a, b) => a.across - b.across)
      .map(({ q }): FaceReading => {
        const on = faceLight(q.face, q.eyesCm).map((l) => l.seen);
        const lux = on.reduce((n, v) => n + v, 0);
        const fill = lux - Math.max(0, ...on);
        return { id: q.id, lux, ratio: fill > 0.5 ? lux / fill : null };
      });
  };

  const rugs = items.filter(isRug).map((i): Rug3D => ({ id: i.id, pos: i.pos, rotationDeg: i.rotationDeg, w: itemLook(i).w, d: itemLook(i).d, ...rugOf(i) }));
  const backdrops = items.filter(isBackdrop).map((i): Backdrop3D => ({ id: i.id, pos: i.pos, rotationDeg: i.rotationDeg, ...backdropOf(i) })).filter((b) => b.paper);
  return { solids, rugs, backdrops, people, lights, props, camera, keyLux, faces, settings: resolveExposure(cam.camera?.exposure, keyLux) };
}
