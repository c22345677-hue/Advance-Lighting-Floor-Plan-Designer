import { clothHeights, flagPin, type FlagCloth } from '../../model/blacks';
import { DOLLY_DECK_CM, HEAD_CM, HEAD_PROMPTER_CM, type DollyMount } from '../../model/dolly';
import { STAND_SPECS, type StandKind } from '../../model/stands';
import { describe, expect, it } from 'vitest';
import { cameraModel } from './cameraGear';
import { boomEnd, fixtureModel, dollyModel, flagStand, standModel, type FixtureSpec } from './gear3d';
import { propModel } from './furniture3d';
import { openingModel } from './openings3d';
import { openingOf } from '../../model/openings';
import { LIBRARY } from '../../library/items';
import { headAt, humanPartsNow, lookOf, onNeck } from './human';
import type { Geometry } from './sculpt';

/** No holes in the numbers, triangles facing the way their normals do (bar a few slivers in sharp creases). */
function check(g: Geometry) {
  expect(g.indices.length).toBeGreaterThan(0);
  expect(g.positions.every(Number.isFinite)).toBe(true);
  expect(g.normals.every(Number.isFinite)).toBe(true);
  let wrong = 0;
  let all = 0;
  for (let t = 0; t < g.indices.length; t += 3) {
    const [a, b, c] = [g.indices[t]! * 3, g.indices[t + 1]! * 3, g.indices[t + 2]! * 3];
    const p = g.positions;
    const u = [0, 1, 2].map((k) => p[b + k]! - p[a + k]!) as [number, number, number];
    const v = [0, 1, 2].map((k) => p[c + k]! - p[a + k]!) as [number, number, number];
    // Clockwise from outside (the engine is left-handed), so the cross product points inwards.
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (area < 1e-9) continue;
    const m = [0, 1, 2].map((k) => g.normals[a + k]! + g.normals[b + k]! + g.normals[c + k]!);
    all++;
    if (n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]! > 0) wrong++;
  }
  expect(wrong / all).toBeLessThan(0.05);
}
const span = (gs: Geometry[], axis: number) => {
  const v = gs.flatMap((g) => Array.from(g.positions).filter((_, i) => i % 3 === axis));
  return [v.reduce((a, b) => Math.min(a, b), 1e9), v.reduce((a, b) => Math.max(a, b), -1e9)] as const;
};

describe('people', () => {
  it.each([undefined, 46])('stand and sit on the floor (seat %s)', (seat) => {
    const { head, body } = humanPartsNow(lookOf('someone', true, { seatCm: seat }, 1.55));
    for (const p of [...head, ...body]) check(p.geometry);
    const [lo, hi] = span(body.map((p) => p.geometry), 1);
    expect(lo).toBeGreaterThan(-0.03);
    expect(lo).toBeLessThan(0.05);
    expect(hi).toBeLessThan(1.65);
  });
  it.each(['back', 'right', 'left'] as const)('lie on the floor, head up the way they are turned (%s)', (lie) => {
    const look = lookOf('someone', true, { lie }, 1.7);
    const { head, body } = humanPartsNow(look);
    const parts = [...body.map((p) => p.geometry), ...head.map((p) => onNeck(p.geometry, look))];
    for (const g of parts) check(g);
    const [lo, hi] = span(parts, 1);
    expect(lo).toBeGreaterThan(-0.06);
    expect(lo).toBeLessThan(0.02);
    expect(hi).toBeLessThan(0.75);
    const [feet, crown] = span(parts, 2);
    expect(crown - feet).toBeGreaterThan(1.5);
    expect(crown - feet).toBeLessThan(1.95);
    expect(headAt(look).at[2]).toBeGreaterThan(50);
    // The face looks up, or to the side they lie towards.
    const nose = headAt(look).axes[2];
    expect(nose[lie === 'back' ? 1 : 0]).toBeCloseTo(lie === 'left' ? -1 : 1);
  });
  it('look the same every time', () => {
    expect(lookOf('p1', false, {}, 1)).toEqual(lookOf('p1', false, {}, 1));
  });
});

