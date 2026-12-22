import { describe, expect, it } from 'vitest';
import { framingOf, recallShot, shotCode, type SceneShot } from './shots';
import { scaleTrace } from './trace';
import type { Item } from './types';

const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 0 }, rotationDeg: 0, camera: { focalMm: 50 } };
const person = (id: string, y: number): Item => ({ id, kind: 'person', actorId: id, pos: { x: 0, y }, rotationDeg: 180 });
const anna = { id: 'p', name: 'Anna', color: '#fff' } as never;

describe('shot list', () => {
  it('letters shots per scene', () => expect([0, 25, 26, 52].map((k) => shotCode(3, k))).toEqual(['3A', '3Z', '3AA', '3BA']));
  it('names the framing from distance and lens, and who it is on', () => {
    expect(framingOf(cam, [cam, person('p', -120)], [anna], () => '?')).toBe('Close-up · Anna');
    expect(framingOf(cam, [cam, person('p', -1500)], [anna], () => '?')).toBe('Wide · Anna');
    expect(framingOf(cam, [cam, person('p', 200)], [anna], () => '?')).toBe('No subject');
  });
  it('goes back to a shot, bringing the camera back if it was deleted', () => {
    const shot: SceneShot = { id: 's', name: '', cameraId: 'c', pos: { x: 5, y: 6 }, rotationDeg: 90, camera: { focalMm: 85 }, framing: '' };
    expect(recallShot(shot, [cam], 'n')).toMatchObject({ patch: { id: 'c', patch: { pos: { x: 5, y: 6 }, camera: { focalMm: 85 } } } });
    expect(recallShot(shot, [], 'n')).toMatchObject({ add: { id: 'n', kind: 'camera', rotationDeg: 90 } });
  });
});

it('scales a traced picture from one known length, the first point staying put', () => {
  const t = { imageId: 'i', pos: { x: 100, y: 0 }, widthCm: 200, ratio: 1, rotationDeg: 0, opacity: 1 };
  expect(scaleTrace(t, { x: 0, y: 0 }, { x: 50, y: 0 }, 400)).toMatchObject({ widthCm: 1600, pos: { x: 800, y: 0 }, scaled: true });
});
