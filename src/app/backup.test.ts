import { expect, it } from 'vitest';
import { backupDue, backupLabel } from './backup';

const DAY = 86_400_000;
it('suggests a file after enough changes and days, and not again right after being put off', () => {
  const now = 100 * DAY;
  expect(backupDue({ changes: 50, since: now - 4 * DAY }, now)).toBe(true);
  expect(backupDue({ changes: 5, since: now - 4 * DAY }, now)).toBe(false);
  expect(backupDue({ changes: 50, since: now - DAY }, now)).toBe(false);
  expect(backupDue({ changes: 50, since: now - 9 * DAY, askedAt: now - DAY }, now)).toBe(false);
  expect(backupLabel({ savedAt: now - DAY, changes: 2 }, now)).toBe('Last saved to a file yesterday, changed since.');
});
