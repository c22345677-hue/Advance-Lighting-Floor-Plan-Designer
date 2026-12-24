// The camera and the teleprompter for the camera views: a shoulder-mount broadcast camera with its
// zoom lens on a tripod, and the same camera behind a prompter's glass. The lens is on the height
// asked for; sizes are those of the real things (2/3-inch camcorders, a 19-inch prompter).
import { Kit, type Model, type Stuff } from './kit';
import type { P3 } from './sculpt';

/** Where the lens mount is; the body goes back from here, the lens forward. */
const MOUNT = 8;

/** A slab with its rim eased off: an outline from the side, thinner towards both faces. */
function slab(k: Kit, s: Stuff, zy: readonly (readonly [number, number])[], w: number, ease = 0.7) {
  const cz = zy.reduce((v, q) => v + q[0], 0) / zy.length;
  const cy = zy.reduce((v, q) => v + q[1], 0) / zy.length;
  const half = Math.max(...zy.map(([z]) => Math.abs(z - cz)));
  const high = Math.max(...zy.map(([, y]) => Math.abs(y - cy)));
  k.side(s, zy, w - ease * 2);
  k.side(s, zy.map(([z, y]) => [cz + (z - cz) * (1 - ease / half), cy + (y - cy) * (1 - ease / high)] as const), w);
}

