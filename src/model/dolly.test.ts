import { describe, expect, it } from 'vitest';
import { carrier } from './carry';
import { ARM_CM, armOf, COLUMN_AHEAD_CM, CRANE_DOLLY_ID, DOLLY_ID, dragToDolly, mountOf } from './dolly';
import { focusScene, newScene } from './project';
import { buildScene3D } from './scene3d';
import type { Item, Vec2 } from './types';

const cam = (pos: Vec2, more: Partial<Item> = {}): Item => ({ id: 'C', kind: 'camera', catalogId: 'generic.camera', pos, rotationDeg: 20, camera: { heightCm: 150 }, ...more });
const dolly = (catalogId: string, rotationDeg = 0): Item => ({ id: 'D', kind: 'set', catalogId, pos: { x: 100, y: 0 }, rotationDeg });
const other: Item = { id: 'E', kind: 'camera', catalogId: 'generic.camera', pos: { x: 900, y: 0 }, rotationDeg: 0 };

describe('cameras on dollies', () => {
  it('one dragged onto the doorway dolly catches on its column and lets go when pulled away', () => {
    const d = dolly(DOLLY_ID, 90);
    const on = dragToDolly(cam({ x: 900, y: 0 }), { x: 110, y: 20 }, [d, cam({ x: 900, y: 0 })])!;
    // Facing right: its front is at +x.
    expect(on.pos.x).toBeCloseTo(100 + COLUMN_AHEAD_CM);
    expect(on.pos.y).toBeCloseTo(0);
    expect(on.attachedTo!.to).toBe('D');
    const riding = cam(on.pos, { attachedTo: on.attachedTo });
    expect(dragToDolly(riding, { x: 200, y: 20 }, [d, riding])!.attachedTo).toBeDefined();
    expect(dragToDolly(riding, { x: 260, y: 20 }, [d, riding])).toEqual({ pos: { x: 260, y: 20 }, attachedTo: undefined });
    expect(dragToDolly(cam({ x: 900, y: 0 }), { x: 260, y: 20 }, [d])).toBeNull();
  });

  it('the crane carries it at the end of its arm, which swings round with it', () => {
    const d = dolly(CRANE_DOLLY_ID);
    const ahead = dragToDolly(cam({ x: 900, y: 0 }), { x: 100, y: 10 }, [d])!;
    expect(ahead.pos).toEqual({ x: 100, y: -ARM_CM });
    const side = dragToDolly(cam({ x: 900, y: 0 }), { x: 100 + ARM_CM + 20, y: 0 }, [d])!;
    expect(side.pos.x).toBeCloseTo(100 + ARM_CM);
    const arm = armOf(d, [d, cam(side.pos, { attachedTo: side.attachedTo })]);
    expect(arm.deg).toBeCloseTo(90);
    expect(arm.cm).toBeCloseTo(ARM_CM);
    expect(armOf(d, [d])).toEqual({ deg: 0, cm: ARM_CM });
  });

  it('takes one camera', () => {
    const d = dolly(DOLLY_ID);
    const first = cam({ x: 100, y: -COLUMN_AHEAD_CM }, { id: 'X', attachedTo: { to: 'D', offset: { x: 0, y: -COLUMN_AHEAD_CM }, rotDeg: 0 } });
    expect(dragToDolly(cam({ x: 900, y: 0 }), { x: 100, y: 0 }, [d, first])).toBeNull();
  });

  it('follows the dolly, and is shown on it without its tripod', () => {
    for (const id of [DOLLY_ID, CRANE_DOLLY_ID]) {
      const d = dolly(id);
      const on = dragToDolly(cam({ x: 900, y: 0 }), { x: 100, y: 0 }, [d])!;
      const s = focusScene({ ...newScene('1'), setItems: [{ ...d, pos: { x: 0, y: 500 } }], items: [cam(on.pos, { attachedTo: on.attachedTo })] });
      expect(s.items[0]!.pos.x).toBeCloseTo(0);
      const props = buildScene3D(other, [...s.setItems, ...s.items, other], []).props;
      const [mount, camera] = [props.find((p) => p.id === 'D')!.mount!, props.find((p) => p.id === 'C')!];
      expect(mount.camera).toBe(true);
      expect(camera.mounted).toBe(true);
      expect(camera.h1).toBe(150);
      expect(mount.z).toBeCloseTo(id === DOLLY_ID ? COLUMN_AHEAD_CM : ARM_CM);
    }
  });

  it('without a camera the crane stays, the column goes', () => {
    expect(mountOf(dolly(DOLLY_ID), undefined, 0)).toBeUndefined();
    expect(mountOf(dolly(CRANE_DOLLY_ID), undefined, 0)).toMatchObject({ kind: 'crane', camera: false });
  });

  it('one set in the middle of an old Western dolly goes out on the arm', () => {
    const s = focusScene({ ...newScene('1'), setItems: [dolly(CRANE_DOLLY_ID)], items: [cam({ x: 100, y: 0 }, { attachedTo: { to: 'D', offset: { x: 0, y: 0 }, rotDeg: 0 } })] });
    expect(s.items[0]!.pos).toEqual({ x: 100, y: -ARM_CM });
    expect(focusScene(s).items[0]).toEqual(s.items[0]);
  });

  it('carried in a walk it comes off by itself and goes back on', () => {
    const d = dolly(DOLLY_ID);
    const c = cam({ x: 100, y: -COLUMN_AHEAD_CM }, { attachedTo: { to: 'D', offset: { x: 0, y: -COLUMN_AHEAD_CM }, rotDeg: 20 } });
    const to = carrier(c, [d, c], 'standing');
    const off = to({ x: 400, y: 0 });
    expect([...off.keys()]).toEqual(['C']);
    expect(off.get('C')).toEqual({ pos: { x: 400, y: 0 }, attachedTo: undefined });
    expect(to({ x: 105, y: 0 }).get('C')!.attachedTo!.to).toBe('D');
  });
});
