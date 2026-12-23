import { useMemo } from 'react';
import { Image, Rect } from 'react-konva';
import { rugPicture, type RugPattern } from '../model/rugs';

interface Rug {
  pattern: RugPattern;
  color: string;
  w: number;
  d: number;
}

/** The rug's picture as something to draw. */
export function rugCanvas(rug: Rug, maxPx: number): HTMLCanvasElement {
  return pictureCanvas(rugPicture(rug, rug.w, rug.d, maxPx));
}
export function pictureCanvas({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  const px = g.createImageData(width, height);
  px.data.set(data);
  g.putImageData(px, 0, 0);
  return c;
}

/** A rug on the plan, as the camera sees it. */
export function RugShape({ pattern, color, w, d, muted }: Rug & { muted?: boolean }) {
  const image = useMemo(() => rugCanvas({ pattern, color, w: Math.round(w), d: Math.round(d) }, 512), [pattern, color, w, d]);
  return (
    <>
      <Image image={image} x={-w / 2} y={-d / 2} width={w} height={d} opacity={muted ? 0.25 : 0.85} />
      <Rect x={-w / 2} y={-d / 2} width={w} height={d} stroke="#000" opacity={0.35} strokeWidth={1.5} />
    </>
  );
}
