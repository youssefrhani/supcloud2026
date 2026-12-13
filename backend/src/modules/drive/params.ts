import { z } from 'zod';
import { notFound } from '../../lib/errors';

const uuid = z.string().uuid();

/** Validates an id from the URL; an invalid id is reported as "not found". */
export function idParam(value: unknown): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

/** "root" (or absent) means the top of the drive and maps to null. */
export function folderRef(value: unknown): string | null {
  if (value === undefined || value === null || value === '' || value === 'root') return null;
  return idParam(value);
}

export const nameSchema = z.object({ name: z.string().max(1000) });

/** Body of PATCH requests: rename, move, or both. */
export const updateSchema = z
  .object({
    name: z.string().max(1000).optional(),
    parentId: z.string().uuid().nullable().optional(),
  })
  .refine((b) => b.name !== undefined || b.parentId !== undefined, {
    message: 'Provide name and/or parentId',
  });
