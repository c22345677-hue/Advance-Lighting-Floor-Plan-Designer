// People for the camera views, sculpted from formulas (see sculpt.ts): a head with a modelled
// face (brow, eyes behind lids, nose, lips, ears), hair in a few cuts, hands with fingers, and
// a little stylised, as in an animated film: big clear eyes, clean shapes and plain colours, and
// clothes that hang and fold. About 1.78 m tall, facing +z, feet on the floor at y = 0. All
// measures here are centimetres; what comes out is metres.
import { WHEEL } from '../../model/poses';
import { ball, ell, limb, noise, rbox, relax, sculpt, smax, smin, type Bounds, type Geometry, type P3 } from './sculpt';
import { combed, flowOf, KNOT, type HairStyle } from './hair';

export type { HairStyle };
export type TopStyle = 'tee' | 'sweater' | 'shirt';

export interface Look {
  female: boolean;
  hair: HairStyle;
  top: TopStyle;
  beard: boolean;
  /** Linear RGB. */
  skin: RGB;
  hairColor: RGB;
  iris: RGB;
  /** Height of the seat they sit on, cm; missing: standing (or lying). */
  seatCm?: number;
  /** Sitting up on a hard edge: thighs level, feet off the floor. */
  hang?: boolean;
  /** Both hands on the steering wheel of a car. */
  wheel?: boolean;
  /** Sitting in a car: its floor, cm up; their legs reach forward. */
  floorCm?: number;
  /** Lying on their back, or on a side, propped on an elbow, facing right or left of their head. */
  lie?: 'back' | 'right' | 'left';
  /** How large the triangles are: 1 for a close-up, up to 3 for someone far off. */
  grain: number;
}
export type RGB = readonly [number, number, number];

export type PartKind = 'skin' | 'hair' | 'eye' | 'top' | 'trousers' | 'shoes' | 'trim';
export interface Part {
  kind: PartKind;
  geometry: Geometry;
}
const keys = new WeakMap<Geometry, string>();
let nextKey = 0;
/** A name for a part's shape: people with the same shape share it. */
export function partKey(p: Part): string {
  let k = keys.get(p.geometry);
  if (!k) keys.set(p.geometry, (k = `human${nextKey++}`));
  return k;
}

const HEAD_Y = 162.6;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const tint = (c: [number, number, number], to: RGB, t: number) => {
  c[0] = mix(c[0], to[0], t);
  c[1] = mix(c[1], to[1], t);
  c[2] = mix(c[2], to[2], t);
};

// ---- Head -----------------------------------------------------------------------------------
// Origin between the eyes; x to their left/right (symmetric), y up, z out of the face.

const EYE: P3 = [3.2, 0, 6.66];
const EYE_R = 1.56;
/** The opening between the lids: half its width, and its height above and below the middle. */
const OPEN = { w: 1.36, up: 0.475, down: 0.635 };
/** 1 at the edge of the opening, less inside (x to the eye's middle, y up). */
const eyeEdge = (ex: number, y: number) => {
  return Math.hypot(ex / OPEN.w, y / (y > 0 ? OPEN.up : OPEN.down));
};

/** `ears` off: long hair lies flat over where they'd be. */
function headSdf(female: boolean, ears = true) {
  const jaw = female ? 0.86 : 0.95;
  const neckR = female ? 4.0 : 4.95;
  const lip = female ? 1.18 : 1;
  const nose = female ? 0.88 : 1;
  const brow = female ? 0.4 : 0.65;
  return (sx: number, y: number, z: number): number => {
    const x = Math.abs(sx);
    // Skull and face.
    let d = ell(x, y - 3.3, z + 0.9, 7.35, 8.2, 9.5);
    d = smin(d, ell(x, y + 3.4, z - 2.3, 5.9 * jaw, 7.0, 6.0), 3);
    // Jaw line and chin.
    d = smin(d, limb(x, y, z, [5.0 * jaw, -5.2, 0.2], [1.1, -9.1, 6.5], 1.35, 1.05), 2.6);
    d = smin(d, ell(x, y + 9.35, z - 7.4, 1.45, 1.1, 1.1), 1.8);
    // Cheekbones and brow.
    d = smin(d, ell(x - (female ? 4.0 : 4.15), y + 2.4, z - 5.0, 2.0, 1.4, 2.3), 2.6);
    d = smin(d, ell(x - 3.0, y + 5.4, z - 4.5, 2.7, 3.1, 2.9), 2.4);
    d = smin(d, limb(x, y, z, [1.3, 1.75, 8.0], [5, 1.7, 5.9], brow, brow * 0.7), 1.4);
    // Neck, with the muscles that run from behind the ears to the collarbones.
    if (y < -2) {
      d = smin(d, limb(x, y, z, [0, -6, -2.6], [0, -21, -3.6], neckR, neckR * 1.08), 2.2);
      d = smin(d, limb(x, y, z, [5.2, -5, -2.4], [1.5, -17.5, 0.2], 0.7, 0.3), 2.6);
    }
    if (z > 2) {
      // Eye sockets, then the lids over the eyeballs, parted in an almond.
      d = smax(d, -ball(x - EYE[0], y + 0.1, z - 9.95, 1.85), 1.5);
      const lids = ball(x - EYE[0], y - EYE[1], z - EYE[2], EYE_R + 0.32);
      d = smin(d, lids, 0.7);
      const ex = x - EYE[0];
      d = smax(d, -Math.max((eyeEdge(ex, y) - 1) * OPEN.up, 6.2 - z), 0.3);
      // Nose: a bridge that widens from between the eyes, a rounded tip, wings, and a base that
      // rises to the lip with the nostrils under it.
      d = smin(d, limb(x, y, z, [0, 0.8, 7.85], [0, -3.3, 9.4], 0.5 * nose, 0.85 * nose), 1.6);
      d = smin(d, ell(x, y + 3.75, z - 9.75, 0.95 * nose, 0.88 * nose, 0.98), 0.9);
      d = smin(d, ell(x - 1.1 * nose, y + 4.08, z - 8.7, 0.62 * nose, 0.72, 1.0), 0.75);
      d = smax(d, -ell(x - 0.6 * nose, y + 4.98, z - 9.15, 0.3, 0.24, 0.5), 0.35);
      // Mouth: the muzzle, both lips and the line between them.
      d = smin(d, ell(x, y + 6.9, z - 6.3, 3.3, 2.5, 2.45), 1.6);
      const lips = smin(limb(x, y, z, [0, -6.42, 8.65], [2.5, -6.55, 7.6], 0.5 * lip, 0.36), limb(x, y, z, [0, -7.47, 8.57], [2.4, -7.34, 7.5], 0.58 * lip, 0.36), 0.3);
      d = smin(d, lips, 0.7);
      d += 0.27 * Math.exp(-(((y + 6.93) / 0.34) ** 2)) * step(3.0, 1.5, x) * step(6, 7, z);
      d += 0.1 * Math.exp(-(((y + 8.6) / 0.5) ** 2)) * step(2.4, 0.8, x);
    }
    // Ears: wide at the top and narrowing to the lobe, leaning back and standing off behind;
    // a rolled rim round a hollow, with the little flap in front of it.
    if (ears && x > 5 && z < 4) {
      const v = y + 1.5;
      const u = z + 0.75 + v * 0.22;
      const w = x - 7.3 + (u + 1) * 0.36;
      const wide = mix(1.2, 1.8, step(-2.6, 1.4, v));
      const edge = Math.hypot(u / wide, v / 3.0);
      let ear = smax((edge - 1) * wide, Math.abs(w + 0.2) - 0.5, 0.35);
      // The rim runs from the front, over the top and down the back, fading into the lobe.
      const rim = 0.36 * step(-2.4, -0.9, v) * (u > 0 ? step(0.1, 1.4, v) : 1);
      if (rim > 0.02) ear = smin(ear, Math.hypot((edge - 0.86) * wide, w - 0.28) - rim, 0.25);
      ear = smax(ear, -ell(u - 0.2, v + 0.15, w - 0.62, 0.95, 1.4, 0.72), 0.3);
      ear = smin(ear, ell(u - 1.1, v + 0.55, w - 0.1, 0.42, 0.6, 0.4), 0.4);
      ear = smin(ear, ell(u - 0.2, v + 2.3, w - 0.05, 0.95, 0.72, 0.38), 0.6);
      d = smin(d, ear, 0.45);
    }
    return d;
  };
}

