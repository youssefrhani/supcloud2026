import { config } from '../../config/env';
import { conflict, unauthorized } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { hashPassword, verifyPassword } from '../users/users.service';

// Compared against when the email is unknown, so that a failed login takes
// the same time whether or not the account exists.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword('not-a-real-password'));

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function register(email: string, name: string, password: string) {
  const normalized = normalizeEmail(email);
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) throw conflict('An account already exists with this email', 'EMAIL_TAKEN');
  return prisma.user.create({
    data: {
      email: normalized,
      name: name.trim(),
      passwordHash: await hashPassword(password),
      quotaBytes: config.quotaBytes,
    },
  });
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !user.passwordHash || !ok) {
    throw unauthorized('Invalid email or password');
  }
  return user;
}