describe('fixtures', () => {
  const styles: FixtureSpec['style'][] = ['monolight', 'compact', 'cob-reflector', 'cob-softbox', 'fresnel', 'par', 'spot', 'panel', 'pocket', 'ring', 'tube', 'mat', 'air-panel', 'air-tube', 'balloon', 'lantern', 'bulb', 'practical'];
  it.each(styles)('%s has a model that glows', (style) => {
    // (A mat ends at its edge: nothing hangs below it.)
    if (style === 'mat') expect(span(fixtureModel({ style, w: 120, d: 2, h: 60, mods: [] }).head.map((m) => m.geometry), 1)[0]).toBeGreaterThan(-0.32);
    const f = fixtureModel({ style, w: 60, d: 30, h: 40, mods: [] });
    for (const m of [...f.head, ...f.yoke]) check(m.geometry);
    expect(f.head.some((m) => m.stuff === 'glow')).toBe(true);
  });
  it('a softbox makes the light wider', () => {
    const at = (mods: FixtureSpec['mods']) => span(fixtureModel({ style: 'monolight', w: 22, d: 38, h: 22, mods }).head.map((m) => m.geometry), 0)[1];
    expect(at([{ type: 'softbox', w: 90, depth: 50 }])).toBeGreaterThan(0.44);
    expect(at([])).toBeLessThan(0.2);
  });
  it('a stand reaches its height', () => {
    expect(span(standModel(180).map((m) => m.geometry), 1)[1]).toBeCloseTo(1.8, 1);
  });
  it.each(Object.entries(STAND_SPECS).map(([k, v]) => [k as StandKind, v] as const))('a %s stand is sound from its lowest to its highest', (kind, { min, max }) => {
    for (const h of [30, min, (min + max) / 2, max]) {
      const parts = standModel(h, kind);
      for (const p of parts) check(p.geometry);
      const [bottom, top] = span(parts.map((m) => m.geometry), 1);
      expect(bottom).toBeGreaterThan(-0.03);
      expect(top).toBeGreaterThan(h / 100 - 0.02);
      if (h >= min) expect(top).toBeLessThan(h / 100 + 0.03);
    }
  });
});

describe('flags', () => {
  const cloths: FlagCloth[] = ([0, 45, 90] as const).flatMap((deg) => [
    { w: 90, h: 60, deg, floppy: false, edge: false, kind: 'black' },
    { w: 240, h: 120, deg, floppy: true, edge: true, kind: 'black' },
    { w: 180, h: 60, deg, floppy: false, edge: false, kind: 'net', binding: 'green' },
  ]);
  it.each(cloths.flatMap((c) => [c, { ...c, out: true }]).map((c) => [JSON.stringify(c), c] as const))('%s stands on the floor, whole', (_, c) => {
    const [y0, y1] = clothHeights(c, 280);
    const parts = flagStand(c, y0, y1);
    for (const p of parts) check(p.geometry);
    const [bottom, top] = span(parts.map((p) => p.geometry), 1);
    expect(bottom).toBeGreaterThan(-0.03);
    expect(top).toBeLessThan(2.85);
    // The stand is off to the side only with its arm out.
    const x = span(parts.filter((p) => p.stuff === 'red').map((p) => p.geometry), 0);
    expect((x[0]! + x[1]!) / 2 - flagPin(c).x / 100 > 0.5).toBe(!!c.out);
  });
});

describe('boom arms', () => {
  it.each([0, 14])('the weight hangs under the pole, just in from its end (%s° down)', (fall) => {
    const parts = boomEnd(fall);
    for (const p of parts) check(p.geometry);
    const orange = parts.filter((p) => p.stuff === 'orange').map((p) => p.geometry);
    expect(span(orange, 1)[1]).toBeLessThan(0.08);
    expect(span(orange, 1)[0]).toBeLessThan(-0.05);
    // The pole goes on past it.
    expect(span(orange, 2)[1]).toBeLessThan(-0.08);
  });
});

