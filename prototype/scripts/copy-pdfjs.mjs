// PDF.js loads these at run time, so they must be served from our own origin.
import { cpSync } from 'node:fs';
for (const dir of ['wasm', 'standard_fonts', 'cmaps', 'iccs']) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true });
}