/** Hairline: how far a point is into where hair grows (cm, positive inside). */
function scalp(x: number, y: number, z: number, high = 0): number {
  // The face and forehead cut out of the front, everything under the nape cut off below.
  const face = ell(x, y + 3.9 - high, z - 9.2, 7.35, 10.1, 8.6);
  const nape = y + 1.2 - Math.max(-1, Math.min(1, (z - 1) / 9)) * 5.6;
  const ear = ell(x - 7.6, y + 1.9, z + 0.6, 2.6, 3.4, 2.3);
  return Math.min(face, nape, ear);
}

function hairSdf(style: HairStyle) {
  const { locks } = flowOf(style);
  return (sx: number, y: number, z: number): number => {
    const x = Math.abs(sx);
    // Thin at the hairline, filling out over a couple of centimetres.
    const grow = 0.12 + 0.88 * step(-0.1, 2.4, scalp(x, y, z));
    const skull = (full: number) => {
      const g = full * grow;
      return ell(x, y - 3.3, z + 0.9, 7.35 + g, 8.2 + g, 9.5 + g);
    };
    switch (style) {
      case 'buzz':
        return smax(skull(0.22), -scalp(x, y, z, 0.3), 0.25);
      case 'curly': {
        const c = noise(sx * 0.6, y * 0.6, z * 0.6) * 0.8;
        const d = smin(skull(0.75), ell(x, y - 6.6, z + 0.3, 6.9, 5.6, 7.9), 1.3) - c * 0.45;
        return smax(d, -scalp(x, y, z), 0.9);
      }
      case 'side': {
        // Longer on top, swept from a parting on one side; close at the sides.
        const top = step(3.5, 8, y);
        let d = skull(mix(0.3, 0.5, top));
        d = smin(d, ell(sx + 0.9, y - 8.3, z - 2.0, 5.2, 3.1, 5.4), 1.3);
        d -= locks(sx, y, z) * grow * mix(0.15, 0.4, top);
        return smax(d, -scalp(x, y, z), 0.7);
      }
      case 'bob':
      case 'long': {
        const end = style === 'bob' ? -10.5 : -21;
        let d = skull(0.6);
        // The curtain: down the sides and back, open in front.
        const drop = Math.max(0, -y);
        const back = ell(x, 0, z + 2.4, 7.8 + drop * (style === 'bob' ? 0.06 : 0.03), 100, 8.0 - drop * 0.06);
        const ragged = end + 0.5 * noise(Math.atan2(x, z + 1.5) * 4, 2, 2) + 0.05 * Math.max(0, z) ** 2;
        const curtain = smax(smax(back, y - 3, 3), ragged - y, style === 'long' ? 3.5 : 2);
        d = smin(d, curtain, 1.5);
        d -= locks(sx, y, z) * 0.38;
        const part = Math.exp(-(((sx - 1.2) / 0.5) ** 2)) * step(7, 10, y) * step(-5, 1, z);
        d += part * 0.3;
        // Open over the face; the front locks frame the cheeks and pass in front of the ears.
        const face = ell(x, y + 4.4, z - 9.6, 6.6, 10.7, 8.6);
        const under = z - mix(7, style === 'long' ? 3.2 : 1.8, step(-2, -7.5, y));
        const neck = y < -7 ? -limb(x, y, z, [0, -6, -1.6], [0, -30, -1.6], 6, 6.6) : -9;
        return smax(smax(smax(d, -face, 0.8), under, 1.6), neck, 0.8);
      }
      case 'bun': {
        let d = skull(0.38) - locks(sx, y, z) * 0.14 * grow;
        d = smax(d, -scalp(x, y, z, -0.2), 0.45);
        const knot = ell(sx - KNOT[0], y - KNOT[1], z - KNOT[2], 3.3, 3.1, 2.9);
        return smin(d, knot - 0.22 * Math.sin(Math.atan2(y - 7.6, sx) * 3 + z * 1.6), 0.6);
      }
      default: {
        // Short: fuller on top, faded into the neck, a little texture forward.
        const top = step(2, 9, y);
        const tex = locks(sx, y, z) * 0.45 * grow;
        let d = skull(mix(0.28, 0.5, top));
        d = smin(d, ell(sx, y - 8.1, z - 1.9, 5.3, 3.0, 5.2), 1.2);
        return smax(d - tex * mix(0.2, 1, top), -scalp(x, y, z), 0.6);
      }
    }
  };
}

/** Slides the vertices on the edge of the lids onto one smooth curve, and shades the lids as the
 *  plain round shape they are, so there are no steps or grooves. */
function cleanLids(face: Geometry): void {
  const { positions: p, normals: n } = face;
  for (let k = 0; k < p.length; k += 3) {
    const z = p[k + 2]! * 100;
    if (z < 5.5) continue;
    const side = p[k]! < 0 ? -1 : 1;
    const ex = Math.abs(p[k]! * 100) - EYE[0];
    const y = p[k + 1]! * 100;
    const e = eyeEdge(ex, y);
    const round = step(1.85, 1.1, e) * step(2.6, 1.7, ex);
    if (round > 0) {
      const to = [side * ex, y, z - EYE[2]].map((v) => v / Math.hypot(ex, y, z - EYE[2]));
      const m = to.map((v, a) => mix(n[k + a]!, v, round));
      for (let a = 0; a < 3; a++) n[k + a] = m[a]! / Math.hypot(m[0]!, m[1]!, m[2]!);
    }
    if (e < 0.4 || e > 1.22 || Math.hypot(ex, y, z - EYE[2]) > EYE_R + 0.24) continue;
    p[k] = (side * (EYE[0] + ex / e)) / 100;
    p[k + 1] = y / e / 100;
  }
}

/** Puts the vertices round the mouth exactly on the shape: the mesh only comes close to it, which
 *  in the seam between the lips shows as steps. */
function trueMouth(face: Geometry, f: (x: number, y: number, z: number) => number): void {
  const { positions: p, normals: n } = face;
  const h = 0.06;
  // The level nearest to the seam is moved into it, the others along with it.
  const seam = face.levels!.reduce((a, v) => (Math.abs(v + 6.93) < Math.abs(a) ? v + 6.93 : a), 9);
  for (let k = 0; k < p.length; k += 3) {
    let x = p[k]! * 100;
    let y = p[k + 1]! * 100;
    let z = p[k + 2]! * 100;
    if (z < 5 || Math.abs(x) > 3.6 || Math.abs(y + 7) > 1.8) continue;
    const level = step(1.7, 1.2, Math.abs(y + 6.93)) * step(3.5, 3, Math.abs(x));
    y = mix(y, face.levels![k / 3]! - seam, level);
    p[k + 1] = y / 100;
    let g: P3 = [0, 0, 1];
    for (let pass = 0; pass < 4; pass++) {
      g = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)];
      const l = Math.hypot(...g) || 1;
      g = [g[0] / l, g[1] / l, g[2] / l];
      // Straight back or forward, so rows of vertices stay in line.
      const d = Math.max(-0.12, Math.min(0.12, f(x, y, z) / Math.max(0.5, l / (2 * h))));
      z -= d / Math.max(0.45, g[2]);
    }
    p[k + 2] = z / 100;
    // The lower lip's inner edge faces up, too close to the upper one for a shadow: turned forward,
    // or a light from behind would catch it.
    const up = Math.min(g[1], mix(1, 0.35 * Math.max(0, g[2]), step(1.1, 0.7, Math.abs(y + 6.93)) * step(3.3, 2.8, Math.abs(x))));
    const l = Math.hypot(g[0], up, g[2]) || 1;
    n[k] = g[0] / l;
    n[k + 1] = up / l;
    n[k + 2] = g[2] / l;
  }
}

