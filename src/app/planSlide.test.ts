import { describe, expect, it } from 'vitest';
import { coast, shift } from './planSlide';

describe('moving the drawn plan by finger', () => {
  it('puts every point of the picture where a fresh drawing would have it', () => {
    const [drawn, now] = [{ x: 100, y: 50, scale: 0.5 }, { x: -20, y: 90, scale: 0.8 }];
    const at = { x: -390, y: -600 };
    const plan = { x: 340, y: -120 };
    for (const corner of [{ x: 0, y: 0 }, at]) {
      const m = shift(drawn, now, corner);
      const inPicture = { x: drawn.x + plan.x * drawn.scale - corner.x, y: drawn.y + plan.y * drawn.scale - corner.y };
      expect(m.x + inPicture.x * m.k).toBeCloseTo(now.x + plan.x * now.scale);
      expect(m.y + inPicture.y * m.k).toBeCloseTo(now.y + plan.y * now.scale);
    }
  });
  it('coasts to a stop', () => {
    expect(coast(0)).toEqual({ speed: 1, far: 0 });
    expect(coast(2000).speed).toBeLessThan(0.01);
    expect(coast(2000).far).toBeGreaterThan(coast(500).far);
    expect(coast(1e6).far).toBeCloseTo(325);
  });
});
