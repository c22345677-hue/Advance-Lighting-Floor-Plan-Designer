// Backdrops: a bar between two light stands with a roll of paper on it that hangs down and runs out
// over the floor, towards the bottom of the plan before it's turned. It has a colour and maybe a painted pattern. Unlike a goal post it carries nothing else.
import { mix, rgb, type C3 } from './rugs';
import type { Item } from './types';

export const BACKDROP_ID = 'generic.grip.backdrop';
export const isBackdrop = (i: Item | undefined): boolean => i?.catalogId === BACKDROP_ID;

export const BACKDROP_PATTERNS = [
  ['plain', 'Solid'],
  ['canvas', 'Painted canvas'],
  ['concrete', 'Concrete'],
  ['brick', 'Brick'],
  ['wood', 'Wood planks'],
  ['glow', 'Soft glow'],
] as const;
export type BackdropPattern = (typeof BACKDROP_PATTERNS)[number][0];

export const CHROMA_GREEN = '#00b140';
export const CHROMA_BLUE = '#0047bb';
const DEFAULT_COLOR = '#a9acae';
export const BACKDROP_COLORS: readonly (readonly [string, string])[] = [
  [CHROMA_GREEN, 'Chroma green'],
  [CHROMA_BLUE, 'Chroma blue'],
  ['#f4f4f1', 'White'],
  ['#d3d5d6', 'Light grey'],
  [DEFAULT_COLOR, 'Grey'],
  ['#5b5f64', 'Dark grey'],
  ['#1b1c1e', 'Black'],
  ['#d9c7a6', 'Beige'],
  ['#7a5c43', 'Brown'],
  ['#7d8f78', 'Sage'],
  ['#8fb3cf', 'Sky blue'],
  ['#2c3e5c', 'Navy'],
  ['#d9a3a0', 'Pink'],
  ['#7a2530', 'Burgundy'],
  ['#c2963f', 'Mustard'],
];

/** Width of the paper, height of the bar and paper out on the floor: what can be set, cm. */
export const PAPER_CM = [135, 900] as const;
export const BAR_HEIGHT_CM = [150, 400] as const;
export const SWEEP_CM = [0, 400] as const;
const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

export interface Backdrop {
  pattern: BackdropPattern;
  color: string;
  /** Paper on the bar (else only the stands and the bar). */
  paper: boolean;
  /** Width of the paper, height of the bar, and how far the paper runs out over the floor. */
  w: number;
  h: number;
  sweep: number;
}
export const backdropOf = (i: Item): Backdrop => ({
  pattern: i.backdrop?.pattern ?? 'plain',
  color: i.backdrop?.color ?? DEFAULT_COLOR,
  paper: !i.backdrop?.bare,
  w: within(i.sizeCm?.w || 272, PAPER_CM),
  h: within(Number(i.grip?.heightCm) || 300, BAR_HEIGHT_CM),
  sweep: within(i.backdrop?.sweepCm ?? 100, SWEEP_CM),
});

/** How far the bar sticks out past the paper at each end, to the middle of the stand (a 2.72 m roll goes on a 3 m bar). */
export const BAR_PAST_CM = 14;
/** Radius of the roll on the bar. */
export const ROLL_CM = 5;
/** Where the stands are along the bar, from its middle: one at each end, and more between when it's long. */
export function barStands(w: number): number[] {
  const half = w / 2 + BAR_PAST_CM;
  const spans = Math.ceil((half * 2) / 420);
  return Array.from({ length: spans + 1 }, (_, k) => -half + (k * half * 2) / spans);
}

/** A key colour, plain: a screen to shoot against. */
export const isChroma = (i: Item): boolean => {
  if (!isBackdrop(i)) return false;
  const { pattern, color, paper } = backdropOf(i);
  return paper && pattern === 'plain' && (color === CHROMA_GREEN || color === CHROMA_BLUE);
};

