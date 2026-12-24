import { horizontalFovDeg } from '../model/lens';
import type { Vec2 } from '../model/types';
import { CHROMA_GREEN } from '../model/backdrops';
import { describe, expect, it } from 'vitest';
import { aimAt } from '../model/geometry';
import { rigOf, standPos } from '../model/rig';
import { applyTemplate } from './apply';
import { getTemplate, listTemplates } from './registry';
import type { TemplateDefinition } from './types';

const seqIds = () => {
  let n = 0;
  return () => `id${++n}`;
};

const fixture: TemplateDefinition = {
  id: 'fixture',
  name: 'Fixture',
  description: '',
  kinds: ['narrative'],
  options: [],
  build: () => ({
    setItems: [{ kind: 'set', pos: { x: 0, y: -100 }, rotationDeg: 0 }],
    shots: [
      {
        name: 'A',
        items: [
          { kind: 'camera', pos: { x: 100, y: 0 }, rotationDeg: 0 },
          {
            kind: 'path',
            pos: { x: 0, y: 0 },
            rotationDeg: 0,
            path: { style: 'dolly', points: [{ x: 0, y: 0 }, { x: 0, y: 100 }] },
          },
        ],
        strings: [
          {
            catalogId: 'tube',
            count: 4,
            path: { start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, handles: [] },
            aim: { mode: 'target', target: { x: 0, y: 100 } },
          },
        ],
      },
      { name: 'B', items: [] },
    ],
  }),
};

const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x);
  expect(a.y).toBeCloseTo(b.y);
};

