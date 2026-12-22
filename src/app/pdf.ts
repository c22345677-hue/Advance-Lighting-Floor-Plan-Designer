// Reads PDF pages as pictures, for tracing over. Only fetched when someone opens a PDF. It runs
// here rather than in a worker of its own, so it works offline and in the single-file build too.
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.min.mjs';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;

export interface PdfPages {
  count: number;
  /** A page as a canvas, its longer side `px` pixels. */
  page: (n: number, px: number) => Promise<HTMLCanvasElement>;
  close: () => void;
}

export async function openPdf(data: ArrayBuffer): Promise<PdfPages> {
  // Nothing in the file runs: no scripts, and no fonts made from code.
  const task = getDocument({ data: new Uint8Array(data), isEvalSupported: false, useWasm: false });
  const doc = await task.promise;
  return {
    count: doc.numPages,
    page: async (n, px) => {
      const p = await doc.getPage(n);
      const one = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: px / Math.max(one.width, one.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await p.render({ canvas, viewport, background: '#ffffff' }).promise;
      return canvas;
    },
    close: () => void task.destroy(),
  };
}
