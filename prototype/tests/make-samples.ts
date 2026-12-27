import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib';
import { chromium } from '@playwright/test';
import { SAMPLES, type Sample } from './samples';

/** Runs in the browser: draws a page of text, then degrades it like a scanner would. */
function drawScan({ dpi, size, noise, photo, grey, lossless, seed }: Sample & { seed: number }) {
  let state = seed * 7919 + 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const words = ('applicant certificate department education examination application address number national identity '
    + 'district province issued signature declaration university transcript subject grade result passed January '
    + 'October guardian telephone occupation permanent registration reference authority officer hereby certify '
    + 'documents attached correct employer experience service period salary monthly account branch').split(' ');
  const canvas = document.createElement('canvas');
  const width = (canvas.width = Math.round(8.27 * dpi));
  const height = (canvas.height = Math.round(11.69 * dpi));
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const px = dpi / 72;
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, width, height);
  g.translate(width / 2, height / 2);
  g.rotate((random() - 0.5) * 0.02);
  g.translate(-width / 2, -height / 2);
  g.filter = `blur(${dpi / 450}px)`;
  g.fillStyle = '#26262c';
  g.font = `${size * px}px "Times New Roman", serif`;
  const truth: string[] = [];
  const bottom = photo ? height * 0.6 : height - 60 * px;
  for (let y = 70 * px; y < bottom; y += size * 1.5 * px) {
    let line = '';
    for (;;) {
      const word = random() < 0.15 ? String(Math.floor(10000 + random() * 89999)) : words[Math.floor(random() * words.length)];
      if (g.measureText(`${line} ${word}`).width > width - 110 * px) break;
      line += (line ? ' ' : '') + word;
      truth.push(word);
    }
    g.fillText(line, 55 * px, y);
  }
  if (photo) {
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `hsl(${20 + random() * 200} 45% ${20 + random() * 60}%)`;
      g.beginPath();
      g.arc((70 + random() * 180) * px, (560 + random() * 190) * px, (3 + random() * 16) * px, 0, 7);
      g.fill();
    }
    g.strokeStyle = '#2b3f9e';
    g.lineWidth = 3 * px;
    g.beginPath();
    g.arc(420 * px, 650 * px, 60 * px, 0, 7);
    g.stroke();
  }
  const image = g.getImageData(0, 0, width, height);
  const data = image.data;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const shade = 1 - 0.14 * (x / width) - 0.06 * (y / height);
      const shared = (random() + random() - 1) * noise;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * shade + shared + (random() - 0.5) * noise * 0.6;
      if (grey) data[i] = data[i + 1] = data[i + 2] = Math.round((data[i] + data[i + 1] + data[i + 2]) / 3);
    }
  }
  g.putImageData(image, 0, 0);
  const url = canvas.toDataURL(lossless ? 'image/png' : 'image/jpeg', 0.92);
  return { base64: url.slice(url.indexOf(',') + 1), width, height, truth };
}

export default async function makeSamples() {
  await mkdir('tests/generated', { recursive: true });
  // Drawing the scans is slow, so redo it only when this code or the sample list changes.
  const source = (await readFile('tests/make-samples.ts', 'utf8')) + (await readFile('tests/samples.ts', 'utf8'));
  const version = createHash('sha256').update(source).digest('hex');
  if ((await readFile('tests/generated/version', 'utf8').catch(() => '')) === version) return;
  const browser = await chromium.launch({ channel: 'msedge' });
  await Promise.all(SAMPLES.map(async (sample, index) => {
    const page = await browser.newPage();
    const doc = await PDFDocument.create();
    let truth: string[] = [];
    for (let number = 0; number < sample.pages; number++) {
      const scan = await page.evaluate(drawScan, { ...sample, seed: index * 100 + number });
      if (number === 0) truth = scan.truth;
      const bytes = Buffer.from(scan.base64, 'base64');
      const image = sample.lossless ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const size: [number, number] = sample.oversizedPage ? [scan.width, scan.height] : [595.28, 841.89];
      doc.addPage(size).drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] });
    }
    await writeFile(`tests/generated/${sample.name}.pdf`, await doc.save());
    await writeFile(`tests/generated/${sample.name}.json`, JSON.stringify(truth));
    await page.close();
  }));
  await browser.close();
  await makeEdgeCases();
  await writeFile('tests/generated/version', version);
}

async function makeEdgeCases() {
  const write = (name: string, bytes: Uint8Array) => writeFile(`tests/generated/${name}.pdf`, bytes);

  const text = await PDFDocument.create();
  const font = await text.embedFont(StandardFonts.Helvetica);
  for (let p = 0; p < 12; p++) {
    const page = text.addPage([595.28, 841.89]);
    for (let line = 0; line < 60; line++) {
      const words = Array.from({ length: 9 }, (_, i) => ((p * 7919 + line * 104729 + i * 1299709) % 999983).toString(36));
      page.drawText(words.join(' '), { x: 50, y: 800 - line * 12.5, size: 9, font });
    }
  }
  await write('text-only', await text.save());

  const locked = await PDFDocument.create();
  locked.addPage().drawText('locked');
  locked.encrypt({ userPassword: 'test-only', ownerPassword: 'test-only-owner' });
  await write('locked', await locked.save({ useObjectStreams: false }));

  await write('damaged', Buffer.from('%PDF-1.7\nthis is not really a PDF'));

  // A transparency mask must survive untouched while its photo is compressed.
  const masked = await PDFDocument.create();
  const side = 900;
  const noise = (length: number) => {
    let s = 12345;
    return Buffer.from(Array.from({ length }, () => ((s = (Math.imul(s, 1103515245) + 12345) | 0) >>> 16) & 255));
  };
  const stream = (channels: number, space: string, extra = {}) => masked.context.register(masked.context.stream(
    deflateSync(noise(side * side * channels)),
    { Type: 'XObject', Subtype: 'Image', Width: side, Height: side, ColorSpace: space, BitsPerComponent: 8, Filter: 'FlateDecode', ...extra },
  ));
  const mask = stream(1, 'DeviceGray');
  const photo = stream(3, 'DeviceRGB', { SMask: mask });
  const page = masked.addPage();
  page.node.setXObject(PDFName.of('Photo'), photo);
  page.node.setXObject(PDFName.of('MaskItself'), mask);
  await write('masked', await masked.save());
}
