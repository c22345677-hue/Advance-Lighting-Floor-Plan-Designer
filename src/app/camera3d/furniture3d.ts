// Models of the props in the library for the camera views, at the size they have on the plan.
// Centimetres, the middle of the footprint on the floor at the origin, facing +z (up the plan
// when not turned).
import { backSeat, CAR_FLOOR_CM, WHEEL, wheelAt } from '../../model/poses';
import { Kit, type Model, type Stuff } from './kit';
import { limb, noise, rbox, sculpt, smin, type P3 } from './sculpt';

export interface PropSpec {
  /** The library id without its prefix ("chair", "round-table"…). */
  id: string;
  w: number;
  d: number;
  h: number;
  /** Fewer, larger triangles. */
  coarse: boolean;
}

/** A cushion: soft edges, a little crown, slight unevenness. */
function cushion(k: Kit, stuff: Stuff, c: P3, size: P3, coarse: boolean, seed = 0) {
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const r = Math.min(hx, hy, hz) * 0.8;
  const cell = Math.max(coarse ? 3 : 2, Math.max(...size) / 60);
  const g = sculpt(
    (x, y, z) => {
      const crown = 1.6 * (1 - Math.min(1, (x / hx) ** 2)) * (1 - Math.min(1, ((hy < hz ? z / hz : y / hy) ** 2)));
      return rbox(x, y, z, hx, hy, hz, r) - crown - 0.4 * noise(x * 0.09 + seed, y * 0.09, z * 0.09);
    },
    [-hx - 3 - cell, -hy - 3 - cell, -hz - 3 - cell, hx + 3 + cell, hy + 3 + cell, hz + 3 + cell],
    cell,
    0.01,
  );
  k.group(c, [0, 0, 0], () => k.add(stuff, g));
}

function legs(k: Kit, stuff: Stuff, w: number, d: number, h: number, inset: number, thick: number, taper = 0.7) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * (w / 2 - inset);
      const z = sz * (d / 2 - inset);
      k.rod(stuff, [x, 0, z], [x, h, z], thick * taper, thick, 10);
    }
}

