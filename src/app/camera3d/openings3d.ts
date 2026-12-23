// Models of doors and windows for the camera views, standing the way the plan draws them (a
// hinged door open at a right angle, a barn door slid half aside). Centimetres, the middle of
// the hole on the floor at the origin, x along the wall, +z the side doors open to and the
// outside of windows (up the plan when not turned).
import type { Opening } from '../../model/openings';
import { Kit, type Model, type Stuff } from './kit';
import type { P3 } from './sculpt';

const range = (n: number) => Array.from({ length: n }, (_, k) => k);

/** A frame of four bars round (x0…x1, y0…y1), `t` deep about `z`; `bar` is the sides' width. */
function rim(k: Kit, s: Stuff, [x0, x1]: [number, number], [y0, y1]: [number, number], z: number, t: number, bar: number, top = bar, bottom = bar, r = 0.4) {
  k.box(s, [x0 + bar / 2, (y0 + y1) / 2, z], [bar, y1 - y0, t], r);
  k.box(s, [x1 - bar / 2, (y0 + y1) / 2, z], [bar, y1 - y0, t], r);
  k.box(s, [(x0 + x1) / 2, y1 - top / 2, z], [x1 - x0 - bar * 2, top, t], r);
  k.box(s, [(x0 + x1) / 2, y0 + bottom / 2, z], [x1 - x0 - bar * 2, bottom, t], r);
}

const pane = (k: Kit, [x0, x1]: [number, number], [y0, y1]: [number, number], z: number) => k.box('pane', [(x0 + x1) / 2, (y0 + y1) / 2, z], [x1 - x0, y1 - y0, 0.6], 0);

/** The boards that line the hole, and the trim round it on both faces of the wall. */
function lining(k: Kit, s: Stuff, w: number, h0: number, h1: number, d: number, o: { trim?: number; faces?: number[]; board?: number } = {}) {
  const { trim = 7, faces = [1, -1], board = 2.2 } = o;
  const hw = w / 2;
  const deep = d + 1;
  for (const e of [-1, 1]) k.box(s, [e * (hw - board / 2), (h0 + h1) / 2, 0], [board, h1 - h0, deep], 0.2);
  k.box(s, [0, h1 - board / 2, 0], [w - board * 2, board, deep], 0.2);
  if (trim)
    for (const f of faces) {
      const z = f * (d / 2 + 0.8);
      // Two steps: a flat board and a bead along its outer edge.
      for (const e of [-1, 1]) {
        k.box(s, [e * (hw + trim / 2 - 0.8), (h0 + h1 + trim) / 2 - 0.4, z], [trim, h1 - h0 + trim - 0.8, 1.6], 0.4);
        k.box(s, [e * (hw + trim - 1.6), (h0 + h1 + trim) / 2 - 0.4, z + f * 0.9], [1.6, h1 - h0 + trim - 0.8, 1.4], 0.5);
      }
      k.box(s, [0, h1 + trim / 2 - 0.8, z], [w - 1.6, trim, 1.6], 0.4);
      k.box(s, [0, h1 + trim - 1.6, z + f * 0.9], [w + trim * 2 - 3, 1.6, 1.4], 0.5);
    }
}

/** A lever on its rose, on both faces of a leaf `t` thick; `dir`: which way it points. */
function lever(k: Kit, x: number, y: number, t: number, dir: number) {
  for (const f of [-1, 1]) {
    const z = (f * t) / 2;
    k.rod('steel', [x, y, z], [x, y, z + f * 0.8], 5.2, 5, 24);
    k.path('steel', [[x, y, z], [x, y, z + f * 5], [x + dir * 11.5, y, z + f * 5]], 1.9);
    // The keyhole below.
    k.rod('steel', [x, y - 8, z], [x, y - 8, z + f * 0.6], 3.6, 3.4, 20);
    k.box('black', [x, y - 8, z + f * 0.62], [0.5, 1.6, 0.2], 0);
  }
}

