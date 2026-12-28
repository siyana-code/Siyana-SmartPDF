import { PDFDocument } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { COLOUR, gentlestFit, type Step } from './ladder';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const asset = (name: string) => new URL(`./pdfjs/${name}/`, location.href).href;

export function open(bytes: Uint8Array) {
  return pdfjs.getDocument({
    data: bytes.slice(), // PDF.js takes ownership of the buffer it is given.
    wasmUrl: asset('wasm'),
    standardFontDataUrl: asset('standard_fonts'),
    cMapUrl: asset('cmaps'),
    cMapPacked: true,
    iccUrl: asset('iccs'),
  });
}

export async function renderPage(doc: pdfjs.PDFDocumentProxy, number: number, dpi: number) {
  const page = await doc.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const longInches = Math.min(Math.max(base.width, base.height) / 72, 17);
  const viewport = page.getViewport({ scale: (dpi * longInches) / Math.max(base.width, base.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return { canvas, width: base.width, height: base.height };
}

/** Last resort, only on request: replaces every page with a picture of itself. */
export async function flatten(input: Uint8Array, target: number) {
  const task = open(input);
  const doc = await task.promise;
  const build = async ({ dpi, quality }: Step) => {
    const out = await PDFDocument.create();
    for (let number = 1; number <= doc.numPages; number++) {
      const { canvas, width, height } = await renderPage(doc, number, dpi);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', Number(quality)));
      canvas.width = canvas.height = 0; // Frees memory straight away on iOS.
      if (!blob) throw new Error('This page is too large to process on this device.');
      const image = await out.embedJpg(await blob.arrayBuffer());
      out.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
    }
    return new Uint8Array(await out.save());
  };
  try {
    let best: Uint8Array<ArrayBuffer> | null = null;
    let smallest = Infinity;
    await gentlestFit(COLOUR, target, async (index) => {
      const bytes = await build(COLOUR[index]);
      smallest = Math.min(smallest, bytes.length);
      if (bytes.length <= target) best = bytes; // Later fits are always gentler.
      return bytes.length;
    });
    return { bytes: best as Uint8Array<ArrayBuffer> | null, smallest };
  } finally {
    await task.destroy();
  }
}
