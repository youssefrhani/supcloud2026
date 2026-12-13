import { Router } from 'express';
import { notFound } from '../../lib/errors';
import { currentUser, requireAuth } from '../../middleware/auth';
import { idParam } from './params';
import * as trash from './trash.service';

function itemType(value: string): trash.ItemType {
  if (value === 'files') return 'file';
  if (value === 'folders') return 'folder';
  throw notFound();
}

export const trashRouter = Router();
trashRouter.use(requireAuth);

trashRouter.get('/', async (req, res) => {
  res.json(await trash.listTrash(currentUser(req).id));
});

// Empty the trash.
trashRouter.delete('/', async (req, res) => {
  res.json(await trash.emptyTrash(currentUser(req).id));
});

// POST /api/trash/files/:id/restore, POST /api/trash/folders/:id/restore
trashRouter.post('/:type/:id/restore', async (req, res) => {
  const item = await trash.restore(currentUser(req).id, itemType(req.params.type), idParam(req.params.id));
  res.json(item);
});

// DELETE /api/trash/files/:id, DELETE /api/trash/folders/:id
trashRouter.delete('/:type/:id', async (req, res) => {
  await trash.deletePermanently(currentUser(req).id, itemType(req.params.type), idParam(req.params.id));
  res.status(204).end();
});
