import {
  PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream,
} from '@cantoo/pdf-lib';
import { toBlackAndWhite } from './bilevel';
import type { Step } from './ladder';

const n = (key: string) => PDFName.of(key);
const A4_LONG_INCHES = 11.69;
const MAX_CANVAS_PIXELS = 16_000_000; // iOS Safari refuses canvases much above this.

/** Tight page size in inches. Phone apps often write one point per pixel, giving metre-wide pages. */
interface Inches { long: number; short: number }

export interface PdfImage {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
  channels: 1 | 3;
  kind: 'jpeg' | 'flate';
  page: Inches;
}

type Canvas = OffscreenCanvas | HTMLCanvasElement;

/** Without OffscreenCanvas (older Safari) this code runs on the page and uses an ordinary canvas. */
function createCanvas(width: number, height: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  return Object.assign(document.createElement('canvas'), { width, height });
}

async function toJpeg(canvas: Canvas, quality: number): Promise<Uint8Array> {
  const options = { type: 'image/jpeg', quality };
  const blob = 'convertToBlob' in canvas
    ? await canvas.convertToBlob(options)
    : await new Promise<Blob | null>((done) => canvas.toBlob(done, options.type, quality));
  if (blob?.type !== options.type) throw new Error('This browser cannot create JPEG images.');
  return new Uint8Array(await blob.arrayBuffer());
}

function pageInches(width: number, height: number): Inches {
  const long = Math.max(width, height) / 72;
  const short = Math.min(width, height) / 72;
  const scale = long > 17 ? A4_LONG_INCHES / long : 1; // 17 in keeps A3 and Tabloid as they are.
  return { long: long * scale, short: short * scale };
}

/** Images this prototype can safely re-encode. Anything unusual is left untouched. */
export function findImages(doc: PDFDocument): PdfImage[] {
  const { context } = doc;
  const pageOf = new Map<PDFRef, Inches>();

  const visit = (resources: PDFDict | undefined, page: Inches, seen: Set<PDFRef>) => {
    const xobjects = resources?.lookupMaybe(n('XObject'), PDFDict);
    for (const [, value] of xobjects?.entries() ?? []) {
      if (!(value instanceof PDFRef) || seen.has(value)) continue;
      seen.add(value);
      const stream = context.lookup(value);
      if (!(stream instanceof PDFRawStream)) continue;
      const subtype = stream.dict.lookup(n('Subtype'));
      if (subtype === n('Form')) visit(stream.dict.lookupMaybe(n('Resources'), PDFDict), page, seen);
      const known = pageOf.get(value);
      if (subtype === n('Image') && (!known || known.long < page.long)) pageOf.set(value, page);
    }
  };
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    visit(page.node.Resources(), pageInches(width, height), new Set());
  }

  // Transparency masks must stay greyscale and lossless.
  const masks = new Set<PDFRef>();
  for (const [, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    for (const key of ['SMask', 'Mask']) {
      const mask = object.dict.get(n(key));
      if (mask instanceof PDFRef) masks.add(mask);
    }
  }

  const images: PdfImage[] = [];
  for (const [ref, page] of pageOf) {
    if (masks.has(ref)) continue;
    const image = describe(ref, context.lookup(ref) as PDFRawStream, page);
    if (image) images.push(image);
  }
  return images;
}

function describe(ref: PDFRef, stream: PDFRawStream, page: Inches): PdfImage | null {
  const { dict } = stream;
  if (dict.has(n('Decode')) || dict.has(n('ImageMask'))) return null;
  if (dict.lookup(n('Mask')) instanceof PDFArray) return null;
  const width = dict.lookup(n('Width'));
  const height = dict.lookup(n('Height'));
  const bits = dict.lookup(n('BitsPerComponent'));
  if (!(width instanceof PDFNumber) || !(height instanceof PDFNumber)) return null;
  if (!(bits instanceof PDFNumber) || bits.asNumber() !== 8) return null;

  let filter = dict.lookup(n('Filter'));
  if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : undefined;
  const kind = filter === n('DCTDecode') ? 'jpeg' : filter === n('FlateDecode') ? 'flate' : null;
  const channels = channelCount(dict.lookup(n('ColorSpace')));
  if (!kind || !channels) return null;
  return { ref, stream, width: width.asNumber(), height: height.asNumber(), channels, kind, page };
}