describe('dollies', () => {
  const crane = (x: number, z: number, footCm: number): DollyMount => ({ kind: 'crane', x, z, footCm, camera: true });
  const cases: [string, DollyMount | undefined][] = [
    ['empty', undefined],
    ['with a camera', { kind: 'column', x: 0, z: 34, footCm: 95, camera: true }],
    ['with a camera up high', { kind: 'column', x: 0, z: 34, footCm: 190, camera: true }],
    ['with a crane', crane(0, 135, 150)],
    ['with a crane, boomed down and swung out', crane(135, 0, 34)],
    ['with a crane, boomed up', crane(0, -200, 330)],
  ];
  it.each(cases)('%s stands on the floor, its deck where it should be', (_, mount) => {
    const parts = dollyModel(mount);
    for (const p of parts) check(p.geometry);
    const all = parts.map((p) => p.geometry);
    expect(span(all, 1)[0]).toBeCloseTo(0, 2);
    const deck = span(parts.filter((p) => p.stuff === 'fabric').map((p) => p.geometry), 1);
    expect(deck[1] * 100).toBeCloseTo(DOLLY_DECK_CM, 0);
    // The bowl is right under the camera's head: something black ends at that height, there.
    if (!mount) return;
    const near = parts.filter((p) => p.stuff === 'black').some(({ geometry: g }) => {
      for (let k = 0; k < g.positions.length; k += 3)
        if (Math.abs(g.positions[k + 1]! * 100 - mount.footCm) < 0.5 && Math.hypot(g.positions[k]! * 100 - mount.x, g.positions[k + 2]! * 100 - mount.z) < 9) return true;
      return false;
    });
    expect(near).toBe(true);
  });
  it('a mounted camera is only its head, over the middle', () => {
    const [free, on] = [cameraModel(120), cameraModel(120, false, true)].map((m) => m.map((p) => p.geometry));
    expect(span(free!, 1)[0] * 100).toBeLessThan(3);
    // (The pan handle hangs a little lower than the head.)
    expect(span(on!, 1)[0] * 100).toBeGreaterThan(120 - HEAD_CM - 8);
    expect(span(on!, 1)[0] * 100).toBeLessThan(120 - HEAD_CM + 1);
    expect(span(cameraModel(120, true, true).map((p) => p.geometry), 1)[0] * 100).toBeLessThan(120 - HEAD_PROMPTER_CM + 1);
  });
});

describe('props', () => {
  // Everything in the library but the rug, which lies flat.
  const ids = LIBRARY.filter((i) => (i.category === 'props' || /camera\.(monitor|video)/.test(i.id)) && i.style !== 'rug').map((i) => i.id.replace(/^generic\.(prop|camera)\./, ''));
  it.each(ids)('%s has a model', (id) => {
    const m = propModel({ id, w: id === 'car' ? 180 : 120, d: id === 'car' ? 450 : 70, h: 100, coarse: true });
    expect(m).not.toBeNull();
    for (const p of m!) check(p.geometry);
  });
  it('unknown props have none', () => expect(propModel({ id: 'nope', w: 10, d: 10, h: 10, coarse: true })).toBeNull());
});

describe('the car', () => {
  const car = propModel({ id: 'car', w: 180, d: 450, h: 150, coarse: false })!;
  const paint = car.filter((p) => p.stuff === 'paint').map((p) => p.geometry);
  /** Whether something painted is beside (y, z), cm, on the car's left. */
  const closed = (y: number, z: number) =>
    paint.some(({ positions: p, indices }) => {
      for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3];
        if (p[a]! > -0.5) continue;
        const e = (u: number, v: number) => (p[v + 2]! - p[u + 2]!) * (y / 100 - p[u + 1]!) - (p[v + 1]! - p[u + 1]!) * (z / 100 - p[u + 2]!);
        const [q, r, s] = [e(a, b), e(b, c), e(c, a)];
        if ((q > 0 && r > 0 && s > 0) || (q < 0 && r < 0 && s < 0)) return true;
      }
      return false;
    });
  it('has solid doors, open windows, and pillars with straight edges', () => {
    for (const z of [-80.3, -20.3, 40.3, 80.3]) for (const y of [30.2, 50.2, 70.2, 85.2]) expect(closed(y, z)).toBe(true);
    for (const z of [-80.3, 0.3]) for (const y of [100.2, 125.2]) expect(closed(y, z)).toBe(false);
    // Where the middle pillar starts and ends, all the way up: no wobble.
    const edge = (y: number) => {
      let z = -60;
      while (!closed(y, z)) z += 0.05;
      return z;
    };
    const [low, middle, high] = [edge(98.2), edge(118.2), edge(138.2)];
    expect(Math.abs(low + high - 2 * middle)).toBeLessThan(0.2);
  });
  it('keeps the feet of people in it on its floor', () => {
    const { body } = humanPartsNow(lookOf('driver', false, { seatCm: 46, wheel: true, floorCm: 24 }, 2.5));
    const low = span(body.map((p) => p.geometry), 1)[0] * 100;
    expect(low).toBeGreaterThan(22.5);
    expect(low).toBeLessThan(29);
  });
});

