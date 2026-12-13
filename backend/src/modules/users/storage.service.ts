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
export async function getUsage(userId: string): Promise<StorageUsage> {
  const [user, agg] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { quotaBytes: true } }),
    prisma.file.aggregate({ where: { ownerId: userId }, _sum: { size: true } }),
  ]);
  if (!user) throw notFound('User not found');
  const used = agg._sum.size ?? 0n;
  const remaining = user.quotaBytes > used ? user.quotaBytes - used : 0n;
  return {
    usedBytes: Number(used),
    quotaBytes: Number(user.quotaBytes),
    remainingBytes: Number(remaining),
  };
}
