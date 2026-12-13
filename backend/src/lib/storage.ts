import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/env';

/**
 * Blob storage on the uploads volume. File contents never go to the database:
 * each file is stored at <DATA_DIR>/files/<owner id>/<storage key>.
 */
export const storageDirs = {
  files: path.join(config.dataDir, 'files'),
  tmp: path.join(config.dataDir, 'tmp'),
};

export function ensureStorageDirs() {
  fs.mkdirSync(storageDirs.files, { recursive: true });
  fs.mkdirSync(storageDirs.tmp, { recursive: true });
}

export function blobPath(ownerId: string, storageKey: string) {
  return path.join(storageDirs.files, ownerId, storageKey);
}

export async function storeBlob(tmpPath: string, ownerId: string, storageKey: string) {
  const target = blobPath(ownerId, storageKey);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.rename(tmpPath, target);
}

export async function removeBlob(ownerId: string, storageKey: string) {
  await fsp.rm(blobPath(ownerId, storageKey), { force: true });
}

export async function removeTmp(paths: string[]) {
  await Promise.all(paths.map((p) => fsp.rm(p, { force: true })));
}
