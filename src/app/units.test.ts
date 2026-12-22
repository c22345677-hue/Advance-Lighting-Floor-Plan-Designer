import { afterEach, describe, expect, it } from 'vitest';
import { dist, feet, footprint, parseLength, scaleLabel, scaleSteps, setUnits, small } from './units';

afterEach(() => setUnits('metric'));
describe('units', () => {
  it('feet and inches', () => {
    expect(feet(240)).toBe(`7'10"`);
    expect(feet(182.88)).toBe(`6'`);
    expect(feet(20)).toBe('8"');
    expect(feet(182.8)).toBe(`6'`); // never 5'12"
    expect(feet(-240)).toBe(`−7'10"`);
  });
  it('follows the setting', () => {
    expect([dist(240, 2), small(60), footprint(60, 40)]).toEqual(['2.40 m', '60 cm', '60 × 40 cm']);
    setUnits('imperial');
    expect([dist(240, 2), small(60), small(4), footprint(61, 30.5)]).toEqual([`7'10"`, '24"', '1.5"', '24" × 12"']);
    expect(scaleSteps().map(scaleLabel)).toEqual(['6"', `1'`, `2'`, `5'`, `10'`, `20'`, `50'`, `100'`, `200'`]);
  });
  it('reads what people type', () => {
    for (const t of [`6'3"`, `6' 3`, '6 ft 3 in', '75"', '75 in', `6.25'`, '6’3”', '6.25']) expect(parseLength(t, 'imperial'), t).toBeCloseTo(190.5);
    for (const t of ['240', '240 cm', '2.4 m', '2,4m', '2400mm', `7'10.488"`]) expect(parseLength(t, 'metric'), t).toBeCloseTo(240, 1);
    for (const t of ['', 'abc', '-3', `6'x`]) expect(parseLength(t)).toBeNull();
  });
});