/** A panelled leaf from x = 0 (its hinges) to `w` (either sign), standing on the floor. */
function panelled(k: Kit, w: number, h: number, t = 4) {
  const s = Math.sign(w);
  const W = Math.abs(w);
  const y0 = 0.8;
  const stile = Math.min(11, W * 0.15);
  const x = (v: number) => s * v;
  const cols = W > 62 ? 2 : 1;
  const mull = cols > 1 ? 9 : 0;
  const colW = (W - stile * 2 - mull) / cols;
  const rails: [number, number][] = [[y0, y0 + 21], [84, 99], [h * 0.8 - 5, h * 0.8 + 5], [h - 11, h]];
  k.box('white', [x(W / 2), (y0 + h) / 2, 0], [W - 1, h - y0 - 1, t - 2.2], 0);
  for (const e of [stile / 2, W - stile / 2]) k.box('white', [x(e), (y0 + h) / 2, 0], [stile, h - y0, t], 0.3);
  if (mull) k.box('white', [x(W / 2), (y0 + h) / 2, 0], [mull, h - y0 - 2, t - 0.04], 0.3);
  for (const [a, b] of rails) k.box('white', [x(W / 2), (a + b) / 2, 0], [W - stile * 2 + 1, b - a, t - 0.02], 0.3);
  for (const c of range(cols))
    for (const r of range(3)) {
      const lo = rails[r]![1];
      const hi = rails[r + 1]![0];
      // The raised middle of the panel.
      k.box('white', [x(stile + colW / 2 + c * (colW + mull)), (lo + hi) / 2, 0], [colW - 6, hi - lo - 6, t - 0.9], 0.7);
    }
  for (const y of [22, h / 2, h - 20]) k.rod('steel', [0, y - 5, t / 2 + 0.3], [0, y + 5, t / 2 + 0.3], 1.5);
  lever(k, x(W - 6.5), 103, t, -s);
}

/** A sash with its glass: `cols` × `rows` panes. */
function sash(k: Kit, s: Stuff, xs: [number, number], ys: [number, number], z: number, o: { bar?: number; t?: number; cols?: number; rows?: number; bottom?: number } = {}) {
  const { bar = 4.5, t = 3.6, cols = 1, rows = 1, bottom = bar } = o;
  rim(k, s, xs, ys, z, t, bar, bar, bottom);
  const gx: [number, number] = [xs[0] + bar, xs[1] - bar];
  const gy: [number, number] = [ys[0] + bottom, ys[1] - bar];
  pane(k, [gx[0] - 0.5, gx[1] + 0.5], [gy[0] - 0.5, gy[1] + 0.5], z);
  // The strip that holds the glass in, inside and out.
  for (const f of [-1, 1]) rim(k, s, gx, gy, z + f * 0.8, 0.8, 0.9, 0.9, 0.9, 0.2);
  for (const c of range(cols - 1)) k.box(s, [gx[0] + ((gx[1] - gx[0]) * (c + 1)) / cols, (gy[0] + gy[1]) / 2, z], [2, gy[1] - gy[0], t * 0.62], 0.4);
  for (const r of range(rows - 1)) k.box(s, [(gx[0] + gx[1]) / 2, gy[0] + ((gy[1] - gy[0]) * (r + 1)) / rows, z], [gx[1] - gx[0], 2, t * 0.6], 0.4);
}