export function propModel(o: PropSpec): Model | null {
  const k = new Kit();
  const { w, d, h } = o;
  const soft = (stuff: Stuff, c: P3, size: P3, seed = 0) => cushion(k, stuff, c, size, o.coarse, seed);
  const handle = (x: number, y: number, z: number, l: number, upright = false) => {
    const a: P3 = upright ? [x, y - l / 2, z + 2] : [x - l / 2, y, z + 2];
    const b: P3 = upright ? [x, y + l / 2, z + 2] : [x + l / 2, y, z + 2];
    k.path('steel', [[a[0], a[1], z], a, b, [b[0], b[1], z]], 1);
  };
  switch (o.id) {
    case 'table':
    case 'coffee-table': {
      const t = o.id === 'table' ? 3.6 : 3;
      k.box('wood', [0, h - t / 2, 0], [w, t, d], 0.9);
      for (const s of [-1, 1]) {
        k.box('wood', [0, h - t - 4, s * (d / 2 - 8)], [w - 18, 8, 2.2], 0.3);
        k.box('wood', [s * (w / 2 - 8), h - t - 4, 0], [2.2, 8, d - 18], 0.3);
      }
      legs(k, 'wood', w, d, h - t, 8, 7);
      return k.done();
    }
    case 'round-table':
      k.group([0, 0, 0], [-90, 0, 0], () => {
        k.turned('wood', [0, 0, 0], [[0, h - 3.6], [w / 2 - 1, h - 3.6], [w / 2, h - 2.6], [w / 2, h - 0.8], [w / 2 - 0.8, h], [0, h]], 64);
        k.turned('darkWood', [0, 0, 0], [[0, 0], [w * 0.24, 0], [w * 0.24, 2], [w * 0.08, 5], [4.5, 12], [4, h * 0.6], [6, h - 8], [w * 0.16, h - 3.6]], 32);
      });
      return k.done();
    case 'desk':
      k.box('paleWood', [0, h - 1.6, 0], [w, 3.2, d], 0.5);
      k.box('white', [w / 2 - 21, (h - 3.2) / 2 + 2, 0], [38, h - 7, d - 8], 0.5);
      for (let i = 0; i < 3; i++) {
        const y = 12 + i * ((h - 10) / 3);
        k.box('white', [w / 2 - 21, y, -d / 2 + 3.6], [35, (h - 10) / 3 - 1.5, 1.6], 0.4);
        k.box('steel', [w / 2 - 21, y + 5, -d / 2 + 2.4], [11, 1, 1.4], 0.3);
      }
      for (const s of [-1, 1]) k.box('steel', [-w / 2 + 4, (h - 3.2) / 2, s * (d / 2 - 5)], [4, h - 3.2, 4], 0.3);
      k.box('steel', [-w / 2 + 4, h - 6, 0], [3, 4, d - 14], 0.3);
      return k.done();
    case 'chair': {
      const seat = 46;
      const ww = Math.min(Math.max(w, 42), 56) - 4;
      const dd = Math.min(Math.max(d, 42), 56) - 4;
      k.box('wood', [0, seat - 2, 1], [ww, 3.4, dd], 1.5);
      for (const s of [-1, 1]) {
        const x = s * (ww / 2 - 3);
        k.rod('wood', [x * 1.04, 0, dd / 2 - 1], [x, seat - 3, dd / 2 - 3], 2.8, 4);
        // The back legs carry on up as the posts of the backrest.
        k.path('wood', [[x * 1.04, 0, -dd / 2 - 3], [x, seat, -dd / 2 + 2], [x * 0.96, 92, -dd / 2 - 6]], 3.6);
        k.rod('wood', [x, 20, dd / 2 - 2], [x, 22, -dd / 2], 2);
      }
      for (const [y, t] of [[88, 9], [74, 5], [62, 5]] as const) k.box('wood', [0, y, -dd / 2 + 2 - ((y - 46) / 46) * 8], [ww - 8, t, 1.8], 0.8);
      k.box('wood', [0, seat - 7, dd / 2 - 3], [ww - 8, 5, 1.8], 0.4);
      return k.done();
    }
    case 'car-seat':
      bucketSeat(k, o.coarse);
      return k.done();
    case 'office-chair': {
      const seat = 48;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        k.rod('black', [0, 11, 0], [Math.cos(a) * 28, 7, Math.sin(a) * 28], 5, 3);
        k.rod('rubber', [Math.cos(a) * 28 - 2, 3, Math.sin(a) * 28], [Math.cos(a) * 28 + 2, 3, Math.sin(a) * 28], 6);
      }
      k.rod('steel', [0, 9, 0], [0, seat - 8, 0], 5);
      k.box('black', [0, seat - 9, 0], [22, 3, 26], 1);
      soft('fabric', [0, seat - 3.5, 1], [47, 8, 46]);
      k.path('black', [[0, seat - 9, -12], [0, seat - 8, -26], [0, seat + 22, -27]], 4);
      soft('fabric', [0, seat + 30, -23], [43, 48, 7], 4);
      for (const s of [-1, 1]) {
        k.path('black', [[s * 14, seat - 9, 0], [s * 28, seat - 7, -2], [s * 28, seat + 18, -2]], 3);
        k.box('rubber', [s * 28, seat + 20, 2], [7, 3, 26], 1.3);
      }
      return k.done();
    }
    case 'armchair':
    case 'sofa': {
      const seat = 42;
      const arm = Math.min(w * 0.17, 18);
      const inner = w - arm * 2;
      const n = o.id === 'sofa' ? Math.max(2, Math.round(inner / 75)) : 1;
      k.box('upholstery', [0, 19, 0], [w - 2, 20, d - 2], 3);
      soft('upholstery', [0, 48, -d / 2 + 11], [w - 4, 66, 21], 1);
      for (const s of [-1, 1]) soft('upholstery', [s * (w / 2 - arm / 2), 36, 1], [arm, 50, d - 1], s + 3);
      const cw = inner / n;
      for (let i = 0; i < n; i++) {
        const x = -inner / 2 + cw * (i + 0.5);
        soft('upholstery', [x, seat - 7, 7], [cw - 1, 15, d - 22], i + 5);
        k.group([x, seat + 21, -d / 2 + 26], [-9, 0, 0], () => soft('upholstery', [0, 0, 0], [cw - 2, 40, 13], i + 9));
      }
      legs(k, 'darkWood', w, d, 9, 9, 4.5);
      return k.done();
    }
    case 'stool': {
      const r = Math.min(w, 40) / 2;
      k.group([0, 0, 0], [-90, 0, 0], () => k.turned('wood', [0, 0, 0], [[0, h - 4], [r - 1, h - 4], [r, h - 3], [r, h - 1], [r - 1, h], [0, h - 0.6]], 36));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.78;
        const p = (q: number, y: number): P3 => [Math.cos(a) * q, y, Math.sin(a) * q];
        k.rod('wood', p(r * 1.05, 0), p(r * 0.62, h - 3), 2.8, 3.6);
        const b = a + Math.PI / 2;
        k.rod('wood', p(r * 0.9, h * 0.32), [Math.cos(b) * r * 0.9, h * 0.32, Math.sin(b) * r * 0.9], 1.8);
      }
      return k.done();
    }
    case 'product': {
      // A bottle with a label and a cap.
      const r = Math.min(w, d) / 2;
      const neck = r * 0.42;
      k.group([0, 0, 0], [-90, 0, 0], () => {
        const curve = Array.from({ length: 9 }, (_, i) => {
          const a = (i / 8) * (Math.PI / 2);
          return [neck + (r - neck) * Math.cos(a), h * 0.66 + (r - neck) * 0.75 * Math.sin(a)] as const;
        });
        k.turned('glass', [0, 0, 0], [[0, 0], [r * 0.9, 0], [r, r * 0.12], ...curve, [neck, h * 0.86]], 48);
        k.turned('cream', [0, 0, 0], [[r * 1.004, h * 0.16], [r * 1.012, h * 0.165], [r * 1.012, h * 0.555], [r * 1.004, h * 0.56]], 48);
        const cap = neck * 1.18;
        k.turned('silver', [0, 0, 0], [[neck, h * 0.82], [cap, h * 0.82], [cap, h * 0.985], [cap * 0.92, h], [0, h]], 40);
      });
      return k.done();
    }
    case 'bench':
      for (let i = 0; i < 3; i++) k.box('wood', [0, h - 2, (i - 1) * (d / 3)], [w, 4, d / 3 - 1.2], 0.8);
      for (const s of [-1, 1]) {
        k.box('steel', [s * (w / 2 - 14), h - 5.5, 0], [4, 3, d - 4], 0.4);
        for (const z of [-1, 1]) k.rod('steel', [s * (w / 2 - 12), 0, z * (d / 2 - 4)], [s * (w / 2 - 14), h - 5, z * (d / 2 - 8)], 3.4);
      }
      return k.done();
    case 'bed':
    case 'single-bed': {
      k.box('wood', [0, 18, -2], [w - 2, 14, d - 6], 1.5);
      k.box('wood', [0, 52, d / 2 - 3], [w, 92, 5], 2);
      legs(k, 'wood', w - 4, d - 8, 12, 6, 6);
      soft('linen', [0, 36, -3], [w - 6, 24, d - 12]);
      const pillows = w > 120 ? 2 : 1;
      const pw = Math.min(72, (w - 16) / pillows - 4);
      for (let i = 0; i < pillows; i++) k.group([(i - (pillows - 1) / 2) * (pw + 5), 55, d / 2 - 30], [14, 0, 0], () => soft('white', [0, 0, 0], [pw, 13, 42], i * 7));
      // The duvet: hangs over the sides, creased, folded back at the top.
      const dl = d * 0.68;
      const g = sculpt(
        (x, y, z) => {
          const crease = 1.7 * noise(x * 0.05, z * 0.045, 3) + 0.9 * noise(x * 0.11 + z * 0.05, z * 0.1, 8);
          const slab = rbox(x, y, z, w / 2 + 1, 6 + crease * 0.5, dl / 2, 4) - crease * 0.5;
          const side = rbox(Math.abs(x) - w / 2 + 0.5, y + 11, z, 2.6, 16 + 1.5 * noise(z * 0.07, x > 0 ? 1 : 5, 0), dl / 2, 2) - 0.8 * noise(z * 0.16, y * 0.06, x > 0 ? 2 : 9);
          const fold = limb(x, y - 5, z - dl / 2 + 8, [-w / 2 + 6, 0, 0], [w / 2 - 6, 0, 0], 5.5, 5.5) - crease * 0.4;
          return smin(smin(slab, side, 5), fold, 5);
        },
        [-w / 2 - 9, -31, -dl / 2 - 6, w / 2 + 9, 16, dl / 2 + 6],
        o.coarse ? 4.4 : 3,
        0.01,
      );
      k.group([0, 53, -d / 2 + 6 + dl / 2], [0, 0, 0], () => k.add('linen', g));
      return k.done();
    }
    case 'nightstand':
    case 'dresser': {
      const rows = o.id === 'dresser' ? 3 : 2;
      const cols = o.id === 'dresser' ? 2 : 1;
      k.box('wood', [0, h - 1.2, 0], [w, 2.4, d], 0.6);
      k.box('wood', [0, (h - 2) / 2 + 6, -0.8], [w - 2, h - 14, d - 3], 0.4);
      legs(k, 'darkWood', w, d, 14, 5, 4);
      const rh = (h - 17) / rows;
      const cw = (w - 5) / cols;
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < cols; j++) {
          const x = -w / 2 + 2.5 + cw * (j + 0.5);
          const y = 14 + rh * (i + 0.5);
          k.box('wood', [x, y, d / 2 - 2], [cw - 1.2, rh - 1.2, 2], 0.5);
          handle(x, y, d / 2 - 1, Math.min(14, cw * 0.4));
        }
      return k.done();
    }
    case 'wardrobe': {
      k.box('white', [0, h / 2 + 3, -1], [w, h - 6, d - 3], 0.6);
      k.box('darkWood', [0, 3, -2], [w - 5, 6, d - 8], 0.2);
      const n = Math.max(2, Math.round(w / 55));
      const cw = (w - 1.5) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.75 + cw * (i + 0.5);
        k.box('white', [x, h / 2 + 3, d / 2 - 1.6], [cw - 0.7, h - 9, 2], 0.4);
        k.box('white', [x, h / 2 + 3, d / 2 - 0.5], [cw - 14, h - 26, 0.6], 0.2);
        handle(x + (i % 2 ? -1 : 1) * (cw / 2 - 5), h * 0.5, d / 2 - 0.6, 18, true);
      }
      return k.done();
    }
    case 'bookshelf': {
      for (const s of [-1, 1]) k.box('wood', [s * (w / 2 - 1.2), h / 2, 0], [2.4, h, d], 0.3);
      k.box('darkWood', [0, h / 2, -d / 2 + 0.6], [w - 3, h - 2, 1], 0);
      const n = Math.max(3, Math.round(h / 36));
      for (let i = 0; i <= n; i++) k.box('wood', [0, 3 + (i * (h - 5)) / n, 0], [w - 4, 2.2, d - 1], 0.2);
      const stuffs: Stuff[] = ['books1', 'books2', 'books3', 'cream', 'darkWood', 'books2'];
      let q = 1;
      const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < n; i++) {
        const y = 4.2 + (i * (h - 5)) / n;
        const tall = (h - 5) / n - 5;
        let x = -w / 2 + 3.5;
        const stop = w / 2 - 5 - (i % 2 ? w * 0.3 : 0);
        while (x < stop) {
          const t = 2 + rnd() * 3;
          const bh = tall * (0.68 + rnd() * 0.28);
          const bd = Math.min(d - 6, 15 + rnd() * 7);
          k.box(stuffs[Math.floor(rnd() * stuffs.length)]!, [x + t / 2, y + bh / 2, d / 2 - 3 - bd / 2 - rnd() * 1.5], [t - 0.2, bh, bd], 0.3);
          x += t;
        }
        if (i % 2) k.group([w / 2 - w * 0.17, y, 0], [-90, 0, 0], () => k.turned('pot', [0, 0, 0], [[0, 0], [5, 0], [7.5, 7], [5, 15], [3, 18], [3.6, 20], [2.8, 20], [2.4, 17]], 24));
      }
      return k.done();
    }
    case 'tv': {
      const sh = Math.min(h - 46, w * 0.58);
      k.box('darkWood', [0, 24, -2], [w, 32, d - 4], 0.8);
      for (let i = 0; i < 3; i++) k.box('darkWood', [(i - 1) * (w / 3), 24, d / 2 - 3.6], [w / 3 - 1.2, 29, 1.6], 0.4);
      legs(k, 'steel', w, d - 4, 9, 7, 3);
      k.box('black', [0, 41, -1], [w * 0.36, 1.4, 22], 0.5);
      k.box('black', [0, 45, -2], [8, 8, 3], 0.5);
      k.box('black', [0, 48 + sh / 2, -1], [w * 0.96, sh, 3], 0.6);
      k.box('screen', [0, 48 + sh / 2, 0.6], [w * 0.96 - 2, sh - 2, 0.3], 0);
      return k.done();
    }
    case 'counter': {
      k.box('white', [0, (h - 4) / 2 + 5, -1.5], [w, h - 14, d - 5], 0.3);
      k.box('black', [0, 5, -4], [w - 2, 10, d - 12], 0);
      const n = Math.max(2, Math.round(w / 60));
      const cw = w / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + cw * (i + 0.5);
        if (i % 2) {
          for (let j = 0; j < 3; j++) {
            const y = 10 + ((h - 14) / 3) * (j + 0.5);
            k.box('white', [x, y, d / 2 - 3], [cw - 0.8, (h - 14) / 3 - 0.8, 2], 0.3);
            handle(x, y + 6, d / 2 - 2, 16);
          }
        } else {
          k.box('white', [x, 10 + (h - 14) / 2, d / 2 - 3], [cw - 0.8, h - 14.8, 2], 0.3);
          handle(x + cw * 0.34, h - 24, d / 2 - 2, 16, true);
        }
      }
      k.box('darkWood', [0, h - 2, 0], [w + 1, 4, d], 0.5);
      // Hob at one end, sink and tap at the other.
      k.box('black', [w * 0.26, h + 0.3, 0], [Math.min(58, w * 0.3), 0.8, d - 12], 0.3);
      for (let i = 0; i < 4; i++) k.group([w * 0.26 + (i % 2 ? 13 : -13), h + 0.75, i < 2 ? -11 : 11], [-90, 0, 0], () => k.turned('steel', [0, 0, 0], [[8, 0], [8.3, 0.12], [8.6, 0]], 28));
      k.box('steel', [-w * 0.25, h + 0.2, 1], [Math.min(50, w * 0.26), 0.6, d - 18], 0.3);
      k.box('black', [-w * 0.25, h + 0.4, 1], [Math.min(44, w * 0.23), 0.5, d - 24], 0.2);
      k.path('silver', [[-w * 0.25, h, -d / 2 + 6], [-w * 0.25, h + 26, -d / 2 + 6], [-w * 0.25, h + 30, -d / 2 + 11], [-w * 0.25, h + 28, -d / 2 + 18]], 2.4);
      return k.done();
    }
    case 'fridge':
      k.box('steel', [0, h / 2 + 1, -2], [w, h - 2, d - 6], 1.5);
      k.box('steel', [0, h * 0.67, d / 2 - 3.4], [w - 0.6, h * 0.64, 5], 1.4);
      k.box('steel', [0, h * 0.175 + 1, d / 2 - 3.4], [w - 0.6, h * 0.33, 5], 1.4);
      k.path('silver', [[-w / 2 + 7, h * 0.42, d / 2 - 1], [-w / 2 + 7, h * 0.42, d / 2 + 3], [-w / 2 + 7, h * 0.74, d / 2 + 3], [-w / 2 + 7, h * 0.74, d / 2 - 1]], 1.8);
      k.path('silver', [[-w / 2 + 7, h * 0.12, d / 2 - 1], [-w / 2 + 7, h * 0.12, d / 2 + 3], [-w / 2 + 7, h * 0.3, d / 2 + 3], [-w / 2 + 7, h * 0.3, d / 2 - 1]], 1.8);
      return k.done();
    case 'plant': {
      const r = Math.min(w, d) / 2;
      const pr = Math.min(17, r * 0.62);
      k.group([0, 0, 0], [-90, 0, 0], () => {
        k.turned('pot', [0, 0, 0], [[0, 0], [pr * 0.74, 0], [pr, 28], [pr + 0.8, 28], [pr + 0.8, 31], [pr - 1, 31], [pr - 1.2, 27], [0, 27]], 36);
      });
      // Arching leaves in tiers, broad in the middle, folded along the rib.
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996;
        const t = i / 26;
        const y0 = 27 + t * (h - 27) * 0.4;
        const l = (r * 1.15 - 2) * (1.05 - t * 0.35);
        const rise = (h - y0) * (0.35 + t * 0.6);
        const wide = 6.5 - t * 1.5;
        const at = (s: number, side: number): P3 => {
          const out = l * s;
          const y = y0 + rise * Math.sin(Math.min(1, s * 0.92) * Math.PI * 0.62) - 0.12 * l * s * s;
          const half = wide * Math.sin(Math.PI * Math.min(1, 0.08 + s * 0.92)) * side;
          return [Math.cos(a) * out - Math.sin(a) * half, y + Math.abs(half) * 0.35, Math.sin(a) * out + Math.cos(a) * half];
        };
        for (let s = 0; s < 6; s++)
          for (const side of [-1, 1]) k.sheet('leaf', [at(s / 6, 0), at((s + 1) / 6, 0), at((s + 1) / 6, side), at(s / 6, side)]);
        k.rod('bark', [0, 26, 0], [Math.cos(a) * l * 0.16, at(0.16, 0)[1], Math.sin(a) * l * 0.16], 1, 0.7, 6);
      }
      return k.done();
    }
    case 'tree': {
      const r = Math.min(w, d) / 2;
      const bark = sculpt(
        (x, y, z) => {
          let t = limb(x, y, z, [0, -5, 0], [3, h * 0.45, 2], 13, 8);
          t = smin(t, limb(x, y, z, [3, h * 0.4, 2], [r * 0.4, h * 0.72, r * 0.2], 7, 4), 6);
          t = smin(t, limb(x, y, z, [3, h * 0.4, 2], [-r * 0.38, h * 0.74, -r * 0.1], 6.5, 4), 6);
          t = smin(t, limb(x, y, z, [3, h * 0.36, 2], [0, h * 0.8, -r * 0.35], 6, 4), 6);
          return t - 1.1 * noise(x * 0.35, y * 0.05, z * 0.35);
        },
        [-r * 0.6, 0, -r * 0.6, r * 0.6, h * 0.85, r * 0.6],
        o.coarse ? 5 : 3.4,
        0.01,
      );
      k.add('bark', bark);
      // The crown: thousands of small leaves on the outside of a few big clumps.
      let q = 7;
      const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
      const clumps = [[0, 0.78, 0, 0.55], [0.42, 0.7, 0.2, 0.46], [-0.42, 0.72, -0.12, 0.48], [0.1, 0.68, -0.44, 0.46], [-0.1, 0.66, 0.46, 0.44], [0, 0.9, 0, 0.36]] as const;
      const many = o.coarse ? 420 : 900;
      for (const [cx, cy, cz, cr] of clumps)
        for (let i = 0; i < many; i++) {
          const u = rnd() * 2 - 1;
          const a = rnd() * Math.PI * 2;
          const s = Math.sqrt(1 - u * u);
          const rr = cr * r * (0.72 + rnd() * 0.34);
          const c: P3 = [cx * r + Math.cos(a) * s * rr, cy * h + u * rr * 0.8, cz * r + Math.sin(a) * s * rr];
          const size = 6 + rnd() * 5;
          k.group(c, [rnd() * 180, rnd() * 360, 0], () => k.sheet('leaf', [[0, -size, 0], [size * 0.5, 0, 1], [0, size, 0], [-size * 0.5, 0, 1]]));
        }
      return k.done();
    }
    case 'piano': {
      k.box('black', [0, h / 2 + 2, -d * 0.14], [w, h - 6, d * 0.66], 1);
      k.box('black', [0, h - 0.5, -d * 0.14], [w + 3, 3, d * 0.7], 0.8);
      k.box('black', [0, 64, d * 0.3], [w, 7, d * 0.4], 0.8);
      for (const s of [-1, 1]) {
        k.box('black', [s * (w / 2 - 2.5), 73, d * 0.28], [5, 16, d * 0.42], 1);
        k.rod('black', [s * (w / 2 - 5), 0, d / 2 - 6], [s * (w / 2 - 5), 61, d / 2 - 6], 4.5, 6);
      }
      const n = 52;
      const kw = (w - 12) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 6 + kw * (i + 0.5);
        k.box('white', [x, 69, d * 0.36], [kw - 0.15, 2, 15], 0.15);
        if (![2, 6].includes(i % 7) && i < n - 1) k.box('black', [x + kw / 2, 70.6, d * 0.36 - 2.6], [kw * 0.55, 1.6, 9.5], 0.15);
      }
      k.group([0, 84, d * 0.19], [-14, 0, 0], () => k.box('black', [0, 6, 0], [w * 0.5, 13, 1], 0.3));
      for (const x of [-7, 0, 7]) k.box('silver', [x, 5, d * 0.24], [3, 0.8, 9], 0.3);
      return k.done();
    }
    case 'car':
      return carModel(k, w, d, o.coarse);
    case 'monitor':
      // At the front of its footprint, the screen towards whoever stands behind it.
      k.group([0, 0, Math.max(d / 2, 30) - 6], [0, 180, 0], () => {
        for (const a of [90, 210, 330]) k.rod('metal', [0, 40, 0], [Math.cos((a * Math.PI) / 180) * 30, 1.5, Math.sin((a * Math.PI) / 180) * 30], 2);
        k.rod('metal', [0, 15, 0], [0, 118, 0], 3);
        k.box('black', [0, 125, 1], [w, w * 0.6, 4], 1);
        k.box('screen', [0, 125, 3.1], [w - 3, w * 0.6 - 3, 0.3], 0);
      });
      return k.done();
    case 'video-village': {
      const mw = Math.min(w * 0.7, 130);
      k.group([0, 0, d / 2 - 14], [0, 180, 0], () => {
        for (const s of [-1, 1]) {
          k.rod('metal', [s * mw * 0.22, 6, 0], [s * mw * 0.22, 122, 0], 4);
          k.box('metal', [s * mw * 0.22, 5, 4], [5, 4, 56], 1);
          for (const z of [-22, 30]) k.rod('rubber', [s * mw * 0.22 - 2, 3, z], [s * mw * 0.22 + 2, 3, z], 6);
        }
        k.box('metal', [0, 62, 6], [mw * 0.7, 2.5, 34], 0.6);
        k.box('black', [0, 68, 4], [mw * 0.3, 9, 24], 1);
        k.box('black', [0, 125, 3], [mw, mw * 0.58, 5], 1);
        k.box('screen', [0, 125, 5.6], [mw - 3, mw * 0.58 - 3, 0.3], 0);
      });
      return k.done();
    }
    default:
      return null;
  }
}

