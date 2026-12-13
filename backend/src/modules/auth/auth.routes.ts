import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { githubEnabled } from '../../config/env';
import { currentUser, requireAuth } from '../../middleware/auth';
import { getProfile } from '../users/users.service';
import * as authService from './auth.service';
import { githubRouter } from './github.routes';
import { clearSessionCookie, setSessionCookie } from './token';

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts, try again later' } },
});

export const authRouter = Router();

authRouter.post('/register', credentialsLimiter, async (req, res) => {
  const body = registerSchema.parse(req.body);
  const user = await authService.register(body.email, body.name, body.password);
  setSessionCookie(res, user.id, user.tokenVersion);
  res.status(201).json(await getProfile(user.id));
});

authRouter.post('/login', credentialsLimiter, async (req, res) => {
  const body = loginSchema.parse(req.body);
  const user = await authService.login(body.email, body.password);
  setSessionCookie(res, user.id, user.tokenVersion);
  res.json(await getProfile(user.id));
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(await getProfile(currentUser(req).id));
});

/** Tells the login page which third-party sign-in buttons to show. */
authRouter.get('/providers', (_req, res) => {
  res.json({ providers: githubEnabled ? ['github'] : [] });
});

authRouter.use('/github', githubRouter);