/** The camera itself, its lens along +z at height 0. The operator's side is -x. */
function broadcastCamera(k: Kit) {
  k.group([0, 0, MOUNT], [0, 0, 0], () => {
    // Body: higher at the back, a step down at the front plate, hollowed out below for the shoulder.
    slab(k, 'shell', [[0, -4.5], [0, 7], [-2, 8.6], [-16, 9.2], [-28, 10.6], [-35, 9.6], [-36, 8], [-36, -4.6], [-34, -5.4], [-8, -5.4]], 12.4);
    slab(k, 'black', [[-0.4, -4], [-9, -4], [-10.5, -8], [-9.5, -9.4], [-1.4, -9.4], [-0.4, -8]], 12.8, 0.5);
    slab(k, 'black', [[-25, -4.8], [-35.6, -4.8], [-36.4, -7.4], [-35, -8.8], [-27.5, -8.8]], 11.6, 0.6);
    // The shoulder pad's arch between them.
    const arch: P3[] = [[0, -8.6, -9.6], [0, -7.2, -12.4], [0, -6.5, -17.5], [0, -7.2, -23], [0, -8.4, -26.4]];
    for (let n = 0; n + 1 < arch.length; n++) {
      const [a, b] = [arch[n]!, arch[n + 1]!];
      const l = Math.hypot(b[1] - a[1], b[2] - a[2]);
      k.group([0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [(Math.atan2(b[1] - a[1], a[2] - b[2]) * 180) / Math.PI, 0, 0], () => k.box('rubber', [0, 0, 0], [10.4, 1.7, l + 1], 0.6));
    }
    // Battery on its plate.
    k.box('black', [0, 3.4, -36.8], [9.6, 13.6, 1.8], 0.5);
    k.box('shell', [0, 3.4, -40.6], [9, 13, 6.2], 1);
    k.box('black', [0, 6, -43.8], [6, 3, 0.4], 0.1);

    // The operator's side: a screen that folds out, meters, the card door, rows of knobs and switches.
    k.group([-6.2, 0, 0], [0, 0, 0], () => {
      const plate = (s: Stuff, z: number, y: number, l: number, h: number, t = 0.5, r = 0.2) => k.box(s, [-t / 2 + 0.1, y, z], [t, h, l], r);
      const knob = (z: number, y: number, d: number, out = 1, s: Stuff = 'black') => {
        k.rod(s, [0, y, z], [-out, y, z], d, d * 0.86, 18);
        k.box('white', [-out, y + d * 0.24, z], [0.08, d * 0.34, 0.14], 0);
      };
      plate('black', -17.6, 3.1, 11.6, 7.4, 0.9, 0.35);
      plate('screen', -17.6, 3.3, 9.6, 5.9, 1);
      for (let n = 0; n < 4; n++) plate('white', -14.6 - (n % 2) * 0.5, 5.2 - n * 0.55, 2.6 - (n % 2), 0.13, 1.05, 0);
      plate('black', -28.6, 4.4, 8.8, 6.6, 0.5, 0.3);
      plate('screen', -28, 3.5, 5.6, 2.9, 0.6);
      for (const [y, l] of [[4.2, 4.4], [3.3, 3.2], [2.6, 4]] as const) plate('azure', -25.7 - l / 2, y, l, 0.36, 0.66, 0);
      for (const y of [6, 3]) knob(-33.9, y, 1.7, 0.9);
      for (let n = 0; n < 4; n++) plate(n === 2 ? 'orange' : 'metal', -25.4 - n * 1.6, 6.7, 0.8, 0.5, 0.75, 0.1);
      plate('black', -17.6, -2.9, 11.8, 3.8, 0.7, 0.4);
      plate('screen', -17.6, -2.9, 8, 2.3, 0.8);
      plate('bindGreen', -20, -2.9, 0.4, 0.5, 0.9, 0);
      plate('black', -29.4, -2.2, 6.6, 4.4, 0.6, 0.2);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) plate(j ? 'steel' : 'orange', -27.6 - i * 1.8, -1.2 - j * 1.9, 0.5, 0.9, 0.85, 0.1);
      knob(-9, 5.2, 2.1, 1.3);
      knob(-9, 2.1, 2.1, 1.3);
      for (const [z, y] of [[-6, 6.2], [-6, 3.9], [-3.4, 0.8], [-9, -1], [-6.4, -1]] as const) knob(z, y, 1.2, 0.7);
      plate('orange', -5.9, 1.6, 0.5, 0.5, 0.6, 0.1);
      plate('orange', -5.9, 0.4, 0.5, 0.5, 0.6, 0.1);
      plate('black', -5.6, -3.4, 8.4, 1.9, 1.1, 0.4);
      for (let n = 0; n < 4; n++) k.rod('steel', [-0.9, -3.4, -2.6 - n * 2], [-1.9, -2.9, -2.6 - n * 2], 0.6, 0.75, 10);
      for (const z of [-3, -6.4]) knob(z, -7, 1.5, 0.7);
    });
    // The other side: a smooth cover with vents and a badge.
    slab(k, 'black', [[-5, 6], [-20, 7.6], [-31, 8.4], [-32, -3.6], [-6, -3.6]], 13, 0.4);
    k.box('white', [6.55, 2.6, -15], [0.1, 1.1, 6], 0);
    k.box('azure', [6.55, -1.8, -11], [0.1, 1, 3.6], 0);
    for (let n = 0; n < 5; n++) k.box('shell', [6.5, 5.6 - n * 0.9, -28], [0.3, 0.35, 5], 0.1);

    // Front plate, its white balance button, and the mount.
    k.box('black', [0, 1, 0.2], [11.6, 13, 1], 0.4);
    k.turned('black', [0, 0, 0], [[5.2, 0], [5.2, 1.1], [4.4, 1.3], [4.4, 2]], 28);
    k.rod('steel', [-4.4, 5.2, 0.4], [-4.4, 5.2, 1.6], 1.3);
    // The zoom lens: rear barrel, iris, zoom and focus rings with their ribs, green ring, square hood.
    k.turned('black', [0, 0, 0], [[3.4, 1.8], [3.4, 5], [3.8, 5.1], [3.8, 6.4], [3.5, 6.5], [3.5, 8.4], [3.9, 8.5], [3.9, 10.6], [4.1, 10.7], [4.5, 13.4], [4.7, 13.5], [4.7, 18.4], [4.9, 18.6], [4.9, 20.2]], 32);
    k.turned('bindGreen', [0, 0, 0], [[4.9, 18.7], [4.98, 18.7], [4.98, 19], [4.9, 19]], 32);
    for (let n = 0; n < 18; n++) {
      const a = (n / 18) * Math.PI * 2;
      k.group([0, 0, 0], [0, 0, (a * 180) / Math.PI], () => k.box('rubber', [4.75, 0, 16], [0.36, 0.9, 4], 0.15));
    }
    for (const [z, r] of [[5.7, 3.84], [9.4, 3.94]] as const) for (let n = 0; n < 5; n++) k.group([0, 0, 0], [0, 0, 130 + n * 13], () => k.box(n % 2 ? 'white' : 'orange', [r, 0, z], [0.1, 0.34, 0.5], 0));
    k.turned('glass', [0, 0, 0], [[4.5, 19.6], [3, 20.5], [0, 20.9]], 28);
    k.turned('black', [0, 0, 0], [[4.9, 20], [4.5, 19.4]], 28, true);
    const [hw, hh] = [6.4, 5.2];
    for (const s of [-1, 1]) {
      k.group([0, s * (hh - 0.3), 19.6], [-s * 5, 0, 0], () => k.box('black', [0, 0, 3], [hw * 2, 0.5, 6.4], 0.2));
      k.group([s * (hw - 0.3), 0, 19.6], [0, s * 5, 0], () => k.box('black', [0, 0, 3], [0.5, hh * 2, 6.4], 0.2));
    }
    k.box('black', [0, 0, 19.2], [hw * 2 - 0.6, hh * 2 - 0.6, 0.6], 0.2);
    // The servo with its hand strap, on the far side.
    slab2(k, 5.6, -0.8, 8);
    // Handle.
    k.path('black', [[0, 8, -4.4], [0, 14.2, -5.6], [0, 15.8, -8], [0, 16.6, -21], [0, 15.2, -26], [0, 9.6, -31]], 2.7);
    k.rod('rubber', [0, 15.9, -9.5], [0, 16.55, -20.5], 3.2, 3.2, 16);
    k.rod('steel', [-1.9, 15.6, -23.6], [1.9, 15.6, -23.6], 1);
    k.box('black', [0, 14.4, -3.4], [3.4, 2.6, 4.6], 0.5);
    k.box('black', [0, 16.2, -3.6], [2.2, 1.2, 3], 0.2);
    // Viewfinder: a barrel across the front, its eyepiece slanting up and back on the operator's side.
    k.rod('black', [0, 11.4, -2.6], [0, 11.4, 3], 2.2);
    k.rod('shell', [3.6, 11.4, 2.6], [-3.4, 11.4, 2.6], 4.4, 4.4, 24);
    k.rod('black', [-3.2, 11.4, 2.6], [-9.4, 11.4, 2.6], 6.8, 6.8, 28);
    k.rod('metal', [-9.3, 11.4, 2.6], [-9.7, 11.4, 2.6], 5.2, 5, 28);
    k.box('azure', [-9.72, 11.4, 2.6], [0.06, 0.8, 2.6], 0);
    k.group([-6.4, 11.4, 2.6], [-38, 180, 0], () => {
      k.turned('black', [0, 0, 0], [[2.6, 1], [2.7, 4], [3, 4.1], [3, 5.6], [2.7, 5.7], [2.8, 8], [3.3, 8.2], [3.3, 9.6]], 26);
      k.turned('rubber', [0, 0, 0], [[3.2, 9.5], [3.5, 10.4], [4.2, 12.4], [3.9, 12.5], [2.8, 10.8]], 26);
      k.turned('glass', [0, 0, 0], [[2.8, 10.7], [0, 10.9]], 20);
    });
    for (let n = 0; n < 4; n++) k.rod('steel', [-2.6 + n * 1.6, 9, 4], [-2.6 + n * 1.6, 9, 5.2], 0.9, 0.9, 10);
    k.box('black', [-0.2, 9, 3], [7, 1.6, 2.4], 0.4);
    // Microphone in its foam.
    k.rod('black', [2.2, 12.6, 1], [2.2, 12.6, 6], 2);
    k.rod('rubber', [2.2, 12.6, 5], [2.2, 12.6, 15.6], 3.9, 3.9, 20);
    k.ball('rubber', [2.2, 12.6, 15.6], [1.95, 1.95, 1.4], 20);
    // Cable from the lens back to the body.
    k.path('black', [[4.4, -3.4, 5], [5, -5.6, 3.4], [4.8, -5.6, 1], [4.4, -4, 0.4]], 0.7);
  });
}

