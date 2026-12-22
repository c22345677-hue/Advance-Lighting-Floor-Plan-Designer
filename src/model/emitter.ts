// What kind of light an item is, how its modifiers stack in front of it, and the light it gives:
// the beam angle (with spot/flood for lenses), and the face it comes from — a mat or panel shines
// from its whole surface, a fresnel from its lens, a softbox from its front, a bare COB from a point.
import type { Modifier } from '../catalog/schema';
import { libraryItem } from '../library/items';
import { itemFixture, itemLook, itemModifiers } from './gear';
import type { Item } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type LightStyle =
  | 'monolight' // COB with Bowens / Aputure / G mount (LS 600d, Forza 500, Storm)
  | 'compact' // small COB with a small mount (Forza 60, FM mount)
  | 'cob-reflector' // generic COB with its standard reflector
  | 'cob-softbox' // generic COB in a softbox
  | 'fresnel'
  | 'par'
  | 'spot'
  | 'panel'
  | 'pocket'
  | 'ring'
  | 'tube'
  | 'mat'
  | 'air-panel'
  | 'air-tube'
  | 'balloon'
  | 'lantern' // paper lantern / china ball (the stand-in once called spacelight)
  | 'bulb'
  | 'practical';

/** Which drawing a light gets. */
/** A tube light standing upright (the default for tubes); seen from above it's just its end. */
export function isUprightTube(item: Item): boolean {
  return item.kind === 'light' && lightStyle(item) === 'tube' && !item.light?.lying;
}

export function lightStyle(item: Item): LightStyle {
  const f = itemFixture(item);
  if (f) {
    const s = f.sizeCm;
    const big = Math.max(s?.l ?? 0, s?.w ?? 0);
    const small = Math.min(s?.l ?? 0, s?.w ?? 0) || big;
    switch (f.family) {
      case 'cob':
        return f.mount === 'fm' || big < 15 ? 'compact' : 'monolight';
      case 'fresnel':
        return 'fresnel';
      case 'par':
        return 'par';
      case 'spot':
        return 'spot';
      case 'tube':
        return 'tube';
      case 'mat':
        return 'mat';
      case 'bulb':
        return 'bulb';
      case 'pocket':
        return 'pocket';
      case 'inflatable':
        if (big < 20) return 'balloon';
        return big / small > 2 ? 'air-tube' : 'air-panel';
      case 'other':
        return /\bLR\d/.test(f.model) ? 'ring' : 'panel';
      default:
        return big < 15 ? 'pocket' : 'panel';
    }
  }
  switch (item.catalogId) {
    case 'generic.light.cob':
      return 'cob-reflector';
    case 'generic.light.cob-fresnel':
      // (Its lens is a modifier that's always on it, see `itemModifiers`.)
      return 'monolight';
    case 'generic.light.fresnel':
      return 'fresnel';
    case 'generic.light.hmi-par':
      return 'par';
    case 'generic.light.tube':
      return 'tube';
    case 'generic.light.mat':
      return 'mat';
    case 'generic.light.practical':
      return 'practical';
    case 'generic.light.balloon':
      return 'balloon';
    case 'generic.light.spacelight':
      return 'lantern';
    case 'generic.light.cob-softbox':
      return 'cob-softbox';
    case 'generic.light.cob-stripbox':
      return 'cob-softbox';
    case 'generic.light.cob-lantern':
      return 'lantern';
    case 'generic.light.led-panel-4x1':
      return 'panel';
    case 'generic.light.soft-panel-large':
      return 'panel';
    case 'generic.light.mat-1x1':
      return 'mat';
    case 'generic.light.tube-60':
      return 'tube';
    case 'generic.light.fresnel-2k':
      return 'fresnel';
    case 'generic.light.hmi-fresnel':
      return 'fresnel';
    case 'generic.light.leko':
      return 'spot';
    case 'generic.light.ring-light':
      return 'ring';
    case 'generic.light.pocket':
      return 'pocket';
    case 'generic.light.air-panel':
      return 'air-panel';
    default:
      return 'panel';
  }
}


// ---- Modifiers --------------------------------------------------------------------------

