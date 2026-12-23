import { describe, expect, it } from 'vitest';
import { nextPause } from './pace';

describe('pace of the camera views', () => {
  it('builds every frame on a fast device', () => {
    let p = 0;
    for (let k = 0; k < 100; k++) p = nextPause(p, 16.7);
    expect(p).toBe(0);
  });
  it('backs off when frames get slow, within bounds, and recovers', () => {
    let p = 0;
    for (let k = 0; k < 3; k++) p = nextPause(p, 60);
    expect(p).toBeGreaterThan(50);
    for (let k = 0; k < 50; k++) p = nextPause(p, 60);
    expect(p).toBe(250);
    for (let k = 0; k < 300; k++) p = nextPause(p, 16.7);
    expect(p).toBe(0);
  });
});