function door(k: Kit, style: string, w: number, h: number, d: number) {
  const hw = w / 2;
  const hd = d / 2;
  const B = 2.2;
  switch (style) {
    case 'double':
      lining(k, 'white', w, 0, h, d);
      for (const e of [-1, 1]) {
        k.group([e * (hw - B - 2), 0, hd + 0.4], [0, e * 90, 0], () => panelled(k, -e * (hw - B - 2.3), h - B - 0.4));
        k.box('white', [e * (hw - B - 0.6), (h - B) / 2, hd - 5], [1.2, h - B, 3], 0.2);
      }
      k.box('white', [0, h - B - 0.6, hd - 5], [w - B * 2, 1.2, 3], 0.2);
      k.box('darkWood', [0, 0.5, 0], [w - B * 2, 1, d], 0.4);
      return;
    case 'sliding': {
      // Glass, in a slim dark frame: two leaves that run past each other.
      rim(k, 'metal', [-hw, hw], [0, h], 0, Math.min(d + 1, 13), 4, 5, 2.4, 0.3);
      for (const z of [-2.6, 2.6]) {
        k.box('steel', [0, 2.7, z], [w - 8, 0.8, 0.7], 0.1);
        k.box('black', [0, h - 5.4, z], [w - 8, 0.8, 4.4], 0.1);
      }
      // What's left of the wall's thickness, plastered.
      lining(k, 'white', w, 0, h, d, { trim: 0, board: 0.6 });
      const leafW = (w - 8) * 0.53;
      const ys: [number, number] = [3.2, h - 5.2];
      const left: [number, number] = [-hw + 4, -hw + 4 + leafW];
      const right: [number, number] = [hw - 4 - leafW, hw - 4];
      sash(k, 'metal', left, ys, 2.6, { bar: 6, t: 4, bottom: 9 });
      sash(k, 'metal', right, ys, -2.6, { bar: 6, t: 4, bottom: 9 });
      // A long pull on the leaf that moves, inside and out, with its latch.
      for (const f of [-1, 1]) {
        const z = 2.6 + f * 2;
        const x = left[0] + 3;
        k.box('steel', [x, 104, z + f * 0.2], [3, 30, 0.6], 0.2);
        k.path('steel', [[x, 92, z], [x, 92, z + f * 3.4], [x, 116, z + f * 3.4], [x, 116, z]], 1.4);
      }
      return;
    }
    case 'pocket': {
      lining(k, 'white', w, 0, h, d);
      // The slot it comes out of, and the leaf as far as it shows.
      k.box('black', [hw - B - 0.1, (h - B) / 2, 0], [0.4, h - B, 5.4], 0);
      const x0 = -w * 0.15;
      const x1 = hw - B - 0.1;
      const top = h - B - 0.6;
      k.box('white', [(x0 + x1) / 2, top / 2 + 0.4, 0], [x1 - x0, top - 0.8, 3], 0.2);
      rim(k, 'white', [x0, x1 + 10], [0.8, top], 0, 4, 11, 11, 18, 0.3);
      k.box('white', [(x0 + x1) / 2, 95, 0], [x1 - x0 - 2, 11, 3.96], 0.3);
      k.box('black', [0, h - B - 0.3, 0], [w - B * 2, 0.6, 3], 0);
      for (const f of [-1, 1]) {
        k.box('steel', [x0 + 5.5, 104, f * 2.05], [4.4, 15, 0.4], 0.2);
        k.box('black', [x0 + 5.5, 104, f * 2.22], [2.6, 12, 0.2], 0);
      }
      k.box('steel', [x0 - 0.05, 104, 0], [0.3, 13, 2], 0.1);
      return;
    }
    case 'bifold': {
      lining(k, 'white', w, 0, h, d);
      const z0 = hd - 2;
      k.box('steel', [0, h - B - 1, z0], [w - B * 2, 2, 3], 0.2);
      const lean = (Math.atan2(0.22, 0.15) * 180) / Math.PI;
      const long = Math.hypot(0.15, 0.22) * w - 0.6;
      const leaf = (dir: number) => {
        const top = h - B - 3;
        const bar = Math.min(5, long * 0.18);
        const xs: [number, number] = dir > 0 ? [0.3, long] : [-long, -0.3];
        rim(k, 'white', xs, [1.5, top], 0, 2.8, bar, 7, 12, 0.3);
        const mid = 88;
        const cx = (xs[0] + xs[1]) / 2;
        const wide = xs[1] - xs[0] - bar * 2;
        k.box('white', [cx, mid, 0], [wide, 8, 2.8], 0.3);
        // A panel below, slats above.
        k.box('white', [cx, (13.5 + mid - 4) / 2, 0], [wide, mid - 17.5, 1.2], 0);
        k.box('white', [cx, (13.5 + mid - 4) / 2, 0], [wide - 5, mid - 23, 2.2], 0.5);
        const n = Math.floor((top - 7 - (mid + 4)) / 4.4);
        for (const q of range(n)) k.group([cx, mid + 6.4 + q * 4.4, 0], [-38, 0, 0], () => k.box('white', [0, 0, 0], [wide, 0.7, 4.2], 0));
      };
      for (const e of [-1, 1]) {
        // Folded out: hinged to the jamb, then back to the track.
        k.group([e * (hw - B), 0, z0], [0, e > 0 ? 180 + lean : -lean, 0], () => leaf(1));
        k.group([e * (hw - B - 0.3 * w), 0, z0], [0, e > 0 ? -lean : 180 + lean, 0], () => leaf(1));
        const fold: P3 = [e * (hw - B - 0.15 * w), 0, z0 + 0.22 * w];
        for (const y of [30, 104, 178]) k.rod('steel', [fold[0], y - 3, fold[2]], [fold[0], y + 3, fold[2]], 1.4);
        k.rod('steel', [e * (hw - B - 0.3 * w), h - B - 4, z0], [e * (hw - B - 0.3 * w), h - B - 1, z0], 1.2);
        k.ball('steel', [e * (hw - B - 0.24 * w), 100, z0 + 0.09 * w + 2.6], [1.7, 1.7, 1.7], 12);
      }
      return;
    }
    case 'barn': {
      lining(k, 'darkWood', w, 0, h, d, { trim: 8 });
      const z = hd + 9;
      const [x0, x1] = [-0.05 * w, w];
      const [y0, y1] = [1.5, h + 5];
      const railY = h + 15;
      // The rail, on its stand-offs, with a stop at each end.
      const railX = (w - 10) / 2;
      k.box('black', [railX, railY, z], [w * 2 + 10, 4, 0.9], 0.2);
      const stops = [railX - w - 3, railX + w + 3] as const;
      const n = Math.max(3, Math.round((w * 2) / 60));
      for (const q of range(n)) {
        const x = stops[0] + 8 + ((stops[1] - stops[0] - 16) * q) / (n - 1);
        k.rod('black', [x, railY, hd], [x, railY, z], 2.4);
        k.rod('steel', [x, railY, z + 0.3], [x, railY, z + 1.2], 2.2, 1.8, 6);
      }
      for (const x of stops) k.box('black', [x, railY + 1, z], [3, 7, 3], 0.4);
      // Planks, each its own board, and the frame and brace across them.
      const planks = Math.max(4, Math.round((x1 - x0) / 15));
      const pw = (x1 - x0) / planks;
      for (const q of range(planks)) k.box('wood', [x0 + pw * (q + 0.5), (y0 + y1) / 2, z - 0.9], [pw - 0.5, y1 - y0 - 0.6, 2.4], 0.4);
      const face = z + 1.5;
      rim(k, 'wood', [x0, x1], [y0, y1], face, 2.4, 13, 13, 15, 0.4);
      const mid = (y0 + y1) / 2;
      k.box('wood', [(x0 + x1) / 2, mid, face], [x1 - x0 - 26, 13, 2.4], 0.4);
      for (const [lo, hi] of [[y0 + 15, mid - 6.5], [mid + 6.5, y1 - 13]] as const) {
        const run = x1 - x0 - 26;
        const rise = hi - lo;
        const deg = (Math.atan2(rise, run) * 180) / Math.PI;
        // Cut short enough to stay inside its frame.
        k.group([(x0 + x1) / 2, (lo + hi) / 2, face - 0.15], [0, 0, deg], () => k.box('wood', [0, 0, 0], [Math.hypot(run, rise) - 6, 11, 2], 0.4));
      }
      // Straps up over the rail, each with its wheel.
      for (const x of [x0 + 14, x1 - 14]) {
        k.box('black', [x, (y1 - 24 + railY + 6) / 2, face + 1.6], [4.5, railY + 6 - (y1 - 24), 0.8], 0.2);
        for (const y of [y1 - 20, y1 - 7]) k.rod('steel', [x, y, face + 1.9], [x, y, face + 2.8], 2, 1.6, 6);
        k.rod('black', [x, railY + 6, z - 1], [x, railY + 6, z + 1.2], 9, 9, 28);
        k.rod('steel', [x, railY + 6, face + 1.9], [x, railY + 6, face + 2.8], 2.6, 2.2, 6);
      }
      k.path('black', [[x0 + 6.5, 92, face + 1], [x0 + 6.5, 92, face + 6], [x0 + 6.5, 122, face + 6], [x0 + 6.5, 122, face + 1]], 2);
      // The guide on the floor it runs in.
      k.box('black', [hw + 3, 1, z], [5, 2, 7], 0.3);
      return;
    }
    case 'garage': {
      lining(k, 'white', w, 0, h, d, { faces: [1] });
      // Run up under the ceiling, its lowest section still showing under the top of the hole.
      const z = -hd - 5;
      const H = 45;
      const bend = 32;
      const up = h + bend - 6;
      const back = -hd - 5 - bend - H * 3 - 14;
      const across = w + 8;
      const panel = (glazed: boolean) => {
        // Local: its middle at the origin, upright, its outside at +z.
        const n = Math.max(2, Math.round(across / 62));
        const cell = across / n;
        if (glazed) {
          for (const y of [-1, 1]) k.box('white', [0, y * (H / 2 - 5), 0], [across, 9.6, 4], 0.5);
          for (const q of range(n + 1)) k.box('white', [-across / 2 + Math.min(across - 3, Math.max(3, q * cell)), 0, 0], [q % n ? 9 : 6, H - 0.8, 3.98], 0.3);
          for (const q of range(n)) pane(k, [-across / 2 + q * cell + 3, -across / 2 + (q + 1) * cell - 3], [-H / 2 + 8, H / 2 - 8], 0);
        } else {
          k.box('white', [0, 0, 0], [across, H - 0.8, 4], 0.8);
          for (const q of range(n)) {
            const cx = -across / 2 + (q + 0.5) * cell;
            rim(k, 'white', [cx - cell / 2 + 6, cx + cell / 2 - 6], [-H / 2 + 7, H / 2 - 7], 2.1, 1, 2, 2, 2, 0.4);
          }
        }
        for (const e of [-1, 1]) k.box('steel', [e * (across / 2 - 4), H / 2, -2.4], [6, 9, 0.6], 0.1);
      };
      k.group([0, h - H / 2 - 4, z], [0, 0, 0], () => panel(false));
      k.box('rubber', [0, h - H - 5, z], [across, 2, 3.4], 0.6);
      k.group([0, h - 4 + H * 0.35 + 1, z - H * 0.35 - 0.5], [-45, 0, 0], () => panel(true));
      for (const q of range(3)) k.group([0, up - 1, z - bend - H * (q + 0.5) - 2], [-90, 0, 0], () => panel(false));
      for (const e of [-1, 1]) {
        const x = e * (across / 2 + 4);
        const curve: P3[] = range(7).map((q) => {
          const a = (q / 6) * (Math.PI / 2);
          return [x, up - bend + Math.sin(a) * bend, z - bend + Math.cos(a) * bend];
        });
        k.path('steel', [[x, 0, z], ...curve, [x, up, back]], 3);
        for (const q of [-hd - 90, back + 4]) k.rod('steel', [x, up, q], [x, up + 26, q], 2);
        k.rod('steel', [e * (across / 2 - 2), h - H, z], [x, h - H, z], 1.4);
        for (const y of [30, 100, 170]) k.box('steel', [x, y, -hd - 2.4], [5, 5, 4.8], 0.2);
      }
      // The spring over the hole.
      k.rod('steel', [-across / 2, h + 16, -hd - 4], [across / 2, h + 16, -hd - 4], 2.6);
      k.rod('metal', [-w * 0.32, h + 16, -hd - 4], [-w * 0.03, h + 16, -hd - 4], 5.4);
      k.rod('metal', [w * 0.03, h + 16, -hd - 4], [w * 0.32, h + 16, -hd - 4], 5.4);
      return;
    }
    default: // single
      lining(k, 'white', w, 0, h, d);
      // The strip it closes against.
      for (const e of [-1, 1]) k.box('white', [e * (hw - B - 0.6), (h - B) / 2, hd - 5], [1.2, h - B, 3], 0.2);
      k.box('white', [0, h - B - 0.6, hd - 5], [w - B * 2, 1.2, 3], 0.2);
      k.box('steel', [hw - B - 0.1, 103, hd - 1.8], [0.3, 15, 2.6], 0);
      k.box('darkWood', [0, 0.5, 0], [w - B * 2, 1, d], 0.4);
      k.group([-hw + B + 2, 0, hd + 0.4], [0, -90, 0], () => panelled(k, w - B * 2 - 2.6, h - B - 0.4));
  }
}

