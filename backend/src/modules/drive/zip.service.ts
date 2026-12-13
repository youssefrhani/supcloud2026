import archiver from 'archiver';
import type { Response } from 'express';
import { prisma } from '../../lib/prisma';
import { blobPath } from '../../lib/storage';
import { descendantFolderIds, getActiveFolder } from './tree.service';

/**
 * Streams a ZIP archive of a folder (or of the whole drive when folderId is
 * null) directly to the response. Nothing is written to disk: entries are
 * compressed on the fly as the client downloads.
 */
export async function streamFolderZip(ownerId: string, folderId: string | null, res: Response) {
  const root = folderId ? await getActiveFolder(ownerId, folderId) : null;

  const folderIds = root
    ? await descendantFolderIds([root.id])
    : (await prisma.folder.findMany({ where: { ownerId, trashedAt: null }, select: { id: true } })).map(
        (f) => f.id,
      );

  const [folders, files] = await Promise.all([
    prisma.folder.findMany({
      where: { id: { in: folderIds }, ownerId, trashedAt: null },
      select: { id: true, name: true, parentId: true },
    }),
    prisma.file.findMany({
      where: root
        ? { ownerId, folderId: { in: folderIds }, trashedAt: null }
        : { ownerId, trashedAt: null },
      select: { name: true, folderId: true, storageKey: true, updatedAt: true },
    }),
  ]);

  // Relative path of each folder inside the archive.
  const byId = new Map(folders.map((f) => [f.id, f]));
  const paths = new Map<string, string>();
  const pathOf = (id: string): string | null => {
    if (root && id === root.id) return '';
    const cached = paths.get(id);
    if (cached !== undefined) return cached;
    const folder = byId.get(id);
    if (!folder) return null; // trashed ancestor: skip the subtree
    const parent = folder.parentId ? pathOf(folder.parentId) : '';
    if (parent === null) return null;
    const p = `${parent}${folder.name}/`;
    paths.set(id, p);
    return p;
  };

  const archiveName = `${root?.name ?? 'SUPCloud'}.zip`;
  res.attachment(archiveName);
  res.type('application/zip');

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('warning', (err) => console.warn('zip warning', err));
  archive.on('error', (err) => {
    console.error('zip error', err);
    res.destroy(err);
  });
  res.on('close', () => {
    if (!res.writableFinished) archive.abort();
  });
  archive.pipe(res);

  for (const folder of folders) {
    const p = pathOf(folder.id);
    if (p) archive.append('', { name: p });
  }
  for (const file of files) {
    const dir = file.folderId ? pathOf(file.folderId) : '';
    if (dir === null) continue;
    archive.file(blobPath(ownerId, file.storageKey), { name: dir + file.name, date: file.updatedAt });
  }
  await archive.finalize();
}