export function* headParts(o: Look): Generator<Part> {
  const cell = 0.27 * o.grain;
  const f = headSdf(o.female, o.hair !== 'long' && o.hair !== 'bob');
  const blush: RGB = [o.skin[0] * 1.02, o.skin[1] * 0.72, o.skin[2] * 0.66];
  const deep: RGB = [o.skin[0] * 0.55, o.skin[1] * 0.42, o.skin[2] * 0.36];
  // Lips are their own skin, a little deeper and rosier.
  const lipTone: RGB = o.female ? [o.skin[0] * 0.88, o.skin[1] * 0.38, o.skin[2] * 0.4] : [o.skin[0] * 0.82, o.skin[1] * 0.62, o.skin[2] * 0.6];
  const face = sculpt(f, [-9.4, -18, -11.6, 9.4, 12.4, 12.2], cell, 0.01, (sx, y, z, c) => {
    const x = Math.abs(sx);
    c[0] = o.skin[0];
    c[1] = o.skin[1];
    c[2] = o.skin[2];
    if (z > 0) {
      tint(c, blush, 0.25 * Math.exp(-(((x - 4.4) / 1.9) ** 2) - ((y + 3.4) / 1.6) ** 2));
      tint(c, blush, 0.25 * Math.exp(-((x / 1.5) ** 2) - ((y + 4.1) / 1) ** 2) * step(8.5, 9.8, z));
      if (z > 6.5) {
        const upper = -5.96 - (x / 2.7) ** 2 * 0.4;
        const lower = -8.05 + (x / 2.7) ** 2 * 0.45;
        tint(c, lipTone, (o.female ? 0.79 : 0.75) * Math.min(step(0.45, -0.45, y - upper), step(-0.45, 0.45, y - lower)) * step(2.86, 2.2, x));
        // Under the nose, the nostrils.
        tint(c, deep, 0.75 * step(1.2, 0.8, ell(x - 0.62 * (o.female ? 0.88 : 1), y + 4.95, z - 9.1, 0.36, 0.4, 0.55) + 1));
        tint(c, deep, 0.45 * Math.exp(-(((y + 6.93) / 0.34) ** 2)) * step(2.97, 2.3, x));
      }
      // Around the eyes: a little darker, and the lash line at the edge of the lids.
      const ex = x - EYE[0];
      const e = eyeEdge(ex, y);
      if (z > 6.2) {
        tint(c, deep, 0.2 * step(1.7, 1, e));
        // A soft shade along the upper lid instead of lashes: anything finer than the mesh shows as teeth.
        tint(c, deep, (o.female ? 0.75 : 0.55) * step(1.9, 1, e) * step(-0.2, 0.35, y));
      }
      // Eyebrows.
      const bx = (x - 1.5) / 3.6;
      if (bx > -0.15 && bx < 1.15 && y > 0) {
        const by = 1.95 + 0.6 * Math.sin(Math.min(1, Math.max(0, bx)) * 2.2) - bx * 0.3;
        const thick = (o.female ? 0.26 : 0.4) * (1 - 0.6 * Math.max(0, bx) ** 2);
        const c0 = o.hairColor;
        tint(c, [c0[0] * 0.45, c0[1] * 0.42, c0[2] * 0.4], 0.83 * step(thick + 0.32, thick - 0.24, Math.abs(y - by)) * step(-0.1, 0.06, bx) * step(1.1, 0.85, bx));
      }
    }
    // Under the hair the scalp takes its colour, so the hairline fades in.
    const dense = o.hair === 'buzz' ? 0.8 : 0.92;
    if (y > -9) tint(c, o.hairColor, dense * step(-0.55, 0.7, scalp(x, y, z, o.hair === 'buzz' ? 0.3 : o.hair === 'bun' ? -0.2 : o.hair === 'long' || o.hair === 'bob' ? 1.8 : 0)));
    if (o.beard) {
      // A short beard.
      const line = step(-4.6, -6.4, y + (x < 2.6 && z > 6 ? 0.4 : 0) - Math.max(0, x - 4) * 0.9);
      const lipGap = z > 6 ? step(0.82, 1.2, Math.hypot(x / 2.75, (y + 7.0) / 1.2)) : 1;
      const area = line * lipGap * step(-12, -10.4, y) * step(-1.5, 0.8, z);
      tint(c, o.hairColor, area * 0.85);
    }
  });
  cleanLids(face);
  trueMouth(face, f);
  // The corners of the mouth fade out evenly.
  relax(face, 0.01, (sx, y, z) => (z < 4.5 ? 0 : 0.6 * step(0.8, 2.2, Math.abs(sx)) * step(1.5, 1.1, Math.hypot(sx / 3.2, (y + 7) / 1.5))), 2);
  yield { kind: 'skin', geometry: face };
  const h = hairSdf(o.hair);
  const long = o.hair === 'long' ? -23 : o.hair === 'bob' ? -13 : -9;
  const high = o.hair === 'buzz' ? 0.3 : o.hair === 'bun' ? -0.2 : 0;
  const hair = sculpt(h, [-11.5, long, -15, 11.5, 15.5, 11], cell * 1.1, 0.01, (x, y, z, c) => {
    // Locks vary a little in tone.
    const t = 1.12 + 0.14 * flowOf(o.hair).locks(x * 1.3, y * 1.3, z * 1.3);
    c[0] = o.hairColor[0] * t;
    c[1] = o.hairColor[1] * t;
    c[2] = o.hairColor[2] * t;
  });
  // Towards the hairline and the tips fewer and fewer strands go on (see hairMaterial.ts).
  for (let k = 0, q = 3; k < hair.positions.length; k += 3, q += 4) {
    const [x, y, z] = [Math.abs(hair.positions[k]! * 100), hair.positions[k + 1]! * 100, hair.positions[k + 2]! * 100];
    const inside = long > -10 ? scalp(x, y, z, high) : Math.min(ell(x, y + 4.4, z - 9.6, 6.6, 10.7, 8.6) + 0.3, (y - long - 1.6) * 0.5);
    hair.colors![q] = 0.3 + 6 * step(-0.1, 1.5, inside) ** 1.5;
  }
  yield { kind: 'hair', geometry: combed(hair, o.hair) };
  yield { kind: 'eye', geometry: eyeball(o.iris, -1) };
  yield { kind: 'eye', geometry: eyeball(o.iris, 1) };
}

/** Light irises are dimmed and greyed a little, or they'd glow; brown ones stay as they are. */
const irisTone = (c: RGB): RGB => {
  const grey = (c[0] + c[1] + c[2]) / 3;
  const k = Math.min(1, 0.07 / Math.max(0.01, grey));
  const t = 0.35 * (1 - k);
  return [mix(c[0], grey, t) * k, mix(c[1], grey, t) * k, mix(c[2], grey, t) * k];
};

