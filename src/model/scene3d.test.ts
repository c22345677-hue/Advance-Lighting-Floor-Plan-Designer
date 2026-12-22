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

describe('exposure', () => {
  it('meters the light on the face the camera sees: a backlight barely changes it', () => {
    const front: Item = { ...key, id: 'F', pos: { x: -150, y: 250 }, rotationDeg: 30 };
    const back: Item = { ...key, id: 'R', pos: { x: 100, y: -300 }, rotationDeg: 200 };
    const base = buildScene3D(cam, [cam, person, front], []).keyLux;
    const withBack = buildScene3D(cam, [cam, person, front, back], []).keyLux;
    expect(withBack / base).toBeLessThan(1.3);
  });
});

describe('seated people', () => {
  const actors = [
    { id: 'A1', name: 'Dana', role: 'interviewee' as const, color: '#e5484d' },
    { id: 'A2', name: 'Sam', role: 'interviewer' as const, color: '#3e8ed0' },
  ];
  it('interviewees sit unless set to stand; others stand unless set to sit', () => {
    const who: Item = { ...person, id: 'I', actorId: 'A1' };
    const asker: Item = { ...person, id: 'Q', actorId: 'A2', pos: { x: 150, y: 0 } };
    const s = buildScene3D(cam, [cam, who, asker], actors as never);
    expect(s.people.find((p) => p.id === 'I')!.seated?.own).toBe(true);
    expect(s.people.find((p) => p.id === 'Q')!.seated).toBeUndefined();
    const flipped = buildScene3D(cam, [cam, { ...who, pose: 'standing' }, { ...asker, pose: 'seated' }], actors as never);
    expect(flipped.people.find((p) => p.id === 'I')!.seated).toBeUndefined();
    expect(flipped.people.find((p) => p.id === 'Q')!.seated).toBeDefined();
  });
  it('a seated person on a sofa sits on it, and it is not drawn as a solid block', () => {
    const sofa: Item = { id: 'S', kind: 'prop', catalogId: 'generic.prop.sofa', pos: { x: 0, y: 0 }, rotationDeg: 180 };
    const s = buildScene3D(cam, [cam, { ...person, pose: 'seated' }, sofa], []);
    expect(s.people[0]!.seated).toMatchObject({ kind: 'sofa', own: false });
    expect(s.solids.some((x) => x.id === 'S')).toBe(false);
  });
});
