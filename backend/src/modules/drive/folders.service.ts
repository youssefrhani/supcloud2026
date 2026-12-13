import { badRequest } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { fileDto, folderDto } from './dto';
import { sanitizeName } from './names';
import {
  assertNameAvailable,
  descendantFolderIds,
  folderPath,
  getActiveFolder,
} from './tree.service';

/** Contents of a folder (or of the root when folderId is null). */
export async function listContents(ownerId: string, folderId: string | null) {
  const folder = folderId ? await getActiveFolder(ownerId, folderId) : null;
  const [folders, files, path] = await Promise.all([
    prisma.folder.findMany({
      where: { ownerId, parentId: folderId, trashedAt: null },
      orderBy: { name: 'asc' },
    }),
    prisma.file.findMany({
      where: { ownerId, folderId, trashedAt: null },
      orderBy: { name: 'asc' },
    }),
    folderId ? folderPath(folderId) : Promise.resolve([]),
  ]);
  return {
    folder: folder ? folderDto(folder) : null,
    path,
    folders: folders.map(folderDto),
    files: files.map(fileDto),
  };
}

/** Every active folder of the user, flat; used by the "Move to" dialog. */
export async function listAllFolders(ownerId: string) {
  const folders = await prisma.folder.findMany({
    where: { ownerId, trashedAt: null },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, parentId: true },
  });
  return folders;
}

export async function createFolder(ownerId: string, rawName: string, parentId: string | null) {
  const name = sanitizeName(rawName);
  if (parentId) await getActiveFolder(ownerId, parentId);
  await assertNameAvailable(ownerId, parentId, name);
  const folder = await prisma.folder.create({ data: { ownerId, name, parentId } });
  return folderDto(folder);
}

export async function renameFolder(ownerId: string, folderId: string, rawName: string) {
  const folder = await getActiveFolder(ownerId, folderId);
  const name = sanitizeName(rawName);
  await assertNameAvailable(ownerId, folder.parentId, name, { folderId });
  return folderDto(await prisma.folder.update({ where: { id: folderId }, data: { name } }));
}

export async function moveFolder(ownerId: string, folderId: string, targetId: string | null) {
  const folder = await getActiveFolder(ownerId, folderId);
  if (folder.parentId === targetId) return folderDto(folder);
  if (targetId) {
    await getActiveFolder(ownerId, targetId);
    const subtree = await descendantFolderIds([folderId]);
    if (subtree.includes(targetId)) {
      throw badRequest('A folder cannot be moved into itself or one of its subfolders', 'INVALID_MOVE');
    }
  }
  await assertNameAvailable(ownerId, targetId, folder.name, { folderId });
  return folderDto(
    await prisma.folder.update({ where: { id: folderId }, data: { parentId: targetId } }),
  );
}

/**
 * Moves a folder to the trash. The folder and everything inside it that is
 * not already in the trash get the same timestamp, so restoring the folder
 * brings back exactly what was trashed with it.
 */
export async function trashFolder(ownerId: string, folderId: string) {
  await getActiveFolder(ownerId, folderId);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const ids = await descendantFolderIds([folderId], tx);
    await tx.folder.updateMany({ where: { id: { in: ids }, trashedAt: null }, data: { trashedAt: now } });
    await tx.file.updateMany({ where: { folderId: { in: ids }, trashedAt: null }, data: { trashedAt: now } });
  });
}