export function backdropName(i: Item): string {
  const { pattern, color, w } = backdropOf(i);
  const named = BACKDROP_COLORS.find(([c]) => c === color)?.[1] ?? 'custom colour';
  return `Backdrop roll ${+(w / 100).toFixed(2)} m, ${pattern === 'plain' ? '' : `${BACKDROP_PATTERNS.find(([p]) => p === pattern)![1].toLowerCase()}, `}${named.toLowerCase()}`;
}

// ---- Pictures ---------------------------------------------------------------------------------

/** The patterns repeat after this many cm, both ways, without a seam. */
export const REPEAT_CM = 512;

const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Noise worked out for a whole picture at once (`px` cm per pixel): far quicker than point by point. */
class Field {
  constructor(
    private width: number,
    private height: number,
    private px: number,
  ) {}
  /** Smooth noise, 0 to 1, with `n` × `m` bumps over one repeat; `by` times it is added to `to`. */
  noise(n: number, m: number, s: number, by = 1, to: Float32Array = new Float32Array(this.width * this.height)): Float32Array {
    const { width, height, px } = this;
    const g = new Float32Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) g[j * n + i] = hash(i, j, s);
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const left = new Int32Array(width);
    const right = new Int32Array(width);
    const part = new Float32Array(width);
    for (let i = 0; i < width; i++) {
      const u = (((i + 0.5) * px) / REPEAT_CM) * n;
      left[i] = Math.floor(u) % n;
      right[i] = (left[i]! + 1) % n;
      part[i] = smooth(u - Math.floor(u));
    }
    for (let j = 0, o = 0; j < height; j++) {
      const v = (((j + 0.5) * px) / REPEAT_CM) * m;
      const up = (Math.floor(v) % m) * n;
      const down = ((Math.floor(v) + 1) % m) * n;
      const fy = smooth(v - Math.floor(v));
      for (let i = 0; i < width; i++, o++) {
        const [a, b, fx] = [left[i]!, right[i]!, part[i]!];
        const top = g[up + a]! + (g[up + b]! - g[up + a]!) * fx;
        const low = g[down + a]! + (g[down + b]! - g[down + a]!) * fx;
        to[o] = to[o]! + by * (top + (low - top) * fy);
      }
    }
    return to;
  }
  /** Several sizes of it on top of each other, each half as strong. */
  cloud(n: number, octaves: number, s: number): Float32Array {
    const all = 2 - 2 ** (1 - octaves);
    let sum: Float32Array | undefined;
    for (let k = 0; k < octaves; k++) sum = this.noise(n * 2 ** k, n * 2 ** k, s + k, 0.5 ** k / all, sum);
    return sum!;
  }
}
const step = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface BackdropPicture {
  width: number;
  height: number;
  /** RGBA, from the top left as hung. */
  data: Uint8ClampedArray;
}