function channelCount(space: unknown): 1 | 3 | null {
  if (space === n('DeviceRGB')) return 3;
  if (space === n('DeviceGray')) return 1;
  if (space instanceof PDFArray && space.size() > 1) {
    const family = space.lookup(0);
    if (family === n('CalRGB')) return 3;
    if (family === n('CalGray')) return 1;
    const profile = space.lookup(1);
    if (family === n('ICCBased') && profile instanceof PDFRawStream) {
      const count = profile.dict.lookup(n('N'));
      if (count instanceof PDFNumber && (count.asNumber() === 1 || count.asNumber() === 3)) {
        return count.asNumber() as 1 | 3;
      }
    }
  }
  return null; // CMYK, indexed and spot colours are left alone.
}

/** PDF viewers ignore EXIF rotation but browsers apply it, so drop it before decoding. */
export function stripExif(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  const kept: Uint8Array[] = [jpeg.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    const end = at + 2 + ((jpeg[at + 2] << 8) | jpeg[at + 3]);
    if (jpeg[at + 1] !== 0xe1) kept.push(jpeg.subarray(at, end));
    at = end;
  }
  kept.push(jpeg.subarray(at));
  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function undoPngPredictor(data: Uint8Array, rowBytes: number, pixelBytes: number): Uint8Array {
  const rows = Math.floor(data.length / (rowBytes + 1));
  const out = new Uint8Array(rows * rowBytes);
  for (let y = 0; y < rows; y++) {
    const source = y * (rowBytes + 1);
    const row = y * rowBytes;
    const filter = data[source];
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= pixelBytes ? out[row + x - pixelBytes] : 0;
      const up = y > 0 ? out[row - rowBytes + x] : 0;
      const corner = y > 0 && x >= pixelBytes ? out[row - rowBytes + x - pixelBytes] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      out[row + x] = data[source + 1 + x] + guess;
    }
  }
  return out;
}

async function decode(image: PdfImage): Promise<ImageBitmap> {
  const { stream, width, height, channels } = image;
  if (image.kind === 'jpeg') {
    const blob = new Blob([stripExif(stream.getContents())], { type: 'image/jpeg' });
    return createImageBitmap(blob, { colorSpaceConversion: 'none' });
  }
  let samples = decodePDFRawStream(stream).decode();
  const parms = stream.dict.lookup(n('DecodeParms'));
  const predictor = parms instanceof PDFDict ? parms.lookup(n('Predictor')) : undefined;
  if (predictor instanceof PDFNumber && predictor.asNumber() > 1) {
    if (predictor.asNumber() < 10) throw new Error('Unsupported image predictor.');
    samples = undoPngPredictor(samples, width * channels, channels);
  }
  if (samples.length < width * height * channels) throw new Error('Image data is incomplete.');
  const pixels = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) {
      pixels.data[i * 4 + c] = samples[i * channels + (channels === 3 ? c : 0)];
    }
    pixels.data[i * 4 + 3] = 255;
  }
  return createImageBitmap(pixels);
}

/** Re-encodes one image, or returns null when it cannot be decoded or would not get smaller. */
export async function shrink(image: PdfImage, step: Step): Promise<PDFRawStream | null> {
  const long = Math.max(image.width, image.height);
  const short = Math.min(image.width, image.height);
  // Assumes the image fills its page, so small images keep more detail than the step asks for.
  const dpi = Math.max(long / image.page.long, short / image.page.short);
  const scale = Math.min(1, step.dpi / dpi, Math.sqrt(MAX_CANVAS_PIXELS / (long * short)));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(image);
  } catch {
    return null;
  }
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d', { alpha: false }) as
    OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!context) throw new Error('This browser cannot process images.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const bilevel = step.quality === 'bw';
  const bytes = step.quality === 'bw'
    ? await toBlackAndWhite(context.getImageData(0, 0, width, height), step.dpi)
    : await toJpeg(canvas, step.quality);
  if (bytes.length >= image.stream.getContentsSize()) return null;

  const dict = image.stream.dict.clone();
  dict.delete(n('DecodeParms'));
  dict.set(n('Filter'), n(bilevel ? 'FlateDecode' : 'DCTDecode'));
  dict.set(n('ColorSpace'), n(bilevel ? 'DeviceGray' : 'DeviceRGB'));
  if (bilevel) {
    dict.set(n('BitsPerComponent'), PDFNumber.of(1));
    dict.set(n('DecodeParms'), dict.context.obj({ Predictor: 15, Colors: 1, BitsPerComponent: 1, Columns: width }));
  }
  dict.set(n('Width'), PDFNumber.of(width));
  dict.set(n('Height'), PDFNumber.of(height));
  return PDFRawStream.of(dict, bytes);
}
