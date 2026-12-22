// False colour for the camera view: each tone of the picture painted by how many stops it is over
// or under middle grey, like the exposure aid on a real monitor.

/** Middle grey (18%) at the metered exposure, before the picture is tone-mapped: radiance × exposure. */
export const GREY = (10 * 0.18) / Math.PI;

export const FALSE_COLORS: { stops: number; label: string; color: string }[] = [
  { stops: -5, label: '−5', color: '#1a1026' },
  { stops: -4, label: '−4', color: '#46208f' },
  { stops: -3, label: '−3', color: '#2350c8' },
  { stops: -2, label: '−2', color: '#2d95dc' },
  { stops: -1, label: '−1', color: '#2fae9a' },
  { stops: 0, label: '0', color: '#8e8e8e' },
  { stops: 1, label: '+1', color: '#6fbf4b' },
  { stops: 2, label: '+2', color: '#f2d63c' },
  { stops: 3, label: '+3', color: '#f0862a' },
  { stops: 4, label: '+4', color: '#e5332a' },
];

/** What the picture shows (0–1, as on screen) for a grey this bright: the viewer's tone curve and contrast. */
export function shown(x: number, contrast = 1.1): number {
  const film = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  const c = Math.min(1, Math.max(0, film) ** (1 / 2.2));
  return c + (c * c * (3 - 2 * c) - c) * (contrast - 1);
}

/** On-screen brightness where each colour gives way to the next, halfway between the stops. */
export const FALSE_STEPS = FALSE_COLORS.slice(0, -1).map((c) => shown(GREY * 2 ** (c.stops + 0.5)));
export const FALSE_RGB = FALSE_COLORS.flatMap((c) => [1, 3, 5].map((k) => parseInt(c.color.slice(k, k + 2), 16) / 255));

const HALF = ['', '½'];
/** "+1½", "−2", "0" to the nearest half stop. */
export function stopsLabel(stops: number): string {
  const h = Math.round(Math.abs(stops) * 2);
  if (!h) return '0';
  return `${stops < 0 ? '−' : '+'}${h >= 2 || h % 2 === 0 ? Math.floor(h / 2) : ''}${HALF[h % 2]}`;
}
export const ratioLabel = (r: number | null): string => (r == null ? 'no fill' : r > 32 ? 'over 32:1' : `${r < 4 ? Math.round(r * 2) / 2 : Math.round(r)}:1`);
