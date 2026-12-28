import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';

export const generated = (name: string) => resolve(`tests/generated/${name}`);

/** Chooses a file, compresses it and returns the status text plus the downloaded bytes, if any. */
export async function compress(page: Page, name: string, targetKb: number) {
  const frame = page.frameLocator('#workspace');
  await frame.locator('#file').setInputFiles(generated(`${name}.pdf`));
  await frame.locator('#target').fill(String(targetKb));
  await frame.locator('#run').click();
  return finish(page);
}

export async function finish(page: Page) {
  const frame = page.frameLocator('#workspace');
  await frame.locator('#run:not([disabled])').waitFor();
  const status = await frame.locator('#status').innerText();
  const link = frame.locator('#download');
  if (!(await link.isVisible())) return { status, bytes: null };
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { status, bytes: await readFile(await download.path()), fileName: download.suggestedFilename() };
}