/** An eyeball with its pupil, iris and white, the clear front bulging a little. */
function eyeball(tone: RGB, side: number): Geometry {
  const iris = irisTone(tone);
  const rings = [0, 8, 15, 16.5, 23, 30, 33, 35.5, 40, 48, 65, 90];
  const seg = 28;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const toe = side * -0.012;
  rings.forEach((deg, r) => {
    const a = (deg * Math.PI) / 180;
    const bulge = 1 + 0.02 * step(37, 12, deg);
    for (let s = 0; s <= seg; s++) {
      const b = (s / seg) * Math.PI * 2;
      const n: P3 = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
      positions.push((side * EYE[0] + (n[0] + toe * n[2]) * EYE_R * bulge) * 0.01, (EYE[1] + n[1] * EYE_R * bulge) * 0.01, (EYE[2] + n[2] * EYE_R * bulge) * 0.01);
      normals.push(...n);
      const c: [number, number, number] = deg > 62 ? [0.3, 0.26, 0.24] : [0.4, 0.38, 0.365];
      if (deg < 16) c.splice(0, 3, 0.004, 0.004, 0.004);
      else if (deg < 31) {
        const k = deg < 24 ? 1.1 : 0.75;
        c.splice(0, 3, iris[0] * k, iris[1] * k, iris[2] * k);
      } else if (deg < 34) c.splice(0, 3, iris[0] * 0.25, iris[1] * 0.25, iris[2] * 0.25);
      colors.push(...c, 1);
      if (r && s < seg) {
        const p = (r - 1) * (seg + 1) + s;
        const q = r * (seg + 1) + s;
        indices.push(p, q + 1, q, p, p + 1, q + 1);
      }
    }
  });
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), colors: Float32Array.from(colors), indices: Uint32Array.from(indices) };
}

// ---- Hands ----------------------------------------------------------------------------------
// Local: the wrist at the origin, fingers along −y, the palm facing −x (towards the body on
// their left hand), the thumb on +z.

/** `flat`: resting on something; `bent`: at an angle to the arm, so it ends at the wrist. */
function handSdf(flat: boolean, bent = false, grip = false) {
  const curl = grip ? 1 : flat ? 0.12 : 0.42;
  const thumb: [P3, P3] = grip ? [[-2.2, -7.8, 5.6], [-3, -9.6, 7.5]] : [[-1.5, -8.4, 4.7], [-1.9, -10.7, 4.8]];
  const fingers: [P3, P3, P3, P3, number][] = [];
  [
    [2.55, 7.6, 0.82],
    [0.85, 8.4, 0.85],
    [-0.8, 7.8, 0.8],
    [-2.3, 6.1, 0.7],
  ].forEach(([z, len, r], k) => {
    const c = curl * (grip ? 1 : 1 + k * 0.12);
    const base: P3 = [0, -8.9 + Math.abs(k - 1) * 0.35, z!];
    const fan = (1.2 - k) * 0.05;
    const next = (p: P3, l: number, a: number): P3 => [p[0] - Math.sin(a) * l, p[1] - Math.cos(a) * l, p[2] + fan * l];
    const p1 = next(base, len! * 0.47, c * 0.55);
    const p2 = next(p1, len! * 0.31, c * 1.5);
    const p3 = next(p2, len! * 0.22, c * 2.2);
    fingers.push([base, p1, p2, p3, r!]);
  });
  return (x: number, y: number, z: number): number => {
    let palm = rbox(x + 0.1, y + 5.2, z - 0.1, 1.25, 4.4, 3.7 - Math.max(0, -y - 1) * 0 , 1.2);
    palm = smax(palm, Math.abs(z) - 2.7 - Math.min(9, Math.max(0, -y)) * 0.13, 1);
    // Wrist and the heel of the thumb.
    let d = smin(palm, limb(x, y, z / 1.25, [0, bent ? 0 : 6, 0], [0, -1.5, 0], 2.35, 2.2), 2);
    d = smin(d, limb(x, y, z, [-0.3, -2.4, 2.1], [-1.1, -5.6, 3.9], 1.25, 1.05), 1.1);
    d = smin(d, limb(x, y, z, [-1.1, -5.6, 3.9], thumb[0], 0.95, 0.88), 0.5);
    d = smin(d, limb(x, y, z, thumb[0], thumb[1], 0.86, 0.66), 0.35);
    let fs = 99;
    for (const [a, b, c, e, r] of fingers) {
      if (Math.abs(z - a[2]) > 3) continue;
      let q = limb(x, y, z, a, b, r, r * 0.94);
      q = smin(q, limb(x, y, z, b, c, r * 0.96, r * 0.86), 0.25);
      q = smin(q, limb(x, y, z, c, e, r * 0.88, r * 0.7), 0.25);
      fs = Math.min(fs, q);
    }
    return smin(d, fs, 0.7);
  };
}

/** Moves geometry: `m` is the columns of a rotation (x, y, z axes) and an origin, metres. */
function place(g: Geometry, axes: [P3, P3, P3], at: P3, mirror: boolean): Geometry {
  const n = g.positions.length;
  const positions = new Float32Array(n);
  const normals = new Float32Array(n);
  const turn = (src: Float32Array, i: number, dst: Float32Array, off: P3) => {
    const x = (mirror ? -1 : 1) * src[i]!;
    const y = src[i + 1]!;
    const z = src[i + 2]!;
    for (let k = 0; k < 3; k++) dst[i + k] = axes[0][k]! * x + axes[1][k]! * y + axes[2][k]! * z + off[k]!;
  };
  for (let i = 0; i < n; i += 3) {
    turn(g.positions, i, positions, at);
    turn(g.normals, i, normals, [0, 0, 0]);
  }
  let indices = g.indices;
  if (mirror) {
    indices = Uint32Array.from(indices);
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2]!, indices[i + 1]!];
  }
  return { positions, normals, indices, colors: g.colors };
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a: P3) => Math.hypot(...a);
const norm = (a: P3): P3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The elbow between a shoulder and a wrist, bending towards `pole`. */
function elbow(s: P3, w: P3, upper: number, fore: number, pole: P3): P3 {
  const d = Math.min(len(sub(w, s)), upper + fore - 0.2);
  const dir = norm(sub(w, s));
  const a = (upper * upper - fore * fore + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  const side = norm(add(pole, dir, -dot(pole, dir)));
  return add(add(s, dir, a), side, h);
}

// ---- Lying down ------------------------------------------------------------------------------
// Someone lying is worked out upright, with their arms and legs where they'd be, and laid down
// after that: the middle of them over the origin, on the floor, head towards +z.

/** The middle of the body, up from the soles, cm. */
const MIDDLE = 87;
/** On their side: how far the middle of the hips is off the floor. The side they lie on is -x. */
const SIDE_CM = 17;
/** On their back: the same, from the spine. */
const BACK_CM = 12.4;

/** Propped on an elbow, the back curves up off the floor: from `y0` over `l` cm, by `a` radians. */
const BEND = { y0: 93, l: 36, a: 0.55 };
const BEND_R = BEND.l / BEND.a;
const SIN = Math.sin(BEND.a);
const COS = Math.cos(BEND.a);
/** A point of the upright body, bent. */
const bent = ([x, y, z]: P3): P3 => {
  const s = y - BEND.y0;
  if (s <= 0) return [x, y, z];
  const f = Math.min(s / BEND_R, BEND.a);
  const rest = s - f * BEND_R;
  return [BEND_R - (BEND_R - x) * Math.cos(f) + rest * Math.sin(f), BEND.y0 + (BEND_R - x) * Math.sin(f) + rest * Math.cos(f), z];
};
/** The other way: where a point of the bent body is on the upright one (x and y). */
const unbent = (x: number, y: number): [number, number] => {
  const dy = y - BEND.y0;
  const dx = BEND_R - x;
  if (dy <= 0) return [x, y];
  const f = Math.atan2(dy, dx);
  if (f <= BEND.a) return [BEND_R - Math.hypot(dx, dy), BEND.y0 + f * BEND_R];
  const ox = x - (BEND_R - BEND_R * COS);
  const oy = dy - BEND_R * SIN;
  return [ox * COS - oy * SIN, BEND.y0 + BEND.l + ox * SIN + oy * COS];
};

type Axes = [P3, P3, P3];
const UPRIGHT: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** How the upright body is laid down, and whether it's mirrored first (on the other side). */
function laid(lie: NonNullable<Look['lie']>): { axes: Axes; at: P3; mirror: boolean } {
  if (lie === 'back') return { axes: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], at: [0, BACK_CM / 100, -MIDDLE / 100], mirror: false };
  const at: P3 = [0, SIDE_CM / 100, -MIDDLE / 100];
  return lie === 'right' ? { axes: [[0, 1, 0], [0, 0, 1], [1, 0, 0]], at, mirror: false } : { axes: [[0, -1, 0], [0, 0, 1], [-1, 0, 0]], at, mirror: true };
}

