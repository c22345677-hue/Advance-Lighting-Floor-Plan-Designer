import { describe, expect, it } from 'vitest';
import { meterFace } from '../app/meterCard';
import { withMeters } from './attach';
import { meterReadings } from './exposure';
import { placedMeters, readHere } from './handMeter';
import type { Item, Vec2 } from './types';

const person: Item = { id: 'P', kind: 'person', catalogId: 'generic.person', pos: { x: 0, y: 0 }, rotationDeg: 180, pose: 'standing' };
const lamp = (id: string, pos: Vec2, rotationDeg: number): Item => ({ id, kind: 'light', catalogId: 'generic.light.fresnel', pos, rotationDeg, light: { heightCm: 200 } }) as Item;
const key = lamp('key', { x: 0, y: 300 }, 0);
const back = lamp('back', { x: 0, y: -300 }, 180);
const walker = { x: 0, y: 400 };

describe('light meters in a walk', () => {
  it('hovers the plan’s meters at the face they read, saying what the plan says', () => {
    let n = 0;
    const items = withMeters([person, key], () => `m${n++}`);
    const [m] = placedMeters(items, []);
    expect(m!.reading).toEqual(meterReadings(items)[0]);
    expect(m!.heightCm).toBeGreaterThan(150);
    expect(m!.heightCm).toBeLessThan(170);
    const sitting = placedMeters(items.map((i) => (i.id === 'P' ? { ...i, pose: 'seated' as const } : i)), []);
    expect(sitting[0]!.heightCm).toBeLessThan(m!.heightCm - 25);
  });

  it('pulled out in front of a face, it reads what a placed one does', () => {
    let n = 0;
    const items = withMeters([person, key], () => `m${n++}`);
    const placed = meterReadings(items)[0]!;
    const here = readHere({ pos: { x: 0, y: 2 }, heightCm: 160, on: 'P', from: walker }, items).reading;
    expect(here.lux / placed.lux).toBeGreaterThan(0.93);
    expect(here.lux / placed.lux).toBeLessThan(1.07);
    expect(meterFace(here).big).toBe(meterFace(placed).big);
  });

  it('held against someone, their body keeps off the light behind them', () => {
    const at = (from: Vec2) => readHere({ pos: { x: 0, y: Math.sign(from.y) * 20 }, heightCm: 160, on: 'P', from }, [person, key, back]).reading.contributions.map((c) => c.lightId);
    expect(at(walker)).toEqual(['key']);
    expect(at({ x: 0, y: -400 })).toEqual(['back']);
  });

  it('reads less light outside the beam, above and below too', () => {
    const lux = (heightCm: number, y = 100) => readHere({ pos: { x: 0, y }, heightCm, from: walker }, [key]).reading.lux;
    expect(lux(160)).toBeGreaterThan(lux(8) * 3);
    expect(lux(160, 100)).toBeGreaterThan(lux(160, -100));
    // Behind the lamp there's only spill.
    expect(readHere({ pos: { x: 0, y: 500 }, heightCm: 160, from: walker }, [key]).reading.lux).toBeLessThan(lux(160) / 3);
  });

  it('says so when there is no light', () => {
    const f = meterFace(readHere({ pos: { x: 0, y: 0 }, heightCm: 100, from: walker }, [person]).reading);
    expect(f).toMatchObject({ big: '—', level: 'no light', needle: null });
  });
});