/** The size a modifier is drawn at: its own, or a fair guess from the light it sits on. */
export function modSize(m: Modifier, lightW: number): { w: number; depth: number } | null {
  const s = m.sizeCm;
  const wide = Math.max(s?.l ?? 0, s?.w ?? 0);
  switch (m.type) {
    case 'reflector':
      return { w: wide || lightW * 1.5, depth: s?.h ?? (wide || lightW * 1.5) * 0.45 };
    case 'projection':
    case 'adapter': {
      // A lens barrel: as long as its longest side, as wide as the next.
      const [a, b] = [s?.l ?? 0, s?.w ?? 0, s?.h ?? 0].sort((x, y) => y - x);
      return a ? { w: Math.min(b || a, a), depth: m.type === 'adapter' ? Math.min(...[s?.l, s?.w, s?.h].filter((v): v is number => !!v)) : a } : null;
    }
    case 'barndoors':
      return { w: wide || lightW * 1.05, depth: s?.h ?? lightW * 0.35 };
    case 'grid':
    case 'skirt':
    case 'diffusion':
      return { w: wide || lightW, depth: s?.h ?? 3 };
    case 'softbox': {
      if (!wide) return { w: lightW * 1.35, depth: lightW * 0.6 };
      // Strip and rectangular boxes stand on end (the narrow side is across); domes go deep.
      const across = s?.l && s?.w && s.l !== s.w ? Math.min(s.l, s.w) : wide;
      return { w: across, depth: s?.h ?? (isDome(m) ? wide * 0.62 : Math.min(across * 0.9, 60)) };
    }
    default:
      return wide ? { w: wide, depth: s?.h ?? wide * 0.5 } : null;
  }
}

/** Round, deep softboxes (parabolic domes, octas) rather than square-sided boxes. */
export const isDome = (m: Modifier) => m.type === 'dome' || /dome|octa|parabolic|para\b/i.test(m.model);


/** Where a light's modifiers start: its front face (a panel, mat or tube is drawn at least a little thick). */
export const modifierFront = (shape: string, d: number) => (shape === 'panel' || shape === 'mat' || shape === 'tube' ? -Math.max(d / 2, 0.8) : -d / 2);

/**
 * How far a light's modifiers reach in front of it, and how wide they get, cm (as drawn by
 * ModifierShapes). Zero when it has none.
 */
export function modifierReach(item: Item, lightW: number): { depth: number; w: number } {
  let depth = 0;
  let wide = 0;
  let frontW = lightW;
  for (const m of itemModifiers(item)) {
    const size = modSize(m, frontW);
    if (!size) continue;
    const { w } = size;
    switch (m.type) {
      case 'lantern':
        depth += w * 0.95;
        wide = Math.max(wide, w);
        frontW = w;
        break;
      case 'barndoors':
        wide = Math.max(wide, w * 1.35);
        depth += size.depth;
        break;
      case 'skirt':
        wide = Math.max(wide, w * 1.1);
        depth = Math.max(depth, depth + size.depth * 3);
        break;
      default:
        wide = Math.max(wide, w);
        depth += size.depth;
        if (m.type !== 'grid' && m.type !== 'diffusion') frontW = w;
    }
  }
  return { depth, w: wide };
}


// ---- Beam -----------------------------------------------------------------------------

/** "15–50°" in a lens's name → [50, 15] (flood first). */
function degRange(name: string): [number, number] | null {
  const m = /(\d+)\s*[–-]\s*(\d+)\s*°/.exec(name);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return [Math.max(a, b), Math.min(a, b)];
}

/** A single angle in a modifier's name ("45° grid", "35° reflector"). */
const degIn = (name: string): number | null => {
  const m = /(\d+)\s*°/.exec(name);
  return m ? Number(m[1]) : null;
};

/**
 * Spot/flood range of a light that focuses (fresnel, PAR, focusing spot, or a fresnel or
 * projection lens fitted), degrees with flood first; null when it doesn't focus.
 */
export function zoomRange(item: Item): [number, number] | null {
  const mods = itemModifiers(item);
  for (let k = mods.length - 1; k >= 0; k--) {
    const m = mods[k]!;
    if (m.type === 'fresnel') return degRange(m.model) ?? [45, 12];
    if (m.type === 'projection') return degRange(m.model) ?? [45, 20];
    if (m.type === 'parallel-beam') return [40, 10];
    if (m.type === 'softbox' || m.type === 'lantern' || m.type === 'dome' || m.type === 'reflector') return null;
  }
  switch (lightStyle(item)) {
    case 'fresnel':
      return [60, 15];
    case 'par':
      return [55, 12];
    case 'spot':
      return [55, 15];
    default:
      return null;
  }
}

/** Beam of the bare light, degrees (360: all round). */
const BARE_DEG: Record<LightStyle, number> = {
  monolight: 110,
  compact: 100,
  'cob-reflector': 55,
  'cob-softbox': 100,
  fresnel: 60,
  par: 55,
  spot: 55,
  panel: 110,
  pocket: 110,
  ring: 120,
  tube: 180,
  mat: 150,
  'air-panel': 360,
  'air-tube': 220,
  balloon: 360,
  lantern: 360,
  bulb: 360,
  practical: 360,
};

