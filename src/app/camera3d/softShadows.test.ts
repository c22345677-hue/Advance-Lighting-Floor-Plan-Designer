import { describe, expect, it } from 'vitest';
import { cutShine, lightSpread, skipShadows, trueSoftShadows } from './softShadows';

describe('soft shadows', () => {
  it('still finds the engine code it corrects', () => {
    expect(trueSoftShadows()).toBe(true);
    expect(trueSoftShadows()).toBe(true);
    expect(cutShine()).toBe(true);
    expect(cutShine()).toBe(true);
    expect(skipShadows()).toBe(true);
    expect(skipShadows()).toBe(true);
  });
  it('spreads with the size of the light', () => {
    expect(lightSpread(120, 1)).toBeCloseTo(2 * lightSpread(60, 1));
  });
});
