import { describe, expect, it } from 'vitest';
import { newProject } from '../model/project';
import { reducer, type History, type SceneAction } from './doc';
import type { Item } from '../model/types';

const chair = (id: string, x: number): Item => ({ id, kind: 'prop', catalogId: 'generic.prop.chair', pos: { x, y: 0 }, rotationDeg: 0 });

describe('groups', () => {
  const start = () => {
    const p = newProject();
    p.scenes[0]!.items = [chair('a', 0), chair('b', 100), chair('c', 200)];
    const h: History = { past: [], present: p, future: [] };
    return h;
  };
  const act = (h: History, action: SceneAction) => reducer(h, { type: 'scene', sceneId: h.present.scenes[0]!.id, action });

  it('nests: an item stays in its first group when it joins another', () => {
    let h = act(start(), { type: 'setGroup', slot: 1, ids: ['a', 'b'] });
    h = act(h, { type: 'setGroup', slot: 2, ids: ['a', 'b', 'c'] });
    const g = h.present.scenes[0]!.groups!;
    expect(g.find((x) => x.slot === 1)!.ids).toEqual(['a', 'b']);
    expect(g.find((x) => x.slot === 2)!.ids).toEqual(['a', 'b', 'c']);
  });

  it('undoes a whole slide of the haze at once, and the next slide separately', () => {
    let h = start();
    const haze = (v: number) => (h = act(h, { type: 'haze', haze: v }));
    haze(0.1);
    haze(0.2);
    haze(0.3);
    h = reducer(h, { type: 'slideEnd' });
    haze(0.6);
    haze(0.7);
    h = reducer(h, { type: 'undo' });
    expect(h.present.scenes[0]!.haze).toBe(0.3);
    h = reducer(h, { type: 'undo' });
    expect(h.present.scenes[0]!.haze).toBeUndefined();
  });

  it('keeps the name and colour of a remade group', () => {
    let h = act(start(), { type: 'setGroup', slot: 3, ids: ['a'] });
    h = act(h, { type: 'renameGroup', slot: 3, name: 'Key side' });
    h = act(h, { type: 'colorGroup', slot: 3, color: '#2fae55' });
    h = act(h, { type: 'setGroup', slot: 3, ids: ['a', 'c'] });
    expect(h.present.scenes[0]!.groups![0]).toEqual({ slot: 3, name: 'Key side', color: '#2fae55', ids: ['a', 'c'] });
  });
});

it('joining a stroke to a drawing hung on something leaves the drawing, and what hangs on it, in place', () => {
  const p = newProject();
  const drawing: Item = { id: 'd', kind: 'note', catalogId: 'generic.note.draw', pos: { x: 50, y: 0 }, rotationDeg: 0, attachedTo: { to: 'a', offset: { x: 50, y: 0 }, rotDeg: 0 }, note: { text: '', strokes: [[-10, 0, 10, 0]], strokeCm: 4 } };
  const hung: Item = { ...chair('b', 60), attachedTo: { to: 'd', offset: { x: 10, y: 0 }, rotDeg: 0 } };
  p.scenes[0]!.items = [chair('a', 0), drawing, hung];
  const h = reducer({ past: [], present: p, future: [] }, { type: 'scene', sceneId: p.scenes[0]!.id, action: { type: 'merge', id: 'd', patch: { pos: { x: 50, y: 40 }, rotationDeg: 0 }, remove: [] } });
  const at = (id: string) => h.present.scenes[0]!.items.find((i) => i.id === id)!;
  expect(at('d').pos).toEqual({ x: 50, y: 40 });
  expect(at('b').pos).toEqual({ x: 60, y: 0 });
  expect(at('d').attachedTo!.offset).toEqual({ x: 50, y: 40 });
});
