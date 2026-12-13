import bcrypt from 'bcryptjs';
import { githubEnabled } from '../../config/env';
import { badRequest, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { getUsage } from './storage.service';

const BCRYPT_ROUNDS = 12;

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

/** Public representation of a user, as returned by the API. */
export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { oauthAccounts: { select: { provider: true, login: true, createdAt: true } } },
  });
  if (!user) throw notFound('User not found');
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    hasPassword: user.passwordHash !== null,
    createdAt: user.createdAt,
    connections: user.oauthAccounts,
    availableProviders: githubEnabled ? ['github'] : [],
    storage: await getUsage(user.id),
  };
}

export async function updateName(userId: string, name: string) {
  await prisma.user.update({ where: { id: userId }, data: { name } });
  return getProfile(userId);
}

/**
 * Changes (or sets, for OAuth-only accounts) the password. Every existing
 * session is invalidated by bumping the token version; the caller issues a new one.
 */
export async function changePassword(
  userId: string,
  currentPassword: string | undefined,
  newPassword: string,
): Promise<number> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  if (user.passwordHash) {
    if (!currentPassword) throw badRequest('Current password is required');
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      throw badRequest('Current password is incorrect', 'WRONG_PASSWORD');
    }
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 } },
  });
  return updated.tokenVersion;
}
