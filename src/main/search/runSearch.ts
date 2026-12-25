import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { SearchQuery, SearchResponse } from '../../shared/types';

const empty: SearchResponse = { files: [], matchCount: 0, truncated: false };
const active = new Map<number, () => void>();

/** Runs a search off the main thread. A newer search from the same window wins. */
export function runSearch(
  owner: number,
  root: string,
  query: SearchQuery,
): Promise<SearchResponse> {
  active.get(owner)?.();

  return new Promise((resolve, reject) => {
    const worker = new Worker(join(__dirname, 'searchWorker.cjs'), {
      workerData: { root, query },
    });
    const finish = () => {
      active.delete(owner);
      void worker.terminate();
    };
    active.set(owner, () => {
      finish();
      resolve(empty);
    });
    worker.once('message', (message: { response?: SearchResponse; error?: string }) => {
      finish();
      if (message.response) resolve(message.response);
      else reject(new Error(message.error));
    });
    worker.once('error', (error) => {
      finish();
      reject(error);
    });
  });
}