/** The grip that drives the zoom, hung on the side of the lens. */
function slab2(k: Kit, x: number, y: number, z: number) {
  k.box('black', [x, y, z], [4.6, 7.4, 8.6], 1.8);
  k.box('shell', [x - 0.2, y + 3.8, z + 1.4], [3, 0.8, 2.4], 0.35);
  k.box('rubber', [x + 2.9, y, z - 0.6], [0.7, 4.6, 8], 0.3);
  k.box('white', [x + 2.35, y + 2.4, z + 2.4], [0.1, 0.8, 1.2], 0);
}

/** Fluid head and tripod under a plate whose underside is at `y`, `z` ahead; `bars` pan handles. */
function tripod(k: Kit, y: number, z: number, bars: 1 | 2, legs = true) {
  k.group([0, y, z], [0, 0, 0], () => {
    k.box('black', [0, -1.6, 0], [8, 3.2, 14], 0.8);
    k.rod('black', [-6.6, -6.6, 0], [6.6, -6.6, 0], 9.4, 9.4, 28);
    for (const s of [-1, 1]) {
      k.rod('shell', [s * 6.4, -6.6, 0], [s * 7.4, -6.6, 0], 7.4, 7, 28);
      k.rod('steel', [s * 7.3, -6.6, 0], [s * 7.6, -6.6, 0], 3.4, 3.2, 20);
    }
    k.box('black', [0, -4.4, 0], [9.6, 5, 9.6], 1.2);
    k.rod('black', [0, -14.6, 0], [0, -9, 0], 11.4, 9.6, 28);
    k.rod('red', [-3, -2.4, 7], [-3, -2.4, 7.9], 1.5);
    for (const s of bars === 2 ? [-1, 1] : [-1]) {
      k.rod('metal', [s * 7, -6.6, -2], [s * 9, -8, -8], 2.4);
      k.rod('black', [s * 9, -8, -8], [s * 15, -18, -44], 1.9);
      k.rod('rubber', [s * 13.6, -15.8, -36], [s * 15.6, -19, -48], 3.4, 3.2, 16);
    }
  });
  const top = y - 15;
  // Down on the floor the legs are off: just the head.
  if (!legs || top < 8) return;
  for (const a of [90, 210, 330]) {
    const x = Math.cos((a * Math.PI) / 180);
    const f = Math.sin((a * Math.PI) / 180);
    const p = (t: number, side: number): P3 => [x * (5 + 45 * t) - f * side, top * (1 - t) + 2 * t, z + f * (5 + 45 * t) + x * side];
    for (const s of [-2.6, 2.6]) k.rod('metal', p(0, s), p(0.55, s), 2.4);
    k.rod('black', p(0.45, 0), p(1, 0), 2.8);
    k.box('black', p(0.52, 0), [7, 5, 7], 1);
    k.rod('metal', p(0.72, 0), [0, top * 0.24, z], 1.4);
    k.ball('rubber', p(1, 0), [2.4, 2, 2.4], 10);
  }
  k.rod('shell', [0, top - 4, z], [0, top + 1, z], 15);
}

