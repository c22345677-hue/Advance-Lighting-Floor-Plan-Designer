import { describe, expect, it } from 'vitest';
import { packProject, unpackProject } from './share';
import { newProject } from './project';
import { takeLook } from './looks';
import { applyTemplate } from '../templates/apply';
import { getTemplate } from '../templates/registry';

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(n++).padStart(12, '0')}`;

describe('share links', () => {
  it('carries the whole plan, without its pictures, under new ids', async () => {
    const p = newProject('Night kitchen');
    const r0 = applyTemplate(getTemplate('interview')!, { cameras: 2 }, { origin: { x: 0, y: 0 } });
    const s = { ...p.scenes[0]!, setItems: r0.setItems, items: r0.shots.flatMap((x) => x.items) };
    p.scenes = [{ ...s, looks: [takeLook(s, uid(), 'Day')], trace: { imageId: 'x', pos: { x: 0, y: 0 }, widthCm: 10, ratio: 1, rotationDeg: 0, opacity: 1 } }];
    const code = await packProject(p);
    expect(code).toMatch(/^[\w-]+$/);
    expect(code.length).toBeLessThan(8000);
    const r = await unpackProject(code, uid);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const got = r.project.scenes[0]!;
    expect(r.project.name).toBe('Night kitchen');
    expect(got.items.map((i) => i.catalogId)).toEqual(s.items.map((i) => i.catalogId));
    expect(got.trace).toBeUndefined();
    const lights = got.items.concat(got.setItems).filter((i) => i.kind === 'light');
    expect(Object.keys(got.looks![0]!.lights).sort()).toEqual(lights.map((i) => i.id).sort());
  });
  it('says so when a link is cut short', async () => {
    const code = await packProject(newProject());
    expect((await unpackProject(code.slice(0, 40), uid)).ok).toBe(false);
    expect((await unpackProject('', uid)).ok).toBe(false);
  });
});
