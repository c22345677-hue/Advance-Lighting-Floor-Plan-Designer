import { describe, expect, it } from 'vitest';
import { liveScene, reducer, type History } from '../app/doc';
import { newProject, type SceneDoc } from './project';
import { dragToPole, GOAL_POST_ID, offPole } from './goalPost';
import { rigOf } from './rig';
import { standKind, standPlan, gripStands, lightWeightKg } from './stands';
import { lightHeightCm, lightSource } from './shadows';
import { luxFrom } from './exposure';
import { autoTiltDeg, buildScene3D } from './scene3d';
import { doorsOf, tiltOf } from './emitter';
import { parseProjectFile } from './projectFile';
import type { Item } from './types';

const post: Item = { id: 'post', kind: 'grip', catalogId: GOAL_POST_ID, pos: { x: 0, y: 0 }, rotationDeg: 0, sizeCm: { w: 300, d: 12 } };
const light = (over: Partial<Item> = {}): Item => ({ id: 'l', kind: 'light', catalogId: 'generic.light.fresnel', pos: { x: 40, y: 200 }, rotationDeg: 180, ...over });
const scene = (...items: Item[]): SceneDoc => ({ id: 's', name: 'S', setItems: [], items }) as SceneDoc;
const start = (...items: Item[]): History => {
  const p = newProject('P');
  return { past: [], future: [], present: { ...p, scenes: [{ ...p.scenes[0]!, items }] } };
};
const run = (h: History, ...actions: Record<string, unknown>[]) =>
  actions.reduce((x, action) => reducer(x, { type: 'scene', sceneId: x.present.scenes[0]!.id, action } as never), h);
const get = (h: History, id: string) => h.present.scenes[0]!.items.find((i) => i.id === id)!;

describe('goal post', () => {
  it('takes a light dragged near, slides it, and lets go of it further out', () => {
    expect(dragToPole(light(), { x: 40, y: 90 }, [post])).toBeNull();
    const on = dragToPole(light(), { x: 40, y: 30 }, [post])!;
    expect(on.pos).toEqual({ x: 40, y: 0 });
    const hung = { ...light(), ...on };
    expect(dragToPole(hung, { x: 100, y: 60 }, [post])!.pos!.x).toBe(100);
    expect(dragToPole(hung, { x: 500, y: 0 }, [post])!.light!.onPole).toBeUndefined();
    expect(dragToPole(hung, { x: 100, y: 120 }, [post])!.light!.onPole).toBeUndefined();
    // Past the end of the pole it stops at the end.
    expect(dragToPole(hung, { x: 170, y: 0 }, [post])!.pos!.x).toBe(130);
  });
  it('hangs under the pole without its own stand, and gets it back', () => {
    const l = light({ light: { rig: { type: 'boom', side: 'left' } } });
    expect(standKind(l)).toBe('combo');
    const hung = { ...l, ...dragToPole(l, { x: 0, y: 0 }, [post]) };
    expect(standKind(hung)).toBeNull();
    expect(rigOf(hung)).toBeNull();
    expect(lightHeightCm(hung)).toBeLessThan(300);
    expect(lightHeightCm(hung)).toBeGreaterThan(230);
    const off = { ...hung, ...offPole(hung, [post, hung]) };
    expect(rigOf(off)?.type).toBe('boom');
    expect(dragToPole(off, off.pos, [post])?.light?.onPole).toBeUndefined();
  });
  it('never takes lights it is itself dragged over', () => {
    const h = run(start(post, light()), { type: 'move', id: 'post', pos: { x: 40, y: 200 } });
    expect(get(h, 'l').light?.onPole).toBeUndefined();
    const live = liveScene(scene(post, light()), new Map([['post', { pos: { x: 40, y: 200 } }]]));
    expect(live.items[1]!.light?.onPole).toBeUndefined();
  });
  it('carries, turns and lifts what hangs on it', () => {
    let h = run(start(post, light()), { type: 'update', id: 'l', patch: dragToPole(light(), { x: 100, y: 0 }, [post]) });
    h = run(h, { type: 'move', id: 'post', pos: { x: 500, y: 500 } });
    expect(get(h, 'l').pos).toEqual({ x: 600, y: 500 });
    h = run(h, { type: 'update', id: 'post', patch: { rotationDeg: 90, grip: { heightCm: 400 } } });
    expect(get(h, 'l').pos.x).toBeCloseTo(500);
    expect(get(h, 'l').pos.y).toBeCloseTo(600);
    expect(get(h, 'l').rotationDeg).toBeCloseTo(270);
    expect(lightHeightCm(get(h, 'l'))).toBeGreaterThan(330);
    h = run(h, { type: 'update', id: 'post', patch: { sizeCm: { w: 150, d: 12 } } });
    expect(get(h, 'l').pos.y).toBeCloseTo(555);
  });
  it('slides a nudged light and frees the lights of a deleted post', () => {
    let h = run(start(post, light()), { type: 'update', id: 'l', patch: dragToPole(light(), { x: 100, y: 0 }, [post]) });
    h = run(h, { type: 'move', id: 'l', pos: { x: 90, y: 3 } });
    expect(get(h, 'l').pos).toEqual({ x: 90, y: 0 });
    h = run(h, { type: 'delete', ids: ['post'] }, { type: 'delete', id: 'post' });
    if (!get(h, 'post')) expect(get(h, 'l').light?.onPole).toBeUndefined();
    expect(get(h, 'post')).toBeUndefined();
  });
});

