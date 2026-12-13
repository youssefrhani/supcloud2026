import crypto from 'node:crypto';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { blobPath, removeBlob, removeTmp, storeBlob } from '../../lib/storage';
import { getUsage } from '../users/storage.service';
import { fileDto } from './dto';
import { sanitizeName } from './names';
import { detectMimeType, previewOf } from './preview';
import { assertNameAvailable, availableName, getActiveFolder } from './tree.service';

export interface UploadedBlob {
  originalName: string;
  tmpPath: string;
  size: number;
}

export async function getActiveFile(ownerId: string, fileId: string) {
  const file = await prisma.file.findFirst({ where: { id: fileId, ownerId, trashedAt: null } });
  if (!file) throw notFound('File not found');
  return file;
}

export const quotaExceeded = () => new AppError(413, 'QUOTA_EXCEEDED', 'Storage quota exceeded');

/**
 * Registers files written to the temporary directory by the upload handler.
 * All or nothing: every name is validated first, then, in one transaction
 * holding a lock on the user row, the quota is checked, each blob is moved
 * into the store and its metadata recorded. The lock makes parallel uploads
 * of the same user wait for each other, so together they cannot go past the
 * quota. A name already used in the folder gets a " (n)" suffix.
 */
export async function saveUploads(ownerId: string, folderId: string | null, uploads: UploadedBlob[]) {
  const stored: string[] = [];
  try {
    if (uploads.length === 0) throw badRequest('No file received', 'NO_FILES');
    const names = uploads.map((u) => sanitizeName(u.originalName));

    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
        if (folderId) await getActiveFolder(ownerId, folderId, tx);
        const total = uploads.reduce((sum, u) => sum + u.size, 0);
        const { remainingBytes } = await getUsage(ownerId, tx);
        if (total > remainingBytes) throw quotaExceeded();

        const saved = [];
        for (const [i, upload] of uploads.entries()) {
          const name = await availableName(ownerId, folderId, names[i], {}, tx);
          const storageKey = crypto.randomUUID();
          await storeBlob(upload.tmpPath, ownerId, storageKey);
          stored.push(storageKey);
          const file = await tx.file.create({
            data: {
              ownerId,
              folderId,
              name,
              size: BigInt(upload.size),
              mimeType: detectMimeType(name),
              storageKey,
            },
          });
          saved.push(fileDto(file));
        }
        return saved;
      },
      { timeout: 30_000 },
    );
  } catch (err) {
    await removeTmp(uploads.map((u) => u.tmpPath));
    await Promise.all(stored.map((key) => removeBlob(ownerId, key)));
    throw err;
  }
}

export async function getFile(ownerId: string, fileId: string) {
  return fileDto(await getActiveFile(ownerId, fileId));
}

export async function renameFile(ownerId: string, fileId: string, rawName: string) {
  const file = await getActiveFile(ownerId, fileId);
  const name = sanitizeName(rawName);
  await assertNameAvailable(ownerId, file.folderId, name, { fileId });
  return fileDto(
    await prisma.file.update({ where: { id: fileId }, data: { name, mimeType: detectMimeType(name) } }),
  );
}

export async function moveFile(ownerId: string, fileId: string, targetId: string | null) {
  const file = await getActiveFile(ownerId, fileId);
  if (file.folderId === targetId) return fileDto(file);
  if (targetId) await getActiveFolder(ownerId, targetId);
  await assertNameAvailable(ownerId, targetId, file.name, { fileId });
  return fileDto(await prisma.file.update({ where: { id: fileId }, data: { folderId: targetId } }));
}

export async function trashFile(ownerId: string, fileId: string) {
  await getActiveFile(ownerId, fileId);
  await prisma.file.update({ where: { id: fileId }, data: { trashedAt: new Date() } });
}

/** Everything needed to stream a file back to the client. */
export async function openFile(ownerId: string, fileId: string) {
  const file = await getActiveFile(ownerId, fileId);
  return {
    name: file.name,
    mimeType: file.mimeType,
    path: blobPath(ownerId, file.storageKey),
    preview: previewOf(file.name),
  };
}