describe('doors and windows', () => {
  const all = LIBRARY.filter((i) => i.category === 'doors' || i.category === 'windows');
  it.each(all.flatMap((i) => [0.5, 1, 2].map((q) => [i.name, q, i] as const)))('%s at %s times its size is sound and fills its hole', (_, q, i) => {
    const w = i.sizeCm.w * q;
    const { opening, h0, h1 } = openingOf({ id: 'o', kind: 'set', catalogId: i.id, pos: { x: 0, y: 0 }, rotationDeg: 0, sizeCm: { w, d: 15 } }, [])!;
    const m = openingModel(opening, h0, h1);
    m.forEach((p) => check(p.geometry));
    const all3 = m.map((p) => p.geometry);
    const [x0, x1] = span(all3, 0);
    expect(x0).toBeLessThanOrEqual(-w / 200 + 0.001);
    expect(x1).toBeGreaterThanOrEqual(w / 200 - 0.001);
    expect(span(all3, 1)[1]).toBeLessThan(2.81);
    const glass = i.category === 'windows' || ['sliding', 'garage'].includes(i.style!);
    expect(m.some((p) => p.stuff === 'pane')).toBe(glass);
  });
});

describe("a shirt's collar", () => {
  it.each([false, true])('opens outwards: each leaf runs from the throat down and out to its point (woman: %s)', (female) => {
    const tops = humanPartsNow({ ...lookOf('someone', female, {}, 1.25), top: 'shirt' as const }).body.filter((p) => p.kind === 'top');
    const p = tops[1]!.geometry.positions;
    // Its inner edge on their left, at a few heights at the front, cm.
    const inner = (y: number) => {
      let x = Infinity;
      for (let i = 0; i < p.length; i += 3) if (p[i]! > 0 && p[i + 2]! > 0.03 && Math.abs(p[i + 1]! * 100 - y) < 0.4) x = Math.min(x, p[i]! * 100);
      return x;
    };
    expect(inner(149)).toBeLessThan(2.2);
    expect(inner(146)).toBeGreaterThan(inner(149) + 1);
    expect(inner(144)).toBeGreaterThan(inner(146) + 0.5);
  });
});

describe('a shirt from behind', () => {
  /** What someone behind them sees, looking level at (x, y), metres. */
  const seen = (parts: { kind: string; geometry: { positions: ArrayLike<number>; indices: ArrayLike<number> } }[], x: number, y: number): string => {
    let near = Infinity;
    let kind = 'nothing';
    for (const { kind: k, geometry: { positions: p, indices } } of parts)
      for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3];
        const d = (p[b]! - p[a]!) * (p[c + 1]! - p[a + 1]!) - (p[b + 1]! - p[a + 1]!) * (p[c]! - p[a]!);
        if (!d) continue;
        const u = ((x - p[a]!) * (p[c + 1]! - p[a + 1]!) - (y - p[a + 1]!) * (p[c]! - p[a]!)) / d;
        const v = ((p[b]! - p[a]!) * (y - p[a + 1]!) - (p[b + 1]! - p[a + 1]!) * (x - p[a]!)) / d;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = p[a + 2]! + u * (p[b + 2]! - p[a + 2]!) + v * (p[c + 2]! - p[a + 2]!);
        if (z < near) [near, kind] = [z, k];
      }
    return kind;
  };

  it.each([
    [false, 1.25],
    [false, 1.7],
    [true, 3],
  ])('has no gap under its collar (woman: %s, grain %s)', (female, grain) => {
    const look = { ...lookOf('someone', female, {}, grain), top: 'shirt' as const };
    const { head, body } = humanPartsNow(look);
    const parts = [...body, ...head.filter((p) => p.kind === 'skin').map((p) => ({ ...p, geometry: onNeck(p.geometry, look) }))];
    const gaps: string[] = [];
    for (let x = -5.1; x < 5.2; x += 0.6) for (let y = 142.05; y < 153; y += 0.4) if (seen(parts, x / 100, y / 100) !== 'top') gaps.push(`${x.toFixed(1)}, ${y.toFixed(1)}`);
    expect(gaps).toEqual([]);
  });
});
