import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import multer from 'multer';
import { storageDirs } from '../../lib/storage';
import { getUsage } from '../users/storage.service';
import { quotaExceeded, type UploadedBlob } from './files.service';

const MAX_FILES_PER_REQUEST = 100;
// Allowance for multipart boundaries and headers in Content-Length.
const MULTIPART_OVERHEAD = 1024 * 1024;

const diskStorage = multer.diskStorage({
  destination: storageDirs.tmp,
  filename: (_req, _file, cb) => cb(null, crypto.randomUUID()),
});

/**
 * Streams the multipart body ("files" field) to the temporary directory.
 * Rejects early when the declared size cannot fit in the remaining quota.
 */
export async function receiveUploads(req: Request, res: Response, ownerId: string): Promise<UploadedBlob[]> {
  const { remainingBytes } = await getUsage(ownerId);
  const declared = Number(req.get('content-length') ?? 0);
  if (declared > remainingBytes + MULTIPART_OVERHEAD) throw quotaExceeded();

  const handler = multer({
    storage: diskStorage,
    limits: { fileSize: remainingBytes, files: MAX_FILES_PER_REQUEST },
    // Decode non-ASCII file names (accents, etc.) as UTF-8.
    defParamCharset: 'utf8',
  }).array('files', MAX_FILES_PER_REQUEST);

  await new Promise<void>((resolve, reject) => {
    handler(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
  });

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  return files.map((f) => ({ originalName: f.originalname, tmpPath: f.path, size: f.size }));
}
