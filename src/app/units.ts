// Lengths as people read them: metric or feet and inches. Everything in the app is kept in
// centimetres; only what's shown and typed changes. The choice is a device setting (App sets it
// before it draws anything).
export type Units = 'metric' | 'imperial';

let current: Units = 'metric';
export const setUnits = (u: Units) => void (current = u);
export const units = (): Units => current;

const IN = 2.54;

/** Whole inches as feet and inches: 7'10", 6', 8". */
export function feet(cm: number): string {
  const sign = cm < 0 ? '−' : '';
  const inches = Math.round(Math.abs(cm) / IN);
  const ft = Math.floor(inches / 12);
  const rest = inches % 12;
  if (!ft) return `${sign}${rest}"`;
  return `${sign}${ft}'${rest ? `${rest}"` : ''}`;
}

/** A distance: "2.40 m" or 7'10". */
export const dist = (cm: number, digits = 1): string => (current === 'imperial' ? feet(cm) : `${(cm / 100).toFixed(digits)} m`);

/** Something small: "60 cm" or 24" (feet from a yard up). */
export function small(cm: number): string {
  if (current === 'metric') return `${Math.round(cm)} cm`;
  const inches = cm / IN;
  return inches >= 36 ? feet(cm) : `${inches < 6 ? Math.round(inches * 4) / 4 : Math.round(inches)}"`;
}

/** A footprint: "60 × 40 cm" or 24" × 16". */
export const footprint = (w: number, d: number): string => (current === 'imperial' ? `${small(w)} × ${small(d)}` : `${w} × ${d} cm`);

/** A room: "4.00 × 3.20 m · 12.8 m²" or 13'1" × 10'6" · 138 sq ft. */
export const roomSize = (w: number, d: number, m2: number): string =>
  current === 'imperial' ? `${feet(w)} × ${feet(d)}  ·  ${Math.round(m2 * 10.7639)} sq ft` : `${(w / 100).toFixed(2)} × ${(d / 100).toFixed(2)} m  ·  ${m2.toFixed(1)} m²`;

/** Round lengths for a scale bar, cm. */
export const scaleSteps = (): number[] => (current === 'imperial' ? [0.5, 1, 2, 5, 10, 20, 50, 100, 200].map((ft) => ft * 12 * IN) : [10, 25, 50, 100, 200, 500, 1000, 2000, 5000]);
export const scaleLabel = (cm: number): string => (current === 'imperial' ? feet(cm) : cm >= 100 ? `${cm / 100} m` : `${cm} cm`);

/**
 * What someone typed for a length, in cm: "2.4 m", "240", "240 cm", 7'10", "7 ft 10 in", 94",
 * 7.5'. A plain number is in the units being shown: centimetres, or feet.
 */
export function parseLength(text: string, u: Units = current): number | null {
  const s = text.trim().toLowerCase().replace(',', '.').replace(/[’′]/g, "'").replace(/[”″]|''/g, '"');
  const n = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
  const metric = new RegExp(`^${n}\\s*(mm|cm|m)$`).exec(s);
  if (metric) return Number(metric[1]) * { mm: 0.1, cm: 1, m: 100 }[metric[2] as 'mm' | 'cm' | 'm'];
  const both = new RegExp(`^${n}\\s*(?:'|ft|feet|foot)\\s*(?:${n}\\s*(?:"|in|inch|inches)?)?$`).exec(s);
  if (both) return (Number(both[1]) * 12 + Number(both[2] ?? 0)) * IN;
  const inches = new RegExp(`^${n}\\s*(?:"|in|inch|inches)$`).exec(s);
  if (inches) return Number(inches[1]) * IN;
  const plain = new RegExp(`^${n}$`).exec(s);
  if (plain) return Number(plain[1]) * (u === 'imperial' ? 12 * IN : 1);
  return null;
}
