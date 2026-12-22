import { describe, expect, it } from 'vitest';
import { lightSpread, trueSoftShadows } from './softShadows';

describe('soft shadows', () => {
  it('still finds the engine code it corrects', () => {
    expect(trueSoftShadows()).toBe(true);
    expect(trueSoftShadows()).toBe(true);
  });
  it('spreads with the size of the light', () => {
    expect(lightSpread(120, 1)).toBeCloseTo(2 * lightSpread(60, 1));
  });
});