describe('stands by weight', () => {
  const kind = (id: string, l: Item['light'] = {}) => standKind(light({ catalogId: id, light: l }));
  it('puts heavy and big lights on combo stands and small ones on light stands', () => {
    expect(kind('generic.light.led-panel')).toBe('light');
    expect(kind('generic.light.hmi-fresnel')).toBe('combo');
    expect(kind('generic.light.practical')).toBeNull();
    expect(lightWeightKg(light({ catalogId: 'aputure.ls-600d-pro' })).estimated).toBe(false);
    expect(kind('generic.light.led-panel', { rig: { type: 'c-arm', side: 'left' } })).toBe('c');
    expect(kind('generic.light.hmi-fresnel', { rig: { type: 'c-arm', side: 'left' } })).toBe('combo');
  });
  const at = (id: string, heightCm: number, l: Item['light'] = {}) => kind(id, { heightCm, ...l });
  it('goes to a taller stand as a light goes up', () => {
    expect([90, 200, 353, 400, 460].map((h) => at('generic.light.led-panel', h))).toEqual(['low', 'light', 'light', 'combo3', 'hi-hi']);
    expect([100, 200, 345, 400, 460, 600].map((h) => at('generic.light.hmi-fresnel', h))).toEqual(['low-combo', 'combo', 'combo', 'combo3', 'long-john', 'jumbo']);
    // Too heavy for any combo.
    expect([170, 200, 380, 400].map((h) => at('nanlux.evoke-5000b', h))).toEqual(['low-windup', 'windup', 'windup', 'long-john']);
  });
  it('counts the arm and its counterweight', () => {
    const plan = standPlan(light({ catalogId: 'generic.light.hmi-fresnel', light: { rig: { type: 'boom', side: 'left', reachCm: 180 } } }))!;
    expect(plan.loadKg).toBeGreaterThan(60);
    expect(plan.loadKg).toBeLessThanOrEqual(plan.maxKg!);
  });
  it('whatever stand it gives carries the light and reaches it, or it says so', () => {
    for (const id of ['generic.light.tube', 'generic.light.led-panel', 'generic.light.cob-softbox', 'generic.light.fresnel-2k', 'generic.light.hmi-fresnel', 'nanlux.evoke-5000b', 'aputure.infinimat-20x20'])
      for (const type of [undefined, 'c-arm', 'boom', 'menace'] as const)
        for (let heightCm = 20; heightCm <= 630; heightCm += 10) {
          const p = standPlan(light({ catalogId: id, light: { heightCm, rig: type && { type, side: 'left' } } }))!;
          if (p.short) continue;
          expect(p.loadKg, `${id} ${type} ${heightCm}`).toBeLessThanOrEqual(p.maxKg!);
          if (!type) expect(heightCm).toBeLessThanOrEqual(p.maxCm!);
        }
    expect(standPlan(light({ catalogId: 'aputure.infinimat-20x20' }))!.short).toBe('heavy');
  });
  it('keeps the model picked while it does the job, and changes it when it no longer does', () => {
    const picked = 'matthews.hollywood-combo-double-riser';
    const plan = (heightCm: number, id = 'generic.light.hmi-fresnel') => standPlan(light({ catalogId: id, light: { heightCm, standId: picked } }))!;
    expect(plan(300)).toMatchObject({ kind: 'combo', picked: { id: picked } });
    expect(plan(400)).toMatchObject({ kind: 'combo3', unfit: { why: 'tall' } });
    expect(plan(300, 'nanlux.evoke-5000b')).toMatchObject({ kind: 'windup', unfit: { why: 'heavy' } });
  });
  it('gives boards, flags and frames theirs', () => {
    const of = (id: string) => gripStands({ ...post, sizeCm: undefined, catalogId: `generic.grip.${id}` });
    for (const id of ['polyboard', 'bounce-card', 'flag', 'flag-18x24', 'flag-4x4', 'floppy', 'cutter', 'frame-4x4']) expect(of(id), id).toEqual({ kind: 'c', count: 1 });
    for (const id of ['frame-6x6', 'frame-8x8', 'frame-12x12', 'frame-20x20']) expect(of(id), id).toEqual({ kind: 'combo', count: 2 });
    expect(of('vflat')).toBeNull();
    expect(of('sandbag')).toBeNull();
  });
});

