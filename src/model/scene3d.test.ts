import { describe, expect, it } from 'vitest';
import { buildScene3D } from './scene3d';
import type { Item } from './types';

const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0, camera: { focalMm: 35 } };
const person: Item = { id: 'P', kind: 'person', catalogId: 'generic.person', pos: { x: 0, y: 0 }, rotationDeg: 180 };
const key: Item = { id: 'K', kind: 'light', catalogId: 'generic.light.fresnel', pos: { x: -250, y: -100 }, rotationDeg: 110, light: { unitId: 'L1' } };
const lantern: Item = { id: 'Q', kind: 'light', catalogId: 'generic.light.spacelight', pos: { x: 0, y: -100 }, rotationDeg: 0, light: { unitId: 'L2' } };

describe('3D scene from the plan', () => {
  it('turns each light into a real light pointing where it points, tilted down to faces', () => {
    const s = buildScene3D(cam, [cam, person, key, lantern], []);
    const k = s.lights.find((l) => l.id === 'K')!;
    expect(k.coneDeg).toBeLessThan(180);
    expect(k.candela).toBeGreaterThan(100);
    // Rotation 110°: pointing right (+x) and a little down the plan (+y); tilted down (negative up).
    expect(k.dir[0]).toBeGreaterThan(0.8);
    expect(k.dir[2]).toBeLessThan(0);
    expect(s.lights.find((l) => l.id === 'Q')!.coneDeg).toBe(360);
  });

  it('places the camera at eye height with its lens angle, exposed for the person it sees', () => {
    const s = buildScene3D(cam, [cam, person, key], []);
    expect(s.camera.heightCm).toBe(150);
    expect(s.camera.hfovDeg).toBeGreaterThan(30);
    expect(s.camera.hfovDeg).toBeLessThan(70);
    expect(s.keyLux).toBeGreaterThan(50);
    expect(s.people).toHaveLength(1);
  });
});
