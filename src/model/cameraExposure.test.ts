import { describe, expect, it } from 'vitest';
import { BASE, luxOf, nearest, IRIS, ISO, resolveExposure, settingsFor, settingsForLux, settingsLabel, SHUTTER, STOPS_MAX, STOPS_MIN, stopsOf } from './cameraExposure';
import { tStopFor } from './exposure';
import { buildScene3D } from './scene3d';
import type { Item } from './types';

const range = Array.from({ length: 200 }, (_, k) => STOPS_MIN + ((STOPS_MAX - STOPS_MIN) * k) / 199);

describe('the exposure slider', () => {
  it('always adds up to the exposure asked for, from end to end', () => {
    for (const s of range) expect(stopsOf(settingsFor(s))).toBeCloseTo(s, 6);
  });
  it('moves only the iris around the middle', () => {
    for (const s of [-2, 0, 2]) {
      expect(settingsFor(s).iso).toBeCloseTo(BASE.iso);
      expect(settingsFor(s).shutter).toBeCloseTo(BASE.shutter);
    }
  });
  it('blends ISO in before the iris is at its end, both ways', () => {
    const bright = settingsFor(-4);
    expect(bright.iris).toBeLessThan(21);
    expect(bright.iso).toBeLessThan(780);
    const dark = settingsFor(4);
    expect(dark.iris).toBeGreaterThan(1.5);
    expect(dark.iso).toBeGreaterThan(820);
  });
  it('adds ND a stop at a time once it is at T22 and ISO 50, never a faster shutter', () => {
    expect(settingsLabel(settingsFor(-8))).toBe('T22 · ISO 50 · 1/50');
    expect(settingsLabel(settingsFor(-9))).toBe('T22 · ISO 50 · 1/50 · ND.3');
    expect(settingsLabel(settingsFor(-10))).toBe('T22 · ISO 50 · 1/50 · ND.6');
    expect(settingsLabel(settingsFor(-12))).toBe('T22 · ISO 50 · 1/50 · ND1.2');
    for (const s of range.filter((x) => x < 0)) expect(settingsFor(s).shutter).toBeCloseTo(50, 6);
    for (const s of range.filter((x) => x > -8)) expect(settingsFor(s).nd).toBe(0);
  });
  it('leaves the shutter alone until ISO is nearly spent', () => {
    for (const s of range) {
      const x = settingsFor(s);
      if (Math.abs(x.shutter / 50 - 1) > 0.02) expect(x.iso).toBeGreaterThan(7000);
    }
  });
  it('never turns back: each setting only goes one way', () => {
    for (let k = 1; k < range.length; k++) {
      const [a, b] = [settingsFor(range[k - 1]!), settingsFor(range[k]!)];
      expect(b.nd).toBeLessThanOrEqual(a.nd);
      // Each ND step lets the ISO back up a little.
      if (b.nd !== a.nd) continue;
      expect(b.iris).toBeLessThanOrEqual(a.iris + 1e-9);
      expect(b.iso).toBeGreaterThanOrEqual(a.iso - 1e-9);
      expect(b.shutter).toBeLessThanOrEqual(a.shutter + 1e-9);
    }
  });
  it('agrees with the light meter', () => {
    const s = settingsForLux(500);
    expect(tStopFor(500, { iso: s.iso, fps: s.shutter / 2, shutterDeg: 180 })).toBeCloseTo(s.iris, 5);
  });
  it('marks are true to their labels', () => {
    for (const m of [IRIS, ISO, SHUTTER]) for (const x of m) expect(Math.abs(Math.log2(x.value / x.label))).toBeLessThan(0.1);
    expect(nearest(390, ISO).label).toBe(400);
  });
});

describe('auto exposure', () => {
  const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0, camera: { focalMm: 35 } };
  const person: Item = { id: 'P', kind: 'person', catalogId: 'generic.person', pos: { x: 0, y: 0 }, rotationDeg: 180 };
  const light = (pct: number, x = -150): Item => ({ id: 'K', kind: 'light', catalogId: 'generic.light.fresnel', pos: { x, y: 250 }, rotationDeg: 30, light: { intensityPct: pct } });
  const wall: Item = { id: 'W', kind: 'set', catalogId: 'generic.set.wall', pos: { x: 0, y: -100 }, rotationDeg: 0, sizeCm: { w: 600, d: 12 } };

  it('is on unless turned off, and follows the light on the person', () => {
    const at = (pct: number) => buildScene3D(cam, [cam, person, light(pct)], []);
    const [full, half] = [at(100), at(50)];
    expect(full.settings.auto).toBe(true);
    expect(luxOf(full.settings)).toBeCloseTo(full.keyLux, 3);
    expect(stopsOf(half.settings) - stopsOf(full.settings)).toBeCloseTo(1, 1);
  });
  it('without a person averages the frame, the middle counting most', () => {
    const lux = (l: Item) => buildScene3D(cam, [cam, wall, l], []).keyLux;
    const middle = lux(light(100));
    expect(middle).toBeGreaterThan(5);
    expect(lux(light(50))).toBeCloseTo(middle / 2, 0);
    // The same light turned to the edge of the frame counts for less.
    expect(lux({ ...light(100), rotationDeg: -20 })).toBeLessThan(middle);
  });
  it('off, it holds its settings whatever the light does', () => {
    const own = { ...cam, camera: { focalMm: 35, exposure: { iris: 4, iso: 800, shutter: 50 } } };
    const at = (pct: number) => buildScene3D(own, [own, person, light(pct)], []).settings;
    expect(at(100)).toEqual({ iris: 4, iso: 800, shutter: 50, nd: 0, auto: false });
    expect(at(10)).toEqual(at(100));
  });
  it('ignores broken settings from a file', () => {
    expect(resolveExposure({ iris: NaN, iso: 800, shutter: 50 }, 500).auto).toBe(true);
    expect(resolveExposure({ iris: 0.1, iso: 1e9, shutter: 50 }, 500).iso).toBeLessThan(13000);
  });
});