describe('tilt and barn doors', () => {
  const src = (l: Item) => lightSource(l, [l])!;
  it('changes nothing until it is used', () => {
    const l = light();
    expect(src(l).coneDeg).toBe(src(l).beamDeg);
    expect(src({ ...l, light: { doors: [0, 0, 0, 0] } }).beamDeg).toBe(src(l).beamDeg);
  });
  it('makes a pool on the floor straight down, lighting who is in it only', () => {
    const l = light({ light: { tiltDeg: -90, heightCm: 300 } });
    const s = src(l);
    expect(s.pool!.center.x).toBeCloseTo(l.pos.x);
    expect(s.pool!.center.y).toBeCloseTo(l.pos.y);
    const under = luxFrom(l, l.pos, [l])!.lux;
    const away = luxFrom(l, { x: l.pos.x, y: l.pos.y + 300 }, [l])!.lux;
    expect(under).toBeGreaterThan(away * 20);
  });
  it('ends where a beam tilted down meets the floor', () => {
    expect(src(light({ light: { tiltDeg: -50, heightCm: 200, spotPct: 100 } })).throwCm).toBeLessThan(300);
    expect(src(light({ light: { tiltDeg: 0 } })).throwCm).toBe(src(light()).throwCm);
  });
  it('cuts the side of the beam a door is on', () => {
    // Facing down the plan (180°), its right is towards −x.
    const open = light();
    const shut = light({ light: { doors: [0, 90, 0, 0] } });
    const at = (dx: number) => ({ x: open.pos.x + dx, y: open.pos.y + 300 });
    expect(luxFrom(shut, at(-60), [shut])!.lux).toBeLessThan(luxFrom(open, at(-60), [open])!.lux * 0.1);
    expect(luxFrom(shut, at(60), [shut])!.lux).toBeCloseTo(luxFrom(open, at(60), [open])!.lux, 0);
    expect(src(shut).beamDeg).toBeLessThan(src(open).beamDeg);
    expect(((src(shut).rotationDeg % 360) + 360) % 360).toBeLessThan(180);
    // Only lights with doors have them.
    expect(doorsOf(light({ catalogId: 'generic.light.led-panel', light: { doors: [50, 0, 0, 0] } }))).toBeNull();
  });
  it('aims by itself unless tilted, and shows in the camera view', () => {
    const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 600 }, rotationDeg: 0 };
    const of = (l: Item) => buildScene3D(cam, [cam, l], []).lights[0]!;
    const auto = of(light());
    expect((Math.asin(auto.dir[2]) * 180) / Math.PI).toBeCloseTo(autoTiltDeg(light(), [light()]), 3);
    const down = of(light({ light: { tiltDeg: -90, gels: [], doors: [100, 0, 0, 0] } }));
    expect(down.dir[2]).toBeLessThan(-0.999);
    expect(down.candela).toBeCloseTo(auto.candela, 0);
    expect(down.edges!.up).toBe(0);
    expect(tiltOf(light({ catalogId: 'generic.light.practical', light: { tiltDeg: -90 } }))).toBeNull();
  });
  it('drops damaged settings from a project file', () => {
    const p = newProject('P');
    const bad = { ...light(), light: { tiltDeg: 'x', doors: [1, 'a'], onPole: { to: 3 } } };
    const text = JSON.stringify({ ...p, scenes: [{ ...p.scenes[0], items: [bad] }] });
    const l = JSON.stringify(parseProjectFile(text, 'new'));
    expect(l).not.toContain('onPole');
    expect(l).not.toContain('tiltDeg');
    expect(l).not.toContain('doors');
  });
});
