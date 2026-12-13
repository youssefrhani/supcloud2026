import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import multer from 'multer';
import { storageDirs } from '../../lib/storage';
import { getUsage } from '../users/storage.service';
import { quotaExceeded, type UploadedBlob } from './files.service';

const MAX_FILES_PER_REQUEST = 100;
// Allowance for multipart boundaries and headers in Content-Length.
const MULTIPART_OVERHEAD = 1024 * 1024;

/**
 * Multer storage engine writing each file to the temporary directory while
 * counting the bytes of the whole request. As soon as the total goes past
 * `limit`, the upload is aborted: multer then drains the request and deletes
 * the files already written. This also covers chunked requests, which carry
 * no Content-Length to check up front.
 */
function quotaLimitedStorage(limit: number): multer.StorageEngine {
  let total = 0;
  return {
    _handleFile(_req, file, cb) {
      const filename = crypto.randomUUID();
      const target = path.join(storageDirs.tmp, filename);
      const out = fs.createWriteStream(target);
      let size = 0;
      let failed = false;

      const fail = (err: Error) => {
        if (failed) return;
        failed = true;
        file.stream.unpipe(out);
        file.stream.resume();
        out.destroy();
        fs.rm(target, { force: true }, () => cb(err));
      };

      file.stream.on('data', (chunk: Buffer) => {
        size += chunk.length;
        total += chunk.length;
        if (total > limit) fail(quotaExceeded());
      });
      file.stream.on('error', fail);
      out.on('error', fail);
      out.on('finish', () => {
        if (!failed) cb(null, { destination: storageDirs.tmp, filename, path: target, size });
      });
      file.stream.pipe(out);
    },
    _removeFile(_req, file, cb) {
      fs.rm(file.path, { force: true }, () => cb(null));
    },
  };
}

/**
 * Streams the multipart body ("files" field) to the temporary directory.
 * Rejects as soon as the files cannot fit in the remaining quota: up front
 * from Content-Length when the client sends one, otherwise while streaming.
 * The final check, safe against parallel uploads, is done by saveUploads.
 */
export async function receiveUploads(req: Request, res: Response, ownerId: string): Promise<UploadedBlob[]> {
  const { remainingBytes } = await getUsage(ownerId);
  const declared = Number(req.get('content-length') ?? 0);
  if (declared > remainingBytes + MULTIPART_OVERHEAD) throw quotaExceeded();

  const handler = multer({
    storage: quotaLimitedStorage(remainingBytes),
    limits: { files: MAX_FILES_PER_REQUEST },
    // Decode non-ASCII file names (accents, etc.) as UTF-8.
    defParamCharset: 'utf8',
  }).array('files', MAX_FILES_PER_REQUEST);

  await new Promise<void>((resolve, reject) => {
    handler(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
  });

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  return files.map((f) => ({ originalName: f.originalname, tmpPath: f.path, size: f.size }));
}