/** How light or dark a pattern is at a point: -1 (its dark tone) to 1 (the light one), for pixel `o`. */
function toneOf(pattern: BackdropPattern, w: number, h: number, width: number, height: number): (x: number, y: number, o: number) => number {
  const px = w / width;
  const f = new Field(width, height, px);
  const grain = (x: number, y: number, s: number) => hash(Math.floor(x / px), Math.floor(y / px), s) - 0.5;
  switch (pattern) {
    case 'plain':
      return () => 0;
    case 'canvas': {
      // Broad soft brush work, with the weave of the cloth.
      const [brush, dabs] = [f.cloud(3, 5, 1), f.noise(24, 24, 9)];
      return (x, y, o) => (brush[o]! - 0.5) * 2.4 + (dabs[o]! - 0.5) * 0.14 + grain(x, y, 3) * 0.08;
    }
    case 'concrete': {
      // Worn plaster: soft clouds of stain, old paint flaking off in ragged specks, a few long thin cracks.
      const [stains, specks, wear, lines, where] = [f.cloud(4, 6, 21), f.cloud(40, 4, 31), f.cloud(6, 4, 41), f.cloud(3, 7, 51), f.cloud(6, 3, 61)];
      return (_x, _y, o) => {
        const fine = specks[o]! - 0.5;
        const worn = wear[o]! - 0.5;
        const flakes = step(0.1, 0.17, fine + worn * 0.9) * 0.55;
        const bare = step(0.12, 0.2, -fine - worn * 0.7) * 0.3;
        const line = Math.abs(lines[o]! - 0.5) * 170;
        const crack = (1 - step(px * 0.3, px * 0.3 + 0.55, line)) * step(0.47, 0.56, where[o]!);
        return 0.1 + (stains[o]! - 0.5) * 1.7 + fine * 0.35 - flakes + bare - crack * 0.9;
      };
    }
    case 'brick': {
      const [rows, across] = [64, 22];
      const bh = REPEAT_CM / rows;
      const bw = REPEAT_CM / across;
      const [ragged, burnt] = [f.noise(128, 128, 71), f.cloud(48, 3, 91)];
      return (x, y, o) => {
        const r = Math.floor(y / bh);
        const off = x + (r % 2 ? bw / 2 : 0);
        const c = Math.floor(off / bw);
        const ex = bw / 2 - Math.abs(off - (c + 0.5) * bw);
        const ey = bh / 2 - Math.abs(y - (r + 0.5) * bh);
        const joint = 1 - step(0.35, 0.35 + Math.max(0.5, px), Math.min(ex, ey) + (ragged[o]! - 0.5) * 0.4);
        const one = (hash(c % across, r % rows, 81) - 0.5) * 0.7 + (burnt[o]! - 0.5) * 0.7 - 0.12;
        return one + (0.75 - one) * joint;
      };
    }
    case 'wood': {
      const planks = 32;
      const pw = REPEAT_CM / planks;
      const wave = f.noise(planks, 5, 101);
      const fibre = f.noise(256, 6, 111);
      return (x, _y, o) => {
        const c = Math.floor(x / pw);
        const own = c % planks;
        const edge = pw / 2 - Math.abs(x - (c + 0.5) * pw);
        const grained = Math.sin((x - c * pw + wave[o]! * 9) * 2.6) * 0.16 + (fibre[o]! - 0.5) * 0.7;
        return (hash(own, 7, 121) - 0.5) * 0.7 + grained - (1 - step(0.2, 0.2 + Math.max(0.5, px), edge)) * 1.1;
      };
    }
    case 'glow':
      return (x, y) => 0.75 - 1.5 * step(0, 1.1, Math.hypot((x - w / 2) / (w * 0.62), (y - h * 0.38) / (h * 0.62))) + grain(x, y, 5) * 0.03;
  }
}

/** Tones already worked out: another colour only paints them anew. */
const tones = new Map<string, Float32Array>();

/** `w` × `h` cm of the paper from its top left, `width` px wide. (The glow fills whatever size it's asked for.) */
export function backdropPicture({ pattern, color }: { pattern: BackdropPattern; color: string }, w: number, h: number, width: number): BackdropPicture {
  const height = Math.max(4, Math.round((width * h) / w));
  const px = w / width;
  const key = `${pattern} ${w} ${h} ${width}`;
  let tone = tones.get(key);
  if (!tone) {
    const at = toneOf(pattern, w, h, width, height);
    tone = new Float32Array(width * height);
    for (let j = 0, o = 0; j < height; j++) for (let i = 0; i < width; i++, o++) tone[o] = Math.min(1, Math.max(-1, at((i + 0.5) * px, (j + 0.5) * px, o)));
    if (tones.size > 12) tones.delete(tones.keys().next().value!);
    tones.set(key, tone);
  }
  const main = rgb(color);
  const light = mix(main, [255, 252, 245], 0.45);
  const dark = mix(main, [16, 15, 18], 0.62);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let k = 0, o = 0; k < tone.length; k++, o += 4) {
    const v = tone[k]!;
    const to: C3 = v < 0 ? dark : light;
    const t = Math.abs(v);
    for (let q = 0; q < 3; q++) data[o + q] = main[q]! + (to[q]! - main[q]!) * t;
    data[o + 3] = 255;
  }
  return { width, height, data };
}