// ---- Teleprompter -------------------------------------------------------------------------

/** The glass: where its lower and upper edges are [z, y], leaning out over the monitor, and its width. */
const FOOT = [29, -24] as const;
const HEAD = [59, 15.5] as const;
const WIDE = 45;
const LEAN = (Math.atan2(HEAD[1] - FOOT[1], HEAD[0] - FOOT[0]) * 180) / Math.PI;
const TALL = Math.hypot(HEAD[1] - FOOT[1], HEAD[0] - FOOT[0]);
/** Under the rails, which carry it all. */
const RAILS = -30;

/** Anything drawn flat on the glass: x across, y up its slope, z out of it towards the presenter. */
const onGlass = (k: Kit, make: () => void) => k.group([0, (FOOT[1] + HEAD[1]) / 2, (FOOT[0] + HEAD[0]) / 2], [90 - LEAN, 0, 0], make);

/** Lines of a script: words as bars, the same every time. */
function script(k: Kit, w: number, h: number, rows: number, z: number) {
  const roll = (n: number) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5) % 1;
  for (let r = 0; r < rows; r++) {
    const y = h / 2 - ((r + 0.5) * h) / rows;
    const words: number[] = [];
    let used = 0;
    for (let n = 0; used < w * 0.82; n++) {
      const l = Math.min(w - used, w * (0.06 + 0.2 * roll(r * 17 + n)));
      words.push(l);
      used += l + w * 0.035;
    }
    let x = -(used - w * 0.035) / 2;
    for (const l of words) {
      k.box('glowDim', [x + l / 2, y, z], [l, (h / rows) * 0.36, 0.05], 0);
      x += l + w * 0.035;
    }
  }
}

