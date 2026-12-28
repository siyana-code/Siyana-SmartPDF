import { handle, type Job } from './job';

self.onmessage = async (event: MessageEvent<Job>) => {
  (self as unknown as Worker).postMessage(await handle(event.data));
};