/** How far a car seat is set back from who sits on it, cm. */
const SEAT_BACK = 6;

/** Low bucket seat, reclined back, headrest. */
function bucketSeat(k: Kit, coarse: boolean) {
  for (const s of [-1, 1]) k.box('black', [s * 21, 28.5, 0], [4, 9, 44], 1);
  k.box('black', [0, 33, 0], [44, 3, 44], 1);
  cushion(k, 'upholstery', [0, 39.5, 2], [50, 14, 50], coarse);
  k.group([0, 44, -15.5], [-11, 0, 0], () => {
    cushion(k, 'upholstery', [0, 27, 0], [48, 60, 13], coarse, 3);
    for (const s of [-1, 1]) k.rod('steel', [s * 6, 54, -1], [s * 6, 64, -1], 1.2);
    cushion(k, 'upholstery', [0, 68, 0], [26, 17, 9], coarse, 6);
  });
}

/** The back seat: one cushion across for three, with three headrests. */
function backBench(k: Kit, wide: number, room: number, coarse: boolean) {
  k.box('black', [0, 26, 0], [wide - 8, 14, 44], 2);
  cushion(k, 'upholstery', [0, 39.5, 2], [wide, 14, 50], coarse, 9);
  k.group([0, 44, -15.5], [-11, 0, 0], () => {
    cushion(k, 'upholstery', [0, 25, 0], [wide, 56, 13], coarse, 12);
    for (const s of [-1, 0, 1])
      k.group([s * room, 0, 0], [0, 0, 0], () => {
        for (const t of [-1, 1]) k.rod('steel', [t * 6, 48, -1], [t * 6, 60, -1], 1.2);
        cushion(k, 'upholstery', [0, 63, 0], [24, 15, 9], coarse, 6);
      });
  });
}

