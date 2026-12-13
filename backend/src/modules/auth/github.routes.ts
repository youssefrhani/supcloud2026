import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { config, githubEnabled } from '../../config/env';
import { AppError, notFound } from '../../lib/errors';
import { currentUser, optionalAuth, requireAuth } from '../../middleware/auth';
import * as github from './github.service';
import { setSessionCookie } from './token';

const STATE_COOKIE = 'supcloud_oauth_state';
type Mode = 'login' | 'link';

export const githubRouter = Router();

githubRouter.use((_req, _res, next) => {
  if (!githubEnabled) throw notFound('GitHub sign-in is not configured');
  next();
});

/** Starts the OAuth flow: ?mode=login (default) or ?mode=link from Settings. */
githubRouter.get('/', optionalAuth, (req, res) => {
  const mode: Mode = req.query.mode === 'link' && req.user ? 'link' : 'login';
  const state = crypto.randomBytes(24).toString('hex');
  const signed = jwt.sign({ state, mode }, config.jwtSecret, { expiresIn: '10m' });
  res.cookie(STATE_COOKIE, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/api/auth/github',
    maxAge: 10 * 60 * 1000,
  });
  res.redirect(github.authorizeUrl(state));
});

function redirectWithError(res: Response, mode: Mode, code: string) {
  const target = mode === 'link' ? '/settings' : '/login';
  res.redirect(`${target}?error=${encodeURIComponent(code)}`);
}

githubRouter.get('/callback', optionalAuth, async (req, res) => {
  let mode: Mode = 'login';
  let expectedState: string | undefined;
  try {
    const decoded = jwt.verify(req.cookies?.[STATE_COOKIE] ?? '', config.jwtSecret) as {
      state: string;
      mode: Mode;
    };
    mode = decoded.mode;
    expectedState = decoded.state;
  } catch {
    // Missing or expired state cookie.
  }
  res.clearCookie(STATE_COOKIE, { path: '/api/auth/github' });

  const { code, state, error } = req.query;
  if (error) return redirectWithError(res, mode, 'oauth_denied');
  if (!expectedState || typeof state !== 'string' || state !== expectedState || typeof code !== 'string') {
    return redirectWithError(res, mode, 'oauth_state');
  }

  try {
    const profile = await github.fetchProfile(code);
    if (mode === 'link') {
      if (!req.user) return redirectWithError(res, 'login', 'session_expired');
      await github.linkGithub(req.user.id, profile);
      return res.redirect('/settings?linked=github');
    }
    const user = await github.loginWithGithub(profile);
    setSessionCookie(res, user.id, user.tokenVersion);
    return res.redirect('/');
  } catch (err) {
    if (err instanceof AppError) return redirectWithError(res, mode, err.code.toLowerCase());
    console.error(err);
    return redirectWithError(res, mode, 'oauth_failed');
  }
});

githubRouter.delete('/', requireAuth, async (req, res) => {
  await github.unlinkGithub(currentUser(req).id);
  res.status(204).end();
});
