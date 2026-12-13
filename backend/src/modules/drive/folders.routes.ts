import { Router } from 'express';
import { z } from 'zod';
import { currentUser, requireAuth } from '../../middleware/auth';
import * as folders from './folders.service';
import { folderRef, idParam, updateSchema } from './params';
import { streamFolderZip } from './zip.service';

const createSchema = z.object({
  name: z.string().max(1000),
  parentId: z.string().uuid().nullable().optional(),
});

export const foldersRouter = Router();
foldersRouter.use(requireAuth);

foldersRouter.get('/', async (req, res) => {
  res.json({ folders: await folders.listAllFolders(currentUser(req).id) });
});

foldersRouter.post('/', async (req, res) => {
  const body = createSchema.parse(req.body);
  const folder = await folders.createFolder(currentUser(req).id, body.name, body.parentId ?? null);
  res.status(201).json(folder);
});

// GET /api/folders/root or /api/folders/:id -> folder contents
foldersRouter.get('/:id', async (req, res) => {
  res.json(await folders.listContents(currentUser(req).id, folderRef(req.params.id)));
});

// GET /api/folders/:id/zip (or /api/folders/root/zip for the whole drive)
foldersRouter.get('/:id/zip', async (req, res) => {
  await streamFolderZip(currentUser(req).id, folderRef(req.params.id), res);
});

foldersRouter.patch('/:id', async (req, res) => {
  const ownerId = currentUser(req).id;
  const id = idParam(req.params.id);
  const body = updateSchema.parse(req.body);
  let result;
  if (body.parentId !== undefined) result = await folders.moveFolder(ownerId, id, body.parentId);
  if (body.name !== undefined) result = await folders.renameFolder(ownerId, id, body.name);
  res.json(result);
});

foldersRouter.delete('/:id', async (req, res) => {
  await folders.trashFolder(currentUser(req).id, idParam(req.params.id));
  res.status(204).end();
});
