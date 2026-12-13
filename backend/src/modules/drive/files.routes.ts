import { Router } from 'express';
import { currentUser, requireAuth } from '../../middleware/auth';
import * as files from './files.service';
import { folderRef, idParam, updateSchema } from './params';
import { receiveUploads } from './upload';

export const filesRouter = Router();
filesRouter.use(requireAuth);

// POST /api/files?folderId=<id> (multipart/form-data, field "files")
filesRouter.post('/', async (req, res) => {
  const ownerId = currentUser(req).id;
  const folderId = folderRef(req.query.folderId);
  const uploads = await receiveUploads(req, res, ownerId);
  const saved = await files.saveUploads(ownerId, folderId, uploads);
  res.status(201).json({ files: saved });
});

filesRouter.get('/:id', async (req, res) => {
  res.json(await files.getFile(currentUser(req).id, idParam(req.params.id)));
});

filesRouter.patch('/:id', async (req, res) => {
  const ownerId = currentUser(req).id;
  const id = idParam(req.params.id);
  const body = updateSchema.parse(req.body);
  let result;
  if (body.parentId !== undefined) result = await files.moveFile(ownerId, id, body.parentId);
  if (body.name !== undefined) result = await files.renameFile(ownerId, id, body.name);
  res.json(result);
});

filesRouter.delete('/:id', async (req, res) => {
  await files.trashFile(currentUser(req).id, idParam(req.params.id));
  res.status(204).end();
});

// Download as an attachment.
filesRouter.get('/:id/download', async (req, res) => {
  const file = await files.openFile(currentUser(req).id, idParam(req.params.id));
  res.download(file.path, file.name, {
    headers: { 'Content-Type': file.mimeType },
    dotfiles: 'allow',
  });
});

// Inline content for the in-app viewer. Supports Range requests (video seeking).
filesRouter.get('/:id/content', async (req, res) => {
  const file = await files.openFile(currentUser(req).id, idParam(req.params.id));
  if (!file.preview) {
    res.status(415).json({ error: { code: 'NO_PREVIEW', message: 'This file type cannot be previewed' } });
    return;
  }
  // Previews are never allowed to run scripts. PDFs are left without CSP so the
  // browser's built-in PDF viewer (a plugin) can render them.
  const csp =
    file.preview.type === 'pdf'
      ? {}
      : { 'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" };
  res.sendFile(file.path, {
    headers: {
      ...csp,
      'Content-Type': file.preview.contentType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, max-age=0',
    },
    dotfiles: 'allow',
  });
});
