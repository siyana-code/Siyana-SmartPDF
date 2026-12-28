import { PDFDict, PDFDocument, PDFName, PDFNumber } from '@cantoo/pdf-lib';
import { findImages, shrink } from './images';
import { BLACK_AND_WHITE, COLOUR, gentlestFit, type Step } from './ladder';

/** The input itself could not be opened, as opposed to a failure on our side. */
export class UnreadablePdf extends Error {
  constructor(readonly encrypted: boolean) {
    super('The PDF could not be opened.');
  }
}

export interface Result {
  /** missed: images are at the legibility floor and the file is still too large. */
  status: 'already' | 'met' | 'missed';
  bytes: Uint8Array<ArrayBuffer>;
  step: Step | null;
  signed: boolean;
  /** Whether there is anything a black-and-white pass could shrink. */
  hasImages: boolean;
}

const save = async (doc: PDFDocument) =>
  new Uint8Array(await doc.save({ useObjectStreams: true, updateFieldAppearances: false }));

function isSigned(doc: PDFDocument): boolean {
  const flags = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)?.lookup(PDFName.of('SigFlags'));
  return flags instanceof PDFNumber && (flags.asNumber() & 1) === 1;
}

/** Badly damaged files can load without an error and only fail once their pages are read. */
async function openPdf(input: Uint8Array) {
  try {
    const doc = await PDFDocument.load(input, { updateMetadata: false });
    return { doc, signed: isSigned(doc), pages: doc.getPageCount() };
  } catch (error) {
    throw new UnreadablePdf(/encrypt|password/i.test(String(error)));
  }
}

/** Shrinks images just enough to fit. Text and vector content stay as they are. */
export async function compress(
  input: Uint8Array<ArrayBuffer>,
  target: number,
  blackAndWhite = false,
): Promise<Result> {
  const ladder = blackAndWhite ? BLACK_AND_WHITE : COLOUR;
  const { doc, signed, pages } = await openPdf(input);
  const images = findImages(doc);
  const common = { signed, hasImages: images.length > 0 };
  if (input.length <= target) return { status: 'already', bytes: input, step: null, ...common };

  const repacked = await save(doc);
  if (repacked.length <= target) return { status: 'met', bytes: repacked, step: null, ...common };
  if (images.length === 0) return { status: 'missed', bytes: repacked, step: null, ...common };
  const originalSize = (image: (typeof images)[number]) => image.stream.getContentsSize();
  const rest = repacked.length - images.reduce((sum, image) => sum + originalSize(image), 0);

  const fit = await gentlestFit(ladder, target, async (index) => {
    let total = rest;
    for (const image of images) {
      total += (await shrink(image, ladder[index]))?.getContentsSize() ?? originalSize(image);
    }
    return total;
  });

  // Sizes above are estimates, so check the real file and go one step further if needed.
  let bytes = repacked;
  for (let index = fit ?? ladder.length - 1; index < ladder.length; index++) {
    for (const image of images) {
      doc.context.assign(image.ref, (await shrink(image, ladder[index])) ?? image.stream);
    }
    bytes = await save(doc);
    if (bytes.length <= target || index === ladder.length - 1) {
      const check = await PDFDocument.load(bytes, { updateMetadata: false });
      if (check.getPageCount() !== pages) throw new Error('The compressed file failed its check.');
      return { status: bytes.length <= target ? 'met' : 'missed', bytes, step: ladder[index], ...common };
    }
  }
  throw new Error('unreachable');
}