/** The head of someone on their side leans up further than their back, onto their hand, radians. */
const HEAD_LEAN = 0.74;
/** Middle of the head in the bent body, and its axes. */
const sideHead = (): { at: P3; axes: Axes } => {
  const s = Math.sin(HEAD_LEAN);
  const c = Math.cos(HEAD_LEAN);
  const neck = bent([0, 149, 0]);
  return { at: [neck[0] + s * (HEAD_Y - 149), neck[1] + c * (HEAD_Y - 149), 2], axes: [[c, -s, 0], [s, c, 0], [0, 0, 1]] };
};

// ---- Body and clothes -----------------------------------------------------------------------

export function* bodyParts(o: Look): Generator<Part> {
  if (!o.lie) return yield* uprightParts(o);
  const { axes, at, mirror } = laid(o.lie);
  for (const p of uprightParts(o)) yield { ...p, geometry: place(p.geometry, axes, at, mirror) };
}

interface Arm {
  /** Their side: the arm is worked out as if it were on the +x side, and mirrored for -1. */
  s: number;
  shoulder: P3;
  elbow: P3;
  wrist: P3;
  /** Where the fingers point, and which way the back of the hand faces. */
  fingers: P3;
  back: P3;
}

/** Arms of someone on their side: the lower one holds up the head, the other hand rests on the floor in front. */
function sideArms(shoulder: P3): Arm[] {
  const flip = (p: P3, s: number): P3 => [s * p[0], p[1], p[2]];
  const head = sideHead();
  const low = bent(flip(shoulder, -1));
  // The palm lies against the cheek with the fingers up past the temple; the wrist is right below.
  const cheek = add(add(add(head.at, head.axes[0], -8), head.axes[1], -3), head.axes[2], 0.5);
  const hold = norm([1, 0.12, 0]);
  const wrist = add(cheek, hold, -10);
  // The elbow is on the floor, as far out as the forearm allows.
  const down = 5.4 - SIDE_CM;
  const reach = Math.sqrt(Math.max(1, 26 ** 2 - (wrist[0] - down) ** 2 - 9));
  const el: P3 = [down, wrist[1] + reach, 3.5];
  const up = bent(shoulder);
  const rest: P3 = [3.4 - SIDE_CM, 119, 25];
  return [
    { s: -1, shoulder: low, elbow: el, wrist, fingers: hold, back: add([0, 0, 0], head.axes[0], -1) },
    { s: 1, shoulder: up, elbow: elbow(up, rest, 28.5, 26, [0.1, -1, 0.5]), wrist: rest, fingers: norm([-0.06, 0.55, 0.85]), back: [1, 0, 0.1] as P3 },
  ].map((a) => ({ s: a.s, shoulder: flip(a.shoulder, a.s), elbow: flip(a.elbow, a.s), wrist: flip(a.wrist, a.s), fingers: flip(a.fingers, a.s), back: flip(a.back, a.s) }));
}

/** Arms of a driver: a hand either side of the wheel, a little above the middle, thumbs up along the rim. */
function wheelArms(shoulder: P3): Arm[] {
  const lean = (WHEEL.leanDeg * Math.PI) / 180;
  const at = 0.2;
  const out: P3 = [Math.cos(at), Math.sin(at) * Math.cos(lean), Math.sin(at) * Math.sin(lean)];
  const rim = add([0, WHEEL.heightCm, WHEEL.ahead], out, WHEEL.r);
  const fingers = norm([-0.35, -0.12, 0.93]);
  const back = norm(add(out, fingers, -dot(out, fingers)));
  // The rim lies across the palm, under the knuckles.
  const wrist = add(add(rim, back, GRIP.deep), fingers, -GRIP.far);
  const el = elbow(shoulder, wrist, 28.5, 26, [0.55, -1, 0]);
  return [-1, 1].map((s) => ({ s, shoulder, elbow: el, wrist, fingers, back }));
}
/** Where a bar held in the hand runs: this far off the middle of the palm, and this far from the wrist, cm. */
const GRIP = { deep: 2.9, far: 8.2 };

