import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';
import { createWorker, type Worker } from 'tesseract.js';
import { compress, finish, generated } from './helpers';
import { SAMPLES } from './samples';

let ocr: Worker;
test.beforeAll(async () => {
  ocr = await createWorker('eng', 1, {
    cachePath: resolve('node_modules/.cache/ocr'),
  });
});
test.afterAll(() => ocr.terminate());

/** Renders page 1 with PDF.js, independently of the workspace, as a viewer would show it. */
async function render(page: Page, bytes: Uint8Array): Promise<Buffer> {
  const viewer = await page.context().newPage();
  await viewer.route('http://viewer.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    const contentType = extname(path) === '.mjs' ? 'text/javascript' : 'application/octet-stream';
    return route.fulfill({ contentType, body: await readFile(`node_modules/pdfjs-dist${path}`) });
  });
  await viewer.goto('http://viewer.test/');
  const base64 = await viewer.evaluate(async (data) => {
    const url = 'http://viewer.test/build/pdf.mjs';
    const pdfjs = await import(url);
    pdfjs.GlobalWorkerOptions.workerSrc = 'http://viewer.test/build/pdf.worker.mjs';
    const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
    const first = await doc.getPage(1);
    const size = first.getViewport({ scale: 1 });
    const viewport = first.getViewport({ scale: 1654 / size.width });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await first.render({ canvas, viewport }).promise;
    return canvas.toDataURL('image/png').split(',')[1];
  }, Buffer.from(bytes).toString('base64'));
  await viewer.close();
  return Buffer.from(base64, 'base64');
}

/** Share of the true words that OCR finds, counting repeats. */
async function wordsRead(image: Buffer, truth: string[]): Promise<number> {
  const { data } = await ocr.recognize(image);
  const found = new Map<string, number>();
  for (const word of data.text.split(/[^\p{L}\p{N}]+/u)) found.set(word, (found.get(word) ?? 0) + 1);
  let hits = 0;
  for (const word of truth) {
    const left = found.get(word) ?? 0;
    if (left > 0) hits++;
    found.set(word, left - 1);
  }
  return hits / truth.length;
}

test.describe.configure({ timeout: 180_000 });

for (const sample of SAMPLES) {
  test(`scan: ${sample.name} to ${sample.targetKb} KB`, async ({ page }) => {
    const original = await readFile(generated(`${sample.name}.pdf`));
    const truth = JSON.parse(await readFile(generated(`${sample.name}.json`), 'utf8')) as string[];
    await page.goto('/');
    const started = Date.now();
    let { status, bytes } = await compress(page, sample.name, sample.targetKb);
    const inColour = bytes !== null;
    const blackAndWhite = page.frameLocator('#workspace').locator('#bw');
    if (!inColour && (await blackAndWhite.isVisible())) {
      await blackAndWhite.click();
      ({ status, bytes } = await finish(page));
    }
    const seconds = (Date.now() - started) / 1000;
    // The untouched scan always reads the same, so its slow OCR pass is kept until the samples change.
    const saved = generated(`${sample.name}.${await readFile(generated('version'), 'utf8')}.ocr`);
    let before = Number(await readFile(saved, 'utf8').catch(() => 0));
    if (!before) {
      before = await wordsRead(await render(page, original), truth);
      await writeFile(saved, String(before));
    }
    const record = async (result: Buffer | null, mode: 'colour' | 'black-and-white') => {
      const after = result ? await wordsRead(await render(page, result), truth) : 0;
      const width = result ? largestImageWidth(await PDFDocument.load(result)) : 0;
      const row = {
        name: sample.name, pages: sample.pages, fromKb: Math.round(original.length / 1000), targetKb: sample.targetKb,
        mode, toKb: result && Math.round(result.length / 1000), dpi: Math.round(width / 8.27),
        ocrBefore: +before.toFixed(3), ocrAfter: +after.toFixed(3), seconds,
      };
      console.log(JSON.stringify(row));
      await appendFile('tests/generated/results.jsonl', JSON.stringify(row) + '\n');
      return after;
    };
    let after = await record(bytes, inColour ? 'colour' : 'black-and-white');
    if (sample.softInColour) {
      expect(after, 'no longer a known miss: remove softInColour').toBeLessThan(before - 0.05);
      await blackAndWhite.click();
      ({ status, bytes } = await finish(page));
      after = await record(bytes, 'black-and-white');
    }

    expect(bytes, status).not.toBeNull();
    expect(bytes!.length).toBeLessThanOrEqual(sample.targetKb * 1000);
    expect((await PDFDocument.load(bytes!)).getPageCount()).toBe(sample.pages);
    expect(before, 'the original must be readable for this to mean anything').toBeGreaterThan(0.9);
    expect(after).toBeGreaterThanOrEqual(before - 0.05);
  });
}

function streams(doc: PDFDocument) {
  return doc.context.enumerateIndirectObjects().map(([, o]) => o).filter((o) => o instanceof PDFRawStream);
}
function largestImageWidth(doc: PDFDocument): number {
  return Math.max(0, ...streams(doc).map((s) => Number(s.dict.get(PDFName.of('Width'))?.toString() ?? 0)));
}

test('a transparency mask is left untouched', async ({ page }) => {
  await page.goto('/');
  const { bytes, status } = await compress(page, 'masked', 2000);
  expect(bytes, status).not.toBeNull();
  const photo = streams(await PDFDocument.load(bytes!)).find((s) => s.dict.has(PDFName.of('SMask')))!;
  expect(photo.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
  const mask = photo.dict.lookup(PDFName.of('SMask')) as PDFRawStream;
  expect(mask.dict).toBeInstanceOf(PDFDict);
  expect(mask.dict.get(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceGray'));
  expect(mask.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('FlateDecode'));
});