/** The black cloth from the back of the glass's frame to the lens, gathered around it. */
function hood(k: Kit) {
  const [N, M] = [72, 12];
  const lens = { z: MOUNT + 9, r: 5 };
  const [c, s] = [Math.cos((LEAN * Math.PI) / 180), Math.sin((LEAN * Math.PI) / 180)];
  const mid = [(FOOT[0] + HEAD[0]) / 2 - s * 2.4, (FOOT[1] + HEAD[1]) / 2 + c * 2.4] as const;
  const [hw, hh] = [WIDE / 2 - 2, TALL / 2 - 2];
  const at = (i: number, j: number): P3 => {
    const a = (i / N) * Math.PI * 2;
    const t = j / M;
    const [u, v] = [Math.cos(a), Math.sin(a)];
    const out = 1 / Math.max(Math.abs(u), Math.abs(v));
    // On the frame, and round the lens.
    const p: P3 = [u * out * hw, mid[1] + v * out * hh * s, mid[0] + v * out * hh * c];
    const pleat = 1 + 0.07 * Math.sin(a * 18) * t * (1.25 - t);
    const q: P3 = [u * lens.r * pleat, v * lens.r * pleat, lens.z];
    // Full near the frame, then drawn in.
    const e = t ** 1.5;
    const sag = Math.sin(t * Math.PI) * 3.2;
    return [p[0] + (q[0] - p[0]) * e + u * sag, p[1] + (q[1] - p[1]) * e + v * sag * 0.6 - sag * 0.5, p[2] + (q[2] - p[2]) * t];
  };
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= M; j++)
    for (let i = 0; i <= N; i++) {
      const [a, b] = [at(i + 0.5, j), at(i - 0.5, j)];
      const [d, e] = [at(i, Math.min(M, j + 0.5)), at(i, Math.max(0, j - 0.5))];
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as const;
      const v = [d[0] - e[0], d[1] - e[1], d[2] - e[2]] as const;
      let n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]];
      const l = Math.hypot(...n) || 1;
      n = n.map((x) => x / l);
      pos.push(...at(i, j));
      nor.push(...n);
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + N + 1;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
  k.raw('duvetyne', pos, nor, idx);
  k.raw('duvetyne', pos, nor.map((x) => -x), idx.map((_, q) => idx[q - (q % 3) + [0, 2, 1][q % 3]!]!));
  k.rod('rubber', [0, -6, lens.z + 0.4], [0.8, -10.5, lens.z + 1], 0.5);
}