/**
 * The light's beam angle, degrees. A light that focuses goes from full flood (the default) to
 * full spot with `spotPct`; otherwise the angle set by hand, else what the light and its
 * modifiers give (a softbox spreads it, a lantern sends it all round, a grid narrows it).
 */
export function lightBeamDeg(item: Item): number {
  const zoom = zoomRange(item);
  const set = item.light?.beamDeg;
  if (zoom) {
    if (item.light?.spotPct == null && set) return clamp(set, zoom[1], zoom[0]);
    const t = clamp(item.light?.spotPct ?? 0, 0, 100) / 100;
    return zoom[0] + (zoom[1] - zoom[0]) * t;
  }
  if (set) return Math.min(360, set);
  let deg = BARE_DEG[lightStyle(item)];
  for (const m of itemModifiers(item)) {
    switch (m.type) {
      case 'softbox':
        deg = isDome(m) ? 110 : 100;
        break;
      case 'lantern':
      case 'dome':
        deg = 360;
        break;
      case 'reflector':
        deg = degIn(m.model) ?? 55;
        break;
      case 'grid':
        deg = Math.min(deg, degIn(m.model) ?? 40);
        break;
      case 'skirt':
        deg = Math.min(deg, 220);
        break;
      case 'barndoors':
        deg = Math.min(deg, 100);
        break;
      case 'diffusion':
        deg = Math.max(deg, 120);
        break;
      default:
        break;
    }
  }
  return deg;
}

/** The beam the light and its modifiers give on their own (full flood for lights that focus). */
export function naturalBeamDeg(item: Item): number {
  return lightBeamDeg({ ...item, light: { ...item.light, beamDeg: undefined, spotPct: undefined } });
}

/** Narrowest and widest a light's beam is set to on its own, by kind (barn doors, grids, reflectors…). */
const STYLE_RANGE: Partial<Record<LightStyle, [number, number]>> = {
  monolight: [40, 120],
  compact: [40, 110],
  'cob-reflector': [25, 90],
  'cob-softbox': [50, 120],
  panel: [30, 120],
  pocket: [30, 120],
  ring: [60, 130],
  tube: [60, 200],
  mat: [40, 160],
  'air-tube': [120, 240],
};

/**
 * What the beam-angle slider covers, degrees (narrow, wide): a focusing light its spot–flood
 * range; otherwise what the fixture and its modifiers allow (a grid or barn doors narrow it, a
 * softbox can be gridded down, a dome is wide). Null for lights that send light all round.
 */
export function beamRange(item: Item): [number, number] | null {
  const zoom = zoomRange(item);
  if (zoom) return [zoom[1], zoom[0]];
  const natural = naturalBeamDeg(item);
  if (natural >= 360) return null;
  const mods = itemModifiers(item);
  const last = [...mods].reverse().find((m) => m.type !== 'grid' && m.type !== 'barndoors' && m.type !== 'diffusion' && m.type !== 'skirt');
  let range: [number, number] = STYLE_RANGE[lightStyle(item)] ?? [Math.max(10, natural * 0.4), Math.min(180, natural * 1.3)];
  if (last?.type === 'softbox') range = isDome(last) ? [40, 120] : [30, 110];
  else if (last?.type === 'reflector') range = [Math.max(10, natural * 0.6), Math.min(120, natural * 1.4)];
  // Whatever it is now always fits.
  return [Math.round(Math.min(range[0], natural)), Math.round(Math.max(range[1], natural))];
}

/**
 * Where the light comes out: the width of the glowing face (0: a point, or all round) and how
 * far in front of the item's position it is, cm.
 */
export function lightFace(item: Item): { width: number; forward: number } {
  const { shape, w, d } = itemLook(item);
  const style = lightStyle(item);
  let width: number;
  switch (style) {
    case 'panel':
    case 'pocket':
    case 'ring':
    case 'mat':
    case 'tube':
    case 'air-tube':
      width = w * 0.95;
      break;
    case 'fresnel':
      width = w * 0.8;
      break;
    case 'par':
      width = w * 0.85;
      break;
    case 'spot':
      width = w * 0.55;
      break;
    case 'cob-reflector':
      width = w * 1.5;
      break;
    case 'cob-softbox':
      width = w * 0.95;
      break;
    case 'monolight':
    case 'compact':
      width = w * 0.3;
      break;
    default:
      // Light bounced off a board leaves the whole lit stretch of it.
      width = item.light?.bounce ? w : 0;
  }
  let forward = d / 2;
  // Each modifier in turn becomes the face: a softbox's front, a lens, a reflector's mouth.
  let frontW = w;
  let depth = 0;
  for (const m of itemModifiers(item)) {
    const size = modSize(m, frontW);
    if (!size) continue;
    switch (m.type) {
      case 'softbox':
      case 'reflector':
      case 'parallel-beam':
        width = size.w;
        break;
      case 'fresnel':
      case 'projection':
        width = size.w * 0.7;
        break;
      case 'lantern':
      case 'dome':
        width = 0;
        break;
      case 'diffusion':
        width = Math.max(width, size.w);
        break;
      default:
        break;
    }
    if (m.type === 'lantern') depth += size.w * 0.95;
    else if (m.type !== 'skirt') depth += size.depth;
    if (m.type !== 'grid' && m.type !== 'diffusion' && m.type !== 'barndoors' && m.type !== 'skirt') frontW = size.w;
  }
  if (depth > 0) forward = -modifierFront(shape, d) + depth;
  return { width, forward };
}

