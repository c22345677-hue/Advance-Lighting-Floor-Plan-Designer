// A light meter's little screen: what's on it, and drawing it on a canvas for the 3D view (the
// plan draws its own, see PlanCanvas).
import { stopParts, type Reading } from '../model/exposure';

export const METER_CARD = { w: 156, h: 86 };
export const SCALE_STOPS = ['1', '1.4', '2', '2.8', '4', '5.6', '8', '11', '16', '22', '32'];
/** The scale's colours: red at the ends, where few lenses go. */
export const scaleColor = (k: number) => (k < 1 || k >= 9 ? '#c8382e' : k < 2 || k >= 8 ? '#c99a2e' : '#5d9a3c');

export interface MeterFace {
  title: string;
  /** The stop and its fraction: "5.6" "⅓". */
  big: string;
  frac: string;
  level: string;
  /** Where the needle is, in stops from T1; null with no light. */
  needle: number | null;
}

export function meterFace(r: Reading, title?: string): MeterFace {
  const c = r.config;
  const parts = stopParts(r.tStop, c.step);
  const none = r.contributions.length === 0;
  return {
    title: title ?? `${c.fps} fps · ISO ${c.iso} · ${c.shutterDeg}°`,
    big: none ? '—' : parts.under ? '<1' : parts.over ? '>32' : parts.base,
    frac: none ? '' : parts.frac,
    level: none ? 'no light' : c.unit === 'off' ? '' : c.unit === 'fc' ? `≈ ${r.footCandles.toLocaleString()} fc` : `≈ ${r.lux.toLocaleString()} lx`,
    needle: none ? null : Math.min(10, Math.max(0, Math.log2(Math.max(0.5, r.tStop) ** 2))),
  };
}

/** Room under the card for the point that shows which meter it belongs to. */
export const CARD_TAIL = 9;
const NAME = "'Barlow Semi Condensed', 'Arial Narrow', sans-serif";
const MONO = "'IBM Plex Mono', monospace";

/** Draws it over the whole canvas, which should be METER_CARD (with its tail) in shape. */
export function drawMeterCard(g: CanvasRenderingContext2D, f: MeterFace) {
  const { w, h } = METER_CARD;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.scale(g.canvas.width / w, g.canvas.height / (h + CARD_TAIL));
  const text = (s: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = 'left', max?: number) => {
    g.font = font;
    g.fillStyle = fill;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillText(s, x, y, max);
  };
  g.beginPath();
  g.roundRect(0.75, 0.75, w - 1.5, h - 1.5, 9);
  g.fillStyle = '#121316';
  g.fill();
  g.strokeStyle = '#4a4e55';
  g.lineWidth = 1.5;
  g.stroke();
  g.beginPath();
  g.moveTo(w / 2 - 8, h - 1.5);
  g.lineTo(w / 2, h + CARD_TAIL - 1);
  g.lineTo(w / 2 + 8, h - 1.5);
  g.fillStyle = '#121316';
  g.fill();
  text(f.title, 9, 15, `9.5px ${MONO}`, '#a3a8ae', 'left', w - 18);
  text('T', 9, 40, `600 14px ${NAME}`, '#e8e6e2');
  g.font = `600 32px ${NAME}`;
  const bigW = g.measureText(f.big).width;
  text(f.big, 20, 46, `600 32px ${NAME}`, '#ffffff');
  if (f.frac) text(f.frac, 22 + bigW, 45, `600 17px ${NAME}`, '#ffffff');
  text(f.level, w - 9, 37, `12px ${MONO}`, '#e8e6e2', 'right', 78);
  text('approx.', w - 9, 48, `italic 8.5px ${MONO}`, '#8d9298', 'right');
  const bar = { x: 9, y: h - 27, w: w - 18, h: 9 };
  const seg = bar.w / (SCALE_STOPS.length - 1);
  SCALE_STOPS.forEach((s, k) => {
    if (k < SCALE_STOPS.length - 1) {
      g.fillStyle = scaleColor(k);
      g.fillRect(bar.x + k * seg, bar.y, seg - 0.5, bar.h);
    }
    if (k % 2 === 0) text(s, bar.x + k * seg, bar.y + bar.h + 9, `7.5px ${MONO}`, '#a3a8ae', 'center');
  });
  if (f.needle !== null) {
    g.beginPath();
    g.roundRect(bar.x + f.needle * seg - 1.5, bar.y - 3, 3, bar.h + 6, 1);
    g.fillStyle = '#ffffff';
    g.fill();
    g.strokeStyle = '#121316';
    g.lineWidth = 1;
    g.stroke();
  }
}
