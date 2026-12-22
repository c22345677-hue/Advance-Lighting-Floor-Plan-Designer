import { describe, expect, it } from 'vitest';
import { hairPicture, type HairStyle } from './hair';
import { humanPartsNow, lookOf } from './human';

describe('hair', () => {
  const styles: HairStyle[] = ['short', 'side', 'curly', 'bob', 'long', 'bun', 'buzz'];
  it.each(styles)('%s: strands lie on the hair without a tear', (hair) => {
    const { geometry: g } = humanPartsNow({ ...lookOf('someone', false, undefined, 3), hair }).head.find((p) => p.kind === 'hair')!;
    const count = g.positions.length / 3;
    expect(g.uvs!.length).toBe(count * 2);
    expect(g.colors!.length).toBe(count * 4);
    expect(g.uvs!.every(Number.isFinite)).toBe(true);
    // No triangle has the whole picture squeezed into it, but for the few at the crown.
    let torn = 0;
    for (let k = 0; k < g.indices.length; k += 3) {
      const u = [0, 1, 2].map((a) => g.uvs![g.indices[k + a]! * 2]!);
      if (Math.max(...u) - Math.min(...u) > 1.5) torn++;
    }
    expect(torn / (g.indices.length / 3)).toBeLessThan(0.01);
  });

  it('draws strands that thin out one by one', () => {
    const { shade, size } = hairPicture(false, 128);
    const reach = new Set<number>();
    for (let k = 3; k < size * size * 4; k += 4) reach.add(shade[k]!);
    expect(reach.size).toBeGreaterThan(30);
  });
});
