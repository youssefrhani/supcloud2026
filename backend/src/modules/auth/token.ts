import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../../config/env';

export const SESSION_COOKIE = 'supcloud_session';

interface SessionPayload {
  sub: string;
  ver: number;
}

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
};

export function signSession(userId: string, tokenVersion: number): string {
  return jwt.sign({ ver: tokenVersion }, config.jwtSecret, {
    subject: userId,
    expiresIn: config.jwtTtlSeconds,
  });
}

export function verifySession(token: string): SessionPayload | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    if (typeof payload.sub !== 'string' || typeof payload.ver !== 'number') return null;
    return { sub: payload.sub, ver: payload.ver };
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string, tokenVersion: number) {
  res.cookie(SESSION_COOKIE, signSession(userId, tokenVersion), {
    ...cookieOptions,
    maxAge: config.jwtTtlSeconds * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}
