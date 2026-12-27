import { UnreadablePdf, compress, type Result } from './compress';

export interface Job {
  bytes: Uint8Array<ArrayBuffer>;
  target: number;
  blackAndWhite: boolean;
}

export type Reply =
  | { ok: true; result: Result }
  | { ok: false; reason: 'encrypted' | 'damaged' | 'failed' };

export async function handle({ bytes, target, blackAndWhite }: Job): Promise<Reply> {
  try {
    return { ok: true, result: await compress(bytes, target, blackAndWhite) };
  } catch (error) {
    console.error(error);
    const reason = !(error instanceof UnreadablePdf) ? 'failed' : error.encrypted ? 'encrypted' : 'damaged';
    return { ok: false, reason };
  }
}
