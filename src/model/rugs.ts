// Rugs: a colour and a woven pattern. The same picture is laid on the plan and on the floor in the
// camera view, so what's picked is what's seen in both.
import { libraryItem } from '../library/items';
import type { Item } from './types';

export const RUG_PATTERNS = [
  ['plain', 'Solid'],
  ['border', 'Border'],
  ['stripes', 'Stripes'],
  ['checks', 'Checks'],
  ['diamonds', 'Diamonds'],
  ['persian', 'Persian'],
] as const;
export type RugPattern = (typeof RUG_PATTERNS)[number][0];

export const DEFAULT_RUG_COLOR = '#b7a58c';
export const RUG_COLORS: readonly (readonly [string, string])[] = [
  [DEFAULT_RUG_COLOR, 'Beige'],
  ['#e6dcc8', 'Cream'],
  ['#8b8d90', 'Grey'],
  ['#33363a', 'Charcoal'],
  ['#8e2f2b', 'Red'],
  ['#b5654a', 'Terracotta'],
  ['#c2963f', 'Mustard'],
  ['#7d8f78', 'Sage'],
  ['#2f5d50', 'Forest green'],
  ['#3f6284', 'Blue'],
  ['#2c3e5c', 'Navy'],
];

export const isRug = (i: Item | undefined): boolean => libraryItem(i?.catalogId)?.style === 'rug';
export const rugOf = (i: Item): { pattern: RugPattern; color: string } => ({ pattern: i.rug?.pattern ?? 'border', color: i.rug?.color ?? DEFAULT_RUG_COLOR });

