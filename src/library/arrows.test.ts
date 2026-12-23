import { expect, it } from 'vitest';
import { ARROW_STYLES, arrowPoints, arrowWords, type ArrowStyle } from '../model/notes';
import { LIBRARY } from './items';

it('quick arrows go 30, 60 and 90 degrees both ways, and say so', () => {
  const bent = LIBRARY.filter((i) => i.shape === 'note-arrow' && i.style);
  expect(bent.map((i) => i.name)).toEqual(['right', 'left'].flatMap((s) => [30, 60, 90].map((d) => `Arrow · ${d}° ${s}`)));
  for (const i of bent) {
    expect(ARROW_STYLES.some((a) => a.id === i.style)).toBe(true);
    expect(Math.sign(arrowPoints(i.style as ArrowStyle, 200).points.at(-1)!.x)).toBe(i.name.endsWith('left') ? -1 : 1);
  }
  expect(arrowWords('bend60-left')).toBe('Turns 60° to the left');
});
