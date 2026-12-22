// When a project was last saved to a file, and when it's time to suggest it: projects live only
// in this browser, which can lose them (cleared data, a new device).
const KEY = 'lfpd.backups.v1';
const DAY = 86_400_000;
/** Suggested after this many changes, and at least this long, since the last file. */
const CHANGES = 40;
const WAIT = 3 * DAY;

export interface Backup {
  /** Last saved to a file. */
  savedAt?: number;
  /** First change since, and how many there have been. */
  since?: number;
  changes: number;
  /** Asked, and put off. */
  askedAt?: number;
}

function read(): Record<string, Backup> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Backup> | null) ?? {};
  } catch {
    return {};
  }
}
function put(id: string, b: Backup): Backup {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: b }));
  } catch {
    // Without storage there's nothing kept to lose.
  }
  return b;
}
export const backupOf = (id: string): Backup => read()[id] ?? { changes: 0 };

/** The project changed. */
export const noteChange = (id: string, now = Date.now()): Backup => {
  const b = backupOf(id);
  return put(id, { ...b, since: b.since ?? now, changes: b.changes + 1 });
};
export const noteSaved = (id: string, now = Date.now()): Backup => put(id, { savedAt: now, changes: 0 });
export const putOff = (id: string, now = Date.now()): Backup => put(id, { ...backupOf(id), askedAt: now });
export const forgetBackup = (id: string): void => {
  const { [id]: _, ...rest } = read();
  try {
    localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    // Nothing kept.
  }
};

export const backupDue = (b: Backup, now = Date.now()): boolean => b.changes >= CHANGES && now - (b.since ?? now) >= WAIT && now - (b.askedAt ?? 0) >= WAIT;

/** "Last saved to a file today", "3 days ago"… */
export function backupLabel(b: Backup, now = Date.now()): string {
  if (!b.savedAt) return 'Never saved to a file.';
  const days = Math.floor((now - b.savedAt) / DAY);
  const when = days < 1 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return `Last saved to a file ${when}${b.changes ? ', changed since' : ''}.`;
}

/** Asks the browser not to clear the projects when it's short of space (it decides quietly). */
export function askToKeep(): void {
  void navigator.storage?.persist?.().catch(() => undefined);
}