function* uprightParts(o: Look): Generator<Part> {
  const F = o.female;
  const seated = o.seatCm !== undefined;
  const flat = o.lie === 'back';
  const side = !!o.lie && !flat;
  const hipY = seated ? o.seatCm! + 9.5 : 94;
  const up = seated ? o.seatCm! + 7 - 94 : 0;
  const cell = 0.88 * o.grain;
  const fine = Math.min(0.72, 0.36 * o.grain);

  // The skeleton (their left side; the right mirrors it, bar small differences in the arms).
  const shoulder: P3 = [F ? 13.9 : 16, 141 + up, -1.5];
  const wristAt = (s: number): P3 =>
    flat ? [F ? 25 : 27.5, s > 0 ? 91 : 92.5, -7.6] : seated ? [F ? 11.5 : 12.5, hipY + 8.8, 27 + (s > 0 ? 2 : -1)] : [F ? 21 : 23.5, 88.5 + up, s > 0 ? 4 : 2.5];
  const arms: Arm[] = side
    ? sideArms(shoulder)
    : o.wheel
    ? wheelArms(shoulder)
    : [-1, 1].map((s) => {
        const w = wristAt(s);
        const e = elbow(shoulder, w, 28.5, 26, flat ? [1, 0, -0.35] : seated ? [0.75, 0, -0.6] : [0.35, 0, -1]);
        return {
          s,
          shoulder,
          wrist: w,
          elbow: e,
          fingers: flat ? norm([0.02, -1, -0.03]) : seated ? norm([-0.12, -0.13, 1]) : norm(add(norm(sub(w, e)), [0, -1, 0.05], 0.6)),
          // Up when it rests, outwards when it hangs.
          back: flat ? [0.12, 0, 1] : seated ? [0.15, 1, 0.1] : [1, 0, 0.35],
        };
      });
  const hip: P3 = [F ? 9.2 : 9, hipY, -0.5];
  const inCar = seated && !!o.floorCm;
  const kneeY = inCar ? hipY + 1 : seated ? (o.hang ? hipY - 0.5 : Math.min(hipY - 0.5, 54)) : 50.5;
  const knee: P3 = seated ? [12, kneeY, Math.sqrt(Math.max(100, 43 * 43 - (hipY - kneeY) ** 2))] : [10, 50.5, 1];
  const heel = (o.floorCm ?? 0) + 10.5;
  const ankle: P3 = inCar ? [12.5, heel, knee[2] + Math.sqrt(Math.max(0, 42 * 42 - (kneeY - heel) ** 2))] : seated ? [12.5, Math.max(9.5, kneeY - 43), knee[2] + 1.5] : [10.8, 9.5, -2.2];
  /** Each leg on its own side (like the arms), and how far its toes point down and out, radians. */
  const legs2: { s: number; knee: P3; ankle: P3; point: number; out: number }[] = side
    ? [
        // The lower one straight along the floor, the other on top of it, a little in front.
        { s: -1, knee: [10.4, 51.5, 6], ankle: [12.4, 9.5, -3], point: 0.5, out: -0.1 },
        { s: 1, knee: [3.2, 52.5, 11], ankle: [-1.2, 11.5, 1], point: 0.55, out: -0.05 },
      ]
    : [-1, 1].map((s) =>
        flat ? { s, knee: [11, 50.6, 0.5 + (s > 0 ? 1.6 : 0)] as P3, ankle: [s > 0 ? 14 : 13, 9.5, -5] as P3, point: 0.35, out: 0.42 } : { s, knee, ankle, point: inCar ? -0.4 : 0, out: 0.14 },
      );

  // Torso under the clothes.
  const neckR = F ? 4.4 : 5.4;
  const torso = (x: number, y: number, z: number): number => {
    let d = ell(x, y - 126, z + 0.8, F ? 13.4 : 15.4, 21, F ? 9.4 : 10.8);
    d = smin(d, ell(x, y - 107, z - 0.2, F ? 11.6 : 13.8, 14, F ? 8.8 : 10), 6);
    d = smin(d, ell(x, y - 95, z + 0.8, F ? 16.2 : 15.2, 11, F ? 10.6 : 10.4), 6);
    d = smin(d, limb(x, y, z, [3, 152, -3.4], [shoulder[0] - 2, 142.6, -2.2], 3.6, 4.2), 5);
    // Collarbones and the base of the neck.
    d = smin(d, ell(x, y - 142, z + 1.6, F ? 11 : 12.5, 6.5, F ? 7 : 7.8), 4);
    d = smin(d, limb(x, y, z, [0, 138, -2], [0, 156, -3.1], neckR, neckR), 3.4);
    if (F) d = smin(d, ell(x - 5.6, y - 127, z - 5.6, 6.6, 6.6, 5.2), 6);
    else d = smin(d, ell(x - 5.5, y - 132, z - 5.2, 8.6, 7, 4.4), 6);
    return smin(d, ell(x - 7, y - 134, z + 7.4, 7, 9, 3.4), 4);
  };
  const long = o.top !== 'tee';
  const loose = o.top === 'sweater' ? 1.5 : o.top === 'shirt' ? 1.1 : 0.8;
  const hem = (o.top === 'shirt' ? 90 : 91.5) + up;
  const collar = o.top === 'shirt' ? 0.2 : Math.min(1.8, 0.75 + 0.35 * o.grain);

  const sleeveOf = (arm: Arm, x: number, y: number, z: number): number => {
    const { shoulder } = arm;
    const e = arm.elbow;
    const w = arm.wrist;
    const bulk = F ? 0.85 : 1;
    // Sleeves: creases gather at the elbow and the cuff.
    const nearElbow = Math.exp(-(((y - e[1]) ** 2 + (z - e[2]) ** 2 + (x - e[0]) ** 2) / 60));
    const crease = (0.28 + nearElbow * 0.75) * noise(arm.s * x * 0.2, y * 0.42 + z * 0.3, 3 + z * 0.12);
    let sleeve = limb(x, y, z, shoulder, e, 5.3 * bulk + loose * 0.55, 4.6 * bulk + loose * 0.8);
    if (long) sleeve = smin(sleeve, limb(x, y, z, e, w, 4.5 * bulk + loose * 0.75, 3 * bulk + loose * 0.55), 2);
    sleeve -= crease;
    if (long) {
      // Cuffed at the wrist.
      const along = dot(sub([x, y, z], e), norm(sub(w, e))) - len(sub(w, e));
      if (along > -8) sleeve = Math.max(sleeve, along - 0.6);
    } else {
      const dir = norm(sub(e, shoulder));
      sleeve = smax(sleeve, dot(sub([x, y, z], shoulder), dir) - 20, 0.6);
    }
    return sleeve;
  };
  const top = (px: number, py: number, z: number): number => {
    const [sx, y] = side ? unbent(px, py) : [px, py];
    const x = Math.abs(sx);
    const ty = y - up;
    // Cloth hangs off the chest: looser towards the waist, with folds that run down and round.
    const low = step(130, 100, ty);
    const fold =
      0.42 * low * noise(sx * 0.16, ty * 0.05, z * 0.16 + 9) + 0.3 * noise(sx * 0.3 + ty * 0.1, ty * 0.12, z * 0.3) + (seated ? 0.7 * step(112, 98, ty) * Math.sin(ty * 0.85 + noise(sx * 0.12, 1, z * 0.12) * 3) : 0);
    let d = torso(x, ty, z) - loose - low * (F ? 0.7 : 1) - fold;
    if (!side) d = smin(d, sleeveOf(arms[sx < 0 ? 0 : 1]!, x, y, z), 4);
    // Sitting, the front rides up over the lap.
    d = smax(d, hem + (seated ? 13 * step(-10, 1, z) : 0) - y, 0.7);
    // Neck opening, with its band; a shirt's is open at the throat.
    // Round the back a shirt goes on up under its collar, close to the neck: any thinner there and
    // it would have holes that show the skin.
    const nape = o.top === 'shirt' ? step(2, -3, z) : 0;
    const off = Math.hypot(x, z + 2.4) - neckR;
    const ring = off - 0.75 + 2.4 * nape;
    const slope = ty - 149.2 + (z + 2.4) * 0.3 - 1.6 * nape * step(2.6, 1, off);
    d = smax(d, -Math.max(ring, -slope - 4), 0.4);
    d = smax(d, slope, 0.6);
    if (o.top === 'shirt') d = smax(d, -Math.max((x - (ty - 141.5) * 0.36) * 0.9, -z), 0.3);
    else d = smin(d, Math.hypot(ring - 0.35, (slope + 0.2) * 0.75) - collar, 0.9);
    // Propped up, an arm reaches past the neck: it's put on after that is cut out.
    if (side) for (const arm of arms) d = smin(d, sleeveOf(arm, arm.s * px, py, z), 3.5);
    return d;
  };

  const armX = Math.max(...arms.map((a) => Math.max(a.elbow[0], a.wrist[0]))) + 9;
  const zMin = Math.min(-19, ...arms.map((a) => a.elbow[2] - 9));
  const topZ = Math.max(19, long ? Math.max(...arms.map((a) => a.wrist[2])) + 8 : 0, ...arms.map((a) => a.elbow[2] + 9));
  const buttons = o.top === 'shirt';
  const topB: Bounds = side
    ? [-SIDE_CM - 2, hem - 6, -20, bent([shoulder[0] + 9, 150, 0])[0] + 4, Math.max(...arms.map((a) => Math.max(a.elbow[1], a.wrist[1]))) + 9, 32]
    : [-armX, Math.min(hem, long ? Math.min(...arms.map((a) => a.wrist[1])) : hem) - 7, zMin, armX, 159 + up, topZ];
  yield {
    kind: 'top',
    geometry: sculpt(top, topB, cell, 0.01, (px, py, z, c) => {
      const [x, y] = side ? unbent(px, py) : [px, py];
      // Knit bands and seams a touch darker; a placket down a shirt.
      const ty = y - up;
      let k = 1 + 0.05 * noise(x * 0.5, y * 0.5, z * 0.5);
      if (ty - hem + up < 3.5 && Math.hypot(x, z) < 22 && o.top === 'sweater') k *= 0.88;
      if (buttons && z > 5 && ty < 148) k *= 1 - 0.3 * Math.exp(-(((x - 1.7) / 0.45) ** 2));
      c[0] = c[1] = c[2] = k;
    }),
  };

  if (buttons) {
    // (All of this is above where the back bends.)
    const onTorso = (g: Geometry): Geometry => {
      if (!side) return g;
      const o = bent([0, 140, 0]);
      return place(g, [[COS, -SIN, 0], [SIN, COS, 0], [0, 0, 1]], [(o[0] - SIN * 140) / 100, (o[1] - COS * 140) / 100, 0], false);
    };
    yield {
      kind: 'skin',
      geometry: onTorso(sculpt((x, y, z) => Math.max(torso(Math.abs(x), y - up, z) + 0.15, y - up - 151, 139 - y + up, Math.abs(x) - 3.6, 0.5 - z), [-7, 138 + up, -2, 7, 152 + up, 13], cell * 0.8, 0.01, (_x, _y, _z, c) => {
        c[0] = o.skin[0];
        c[1] = o.skin[1];
        c[2] = o.skin[2];
      })),
    };
    // The collar: up from the band, folded over, and out and down over the shirt; its two leaves
    // part at the throat and spread to a point on either side of the chest.
    const leaf = (sx: number, y: number, z: number): number => {
      const x = Math.abs(sx);
      const ty = y - up;
      const r = Math.hypot(x, z + 2.4);
      const s = ty - 151.4 + (z + 2.4) * 0.34;
      // How far down the leaf from the fold: a narrow fall round the back, longer at the front,
      // where it runs out over the collarbones.
      const front = step(0, 6.5, z);
      const fall = 1.3 - s + Math.max(0, r - neckR - 1.7) * 0.45 * front;
      // The front edge runs down and outwards; the lower edge climbs away from the point they make.
      const inner = 0.7 + Math.max(0, fall) * 0.62;
      const length = 3.8 + (4.3 - Math.max(0, x - inner) * 0.75) * front;
      const rough = Math.max(s - 1.3, fall - length);
      if (rough > 2) return rough * 0.6;
      // Round the back it slopes out from the neck; at the front it lies on the shirt, a little
      // clear of it, its edge turned out.
      const round = r - neckR - 1.15 - Math.max(0, 0.9 - s) * 0.5;
      const lying = smin(torso(x, ty, z) - loose, r - neckR - 1.05, 1.6) - 0.1 - 0.65 * step(0.3, 2.6, fall) - 0.3 * step(length - 2, length, fall);
      const off = round + (lying - round) * front;
      // Filled in under the fold, down to the band inside; below that a leaf of cloth.
      const under = Math.min(Math.max(neckR + 0.35 - r, -1.4 - s), -0.4 - off);
      let d = smax(off - 0.4, under, 0.2);
      d = smax(d, s - 1.3, 0.8);
      d = smax(d, fall - length, 0.35);
      if (z > 0) d = smax(d, (inner - x) * 0.85, 0.3);
      return d * 0.8;
    };
    yield { kind: 'top', geometry: onTorso(sculpt(leaf, [-13, 138 + up, -14, 13, 158 + up, 15], Math.min(0.36, cell * 0.36), 0.01)) };
  }

  // Bare arms under short sleeves.
  if (!long) {
    for (const a of arms) {
      const { shoulder } = a;
      const m = (x: number, y: number, z: number): number => {
        const b = F ? 0.82 : 1;
        const mid = add(a.elbow, sub(a.wrist, a.elbow), 0.28);
        let d = limb(x, y, z, shoulder, a.elbow, 4.9 * b, 4.1 * b);
        d = smin(d, limb(x, y, z, a.elbow, mid, 4 * b, 4.15 * b), 1.5);
        return smin(d, limb(x, y, z, mid, a.wrist, 4.1 * b, 2.6 * b), 2);
      };
      const lo = [0, 1, 2].map((k) => Math.min(shoulder[k]!, a.elbow[k]!, a.wrist[k]!) - 7);
      const hi = [0, 1, 2].map((k) => Math.max(shoulder[k]!, a.elbow[k]!, a.wrist[k]!) + 7);
      const g = sculpt(m, [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!], cell * 0.8, 0.01, (_x, _y, _z, c) => {
        c[0] = o.skin[0];
        c[1] = o.skin[1];
        c[2] = o.skin[2];
      });
      yield { kind: 'skin', geometry: a.s < 0 ? place(g, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0], true) : g };
    }
  }

  // Hands, in line with the forearm (resting flat when they sit or lie).
  const hand = sculpt(handSdf(seated || !!o.lie, side || o.wheel, o.wheel), [o.wheel ? -8.5 : -6, -18.5, -5.2, 3.4, 4.5, o.wheel ? 10.5 : 6.8], fine, F ? 0.0088 : 0.0098, (x, y, z, c) => {
    const knuckle = Math.exp(-(((y + 8.9) / 0.8) ** 2)) * step(0, 1, x);
    c[0] = o.skin[0] * (1 - knuckle * 0.06);
    c[1] = o.skin[1] * (1 - knuckle * 0.18);
    c[2] = o.skin[2] * (1 - knuckle * 0.2);
    void z;
  });
  for (const a of arms) {
    const { fingers: down, back } = a;
    const y: P3 = [-down[0], -down[1], -down[2]];
    const x = norm(add(back, y, -dot(back, y)));
    const z = cross(x, y);
    const at = add(a.wrist, down, -0.5);
    // Worked out for their left hand, then mirrored across the body.
    const g = place(hand, [x, y, z], [at[0] / 100, at[1] / 100, at[2] / 100], false);
    yield { kind: 'skin', geometry: a.s < 0 ? place(g, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0], true) : g };
  }

  // Trousers: hips and two legs, creased at the hip, behind the knee and over the shoe.
  const legs = (sx: number, y: number, z: number): number => {
    const x = Math.abs(sx);
    let d: number;
    const ty = y - up;
    d = ell(x, ty - 95, z + 0.8, F ? 16.7 : 15.7, 10.5, F ? 11 : 10.8);
    d = smin(d, ell(x - 7.5, ty - 91, z + 5.6, 8, 8, 6.6), 4);
    const t = F ? 0.94 : 1;
    for (const l of legs2) {
      // (Side by side, only the leg on this side matters.)
      if (!side && l.s < 0 !== sx < 0) continue;
      const { knee, ankle } = l;
      const lx = side ? l.s * sx : x;
      const bend = Math.exp(-((y - knee[1]) ** 2 + (z - knee[2]) ** 2) / 90);
      const cuff = step(ankle[1] + 14, ankle[1], y);
      const crease = (0.25 + bend * 0.25 + cuff * 0.8) * noise(sx * 0.16 + 5, y * 0.34 + (seated ? z * 0.2 : 0), z * 0.17);
      let leg = limb(lx, y, z, hip, knee, 9.3 * t, 6.9 * t);
      leg = smin(leg, limb(lx, y, z, knee, ankle, 6.6 * t, F ? 5 : 5.6), seated ? 5 : 2);
      leg = smin(leg, limb(lx, y, z, inCar ? add(add(knee, sub(ankle, knee), 0.17), [0, -1.6, -1.2]) : add(knee, [0, -7, -2]), inCar ? add(add(knee, sub(ankle, knee), 0.48), [0, -1.9, -1.4]) : add(knee, [0, -20, -2.4]), 5.6 * t, 5 * t), 3);
      leg -= crease;
      // Two cut to length on their own.
      if (side) leg = smax(leg, ankle[1] - 3.6 - y, 0.5);
      d = smin(d, leg, side ? 1.6 : 3.5);
    }
    // Front crease of the lap.
    if (seated) d += 0.5 * Math.exp(-(((z - 9) / 1.6) ** 2)) * step(hipY + 2, hipY + 8, y);
    if (!side) d = smax(d, ankle[1] - 3.6 - y, 0.5);
    // Tucked in under the top.
    d += 1.6 * step(88, 95, ty);
    return smax(d, ty - 100, 0.8);
  };
  const legZ = Math.max(17, ...legs2.map((l) => Math.max(l.knee[2], inCar ? l.ankle[2] : 0) + 12));
  yield {
    kind: 'trousers',
    geometry: sculpt(legs, [-23, ankle[1] - 6, -20, 23, 105 + up, legZ], cell, 0.01, (x, y, z, c) => {
      const k = 1 + 0.06 * noise(x * 0.4, y * 0.4, z * 0.4) - 0.22 * Math.exp(-(((Math.abs(x) - 0.2) / 0.35) ** 2)) * (z > 0 ? 1 : 0.6) * step(80 + up, 90 + up, y);
      c[0] = c[1] = c[2] = k;
    }),
  };

  // Shoes: a rounded upper on a sole, turned out a little.
  const shoe = (x: number, y: number, z: number): number => {
    const w = 1 + 0.1 * Math.sin((z + 6) * 0.17);
    let d = limb(x / w, (y - 0.4) * 1.05, z, [0, 4.2, -4.2], [0.3, 3.1, 14.5], 3.9, 3.3);
    d = smin(d, limb(x, y, z, [0, 5, -3], [0, 9.5, -2.4], 4, 4.1), 2.4);
    d = smin(d, limb(x, y, z, [0, 7.4, 0], [0.2, 4.4, 8.6], 3.1, 2.8), 2);
    d = smax(d, y - 10.2, 0.5);
    // Laces.
    if (z > 1 && z < 9 && y > 5) d -= 0.22 * Math.max(0, Math.sin(z * 2.6)) * step(2.4, 1.6, Math.abs(x));
    const sole = Math.max(limb(x / (w * 1.04), y * 0.4, z, [0, 0.4, -4.4], [0.3, 0.4, 14.8], 3.9, 3.45), Math.abs(y - 1.3) - 1.3);
    return smin(d, sole, 0.25);
  };
  const g = sculpt(shoe, [-6, -0.8, -10, 6, 11.6, 20], fine * 1.5, 0.01, (_x, y, _z, c) => {
    const k = y < 2.5 ? 2.6 : 1;
    c[0] = c[1] = c[2] = k;
  });
  for (const l of legs2) {
    // Turned out a little; lying down, the toes point away as well.
    const so = Math.sin(l.out);
    const co = Math.cos(l.out);
    const sp = Math.sin(l.point);
    const cp = Math.cos(l.point);
    const ax: Axes = [[co, 0, -so], [so * sp, cp, co * sp], [so * cp, -sp, co * cp]];
    const at = add(l.ankle, ax[1], -9.5);
    const shoe = place(g, ax, [at[0] / 100, at[1] / 100, (at[2] + 2.4) / 100], false);
    yield { kind: 'shoes', geometry: l.s < 0 ? place(shoe, UPRIGHT, [0, 0, 0], true) : shoe };
  }
}

