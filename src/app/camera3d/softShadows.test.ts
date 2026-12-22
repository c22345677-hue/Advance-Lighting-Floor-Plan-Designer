import { describe, expect, it } from 'vitest';
import { steadySoftShadows } from './softShadows';

describe('soft shadows', () => {
  it('still finds the engine code it corrects', () => {
    expect(steadySoftShadows()).toBe(true);
    expect(steadySoftShadows()).toBe(true);
  });
});