describe('applyTemplate', () => {
  it('translates and rotates everything around the origin', () => {
    const r = applyTemplate(
      fixture,
      {},
      { origin: { x: 1000, y: 500 }, rotationDeg: 90 },
      { newId: seqIds(), firstShotNumber: 3 },
    );
    // 90° clockwise: (x, y) -> (-y, x)
    close(r.setItems[0]!.pos, { x: 1100, y: 500 });
    const [cam, path] = r.shots[0]!.items;
    close(cam!.pos, { x: 1000, y: 600 });
    expect(cam!.rotationDeg).toBe(90);
    close(path!.path!.points[1]!, { x: 900, y: 500 });
    const s = r.shots[0]!.strings[0]!;
    close(s.path.end, { x: 1000, y: 600 });
    expect(s.aim.mode === 'target' && s.aim.target.x).toBeCloseTo(900);
    expect(r.shots.map((s) => s.number)).toEqual(['3', '4']);
    expect(r.shots[1]!.strings).toEqual([]);
  });

  it('gives every created object a unique id and does not mutate the draft', () => {
    const r = applyTemplate(fixture, {}, { origin: { x: 0, y: 0 } });
    const ids = [
      ...r.setItems.map((i) => i.id),
      ...r.shots.flatMap((s) => [s.id, ...s.items.map((i) => i.id), ...s.strings.map((x) => x.id)]),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    const again = applyTemplate(fixture, {}, { origin: { x: 50, y: 50 } });
    close(again.shots[0]!.items[0]!.pos, { x: 150, y: 50 });
  });
});

describe('template library', () => {
  it('registers the starter templates', () => {
    expect(listTemplates().map((t) => t.id)).toEqual(['interview', 'teleprompter', 'dialogue', 'dinner-table', 'car-interior', 'walk-and-talk', 'green-screen', 'tabletop']);
  });

  it.each(listTemplates().map((t) => [t.id, t] as const))(
    '%s builds with defaults and with every count at its max',
    (_id, t) => {
      expect(() => applyTemplate(t, {}, { origin: { x: 0, y: 0 } })).not.toThrow();
      const max = Object.fromEntries(
        t.options.flatMap((o) => (o.type === 'number' ? [[o.key, o.max]] : [])),
      );
      expect(() => applyTemplate(t, max, { origin: { x: 0, y: 0 } })).not.toThrow();
    },
  );

  it('leads the walk and talk with three two shots on parallel dollies, B and C linked to A', () => {
    const items = applyTemplate(getTemplate('walk-and-talk')!, {}, { origin: { x: 100, y: 50 }, rotationDeg: 30 }).shots[0]!.items;
    const named = (n: string) => items.find((i) => i.label === n)!;
    const [a, b] = items.filter((i) => i.kind === 'person').map((i) => i.pos) as [Vec2, Vec2];
    for (const n of ['A', 'B', 'C']) {
      const cam = named(`Cam ${n}`);
      expect(cam.camera!.twoShot).toEqual(['@0', '@1']);
      // Both are in frame from shoulder to shoulder.
      const mid = aimAt(cam.pos, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      for (const p of [a, b]) {
        const off = Math.abs(((aimAt(cam.pos, p) - mid + 540) % 360) - 180);
        const shoulder = (Math.atan(28 / Math.hypot(p.x - cam.pos.x, p.y - cam.pos.y)) * 180) / Math.PI;
        expect(off + shoulder).toBeLessThan(horizontalFovDeg(cam.camera!.focalMm!) / 2);
      }
      expect(named(`Dolly ${n}`).rotationDeg).toBeCloseTo(named('Dolly A').rotationDeg);
      if (n === 'A') continue;
      expect(named(`Dolly ${n}`).attachedTo?.to).toBe('#Dolly A');
      expect(cam.camera!.focalMm).toBe(65);
    }
  });

  it('lights the car from in front of it, each panel following the person on the other side', () => {
    const items = applyTemplate(getTemplate('car-interior')!, {}, { origin: { x: 0, y: 0 } }).shots[0]!.items;
    const people = items.filter((i) => i.kind === 'person');
    const panels = items.filter((i) => i.catalogId === 'generic.light.led-panel');
    expect(items.filter((i) => i.kind === 'light')).toEqual(panels);
    expect(panels.map((l) => l.light!.aimActorId).sort()).toEqual(['@0', '@1']);
    for (const l of panels) {
      const who = people[Number(l.light!.aimActorId!.slice(1))]!;
      expect(l.pos.x * who.pos.x).toBeLessThan(0);
      // Past the bonnet, within the width of the car.
      expect(l.pos.y).toBeLessThan(-225);
      expect(Math.abs(l.pos.x)).toBeLessThan(90);
    }
    // The singles mirror each other.
    const [b, c] = ['Cam B', 'Cam C'].map((n) => items.find((i) => i.label === n)!);
    expect(c!.pos).toEqual({ x: -b!.pos.x, y: b!.pos.y });
    expect(c!.camera!.focalMm).toBe(b!.camera!.focalMm);
  });

  it.each([60, 150, 400])('dialogue hangs its back light from a menace arm, the stand out of frame (%s cm apart)', (gap) => {
    const items = applyTemplate(getTemplate('dialogue')!, { gap }, { origin: { x: 0, y: 0 } }).shots[0]!.items;
    const back = items.find((i) => i.light?.rig)!;
    expect(rigOf(back)).toMatchObject({ type: 'menace', reachCm: 350 });
    const stand = standPos(back);
    for (const c of items.filter((i) => i.kind === 'camera')) {
      const off = Math.abs(((aimAt(c.pos, stand) - c.rotationDeg + 540) % 360) - 180);
      // Half of what a Super 35 frame sees across.
      expect(off).toBeGreaterThan((Math.atan(24.9 / 2 / c.camera!.focalMm!) * 180) / Math.PI);
    }
  });

  it('interview creates the requested people and cameras, cameras aimed at the subject', () => {
    const r = applyTemplate(
      getTemplate('interview')!,
      { interviewees: 2, cameras: 4 },
      { origin: { x: 0, y: 0 } },
    );
    const items = r.shots[0]!.items;
    const people = items.filter((i) => i.kind === 'person');
    expect(people.filter((i) => i.castRole === 'interviewee').map((i) => i.label)).toEqual(['Interviewee 1', 'Interviewee 2']);
    // At least one interviewer is always placed, facing the interviewees.
    const [interviewer] = people.filter((i) => i.castRole === 'interviewer');
    expect(interviewer?.label).toBe('Interviewer');
    const cams = items.filter((i) => i.kind === 'camera');
    expect(cams).toHaveLength(4);
    // Every camera on one side of the eyeline: interviewees look left to right, interviewers right to left.
    const ray = (deg: number) => ({ x: Math.sin((deg * Math.PI) / 180), y: -Math.cos((deg * Math.PI) / 180) });
    for (const c of cams) {
      const right = ray(c.rotationDeg + 90);
      for (const p of people) {
        const g = ray(p.rotationDeg);
        const looks = g.x * right.x + g.y * right.y;
        if (p.castRole === 'interviewee') expect(looks).toBeGreaterThan(0.1);
        else expect(looks).toBeLessThan(-0.1);
      }
    }
  });

  it('interview eyelines match in every camera, whatever the numbers', () => {
    const ray = (deg: number) => ({ x: Math.sin((deg * Math.PI) / 180), y: -Math.cos((deg * Math.PI) / 180) });
    for (const interviewees of [1, 2, 3, 4])
      for (const interviewers of [1, 2, 3])
        for (const cameras of [2, 3, 4]) {
          const items = applyTemplate(getTemplate('interview')!, { interviewees, interviewers, cameras }, { origin: { x: 0, y: 0 } }).shots[0]!.items;
          for (const c of items.filter((i) => i.kind === 'camera')) {
            const right = ray(c.rotationDeg + 90);
            // Whoever is in its shot (near the middle of the frame).
            const inShot = (p: (typeof items)[number]) => Math.abs(((aimAt(c.pos, p.pos) - c.rotationDeg + 540) % 360) - 180) < 25;
            for (const p of items.filter((i) => i.kind === 'person' && inShot(i))) {
              const g = ray(p.rotationDeg);
              const looks = g.x * right.x + g.y * right.y;
              expect(p.castRole === 'interviewee' ? looks : -looks, `${interviewees}/${interviewers}/${cameras} ${c.label} ${p.label}`).toBeGreaterThan(0);
            }
          }
        }
  });

  it('green screen puts the screen on the set layer at the chosen width', () => {
    const r = applyTemplate(getTemplate('green-screen')!, { screenWidth: '900' }, { origin: { x: 0, y: 0 } });
    expect(r.setItems).toHaveLength(1);
    expect(r.setItems[0]!.sizeCm).toEqual({ w: 900, d: 12 });
    expect(r.setItems[0]!.backdrop?.color).toBe(CHROMA_GREEN);
  });
});