// ---- A whole person -------------------------------------------------------------------------

/** Where the head's middle (between the eyes) is, cm, and how it's turned: the pose moves it, not reshapes it. */
export function headAt({ seatCm, lie }: Pick<Look, 'seatCm' | 'lie'>): { at: P3; axes: Axes } {
  if (!lie) return { at: [0, seatCm === undefined ? HEAD_Y : seatCm + 7 - 94 + HEAD_Y, 1.5], axes: UPRIGHT };
  const h = lie === 'back' ? { at: [0, HEAD_Y, 0.4] as P3, axes: UPRIGHT } : sideHead();
  const { axes, at, mirror } = laid(lie);
  const turn = (p: P3): P3 => [0, 1, 2].map((k) => axes[0][k]! * (mirror ? -p[0] : p[0]) + axes[1][k]! * p[1] + axes[2][k]! * p[2]) as unknown as P3;
  const y = turn(h.axes[1]);
  const z = turn(h.axes[2]);
  return { at: add(turn(h.at), at, 100), axes: [cross(y, z), y, z] };
}
/** The head's shapes, moved to where the head is. */
export const onNeck = (g: Geometry, pose: Pick<Look, 'seatCm' | 'lie'>): Geometry => {
  const { at, axes } = headAt(pose);
  return place(g, axes, [at[0] / 100, at[1] / 100, at[2] / 100], false);
};

