import { Prisma } from '@prisma/client';
import { conflict, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { numberedName } from './names';

type Db = Prisma.TransactionClient | typeof prisma;

/** Returns an active (not trashed) folder of the user, or throws 404. */
export async function getActiveFolder(ownerId: string, folderId: string, db: Db = prisma) {
  const folder = await db.folder.findFirst({ where: { id: folderId, ownerId, trashedAt: null } });
  if (!folder) throw notFound('Folder not found');
  return folder;
}

/** Ids of the given folders and of every folder below them. */
export async function descendantFolderIds(rootIds: string[], db: Db = prisma): Promise<string[]> {
  if (rootIds.length === 0) return [];
  const rows = await db.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE tree AS (
      SELECT id FROM folders WHERE id = ANY(${rootIds}::uuid[])
      UNION ALL
      SELECT f.id FROM folders f JOIN tree t ON f.parent_id = t.id
    )
    SELECT id::text AS id FROM tree`;
  return rows.map((r) => r.id);
}

/** Path from the root down to the folder (inclusive), for breadcrumbs. */
export async function folderPath(folderId: string, db: Db = prisma) {
  const rows = await db.$queryRaw<{ id: string; name: string; depth: number }[]>`
    WITH RECURSIVE chain AS (
      SELECT id, name, parent_id, 0 AS depth FROM folders WHERE id = ${folderId}::uuid
      UNION ALL
      SELECT f.id, f.name, f.parent_id, c.depth + 1 FROM folders f JOIN chain c ON f.id = c.parent_id
    )
    SELECT id::text AS id, name, depth FROM chain ORDER BY depth DESC`;
  return rows.map(({ id, name }) => ({ id, name }));
}

/** Whether an active file or folder with this name already exists in the folder. */
async function nameTaken(
  ownerId: string,
  parentId: string | null,
  name: string,
  exclude: { folderId?: string; fileId?: string },
  db: Db,
) {
  const where = { ownerId, trashedAt: null, name: { equals: name, mode: 'insensitive' as const } };
  const [folder, file] = await Promise.all([
    db.folder.findFirst({ where: { ...where, parentId, NOT: { id: exclude.folderId } }, select: { id: true } }),
    db.file.findFirst({ where: { ...where, folderId: parentId, NOT: { id: exclude.fileId } }, select: { id: true } }),
  ]);
  return Boolean(folder || file);
}

export async function assertNameAvailable(
  ownerId: string,
  parentId: string | null,
  name: string,
  exclude: { folderId?: string; fileId?: string } = {},
  db: Db = prisma,
) {
  if (await nameTaken(ownerId, parentId, name, exclude, db)) {
    throw conflict(`An item named "${name}" already exists here`, 'NAME_TAKEN');
  }
}

/** Returns the name, or "name (n)" when it is already taken in the folder. */
export async function availableName(
  ownerId: string,
  parentId: string | null,
  name: string,
  exclude: { folderId?: string; fileId?: string } = {},
  db: Db = prisma,
) {
  let candidate = name;
  for (let n = 1; await nameTaken(ownerId, parentId, candidate, exclude, db); n++) {
    candidate = numberedName(name, n);
  }
  return candidate;
}