/**
 * The point the beam spreads from: on the light for a point source; for a broad face, behind it,
 * so the beam's edges leave the face's two ends at the beam angle.
 */
export function beamApex(item: Item, deg = lightBeamDeg(item)): { x: number; y: number } {
  const { width, forward } = lightFace(item);
  if (deg >= 360 || width < 2) return item.pos;
  const half = (Math.min(deg, 170) / 2) * (Math.PI / 180);
  const back = width / 2 / Math.tan(half);
  const r = (item.rotationDeg * Math.PI) / 180;
  const dir = { x: Math.sin(r), y: -Math.cos(r) };
  const along = forward - back;
  return { x: item.pos.x + dir.x * along, y: item.pos.y + dir.y * along };
}

// ---- Skirts ---------------------------------------------------------------------------

/** Skirt quarters, clockwise from the light's front: front, right, back, left. */
export const SKIRT_SIDES = ['Front', 'Right', 'Back', 'Left'] as const;

/** Lights that send light all round and can take a skirt: lanterns and balloons (and a lantern fitted). */
export function canSkirt(item: Item): boolean {
  if (item.kind !== 'light') return false;
  const style = lightStyle(item);
  if (style === 'lantern' || style === 'balloon') return true;
  return itemModifiers(item).some((m) => m.type === 'lantern');
}

/** Which quarters of the skirt are down (none: no skirt, or all up). */
export function skirtDown(item: Item): boolean[] | null {
  if (!canSkirt(item)) return null;
  const s = item.light?.skirt;
  return s && s.some(Boolean) ? [0, 1, 2, 3].map((k) => !!s[k]) : null;
}

/** Height a light hangs at by default, cm. */
const HANG_CM = 400;

/**
 * Behind a lowered skirt the light only reaches the floor straight below: a pool about as wide
 * as the light hangs high (half of it each side), cm.
 */
export const skirtPoolCm = (item: Item) => Math.max(80, Math.min(260, (item.light?.heightCm ?? HANG_CM) * 0.5));

/** Which skirt quarter a point is in, seen from the light (0 front, 1 right, 2 back, 3 left). */
export function skirtQuarter(item: Item, at: { x: number; y: number }): number {
  const bearing = (Math.atan2(at.x - item.pos.x, -(at.y - item.pos.y)) * 180) / Math.PI;
  const rel = (((bearing - item.rotationDeg) % 360) + 360 + 45) % 360;
  return Math.floor(rel / 90) % 4;
}

/** How much of the light reaches `at` past the skirt: all of it where it's up, only the pool below where it's down. */
export function skirtPass(item: Item, at: { x: number; y: number }): number {
  const down = skirtDown(item);
  if (!down || !down[skirtQuarter(item, at)]) return 1;
  const d = Math.hypot(at.x - item.pos.x, at.y - item.pos.y);
  const pool = skirtPoolCm(item);
  return d <= pool ? 1 - 0.5 * (d / pool) ** 2 : 0.04;
}

/** How tall a light's face is (panels and mats lie on the plan by their width), cm. */
export function faceHeight(l: Item): number {
  const { w } = itemLook(l);
  const s = itemFixture(l)?.sizeCm;
  const lib = libraryItem(l.catalogId);
  switch (lightStyle(l)) {
    case 'panel':
    case 'mat':
    case 'pocket':
    case 'air-panel': {
      const own = s ? Math.min(s.l ?? w, s.w ?? w) : (lib?.sizeCm.d ?? w);
      return Math.max(own, w * 0.12, 6);
    }
    case 'cob-softbox':
      // A strip box stands on end.
      return w < 50 ? w * 2.6 : w;
    default:
      return w;
  }
}

// ---- Tilt and barn doors ----------------------------------------------------------------

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