// ---- The car: flat panels and straight edges --------------------------------------------------

/** A flat side by its corners in order, facing `out` (roughly). */
function flat(k: Kit, s: Stuff, pts: readonly P3[], out: P3) {
  const [a, b, c] = [pts[0]!, pts[1]!, pts[pts.length - 1]!];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
  let n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  const turn = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
  n = n.map((q) => (turn ? -q : q) / l) as unknown as P3;
  const idx: number[] = [];
  for (let i = 1; i + 1 < pts.length; i++) idx.push(0, ...(turn ? [i, i + 1] : [i + 1, i]));
  k.raw(s, pts.flat(), pts.flatMap(() => [...n]), idx);
}

/** A straight solid piece between two ends, each by its corners in the same order. */
function bar(k: Kit, s: Stuff, a: readonly P3[], b: readonly P3[]) {
  const middle = (p: readonly P3[]) => [0, 1, 2].map((j) => p.reduce((t, q) => t + q[j]!, 0) / p.length) as unknown as P3;
  const m = middle([...a, ...b]);
  const side = (pts: readonly P3[]) => {
    const c = middle(pts);
    flat(k, s, pts, [c[0] - m[0], c[1] - m[1], c[2] - m[2]]);
  };
  side(a);
  side(b);
  a.forEach((p, i) => side([p, a[(i + 1) % a.length]!, b[(i + 1) % b.length]!, b[i]!]));
}

