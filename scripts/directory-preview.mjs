import { readFile } from 'node:fs/promises';
import { DIRECTORY_KEY } from '../src/lib/server-directory.mjs';

export const localServerEnv = {
  SERVER_LIST: {
    get: key => key === DIRECTORY_KEY
      ? readFile(new URL('../.cache/server-directory.json', import.meta.url), 'utf8').catch(() => null)
      : null,
  },
};