function glazing(k: Kit, style: string, w: number, h0: number, h1: number, d: number) {
  const hw = w / 2;
  const hd = d / 2;
  const B = 2.4;
  const inside = -1;
  /** A board to put things on inside, with the trim under it, and a sill outside to shed the rain. */
  const sills = (s: Stuff) => {
    k.box(s, [0, h0 + 1, (inside * d) / 2 + inside * 2.5 + 3], [w + 17, 2.8, 11], 0.8);
    k.box(s, [0, h0 - 4.4, inside * (hd + 0.9)], [w + 11, 8, 1.8], 0.5);
    k.group([0, h0 + 0.8, hd - 1], [8, 0, 0], () => k.box(s, [0, 0, 0], [w + 6, 3, 12], 0.5));
    k.box(s, [0, h0 + 1, 0], [w - B * 2, 2, d], 0.2);
  };
  const xs: [number, number] = [-hw + B, hw - B];
  const ys: [number, number] = [h0 + 2.2, h1 - B];
  /** A latch that turns, on the inside. */
  const latch = (x: number, y: number, z: number, dir: number) => {
    k.box('steel', [x, y, z - 0.4], [2.4, 7, 0.8], 0.3);
    k.path('steel', [[x, y, z], [x, y, z - 3.2], [x + dir * 0.6, y - 10, z - 3.8]], 1.4);
  };
  switch (style) {
    case 'casement':
    case 'double-casement': {
      lining(k, 'white', w, h0, h1, d);
      sills('white');
      const leaves: [number, number][] = style === 'casement' ? [xs] : [[xs[0], -0.15], [0.15, xs[1]]];
      const rows = 2;
      leaves.forEach((q, n) => {
        sash(k, 'white', q, ys, 0, { bar: 6, t: 4.4, rows, cols: q[1] - q[0] > 75 ? 2 : 1, bottom: 7 });
        const hinge = n ? q[1] : q[0];
        for (const y of [ys[0] + 14, ys[1] - 14]) k.rod('steel', [hinge, y - 4, 2.5], [hinge, y + 4, 2.5], 1.5);
      });
      latch(style === 'casement' ? xs[1] - 3 : 3.2, (h0 + h1) / 2 - 6, -2.2, 0);
      if (style !== 'casement') k.box('white', [0, (ys[0] + ys[1]) / 2, -2.6], [4.4, ys[1] - ys[0], 1.2], 0.4);
      return;
    }
    case 'sliding': {
      lining(k, 'white', w, h0, h1, d);
      sills('white');
      rim(k, 'white', xs, ys, 0, 9, 2.4, 2.4, 2.4, 0.2);
      const wide = (xs[1] - xs[0] - 4.8) * 0.53;
      const y: [number, number] = [ys[0] + 2.2, ys[1] - 2.2];
      sash(k, 'white', [xs[0] + 2.4, xs[0] + 2.4 + wide], y, 2, { bar: 4.6, t: 3.4 });
      sash(k, 'white', [xs[1] - 2.4 - wide, xs[1] - 2.4], y, -2, { bar: 4.6, t: 3.4 });
      for (const z of [-2, 2]) k.box('steel', [0, ys[0] + 2.5, z], [w - 12, 0.6, 0.6], 0);
      k.box('steel', [xs[1] - 4.7, (h0 + h1) / 2, -3.9], [2.2, 12, 0.6], 0.2);
      k.box('steel', [xs[1] - 4.7, (h0 + h1) / 2, -4.6], [1, 8, 1.2], 0.3);
      return;
    }
    case 'picture':
      lining(k, 'white', w, h0, h1, d);
      sills('white');
      // One large pane.
      sash(k, 'metal', xs, ys, 0, { bar: 5, t: 6 });
      return;
    case 'floor-to-ceiling': {
      lining(k, 'white', w, h0, h1, d, { trim: 0, board: 0.6 });
      const t = Math.min(d + 1, 12);
      rim(k, 'metal', [-hw, hw], [h0, h1], 0, t, 5, 5, 6, 0.3);
      for (const f of [-0.25, 0, 0.25]) k.box('metal', [f * w, (h0 + h1) / 2, 0], [5, h1 - h0 - 8, t], 0.3);
      const edge = [-hw + 5, -w / 4, 0, w / 4, hw - 5];
      for (const q of range(4)) {
        const g: [number, number] = [edge[q]! + (q ? 2.5 : 0), edge[q + 1]! - (q < 3 ? 2.5 : 0)];
        pane(k, g, [h0 + 6, h1 - 5], 0);
        for (const f of [-1, 1]) rim(k, 'black', g, [h0 + 6, h1 - 5], f * 0.9, 1, 1, 1, 1, 0.1);
      }
      return;
    }
    case 'bay': {
      // Three windows standing out from the wall, a seat inside, its own little roof.
      const out = w * 0.25;
      const cut = w * 0.2;
      lining(k, 'white', w, h0, h1, d, { faces: [-1] });
      const y0 = h0;
      const at = (s: Stuff, a: number, b: number, grow: number) => {
        // The footprint, from the wall's middle outwards: x, then z (extruded upwards).
        const foot: [number, number][] = [[-hw + B, hd - 1], [hw - B, hd - 1], [hw - cut + grow, hd + out + grow], [-hw + cut - grow, hd + out + grow]];
        const cz = foot.reduce((n, q) => n + q[1], 0) / 4;
        k.group([0, a, 0], [90, 0, 0], () => k.extrude(s, foot.map(([x, z]) => [x, z] as const), 0, -(b - a), 1, cz));
      };
      k.box('white', [0, y0 + 1.5, -0.5], [w - B * 2, 3, d + 5], 0.5);
      at('white', y0, y0 + 3, 4);
      at('plaster', 0, y0, 1.5);
      at('white', h1 - 3, h1 + 3, 6);
      at('shell', h1 + 3, h1 + 6, 8);
      const face = (a: [number, number], b: [number, number], cols: number) => {
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const yaw = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        k.group([(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], [0, yaw, 0], () => {
          sash(k, 'white', [-long / 2 + 2.5, long / 2 - 2.5], [y0 + 3, h1 - 3], 0, { bar: 6, t: 5, cols, rows: 2 });
        });
      };
      const [q, r]: [[number, number], [number, number]] = [[-hw + cut, hd + out], [hw - cut, hd + out]];
      face([-hw + 1, hd], q, 1);
      face(q, r, Math.max(1, Math.round((w * 0.6) / 60)));
      face(r, [hw - 1, hd], 1);
      for (const c of [q, r]) k.group([c[0], y0 + 3, c[1]], [-90, 0, 0], () => k.turned('white', [0, 0, 0], [[0, 0], [4.4, 0], [4.4, h1 - y0 - 6], [0, h1 - y0 - 6]], 8));
      return;
    }
    default: {
      // Sash windows: the upper one outside, the lower one inside, side by side when it's wide.
      lining(k, 'white', w, h0, h1, d);
      sills('white');
      const n = Math.max(1, Math.round(w / 130));
      const unit = (xs[1] - xs[0]) / n;
      const mid = (ys[0] + ys[1]) / 2;
      for (const q of range(n)) {
        const u: [number, number] = [xs[0] + q * unit + (q ? 2 : 0), xs[0] + (q + 1) * unit - (q < n - 1 ? 2 : 0)];
        const cols = Math.max(1, Math.round((u[1] - u[0]) / 42));
        sash(k, 'white', u, [mid - 2.2, ys[1]], 2, { cols, rows: 2 });
        sash(k, 'white', u, [ys[0], mid + 2.2], -2, { cols, rows: 2, bottom: 7 });
        const cx = (u[0] + u[1]) / 2;
        // The catch where they meet, and lifts to pull it up by.
        k.box('steel', [cx, mid + 2.7, -1.6], [6, 1, 2.4], 0.3);
        k.rod('steel', [cx, mid + 3.2, -1.4], [cx + 3.4, mid + 3.4, -2.6], 1);
        for (const e of [-1, 1]) k.path('steel', [[cx + e * unit * 0.24 - 3, ys[0] + 3.4, -3.8], [cx + e * unit * 0.24 - 3, ys[0] + 3.4, -5.4], [cx + e * unit * 0.24 + 3, ys[0] + 3.4, -5.4], [cx + e * unit * 0.24 + 3, ys[0] + 3.4, -3.8]], 0.8);
        if (q) k.box('white', [xs[0] + q * unit, (ys[0] + ys[1]) / 2, 0], [4, ys[1] - ys[0], d], 0.3);
      }
    }
  }
}

/** A door or window `h0`–`h1` cm off the floor. */
export function openingModel(o: Opening, h0: number, h1: number): Model {
  const k = new Kit();
  if (o.kind === 'door') door(k, o.style, o.w, h1, o.d);
  else glazing(k, o.style, o.w, h0, h1, o.d);
  const model = k.done();
  // Panes carry slanting reflections: across them, leaning with height, one set about every 1.5 m.
  for (const { stuff, geometry: g } of model)
    if (stuff === 'pane') g.uvs = Float32Array.from({ length: (g.positions.length / 3) * 2 }, (_, i) => (i % 2 ? 0.5 : (g.positions[(i >> 1) * 3]! + g.positions[(i >> 1) * 3 + 2]! * 0.6 - g.positions[(i >> 1) * 3 + 1]! * 0.45) / 1.5 + 0.9));
  return model;
}
