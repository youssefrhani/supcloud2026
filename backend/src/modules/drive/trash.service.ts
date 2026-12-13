import { badRequest, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { removeBlob } from '../../lib/storage';
import { fileDto, folderDto } from './dto';
import { availableName, descendantFolderIds } from './tree.service';

export type ItemType = 'file' | 'folder';

/**
 * Items shown in the trash: trashed items whose parent folder is not itself
 * in the trash (the content of a trashed folder is shown through the folder).
 */
export async function listTrash(ownerId: string) {
  const [folders, files] = await Promise.all([
    prisma.folder.findMany({
      where: {
        ownerId,
        trashedAt: { not: null },
        OR: [{ parentId: null }, { parent: { trashedAt: null } }],
      },
      orderBy: { trashedAt: 'desc' },
    }),
    prisma.file.findMany({
      where: {
        ownerId,
        trashedAt: { not: null },
        OR: [{ folderId: null }, { folder: { trashedAt: null } }],
      },
      orderBy: { trashedAt: 'desc' },
    }),
  ]);
  return { folders: folders.map(folderDto), files: files.map(fileDto) };
}

async function getTopLevelTrashed(ownerId: string, type: ItemType, id: string) {
  if (type === 'folder') {
    const folder = await prisma.folder.findFirst({
      where: { id, ownerId, trashedAt: { not: null } },
      include: { parent: { select: { trashedAt: true } } },
    });
    if (!folder) throw notFound('Item not found in trash');
    if (folder.parent?.trashedAt) throw badRequest('Restore or delete its parent folder instead', 'PARENT_TRASHED');
    return { parentId: folder.parentId, name: folder.name, trashedAt: folder.trashedAt! };
  }
  const file = await prisma.file.findFirst({
    where: { id, ownerId, trashedAt: { not: null } },
    include: { folder: { select: { trashedAt: true } } },
  });
  if (!file) throw notFound('Item not found in trash');
  if (file.folder?.trashedAt) throw badRequest('Restore or delete its parent folder instead', 'PARENT_TRASHED');
  return { parentId: file.folderId, name: file.name, trashedAt: file.trashedAt! };
}

/**
 * Restores an item to its original folder. If an item with the same name was
 * created there in the meantime, the restored item is renamed "name (n)".
 */
export async function restore(ownerId: string, type: ItemType, id: string) {
  const item = await getTopLevelTrashed(ownerId, type, id);
  return prisma.$transaction(async (tx) => {
    const name = await availableName(ownerId, item.parentId, item.name, {}, tx);
    if (type === 'file') {
      return fileDto(await tx.file.update({ where: { id }, data: { trashedAt: null, name } }));
    }
    // Bring back what was trashed together with the folder (same timestamp).
    const ids = await descendantFolderIds([id], tx);
    await tx.folder.updateMany({
      where: { id: { in: ids }, trashedAt: item.trashedAt },
      data: { trashedAt: null },
    });
    await tx.file.updateMany({
      where: { folderId: { in: ids }, trashedAt: item.trashedAt },
      data: { trashedAt: null },
    });
    return folderDto(await tx.folder.update({ where: { id }, data: { name } }));
  });
}

/** Deletes a trashed item for good: metadata first, then the blobs on disk. */
export async function deletePermanently(ownerId: string, type: ItemType, id: string) {
  await getTopLevelTrashed(ownerId, type, id);
  if (type === 'file') {
    const file = await prisma.file.delete({ where: { id } });
    await removeBlob(ownerId, file.storageKey);
    return;
  }
  const ids = await descendantFolderIds([id]);
  const blobs = await prisma.file.findMany({
    where: { folderId: { in: ids } },
    select: { storageKey: true },
  });
  // Deleting the folder cascades to its subfolders and files.
  await prisma.folder.delete({ where: { id } });
  await Promise.all(blobs.map((b) => removeBlob(ownerId, b.storageKey)));
}

export async function emptyTrash(ownerId: string) {
  const { folders, files } = await listTrash(ownerId);
  for (const f of files) await deletePermanently(ownerId, 'file', f.id);
  for (const f of folders) await deletePermanently(ownerId, 'folder', f.id);
  return { deleted: files.length + folders.length };
}
