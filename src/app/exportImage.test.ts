import { describe, expect, it } from 'vitest';
import { cameraRow, fileBase, fileName, nextNumber, safeName } from './exportImage';

describe('export file names', () => {
  it('are project - scene - date - number', () => {
    const base = fileBase('Smith Ad', 'Wide', '2026-10-27');
    expect(fileName(base, 1)).toBe('Smith Ad - Wide - 2026-10-27 - 01.png');
    expect(fileName(base, 2, 'jpg')).toBe('Smith Ad - Wide - 2026-10-27 - 02.jpg');
    expect(fileBase('', 'Scene 1', '2026-10-27')).toBe('Floor plan - Scene 1 - 2026-10-27');
  });
  it('drop characters file systems refuse', () => {
    expect(safeName('a/b:c?  d.')).toBe('a-b-c- d');
  });
  it('number on from what is already there, for that name only', () => {
    const base = 'P - S - 2026-10-27';
    expect(nextNumber(base, [])).toBe(1);
    expect(nextNumber(base, [`${base} - 01.jpg`, `${base} - 07.png`, 'P - Other - 2026-10-27 - 09.jpg'])).toBe(8);
  });
});

describe('camera views under the plan', () => {
  it('fit in one centred row at any width', () => {
    for (const n of [1, 2, 3, 4])
      for (const width of [780, 2600]) {
        const r = cameraRow(n, width, 2);
        const right = r.x0 + n * r.w + (n - 1) * r.gap;
        expect(r.x0).toBeGreaterThanOrEqual(r.gap);
        expect(right).toBeLessThanOrEqual(width - r.gap + 1);
        expect(r.height).toBe(r.gap + r.h + r.label);
      }
    expect(cameraRow(0, 2600, 2).height).toBe(0);
  });
});