/** How far a light can be tilted, degrees (straight down to well up). */
export const TILT_DEG = [-90, 60] as const;

/** Lights with a direction to tilt: not lanterns, balloons, bulbs, or a tube standing on end. */
export const canTilt = (item: Item): boolean => item.kind === 'light' && !item.light?.bounce && !isUprightTube(item) && lightBeamDeg(item) < 300;

/** The tilt set by hand, or null when it aims by itself. */
export function tiltOf(item: Item): number | null {
  const t = item.light?.tiltDeg;
  return Number.isFinite(t) && canTilt(item) ? clamp(t!, TILT_DEG[0], TILT_DEG[1]) : null;
}

/** Lights with barn doors: fresnels carry them, others when they're fitted. */
export const hasDoors = (item: Item): boolean => item.kind === 'light' && (lightStyle(item) === 'fresnel' || itemModifiers(item).some((m) => m.type === 'barndoors'));

/** How far each door is closed, 0–1 (top, right, bottom, left), or null when they're all open (or there are none). */
export function doorsOf(item: Item): [number, number, number, number] | null {
  const d = item.light?.doors;
  if (!d || !hasDoors(item)) return null;
  const c = [0, 1, 2, 3].map((k) => clamp(Number(d[k]) || 0, 0, 100) / 100) as [number, number, number, number];
  return c.some((v) => v > 0) ? c : null;
}

/** Where each side of the beam ends, degrees off its axis: its own edge, or where a door cuts it (0: in the middle). */
export function beamEdges(item: Item, coneDeg = lightBeamDeg(item)): { up: number; right: number; down: number; left: number } {
  const half = Math.min(85, coneDeg / 2);
  const [t, r, b, l] = doorsOf(item) ?? [0, 0, 0, 0];
  return { up: half * (1 - t), right: half * (1 - r), down: half * (1 - b), left: half * (1 - l) };
}

export interface BeamOnPlan {
  /** Opening on the plan, degrees, and how far its middle is turned from the way the light faces. */
  deg: number;
  turnDeg: number;
  /** Where its far edge meets the floor, cm from the light. */
  farCm: number;
  /** Pointing (nearly) straight down: a pool on the floor, its middle `ahead` of the light. */
  pool?: { aheadCm: number; radiusCm: number };
}

/** The beam as it lies on the plan once the light is tilted or its doors are in; null when neither is. */
export function beamOnPlan(item: Item, heightCm: number, throwCm: number): BeamOnPlan | null {
  const cone = lightBeamDeg(item);
  const tilt = tiltOf(item);
  if (cone >= 300 || (tilt == null && !doorsOf(item))) return null;
  const e = beamEdges(item, cone);
  // Seen from above, a tilted beam opens wider; without a tilt of its own the doors just narrow it.
  const lean = Math.cos(toRad(Math.min(89, Math.abs(tilt ?? 0))));
  const side = (deg: number) => toDeg(Math.asin(Math.min(1, Math.sin(toRad(deg)) / lean)));
  const [left, right] = [side(e.left), side(e.right)];
  // How far below level the top and bottom of the beam go.
  const [topDown, lowDown] = tilt == null ? [0, 0] : [-tilt - e.up, -tilt + e.down];
  const farCm = topDown > 1 ? (topDown >= 90 ? 0 : heightCm / Math.tan(toRad(topDown))) : Infinity;
  if (lowDown >= 88) {
    const far = Math.min(throwCm, farCm);
    const near = heightCm * Math.tan(toRad(Math.min(85, lowDown - 90)));
    return { deg: 360, turnDeg: 0, farCm: Math.max(far, near), pool: { aheadCm: (far - near) / 2, radiusCm: Math.max(20, (far + near) / 2) } };
  }
  return { deg: Math.max(1, Math.min(179, left + right)), turnDeg: (right - left) / 2, farCm };
}

/**
 * How much of the beam reaches a point `right` / `up` degrees off its axis past the doors:
 * all of it, or next to nothing behind one (a soft edge between).
 */
export function doorPass(item: Item, right: number, up: number): number {
  if (!doorsOf(item)) return 1;
  const half = Math.min(85, lightBeamDeg(item) / 2);
  const e = beamEdges(item);
  let pass = 1;
  for (const [edge, at] of [[e.up, up], [e.right, right], [e.down, -up], [e.left, -right]] as const) if (edge < half) pass *= clamp((edge - at) / 6 + 0.5, 0, 1);
  // Both of a pair closed: nothing gets out between them.
  if (e.up + e.down < 1 || e.left + e.right < 1) pass = 0;
  return Math.max(0.01, pass);
}
