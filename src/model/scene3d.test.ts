import { describe, expect, it } from 'vitest';
import { buildScene3D, WALL_HEIGHT_CM } from './scene3d';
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

describe('doors and windows in walls', () => {
  const room = (catalogId: string, w: number): Item[] => [
    { id: 'cam', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 300 }, rotationDeg: 0, camera: { focalMm: 24 } },
    { id: 'w', kind: 'set', catalogId: 'generic.set.walls', pos: { x: -300, y: 0 }, rotationDeg: 0, wall: { points: [{ x: 0, y: 0 }, { x: 600, y: 0 }], closed: false, thicknessCm: 20 } },
    { id: 'o', kind: 'set', catalogId, pos: { x: 0, y: 0 }, rotationDeg: 0, sizeCm: { w, d: 20 }, inWall: { wallId: 'w', seg: 0, offsetCm: 300 } },
  ];
  const look = (catalogId: string, w: number) => {
    const items = room(catalogId, w);
    const s = buildScene3D(items[0]!, items, []);
    return { cuts: s.solids.filter((q) => q.id !== 'w#o').flatMap((q) => q.cuts ?? []), model: s.props.find((p) => p.id === 'o'), fill: s.solids.filter((q) => q.id === 'w#o').map((q) => [q.h0, q.h1]) };
  };
  it('puts a door in its hole, with the wall going on above it', () => {
    const { model, fill } = look('generic.door.sliding', 160);
    expect(model).toMatchObject({ model: 'opening', w: 160, h0: 0, opening: { kind: 'door', style: 'sliding', d: 20 } });
    expect(fill).toEqual([[model!.h1, WALL_HEIGHT_CM]]);
  });
  it('puts a window between the wall under it and over it', () => {
    const { model, fill, cuts } = look('generic.window.standard', 120);
    // Both cut ends of the wall show only in the hole.
    expect(cuts.map((c) => [c.h0, c.h1])).toEqual([[model!.h0, model!.h1], [model!.h0, model!.h1]]);
    expect(fill).toEqual([[0, model!.h0], [model!.h1, WALL_HEIGHT_CM]]);
    expect(model!.h0).toBeGreaterThan(60);
  });
  it('paints the wall, over and around its openings, in the colour picked', () => {
    const items = room('generic.window.bay', 240).map((i) => (i.wall ? { ...i, wall: { ...i.wall, color: '#2c3e5c' } } : i));
    const s = buildScene3D(items[0]!, items, []);
    expect(new Set(s.solids.map((q) => q.color))).toEqual(new Set(['#2c3e5c']));
    expect(s.props.find((p) => p.id === 'o')!.color).toBe('#2c3e5c');
    // The meter doesn't open up for dark paint, or black walls would come out grey.
    const lamp: Item = { id: 'K', kind: 'light', catalogId: 'generic.light.cob', pos: { x: -100, y: 250 }, rotationDeg: 10, light: { unitId: 'L1' } };
    const plain = buildScene3D(items[0]!, [...room('generic.window.bay', 240), lamp], []).keyLux;
    expect(plain).toBeGreaterThan(0);
    expect(buildScene3D(items[0]!, [...items, lamp], []).keyLux).toBeCloseTo(plain, 6);
  });
  it('knows the old door and window too, and stands them without a wall', () => {
    for (const id of ['generic.set.door', 'generic.set.window']) {
      const o: Item = { id: 'o', kind: 'set', catalogId: id, pos: { x: 0, y: 0 }, rotationDeg: 30 };
      const cam = room(id, 90)[0]!;
      const s = buildScene3D(cam, [cam, o], []);
      expect(s.props.map((p) => p.model)).toContain('opening');
      expect(s.solids).toEqual([]);
    }
  });
});
