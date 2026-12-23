import { describe, expect, it } from 'vitest';
import { lookAt } from './lookAt';
import { buildScene3D } from './scene3d';
import type { Item } from './types';

const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 200, camera: { focalMm: 35 } };
const to = (i: Item) => lookAt(cam, i, buildScene3D(cam, [cam, i], []));

describe('turning a camera to something', () => {
  it('puts a light in the middle, looking up at a high one', () => {
    const at = to({ id: 'l', kind: 'light', catalogId: 'generic.light.cob', pos: { x: 300, y: 100 }, rotationDeg: 0, light: { heightCm: 300 } })!;
    expect(at.rotationDeg).toBeCloseTo(45);
    expect(at.pitchDeg).toBeGreaterThan(10);
  });
  it('looks down at furniture and level at a face', () => {
    expect(to({ id: 'p', kind: 'prop', catalogId: 'generic.prop.chair', pos: { x: 0, y: 0 }, rotationDeg: 0 })!.pitchDeg).toBeLessThan(-5);
    expect(Math.abs(to({ id: 'a', kind: 'person', catalogId: 'generic.person', pos: { x: 0, y: 0 }, rotationDeg: 0 })!.pitchDeg)).toBeLessThan(5);
  });
  it('has nowhere to turn for something right under it', () => {
    expect(to({ id: 'p', kind: 'prop', catalogId: 'generic.prop.chair', pos: { x: 0, y: 400 }, rotationDeg: 0 })).toBeNull();
  });
});
