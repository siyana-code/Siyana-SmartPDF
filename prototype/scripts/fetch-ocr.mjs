// Downloads the English OCR model once, so parallel tests do not each fetch it.
import { mkdirSync } from 'node:fs';
import { createWorker } from 'tesseract.js';
const cachePath = 'node_modules/.cache/ocr';
mkdirSync(cachePath, { recursive: true });
await (await createWorker('eng', 1, { cachePath })).terminate();
