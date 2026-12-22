import { expect, it } from 'vitest';
import { FALSE_STEPS, GREY, ratioLabel, shown, stopsLabel } from './falseColor';

it('has steps that rise with brightness, middle grey between 0 and its neighbours', () => {
  expect([...FALSE_STEPS].sort((a, b) => a - b)).toEqual(FALSE_STEPS);
  expect(FALSE_STEPS.at(-1)).toBeLessThan(1);
  expect(shown(GREY)).toBeGreaterThan(FALSE_STEPS[4]!);
  expect(shown(GREY)).toBeLessThan(FALSE_STEPS[5]!);
});
it('words stops and ratios', () => {
  expect([0.1, 0.6, -1.4, 2].map(stopsLabel)).toEqual(['0', '+½', '−1½', '+2']);
  expect([null, 1.9, 8.2, 50].map(ratioLabel)).toEqual(['no fill', '2:1', '8:1', 'over 32:1']);
});
