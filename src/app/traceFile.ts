// A picture or PDF chosen for tracing, made into something the plan can lie on.
import { putImage, toJpeg } from './images';
import type { PdfPages } from './pdf';

/** Enough to read dimension lines on a large drawing, small enough for a tablet. */
const MAX_PX = 3000;

export interface TraceSource {
  imageId: string;
  ratio: number;
  /** Only kept until the page closes (no storage). */
  temporary: boolean;
}

async function keep(src: CanvasImageSource, w: number, h: number, id: string): Promise<TraceSource> {
  const j = toJpeg(src, w, h, MAX_PX);
  return { imageId: id, ratio: j.h / j.w, temporary: !(await putImage(id, j.data)) };
}

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

export async function pdfPage(pdf: PdfPages, n: number, id: string): Promise<TraceSource> {
  const c = await pdf.page(n, MAX_PX);
  return keep(c, c.width, c.height, id);
}

export async function traceImage(file: File, id: string): Promise<TraceSource> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Drawings without a size of their own (some SVGs).
    return await keep(img, img.naturalWidth || 1600, img.naturalHeight || 1200, id);
  } finally {
    URL.revokeObjectURL(url);
  }
}
