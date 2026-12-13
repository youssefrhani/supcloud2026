import type { Prisma } from '@prisma/client';
import { notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';

export interface StorageUsage {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
}

/**
 * Space used by a user: the size of every file they own, including files in
 * the trash (they still occupy the storage volume until permanently deleted).
 */
export async function getUsage(
  userId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StorageUsage> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { quotaBytes: true } });
  const agg = await db.file.aggregate({ where: { ownerId: userId }, _sum: { size: true } });
  if (!user) throw notFound('User not found');
  const used = agg._sum.size ?? 0n;
  const remaining = user.quotaBytes > used ? user.quotaBytes - used : 0n;
  return {
    usedBytes: Number(used),
    quotaBytes: Number(user.quotaBytes),
    remainingBytes: Number(remaining),
  };
}