/** The pose, as a name for it. */
export const poseKey = ({ seatCm, hang, wheel, floorCm, lie }: Pick<Look, 'seatCm' | 'hang' | 'wheel' | 'floorCm' | 'lie'>): string => `${seatCm ?? ''}${hang ? 'h' : ''}${wheel ? 'w' : ''}${floorCm ? `f${floorCm}` : ''}${lie ?? ''}`;

/** What each shape depends on, as a name for it. */
export function shapeKeys(o: Look): [string, string] {
  const { top, hair, iris, beard, hairColor, skin, female, grain } = o;
  return [`head ${JSON.stringify([hair, iris, beard, hairColor, skin, female, grain])}`, `body ${JSON.stringify([poseKey(o), top, skin, female, grain])}`];
}

/** A person's shapes, the head's relative to `headAt`, made on the spot (see people.ts for the ones that are shown). */
export const humanPartsNow = (o: Look): { head: Part[]; body: Part[] } => ({ head: [...headParts(o)], body: [...bodyParts(o)] });

// ---- Who looks like what --------------------------------------------------------------------

const lin = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)) as unknown as RGB;
};
const SKIN = ['#bf8a68', '#b47e5a', '#a56d49', '#7d4c33', '#54321f', '#c99578'].map(lin);
const HAIR = ['#1a1412', '#3a261a', '#5e3f28', '#8c6b45', '#241c19', '#6e3a22'].map(lin);
const IRIS = ['#4a2f1c', '#5a3d22', '#5f7d92', '#5e7050', '#3a2416'].map(lin);

/** A lasting look for each person: the same id always gives the same face, hair and cut. */
export function lookOf(id: string, female: boolean, pose: Pick<Look, 'seatCm' | 'hang' | 'wheel' | 'floorCm' | 'lie'>, grain: number): Look {
  const h = [...id].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7);
  const pick = <T>(list: readonly T[], shift: number): T => list[(Math.imul(h ^ (h >>> 15), 2654435761) >>> shift) % list.length]!;
  const skinAt = (Math.imul(h ^ (h >>> 15), 2654435761) >>> 3) % SKIN.length;
  const dark = skinAt === 3 || skinAt === 4;
  return {
    female,
    hair: female ? pick(['long', 'bob', 'bun', dark ? 'curly' : 'long'] as const, 7) : pick(dark ? (['buzz', 'curly', 'buzz', 'short'] as const) : (['short', 'side', 'short', 'curly'] as const), 7),
    top: pick(['shirt', 'sweater', 'tee', 'sweater'] as const, 11),
    beard: !female && pick([true, false, false], 17),
    skin: SKIN[skinAt]!,
    hairColor: dark ? HAIR[0]! : pick(HAIR, 13),
    iris: dark ? IRIS[0]! : pick(IRIS, 19),
    ...pose,
    grain,
  };
}
