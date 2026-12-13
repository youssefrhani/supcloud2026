import { Router } from 'express';
import { z } from 'zod';
import { currentUser, requireAuth } from '../../middleware/auth';
import { setSessionCookie } from '../auth/token';
import { getUsage } from './storage.service';
import * as usersService from './users.service';

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z.string().min(8).max(128),
});

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get('/me', async (req, res) => {
  res.json(await usersService.getProfile(currentUser(req).id));
});

usersRouter.patch('/me', async (req, res) => {
  const { name } = updateProfileSchema.parse(req.body);
  res.json(await usersService.updateName(currentUser(req).id, name));
});

usersRouter.get('/me/storage', async (req, res) => {
  res.json(await getUsage(currentUser(req).id));
});

usersRouter.put('/me/password', async (req, res) => {
  const { id } = currentUser(req);
  const body = changePasswordSchema.parse(req.body);
  const tokenVersion = await usersService.changePassword(id, body.currentPassword, body.newPassword);
  // Other sessions are now invalid; keep this one signed in.
  setSessionCookie(res, id, tokenVersion);
  res.status(204).end();
});
