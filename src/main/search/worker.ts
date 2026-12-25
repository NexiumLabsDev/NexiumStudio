import { parentPort, workerData } from 'node:worker_threads';
import type { SearchQuery } from '../../shared/types';
import { searchFiles } from './search';

const { root, query } = workerData as { root: string; query: SearchQuery };

void searchFiles(root, query).then(
  (response) => parentPort?.postMessage({ response }),
  (error: Error) => parentPort?.postMessage({ error: error.message }),
);
