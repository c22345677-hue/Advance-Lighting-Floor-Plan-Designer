import { describe, expect, it } from 'vitest';
import { buildScene3D } from '../model/scene3d';
import { newProject } from '../model/project';
import type { Item } from '../model/types';
import { reducer, type History } from './doc';
import { flownCamera, flyStep, type Pose } from './flyCamera';

const at: Pose = { pos: { x: 0, y: 0 }, rotationDeg: 0, heightCm: 150, pitchDeg: 0 };
const go = (keys: string, p = at, pan = 0, tilt = 0) => flyStep(p, new Set(keys), 1, false, pan, tilt);

describe('manual camera control', () => {
  it('moves the way it faces (rotation 0 is up the plan)', () => {
    expect(go('w').pos.y).toBeCloseTo(-150);
    expect(go('d').pos.x).toBeCloseTo(150);
    const right = { ...at, rotationDeg: 90 };
    expect(go('w', right).pos.x).toBeCloseTo(150);
    expect(go('d', right).pos.y).toBeCloseTo(150);
    // Diagonally it's no faster, and opposite keys cancel.
    const d = go('wd').pos;
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(150);
    expect(go('ws').pos.y).toBeCloseTo(0);
  });
  it('keeps height, tilt and turn within reason', () => {
    expect(go('e').heightCm).toBeGreaterThan(150);
    let p = at;
    for (let k = 0; k < 20; k++) p = go('q', p, -30, 20);
    expect(p.heightCm).toBe(10);
    expect(p.pitchDeg).toBe(85);
    expect(p.rotationDeg).toBeGreaterThanOrEqual(0);
    expect(p.rotationDeg).toBeLessThan(360);
  });
  it('lets go of the actor, stays where it is left, and undoes as one step', () => {
    const p = newProject('x');
    const actor = { id: 'A', name: 'Dana', role: 'actor' as const, color: '#e5484d' };
    const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0, camera: { focalMm: 35, focusActorId: 'A' } };
    const person: Item = { id: 'P', kind: 'person', catalogId: 'generic.person', actorId: 'A', pos: { x: 0, y: 0 }, rotationDeg: 180 };
    p.actors = [actor] as never;
    p.scenes[0]!.items = [cam, person];
    const start: History = { past: [], present: p, future: [] };
    let h = start;
    for (let k = 1; k <= 5; k++) {
      const pose = { pos: { x: 0, y: 400 }, rotationDeg: 10 * k, heightCm: 200, pitchDeg: -12 };
      h = reducer(h, { type: 'scene', sceneId: p.scenes[0]!.id, action: { type: 'fly', id: 'C', patch: { pos: pose.pos, rotationDeg: pose.rotationDeg, camera: flownCamera(cam.camera, pose) } } });
    }
    const items = h.present.scenes[0]!.items;
    expect(items[0]!.rotationDeg).toBe(50);
    const { camera } = buildScene3D(items[0]!, items, []);
    expect([camera.heightCm, camera.pitchDeg]).toEqual([200, -12]);
    expect(reducer(h, { type: 'undo' }).present).toBe(p);
  });
});
