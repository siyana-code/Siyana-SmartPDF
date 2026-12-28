/** One quality setting. Steps run from least to most loss. */
export interface Step {
  dpi: number;
  /** JPEG quality, or 'bw' for one bit per pixel. */
  quality: number | 'bw';
}

// Each ladder ends where text of 9 pt and up still reads well with OCR. At the last colour step 8 pt
// text does not (89% of words), so the workspace also offers black and white there.
export const COLOUR: readonly Step[] = [
  { dpi: 200, quality: 0.8 },
  { dpi: 200, quality: 0.7 },
  { dpi: 170, quality: 0.65 },
  { dpi: 150, quality: 0.6 },
  { dpi: 150, quality: 0.5 },
  { dpi: 130, quality: 0.5 },
  { dpi: 120, quality: 0.45 },
];

// Sharper and smaller than low-quality JPEG for text, but colour and shading are lost.
export const BLACK_AND_WHITE: readonly Step[] = [
  { dpi: 300, quality: 'bw' },
  { dpi: 200, quality: 'bw' },
  { dpi: 150, quality: 'bw' },
];

/** Index of the gentlest step whose measured size fits, or null when even the last does not. */
export async function gentlestFit(
  ladder: readonly Step[],
  target: number,
  measure: (index: number) => Promise<number>,
): Promise<number | null> {
  let low = 0;
  let high = ladder.length - 1;
  let best: number | null = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if ((await measure(middle)) <= target) {
      best = middle;
      high = middle - 1;
    } else {
      low = middle + 1;
    }
  }
  return best;
}
