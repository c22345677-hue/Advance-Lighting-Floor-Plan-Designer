import { describe, expect, it } from 'vitest';
import { reducer, type History, type SceneAction } from '../app/doc';
import { newProject } from './project';
import { dragToProp, facePos, offProp, settlePeople, takePose } from './poses';
import { buildScene3D } from './scene3d';
import type { Item, Pose } from './types';

const prop = (id: string, what: string, x = 0, y = 0, rotationDeg = 0): Item => ({ id, kind: 'prop', catalogId: `generic.prop.${what}`, pos: { x, y }, rotationDeg });
const who = (pose: Pose, x = 300, y = 0): Item => ({ id: 'P', kind: 'person', catalogId: 'generic.person', pos: { x, y }, rotationDeg: 180, pose });
const put = (pose: Pose, pos: { x: number; y: number }, all: Item[], from: Partial<Item> = {}) => {
  const p = { ...who(pose), ...from };
  return { ...p, ...dragToProp(p, p.pose!, pos, all) } as Item;
};
const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0, camera: { heightCm: 150 } };

describe('getting onto props', () => {
  const bed = prop('B', 'bed');
  it('stands on it, sits on its edge with the legs over, lies with the head on the pillows', () => {
    const up = put('standing', { x: 20, y: 10 }, [bed]);
    expect(up).toMatchObject({ pos: { x: 20, y: 10 }, rotationDeg: 180, onProp: { to: 'B' } });
    const sat = put('seated', { x: -50, y: 10 }, [bed]);
    expect(sat).toMatchObject({ rotationDeg: 270, onProp: { side: 3 } });
    const lying = put('lying', { x: 40, y: 60 }, [bed]);
    expect(lying.rotationDeg).toBe(0);
    expect(facePos(lying).y).toBeLessThan(-50);
    const s = (p: Item) => buildScene3D(cam, [cam, bed, p], []).people[0]!;
    expect(s(up).baseCm).toBe(58);
    expect(s(sat).seated).toMatchObject({ own: false, seatCm: 58 });
    expect(s(lying)).toMatchObject({ lying: 'back', baseCm: 58 });
  });
  it('holds on past the edge, but only takes someone who is over it', () => {
    expect(put('standing', { x: 105, y: 0 }, [bed]).onProp).toBeUndefined();
    const on = put('standing', { x: 60, y: 0 }, [bed]);
    expect(put('standing', { x: 105, y: 0 }, [bed], on)).toMatchObject({ onProp: { to: 'B' }, pos: { x: 60, y: 0 } });
    expect(put('standing', { x: 130, y: 0 }, [bed], on)).toMatchObject({ onProp: undefined, pos: { x: 130, y: 0 } });
  });
  it('leaves a chair that is linked to them alone', () => {
    const mine: Item = { ...prop('Ch', 'chair'), attachedTo: { to: 'P', offset: { x: 0, y: 0 }, rotDeg: 0 } };
    expect(put('seated', { x: 0, y: 0 }, [mine]).onProp).toBeUndefined();
  });
  it('sits down on the chair rather than on the table over it, facing its front', () => {
    const all = [prop('T', 'table'), prop('Ch', 'chair', 0, 50, 0)];
    expect(put('seated', { x: 0, y: 40 }, all)).toMatchObject({ onProp: { to: 'Ch' }, rotationDeg: 0 });
  });
  it('faces the room when they lie on their side on a sofa, and nobody lies on a chair', () => {
    const sofa = prop('S', 'sofa', 0, 0, 180);
    expect(put('side-right', { x: 0, y: 0 }, [sofa]).rotationDeg).toBe(90);
    expect(put('side-left', { x: 0, y: 0 }, [sofa]).rotationDeg).toBe(270);
    expect(put('lying', { x: 0, y: 0 }, [prop('Ch', 'chair')]).onProp).toBeUndefined();
  });
  it('a new pose is taken where they are; what cannot hold it lets go', () => {
    const chair = prop('Ch', 'chair');
    const on = put('seated', { x: 0, y: 0 }, [chair]);
    expect(takePose(on, 'standing', [chair])).toMatchObject({ pose: 'standing', onProp: { to: 'Ch' } });
    const down = takePose(on, 'lying', [chair]);
    expect(down.onProp).toBeUndefined();
    expect(Math.hypot(down.pos!.x, down.pos!.y)).toBeGreaterThan(60);
    expect(dragToProp({ ...on, ...offProp(on, [chair]) }, 'seated', offProp(on, [chair]).pos!, [chair])).toBeNull();
  });
});

describe('being on a prop', () => {
  const bed = prop('B', 'bed');
  it('moves and turns along with it, and is on the floor again when it goes', () => {
    const on = put('lying', { x: 40, y: 0 }, [bed]);
    const s = { setItems: [], items: [{ ...bed, pos: { x: 100, y: 0 }, rotationDeg: 90 }, on] };
    const p = settlePeople(s, () => false).items[1]!;
    expect(p.rotationDeg).toBe(90);
    expect(p.pos.x).toBeCloseTo(100);
    expect(p.pos.y).toBeCloseTo(40);
    expect(settlePeople({ setItems: [], items: [on] }, () => false).items[0]!.onProp).toBeUndefined();
  });
  it('a nudge slides them along it, and undo puts them back', () => {
    const on = put('standing', { x: 0, y: 0 }, [bed]);
    const project = newProject();
    project.scenes[0]!.items = [bed, on];
    const act = (h: History, action: SceneAction) => reducer(h, { type: 'scene', sceneId: project.scenes[0]!.id, action });
    const h = act({ past: [], present: project, future: [] }, { type: 'move', id: 'P', pos: { x: 10, y: 0 } });
    expect(h.present.scenes[0]!.items[1]).toMatchObject({ pos: { x: 10, y: 0 }, onProp: { to: 'B', at: { x: 10, y: 0 } } });
    expect(reducer(h, { type: 'undo' }).present.scenes[0]!.items[1]).toEqual(on);
  });
});