/** Heights along the car: straight lines through these [z, y]. */
const along = (line: readonly (readonly [number, number])[], z: number) => {
  const i = Math.max(1, line.findIndex(([q]) => q >= z) === -1 ? line.length - 1 : line.findIndex(([q]) => q >= z));
  const [a, b] = [line[i - 1]!, line[i]!];
  return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
};

function carModel(k: Kit, w: number, d: number, coarse: boolean): Model {
  const L = d / 2;
  const hw = w / 2;
  const SILL = 18;
  const BELT = 92;
  const ROOF = 147;
  const FLOOR = CAR_FLOOR_CM;
  const wheels: P3[] = [[hw - 13, 33, L * 0.64], [hw - 13, 33, -L * 0.6]];
  const ARCH = 38;
  // Where the windscreen and the rear window meet the body, and the roof.
  const [screen0, screen1] = [L * 0.413, L * 0.19];
  const [rear0, rear1] = [-L * 0.715, -L * 0.54];
  /** Seen from the side: the shoulder, the crease below it. Seen from above: how far in the sides are. */
  const top = [[-L, 82], [-L * 0.86, 88], [rear0, BELT], [screen0, BELT], [L * 0.86, 80], [L, 72]] as const;
  const crease = [[-L, 68], [-L * 0.86, 73], [L * 0.86, 73], [L, 62]] as const;
  const inset = [[-L, 9], [-L * 0.86, 0], [L * 0.86, 0], [L, 11]] as const;
  const sideX = (y: number, z: number) => {
    const c = along(crease, z);
    return hw - along(inset, z) - (y < c ? ((c - y) / (c - SILL)) * 4 : ((y - c) / (BELT - 73)) * 6);
  };
  const archY = (z: number) => Math.max(SILL, ...wheels.map((c) => (Math.abs(z - c[2]) < ARCH ? c[1] + Math.sqrt(ARCH ** 2 - (z - c[2]) ** 2) : 0)));
  // Straight stretches, with small steps only round the wheels.
  const round = coarse ? 12 : 24;
  const stops = [...new Set([...top, ...crease, ...inset].map(([z]) => z)), ...wheels.flatMap((c) => Array.from({ length: round + 1 }, (_, i) => c[2] - ARCH * Math.cos((i / round) * Math.PI)))].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1]! > 0.01);
  for (const s of [-1, 1]) {
    const p = (y: number, z: number): P3 => [s * sideX(y, z), y, z];
    for (let i = 0; i + 1 < stops.length; i++) {
      const [z0, z1] = [stops[i]!, stops[i + 1]!];
      const [a0, a1] = [archY(z0 + 1e-4), archY(z1 - 1e-4)];
      flat(k, 'paint', [p(a0, z0), p(a1, z1), p(along(crease, z1), z1), p(along(crease, z0), z0)], [s, 0, 0]);
      flat(k, 'paint', [p(along(crease, z0), z0), p(along(crease, z1), z1), p(along(top, z1), z1), p(along(top, z0), z0)], [s, 0.2, 0]);
      // Inside the arches.
      if (a0 > SILL || a1 > SILL) {
        const mid = wheels.reduce((m, c) => (Math.abs(c[2] - z0) < Math.abs(m[2] - z0) ? c : m));
        const inner = (y: number, z: number): P3 => [s * (hw - 34), y, z];
        flat(k, 'black', [p(a0, z0), p(a1, z1), inner(a1, z1), inner(a0, z0)], [0, mid[1] - (a0 + a1) / 2, mid[2] - (z0 + z1) / 2]);
        flat(k, 'black', [inner(SILL, z0), inner(SILL, z1), inner(a1, z1), inner(a0, z0)], [s, 0, 0]);
      }
    }
    for (const [x, y, z] of wheels) {
      k.group([s * x, y, z], [0, s * 90, 0], () => {
        k.turned('rubber', [0, 0, 0], [[20, -9], [31, -9], [33, -6], [33, 6], [31, 9], [21, 9]], 36);
        k.turned('silver', [0, 0, 0], [[21, 8.5], [19.5, 6], [6, 5], [5, 8], [0, 8]], 36);
        for (let i = 0; i < 5; i++) k.group([0, 0, 6.5], [0, 0, i * 72], () => k.box('silver', [0, 12, 0], [4.6, 18, 2.4], 0.8));
      });
    }
    // Doors: the gaps round them, and their handles.
    const gap = (y0: number, z0: number, y1: number, z1: number) => {
      const q = (y: number, z: number, o: number): P3 => [s * (sideX(y, z) + o), y, z];
      flat(k, 'black', [q(y0, z0 - 0.45, 0.2), q(y0, z0 + 0.45, 0.2), q(y1, z1 + 0.45, 0.2), q(y1, z1 - 0.45, 0.2)], [s, 0, 0]);
    };
    for (const z of [L * 0.4, -L * 0.19]) {
      gap(26, z, 73, z);
      gap(73, z, BELT, z);
    }
    gap(26, -L * 0.42, 73, -L * 0.42);
    for (const z of [-L * 0.1, -L * 0.36]) k.box('silver', [s * (sideX(78, z) + 0.8), 79, z], [2.2, 2.6, 15], 0.8);
    flat(k, 'black', [p(26.3, -L * 0.42), p(26.3, L * 0.4), p(25.4, L * 0.4), p(25.4, -L * 0.42)].map(([x, y, z]) => [x + s * 0.2, y, z] as P3), [s, 0, 0]);

    // Pillars and the frame of the roof, all in one leaning plane, `thick` deep.
    const roofX = hw - 20;
    const beltX = sideX(BELT, 0);
    const at = (z: number, y: number, o = 0): P3 => [s * (beltX + ((roofX - beltX) * (y - BELT)) / (ROOF - BELT) - o), y, z];
    const thick = 5;
    const post = (z0: number, z1: number, t0: number, t1: number) => bar(k, 'paint', [at(z0, BELT - 1), at(z1, BELT - 1), at(z1, BELT - 1, thick), at(z0, BELT - 1, thick)], [at(t0, ROOF), at(t1, ROOF), at(t1, ROOF, thick), at(t0, ROOF, thick)]);
    post(screen0, screen0 - 8, screen1, screen1 - 7);
    post(-L * 0.19 + 4, -L * 0.19 - 4, -L * 0.19 + 3.5, -L * 0.19 - 3.5);
    post(rear0, rear0 + 24, rear1, rear1 + 15);
    const slope = (z0: number, z1: number, y: number) => z0 + ((z1 - z0) * (y - BELT)) / (ROOF - BELT);
    const rail = ROOF - 5;
    bar(k, 'paint', [at(slope(screen0, screen1, rail), rail), at(screen1, ROOF), at(screen1, ROOF, thick), at(slope(screen0, screen1, rail), rail, thick)], [at(slope(rear0, rear1, rail), rail), at(rear1, ROOF), at(rear1, ROOF, thick), at(slope(rear0, rear1, rail), rail, thick)]);

    // Door trim inside, and the top of the doors.
    const inX = hw - 13;
    flat(k, 'black', [[s * inX, FLOOR, -L * 0.58], [s * inX, FLOOR, screen0], [s * inX, BELT, screen0], [s * inX, BELT, -L * 0.58]], [-s, 0, 0]);
    flat(k, 'black', [[s * inX, BELT, -L * 0.58], [s * inX, BELT, screen0], p(BELT, screen0), p(BELT, -L * 0.58)], [0, 1, 0]);
    // Footwell, inside of the front wheels.
    const footX = hw - 34;
    flat(k, 'black', [[s * footX, FLOOR, screen0], [s * footX, FLOOR, L * 0.56], [s * footX, 76, L * 0.56], [s * footX, 76, screen0]], [-s, 0, 0]);
    flat(k, 'black', [[s * footX, FLOOR, screen0], [s * inX, FLOOR, screen0], [s * inX, BELT, screen0], [s * footX, BELT, screen0]], [0, 0, -1]);
    // Bonnet and boot lid: flat, a little higher along the middle.
    const lids = [...new Set([...top, ...crease, ...inset].map(([z]) => z))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < lids.length; i++) {
      const [z0, z1] = [lids[i]!, lids[i + 1]!];
      if (z1 > rear0 + 0.01 && z0 < screen0 - 0.01) continue;
      const row = (z: number): [P3, P3, P3] => {
        const y = along(top, z);
        const x = sideX(y, z);
        return [[s * x, y, z], [s * x * 0.72, y + 1.6, z], [0, y + 1.6, z]];
      };
      const [a, b] = [row(z0), row(z1)];
      flat(k, 'paint', [a[0], b[0], b[1], a[1]], [0, 1, 0]);
      flat(k, 'paint', [a[1], b[1], b[2], a[2]], [0, 1, 0]);
    }
    // Nose and tail.
    for (const e of [-1, 1]) {
      const z = e * L;
      const [yc, yt] = [along(crease, z), along(top, z)];
      const x = sideX(yt, z);
      flat(k, 'paint', [[0, SILL, z], [s * sideX(SILL, z), SILL, z], [s * sideX(yc, z), yc, z], [s * x, yt, z], [s * x * 0.72, yt + 1.6, z], [0, yt + 1.6, z]], [0, 0, e]);
    }
    k.box('glass', [s * (hw - 32), 58, L], [32, 11, 4], 1);
    k.box('white', [s * (hw - 32), 58, L + 1.6], [12, 6, 1.6], 0.6);
    k.box('red', [s * (hw - 30), 66, -L], [34, 9, 4], 1);
    k.box('black', [s * (sideX(BELT, screen0) + 2), 95, screen0 - 14], [10, 3, 3], 0.6);
    k.box('paint', [s * (hw + 5), 99, screen0 - 14], [16, 11, 6], 1.6);
  }
  // Underneath, the floor and the walls at either end of the inside, the shelf behind the back seat.
  flat(k, 'black', [[-hw + 34, SILL, -L], [hw - 34, SILL, -L], [hw - 34, SILL, L], [-hw + 34, SILL, L]], [0, -1, 0]);
  for (const s of [-1, 1]) flat(k, 'black', [[s * (hw - 34), SILL, wheels[1]![2] + ARCH], [s * (hw - 4), SILL, wheels[1]![2] + ARCH], [s * (hw - 4), SILL, wheels[0]![2] - ARCH], [s * (hw - 34), SILL, wheels[0]![2] - ARCH]], [0, -1, 0]);
  const inX = hw - 13;
  flat(k, 'black', [[-inX, FLOOR, -L * 0.58], [inX, FLOOR, -L * 0.58], [inX, FLOOR, screen0], [-inX, FLOOR, screen0]], [0, 1, 0]);
  flat(k, 'black', [[-hw + 34, FLOOR, screen0], [hw - 34, FLOOR, screen0], [hw - 34, FLOOR, L * 0.56], [-hw + 34, FLOOR, L * 0.56]], [0, 1, 0]);
  flat(k, 'black', [[-hw + 34, FLOOR, L * 0.56], [hw - 34, FLOOR, L * 0.56], [hw - 34, 76, L * 0.56], [-hw + 34, 76, L * 0.56]], [0, 0, -1]);
  flat(k, 'black', [[-inX, FLOOR, -L * 0.58], [inX, FLOOR, -L * 0.58], [inX, BELT, -L * 0.58], [-inX, BELT, -L * 0.58]], [0, 0, 1]);
  const shelfX = sideX(BELT, 0);
  flat(k, 'black', [[-shelfX, BELT, -L * 0.58], [shelfX, BELT, -L * 0.58], [shelfX, BELT, rear0], [-shelfX, BELT, rear0]], [0, 1, 0]);
  // Roof: a flat panel with bevelled sides, and its lining.
  const roofX = hw - 20;
  const rim = (z: number, y: number): P3[] => [[-roofX, y - 5, z], [-roofX, y, z], [-roofX + 9, y + 3.5, z], [roofX - 9, y + 3.5, z], [roofX, y, z], [roofX, y - 5, z]];
  bar(k, 'paint', rim(screen1, ROOF), rim(rear1, ROOF));
  flat(k, 'black', [[-roofX + 5, ROOF - 5.2, screen1 - 1], [roofX - 5, ROOF - 5.2, screen1 - 1], [roofX - 5, ROOF - 5.2, rear1 + 1], [-roofX + 5, ROOF - 5.2, rear1 + 1]], [0, -1, 0]);
  // Bumpers, grille and plates.
  for (const e of [-1, 1]) k.box('black', [0, 34, e * (L - 1)], [w - 24, 15, 9], 2);
  k.box('black', [0, 58, L], [w - 100, 9, 2], 0.6);
  for (const e of [-1, 1]) k.box('white', [0, 35, e * (L + 3.6)], [50, 10, 0.8], 0.2);
  // Two seats in front and one across the back; whoever sits a little forward of a seat's middle is on it.
  const front = -wheelAt(w, d).x;
  for (const s of [-1, 1]) k.group([s * front, 0, wheelAt(w, d).ahead - WHEEL.ahead - SEAT_BACK], [0, 0, 0], () => bucketSeat(k, coarse));
  const rear = backSeat(w, d);
  k.group([0, 0, -rear.back - SEAT_BACK], [0, 0, 0], () => backBench(k, w - 32, rear.room, coarse));
  // Dashboard, with the steering wheel on its column.
  k.box('black', [0, 83, L * 0.36], [w - 34, 14, 24], 5);
  const wheel = wheelAt(w, d);
  k.box('black', [wheel.x, 90, L * 0.36 + 1], [38, 9, 20], 4);
  k.group([wheel.x, WHEEL.heightCm, wheel.ahead], [WHEEL.leanDeg, 0, 0], () => {
    const ring = Array.from({ length: 13 }, (_, i) => [WHEEL.r + Math.cos((i / 12) * Math.PI * 2) * 1.5, Math.sin((i / 12) * Math.PI * 2) * 1.5] as const).reverse();
    k.turned('black', [0, 0, 0], ring, 48);
    // Pad in the middle, spokes to either side and down, and the column into the dashboard.
    k.box('black', [0, -0.5, 1.5], [13, 11, 4.5], 2);
    for (const s of [-1, 1]) k.box('black', [s * 11.5, 0, 1.6], [12, 3.2, 1.8], 0.7);
    k.box('black', [0, -11.5, 1.6], [4, 12, 1.8], 0.7);
    k.box('silver', [0, -0.5, -0.9], [3.4, 2.4, 0.5], 0.2);
    k.rod('black', [0, 0, 3], [0, 0, 32], 7);
  });
  return k.done();
}