export type C3 = readonly [number, number, number];
export const rgb = (hex: string): C3 => {
  const n = parseInt(hex.slice(1), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mix = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The yarns: the picked colour, one that stands out from it, and a dark one for outlines. */
function yarns(hex: string): [C3, C3, C3] {
  const a = rgb(hex);
  const light = (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) / 255;
  return [a, light > 0.52 ? mix(a, [58, 48, 42], 0.55) : mix(a, [236, 225, 202], 0.78), mix(a, [22, 18, 20], light > 0.52 ? 0.78 : 0.62)];
}

/** Repeats a pattern a whole number of times over `len`, about every `cm`. */
const fit = (len: number, cm: number) => len / Math.max(1, Math.round(len / cm));

export interface RugPicture {
  width: number;
  height: number;
  /** RGBA, from the top left as seen on the plan. */
  data: Uint8ClampedArray;
}

/** The rug from above, `w` × `d` cm, at up to `maxPx` along its longer side. */
export function rugPicture({ pattern, color }: { pattern: RugPattern; color: string }, w: number, d: number, maxPx = 640): RugPicture {
  const scale = Math.min(2.5, maxPx / Math.max(w, d));
  const width = Math.max(4, Math.round(w * scale));
  const height = Math.max(4, Math.round(d * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  const [main, bright, dark] = yarns(color);
  const soft = 1.3 / scale;
  /** 1 where `v` (cm, negative inside) is inside, blended over a pixel. */
  const fill = (v: number) => Math.min(1, Math.max(0, 0.5 - v / soft));
  /** A line `wide` cm wide along v = 0. */
  const line = (v: number, wide: number) => fill(Math.abs(v) - wide / 2);
  const short = Math.min(w, d);
  const long = Math.max(w, d);
  const u = Math.min(1.4, Math.max(0.35, short / 200));
  const per = { sx: fit(w, 26), sy: fit(d, 26), dx: fit(w, 42), dy: fit(d, 58), st: fit(long, 46) };
  const cell = (v: number, p: number) => v - Math.round(v / p) * p;

  /** How much of the bright and of the dark yarn shows: x and y across the short and long side, from the middle. */
  const at = (x: number, y: number, edge: number, ends: number): [number, number] => {
    switch (pattern) {
      case 'plain':
        return [0, 0.35 * fill(edge - 1.6)];
      case 'border':
        return [fill(Math.abs(edge - 13 * u) - 4 * u), Math.max(0.35 * fill(edge - 1.6), 0.8 * line(edge - 20 * u, 1.2))];
      case 'stripes': {
        const s = Math.abs(cell(y, per.st));
        return [Math.max(fill(s - 7), line(s - 15, 2.2)), Math.max(0.35 * fill(edge - 1.6), line(s - 11, 1.4))];
      }
      case 'checks': {
        const [px, py] = w > d ? [per.sy, per.sx] : [per.sx, per.sy];
        // How far it is to the nearest line between squares, one sign on the light ones.
        const a = (Math.asin(Math.sin((Math.PI * (x + (w > d ? d : w) / 2)) / px)) * px) / Math.PI;
        const b = (Math.asin(Math.sin((Math.PI * (y + (w > d ? w : d) / 2)) / py)) * py) / Math.PI;
        return [fill(-Math.sign(a * b) * Math.min(Math.abs(a), Math.abs(b))), 0.35 * fill(edge - 1.6)];
      }
      case 'diamonds': {
        const [px, py] = w > d ? [fit(d, 42), fit(w, 58)] : [per.dx, per.dy];
        const k = Math.abs(cell(x, px)) / px + Math.abs(cell(y, py)) / py;
        const cm = px * 0.8;
        return [Math.max(line((k - 0.5) * cm, 2.6), fill((k - 0.09) * cm)), Math.max(0.35 * fill(edge - 1.6), line((k - 0.3) * cm, 1.1) * 0.7)];
      }
      case 'persian': {
        // Knotted fringe at both ends.
        const fringe = 5 * u;
        if (ends < fringe) return [0.85 + 0.15 * Math.sin(x * 3), ends < fringe * 0.86 ? 0.5 * line(cell(x, 1.8), 0.7) : 0.3];
        const e = Math.min(edge, ends - fringe);
        const band = 27 * u;
        if (e < band) {
          // Guard stripes with a row of rosettes between them.
          const p = fit((edge < ends - fringe ? long - fringe * 2 : short) - band, 17 * u);
          const run = cell(edge < ends - fringe ? y : x, p);
          const off = e - band / 2;
          const r = Math.hypot(run, off);
          const petals = 4.4 * u * (1 + 0.24 * Math.cos(6 * Math.atan2(off, run)));
          const leaf = Math.abs(Math.abs(run) - p / 2) * 0.9 + Math.abs(off) * 0.8 - 3.2 * u;
          return [Math.max(fill(r - petals) * (1 - fill(r - 1.7 * u)), fill(leaf) * 0.8, line(e - 4 * u, 1.5 * u), line(e - band + 4 * u, 1.5 * u)), Math.max(0, 1 - 1.1 * Math.max(fill(r - petals), fill(leaf), line(e - 4 * u, 2.2 * u), line(e - band + 4 * u, 2.2 * u)))];
        }
        const fx = short / 2 - band;
        const fy = long / 2 - band - fringe;
        // A medallion in the middle and a quarter of one in each corner, with scalloped edges.
        const star = (mx: number, my: number, size: number) => {
          const nx = mx / (fx * size);
          const ny = my / (fy * size);
          return (Math.hypot(nx, ny) - 1 - 0.09 * Math.cos(8 * Math.atan2(ny, nx))) * fx * size;
        };
        const m = star(x, y, 0.62);
        const c = star(fx - Math.abs(x), fy - Math.abs(y), 0.42);
        const s = Math.min(m, c);
        // Small flowers over the field.
        const q = 15 * u;
        const row = Math.round(y / q);
        const gx = cell(x + (row % 2 ? q / 2 : 0), q);
        const gy = y - row * q;
        const flower = Math.hypot(gx, gy) - 2.5 * u * (1 + 0.35 * Math.cos(4 * Math.atan2(gy, gx)));
        const inner = m < 0 ? Math.hypot(x / fx, y / fy) : 9;
        const heart = star(x, y, 0.2);
        const bright2 = Math.max(line(s, 2 * u), s > 3 * u ? fill(flower) * 0.85 : 0, m < 0 ? line(star(x, y, 0.42), 1.8 * u) : 0, fill(heart) * (1 - fill(star(x, y, 0.11))), m < 0 && inner > 0.24 && inner < 0.4 ? fill(flower) : 0);
        return [bright2, Math.max(0, (s < 0 ? 0.82 * fill(s + 1.5 * u) : 0) - bright2)];
      }
    }
  };
  for (let j = 0; j < height; j++) {
    const y = ((j + 0.5) / height - 0.5) * d;
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) / width - 0.5) * w;
      const ex = w / 2 - Math.abs(x);
      const ey = d / 2 - Math.abs(y);
      const [b, k] = w > d ? at(y, x, pattern === 'persian' ? ey : Math.min(ex, ey), ex) : at(x, y, pattern === 'persian' ? ex : Math.min(ex, ey), ey);
      // The pile: every knot a touch lighter or darker.
      const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
      const pile = 0.93 + 0.11 * (n - Math.floor(n));
      const o = (j * width + i) * 4;
      for (let q = 0; q < 3; q++) {
        const v = main[q]! + (bright[q]! - main[q]!) * b;
        data[o + q] = (v + (dark[q]! - v) * k) * pile;
      }
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}