/** The teleprompter round the camera: monitor lying face up, slanted glass, hood, riser and rails. */
function prompter(k: Kit) {
  // The frame of the glass, open in the middle.
  onGlass(k, () => {
    const t = 3.6;
    for (const s of [-1, 1]) {
      k.box('shell', [(s * (WIDE - t)) / 2, 0, -1.4], [t, TALL, 4.6], 0.9);
      k.box('shell', [0, (s * (TALL - t)) / 2, -1.4], [WIDE - 1, t, 4.6], 0.9);
    }
    k.box('pane', [0, 0, 0.2], [WIDE - t * 2 + 0.6, TALL - t * 2 + 0.6, 0.4], 0);
    script(k, WIDE - 13, TALL - 17, 6, 0.55);
  });
  hood(k);
  // The monitor under it and its box of electronics.
  k.box('shell', [0, -24.6, 51], [WIDE, 3, 38], 0.6);
  k.box('screen', [0, -23.1, 51.6], [WIDE - 4, 0.2, 33], 0);
  k.group([0, -22.98, 51.6], [90, 0, 0], () => script(k, WIDE - 13, 26, 6, 0));
  k.box('black', [0, -28, 46], [WIDE - 8, 4.6, 26], 0.6);
  for (const s of [-1, 1]) for (let n = 0; n < 9; n++) k.box('duvetyne', [s * (WIDE / 2 - 4), -28, 37 + n * 2.1], [0.2, 2.6, 0.9], 0.05);
  for (let n = 0; n < 4; n++) k.box('steel', [-14 + n * 1.6, -24.4, 70.05], [0.9, 0.5, 0.2], 0.05);
  // Knuckles that hold the frame at its angle.
  for (const s of [-1, 1]) {
    slabAt(k, s * 13, [[33, -26], [31.5, -19], [27, -15.5], [22, -17], [18, -28], [33, -28.5]]);
    k.rod('steel', [s * 13 - 1.6, -20.5, 26.5], [s * 13 + 1.6, -20.5, 26.5], 3, 3, 18);
  }
  k.box('steel', [0, -28.8, 25], [30, 1.6, 9], 0.3);
  // Rails, their clamps, and the riser under the camera.
  for (const s of [-1, 1]) k.rod('alu', [s * 5, RAILS, -21], [s * 5, RAILS, 44], 2.2, 2.2, 18);
  k.box('black', [0, RAILS, -21.6], [14, 3.4, 1.6], 0.4);
  k.box('steel', [0, RAILS + 0.4, -8], [15, 2.6, 13], 0.4);
  for (const s of [-1, 1]) k.rod('black', [s * 7.5, RAILS, -8], [s * 10, RAILS, -8], 2.2);
  k.box('black', [0, -27.7, -8], [13, 1, 21], 0.3);
  k.box('black', [0, -12.6, -8], [13, 1, 21], 0.3);
  for (const z of [-18, 2]) {
    // Two uprights with a slot in each.
    for (const s of [-1, 1]) k.box('black', [s * 5, -20.2, z], [3, 15, 1], 0.3);
    for (const y of [-25.6, -14.8]) k.box('black', [0, y, z], [12, 4.4, 1], 0.3);
  }
  k.box('metal', [0, -10.9, -8], [9, 2.4, 26], 0.5);
  k.box('red', [-4.7, -10.8, -4], [0.6, 0.9, 2.6], 0.2);
  // Cables down from the monitor.
  k.path('black', [[6, -29, 33], [7, -36, 28], [6, -48, 18], [5, -60, 12]], 0.9);
}
function slabAt(k: Kit, x: number, zy: readonly (readonly [number, number])[]) {
  k.side('black', zy, 2.4, x);
}

/**
 * A broadcast camera on its tripod, the lens at `h` cm; `prompt`: behind the glass of a teleprompter;
 * `mounted`: only on its head, which stands in the middle (on a dolly's column, a crane's arm).
 */
export function cameraModel(h: number, prompt = false, mounted = false): Model {
  const k = new Kit();
  const z = prompt ? 9 : -8;
  k.group([0, 0, mounted ? -z : 0], [0, 0, 0], () => {
  k.group([0, h, 0], [0, 0, 0], () => {
    broadcastCamera(k);
    if (prompt) prompter(k);
    else k.box('metal', [0, -10.4, -9], [8, 2, 24], 0.5);
  });
  tripod(k, prompt ? h + RAILS - 1.6 : h - 11.4, z, prompt ? 2 : 1, !mounted);
  });
  return k.done();
}
