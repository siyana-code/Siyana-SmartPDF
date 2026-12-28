import type { Result } from './compress';
import type { Job, Reply } from './job';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const file = get<HTMLInputElement>('file');
const target = get<HTMLInputElement>('target');
const run = get<HTMLButtonElement>('run');
const bwButton = get<HTMLButtonElement>('bw');
const flattenButton = get<HTMLButtonElement>('flatten');
const status = get<HTMLParagraphElement>('status');
const download = get<HTMLAnchorElement>('download');

const kb = (bytes: number) => `${Math.ceil(bytes / 1000).toLocaleString()} KB`;
let source: { name: string; bytes: Uint8Array<ArrayBuffer>; limit: number } | null = null;

function reset(message: string) {
  if (download.href) URL.revokeObjectURL(download.href);
  download.removeAttribute('href');
  download.hidden = flattenButton.hidden = bwButton.hidden = true;
  status.textContent = message;
}

function offer(bytes: Uint8Array<ArrayBuffer>, message: string) {
  if (!source) return;
  download.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  download.download = source.name.replace(/(\.pdf)?$/i, '-compressed.pdf');
  download.hidden = false;
  status.textContent = `${message} ${kb(source.bytes.length)} is now ${kb(bytes.length)}.`;
}

async function runJob(job: Job): Promise<Reply> {
  if (typeof OffscreenCanvas === 'undefined') return (await import('./job')).handle(job);
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Reply>((resolve) => {
    worker.onmessage = (event: MessageEvent<Reply>) => resolve(event.data);
    worker.onerror = () => resolve({ ok: false, reason: 'failed' });
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

/** WebKit can take up to about half a second before a file that was just chosen is readable. */
async function read(chosen: File): Promise<Uint8Array<ArrayBuffer>> {
  for (let attempt = 1; ; attempt++) {
    try {
      return new Uint8Array(await chosen.arrayBuffer());
    } catch (error) {
      if (attempt === 20 || (error as Error).name !== 'NotFoundError') throw error;
      await new Promise((resume) => setTimeout(resume, 100));
    }
  }
}

async function busy(message: string, work: () => Promise<void>) {
  reset(message);
  run.disabled = file.disabled = target.disabled = true;
  try {
    await work();
  } catch (error) {
    console.error(error);
    status.textContent = 'This file could not be processed. Your original file has not changed.';
  } finally {
    run.disabled = file.disabled = target.disabled = false;
  }
}

function report({ status: outcome, bytes, signed, hasImages, step }: Result, blackAndWhite: boolean) {
  const warning = signed ? ' The digital signature is no longer valid in this copy.' : '';
  if (outcome === 'already') {
    status.textContent = `This file is ${kb(bytes.length)}, already within the limit. No changes made.`;
  } else if (outcome === 'met') {
    offer(bytes, `Done${blackAndWhite ? ' in black and white. Check photos and stamps before you submit' : ''}.${warning}`);
    if (!blackAndWhite && step && step.dpi <= 130) {
      status.textContent += ' Check any small print. If it looks soft, black and white is sharper.';
      bwButton.hidden = false;
    }
  } else if (blackAndWhite) {
    status.textContent = `The smallest size that keeps text readable is ${kb(bytes.length)}, even in black and white. `
      + 'Split the file into smaller parts instead.';
  } else if (hasImages) {
    status.textContent = `The smallest size in colour is ${kb(bytes.length)}, which is over the limit. `
      + 'Black and white keeps text sharp in a smaller file, but colour and shading are lost.';
    bwButton.hidden = false;
  } else {
    status.textContent = `The smallest size without changing the pages is ${kb(bytes.length)}, which is over the limit. `
      + 'Turning pages into images may help, but text will no longer be selectable or searchable.';
    flattenButton.hidden = false;
  }
}

run.addEventListener('click', () => {
  const chosen = file.files?.[0];
  if (!chosen) return reset('Choose a PDF first.');
  if (!target.checkValidity() || !target.value) return reset('Enter the maximum size the portal allows, at least 20 KB.');
  void busy('Compressing…', async () => {
    const bytes = await read(chosen);
    source = { name: chosen.name, bytes, limit: target.valueAsNumber * 1000 };
    await shrinkImages(false);
  });
});

bwButton.addEventListener('click', () => {
  void busy('Converting to black and white…', () => shrinkImages(true));
});

async function shrinkImages(blackAndWhite: boolean) {
  if (!source) return;
  const reply = await runJob({ bytes: source.bytes, target: source.limit, blackAndWhite });
    if (reply.ok) report(reply.result, blackAndWhite);
    else if (reply.reason === 'failed') throw new Error('Compression failed.');
    else if (reply.reason === 'encrypted') status.textContent = 'This PDF is password-protected. Remove the password and try again.';
    else status.textContent = 'This file is damaged or is not a PDF. Your original file has not changed.';
}

flattenButton.addEventListener('click', () => {
  if (!source) return;
  const { bytes, limit } = source;
  void busy('Turning pages into images…', async () => {
    const { flatten } = await import('./flatten');
    const result = await flatten(bytes, limit);
    if (result.bytes) offer(result.bytes, 'Done. Pages are now images.');
    else status.textContent = `The smallest size as images is ${kb(result.smallest)}. Split the file into smaller parts instead.`;
  });
});

file.addEventListener('change', () => reset('Ready.'));

if (parent !== window) {
  new ResizeObserver(() => {
    parent.postMessage({ height: document.documentElement.offsetHeight }, '*');
  }).observe(document.body);
}
