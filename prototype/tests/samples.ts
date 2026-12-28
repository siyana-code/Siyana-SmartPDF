export interface Sample {
  name: string;
  pages: number;
  dpi: number;
  /** Text height in points. */
  size: number;
  /** Strength of sensor noise, 0-255. */
  noise: number;
  targetKb: number;
  photo?: boolean;
  grey?: boolean;
  lossless?: boolean;
  /** Written like many phone scanning apps do: one PDF point per pixel. */
  oversizedPage?: boolean;
  /** Known miss: fits in colour but is too soft to read, so black and white is needed. */
  softInColour?: boolean;
}

// Synthetic A4 scans. Targets were fixed before the first measurement.
export const SAMPLES: Sample[] = [
  { name: 'letter', pages: 1, dpi: 300, size: 11, noise: 10, targetKb: 200 },
  { name: 'certificate-photo', pages: 1, dpi: 300, size: 12, noise: 10, targetKb: 200, photo: true },
  { name: 'small-print', pages: 1, dpi: 300, size: 8, noise: 10, targetKb: 200, softInColour: true },
  { name: 'form-2p', pages: 2, dpi: 300, size: 10, noise: 10, targetKb: 300 },
  { name: 'transcript-3p', pages: 3, dpi: 200, size: 10, noise: 8, targetKb: 500 },
  { name: 'bundle-5p', pages: 5, dpi: 200, size: 11, noise: 8, targetKb: 500 },
  { name: 'bundle-10p', pages: 10, dpi: 200, size: 11, noise: 8, targetKb: 1000 },
  { name: 'phone-photo', pages: 1, dpi: 340, size: 11, noise: 22, targetKb: 200, photo: true, oversizedPage: true },
  { name: 'grey-lossless', pages: 1, dpi: 200, size: 10, noise: 4, targetKb: 200, grey: true, lossless: true },
  { name: 'dense-noisy-2p', pages: 2, dpi: 300, size: 9, noise: 20, targetKb: 200 },
];
