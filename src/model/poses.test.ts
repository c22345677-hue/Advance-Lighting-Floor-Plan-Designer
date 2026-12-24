import { describe, expect, it } from 'vitest';
import { liveScene, reducer, type History, type SceneAction } from '../app/doc';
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
    expect(put('standing', { x: 95, y: 0 }, [bed]).onProp).toBeUndefined();
    const on = put('standing', { x: 60, y: 0 }, [bed]);
    expect(put('standing', { x: 105, y: 0 }, [bed], on)).toMatchObject({ onProp: { to: 'B' }, pos: { x: 60, y: 0 } });
    expect(put('standing', { x: 130, y: 0 }, [bed], on)).toMatchObject({ onProp: undefined, pos: { x: 130, y: 0 } });
  });
  it('someone sitting gets onto a bed as soon as their own chair runs into it', () => {
    expect(put('seated', { x: 112, y: 10 }, [bed])).toMatchObject({ rotationDeg: 90, onProp: { to: 'B', side: 1 } });
    expect(put('seated', { x: 0, y: 130 }, [bed])).toMatchObject({ rotationDeg: 180, onProp: { side: 2 } });
    // …but not through the headboard, nor from a way off.
    expect(put('seated', { x: 0, y: -115 }, [bed]).onProp).toBeUndefined();
    expect(put('seated', { x: 140, y: 0 }, [bed]).onProp).toBeUndefined();
  });
  it('at a table they keep their own chair, unless they have their back to it', () => {
    const table = prop('T', 'table');
    expect(put('seated', { x: 0, y: 55 }, [table], { rotationDeg: 0 }).onProp).toBeUndefined();
    expect(put('seated', { x: 0, y: 65 }, [table], { rotationDeg: 180 })).toMatchObject({ onProp: { to: 'T', side: 2 } });
  });
  it.each(['wardrobe', 'dresser', 'nightstand', 'bookshelf', 'tv', 'fridge', 'plant', 'tree', 'piano', 'rug'])('nobody gets onto a %s', (what) => {
    for (const pose of ['standing', 'seated', 'lying', 'side-left'] as const) expect(put(pose, { x: 0, y: 0 }, [prop('X', what)]).onProp).toBeUndefined();
  });
  it.each([
    ['bed', 'standing seated lying'], ['single-bed', 'standing seated lying'], ['sofa', 'standing seated lying'], ['bench', 'standing seated lying'],
    ['table', 'standing seated lying'], ['desk', 'standing seated lying'], ['armchair', 'standing seated'], ['chair', 'standing seated'], ['round-table', 'standing seated'],
    ['coffee-table', 'standing seated'], ['counter', 'standing seated'], ['office-chair', 'seated'], ['stool', 'seated'],
  ])('%s: %s', (what, poses) => {
    const can = (['standing', 'seated', 'lying'] as const).filter((p) => put(p, { x: 0, y: 0 }, [prop('X', what)]).onProp);
    expect(can.join(' ')).toBe(poses);
  });
  it('at the wheel of a car they hold it: in the driver’s seat only, facing forward, unless told not to', () => {
    const car = prop('Car', 'car', 100, 50, 90);
    const driver = put('seated', { x: 120, y: 10 }, [car]);
    const wheel = (p: Item, all = [car]) => buildScene3D(cam, [cam, ...all, p], []).people[0]!.seated?.wheel ?? false;
    expect(wheel(driver)).toBe(true);
    expect(wheel({ ...driver, handsOff: true })).toBe(false);
    expect(wheel({ ...driver, rotationDeg: driver.rotationDeg + 180 })).toBe(false);
    expect(wheel({ ...driver, pose: 'standing' })).toBe(false);
    expect(wheel(driver, [])).toBe(false);
    // Beside the driver, and behind them.
    expect(wheel(put('seated', { x: 120, y: 90 }, [car]))).toBe(false);
    expect(wheel(put('seated', { x: 40, y: 10 }, [car]))).toBe(false);
  });

  describe('in a car', () => {
    const car = prop('Car', 'car', 0, 0, 90);
    /** Puts people in at these spots in the car's own frame, one after the other. */
    const fill = (spots: [number, number][], pose: Pose = 'seated') => {
      let all: Item[] = [car];
      spots.forEach(([x, y], k) => {
        const p = { ...who(pose), id: `P${k}` };
        // The car points right: its right is down the plan.
        const next = { ...p, ...dragToProp(p, pose, { x: -y, y: x }, all) } as Item;
        all = settlePeople({ setItems: [], items: [...all, next] }, () => true).items;
      });
      return all.slice(1);
    };
    const xs = (people: Item[]) => people.map((p) => Math.round(p.onProp!.at.x));

    it('they take the seats in front, facing forward, on the seats of the car', () => {
      expect(put('seated', { x: 30, y: -30 }, [car])).toMatchObject({ rotationDeg: 90, onProp: { to: 'Car', at: { x: -39.96 } } });
      const s = buildScene3D(cam, [cam, car, put('seated', { x: 0, y: 30 }, [car])], []);
      expect(s.people[0]!.seated).toMatchObject({ own: false });
      // Two can't share one: the second goes to the other seat, the third to the back.
      const [a, b, c] = fill([[-40, -20], [-30, -20], [-30, -20]]);
      expect([a!.onProp!.at.x < 0, b!.onProp!.at.x > 0, c!.onProp!.at.y]).toEqual([true, true, 72]);
    });
    it('someone put in on their feet sits down, but not on the bonnet; they stand up when told to', () => {
      const [p] = fill([[10, 70]], 'standing');
      expect(p).toMatchObject({ pose: 'seated', onProp: { to: 'Car' } });
      expect(put('standing', { x: 190, y: 0 }, [car]).onProp).toBeUndefined();
      const up = { ...p!, ...takePose(p!, 'standing', [car, p!]) };
      expect(up.pose).toBe('standing');
      expect(up.onProp).toBeUndefined();
    });
    it('one in the back sits anywhere along it, exactly in the middle or behind the driver when close', () => {
      expect(xs(fill([[20, 70]]))).toEqual([20]);
      expect(fill([[3, 70]])[0]!.onProp!.at.x).toBe(0);
      expect(fill([[-38, 70]])[0]!.onProp!.at.x).toBeCloseTo(-39.96);
      expect(xs(fill([[85, 70]]))).toEqual([50]);
    });
    it('three fit in the back, moving over for each other; a fourth takes a seat in front, and no one gets into a full car', () => {
      expect(xs(fill([[-20, 70], [0, 70]]))).toEqual([-46, 0]);
      for (const three of [[[0, 70], [0, 70], [0, 70]], [[-40, 70], [40, 70], [5, 70]], [[50, 70], [45, 70], [40, 70]]] as [number, number][][]) {
        const at = xs(fill(three)).sort((a, b) => a - b);
        expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(45);
        expect(at[2]! - at[1]!).toBeGreaterThanOrEqual(45);
        expect(Math.max(-at[0]!, at[2]!)).toBeLessThanOrEqual(50);
      }
      const all = fill([[-40, 70], [0, 70], [40, 70], [0, 70], [0, 70], [0, 70]]);
      expect(all.filter((p) => p.onProp).length).toBe(5);
      expect(all[5]!.onProp).toBeUndefined();
    });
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
  it('a bed pushed up to someone sitting takes them up, live and when let go; someone standing stays put', () => {
    const project = newProject();
    const sits: Item = { ...who('seated', 110, 10), rotationDeg: 90 };
    const stands: Item = { ...who('standing', 0, 0), id: 'Q' };
    project.scenes[0]!.items = [{ ...bed, pos: { x: -300, y: 0 } }, sits, stands];
    const live = liveScene(project.scenes[0]!, new Map([['B', { pos: { x: 0, y: 0 } }]]), []);
    expect(live.items[1]).toMatchObject({ onProp: { to: 'B', side: 1 } });
    const h = reducer({ past: [], present: project, future: [] }, { type: 'scene', sceneId: project.scenes[0]!.id, action: { type: 'move', id: 'B', pos: { x: 0, y: 0 } } });
    expect(h.present.scenes[0]!.items[1]).toMatchObject({ onProp: { to: 'B', side: 1 } });
    expect(h.present.scenes[0]!.items[2]!.onProp).toBeUndefined();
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
