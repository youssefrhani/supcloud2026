import path from 'node:path';
import { badRequest } from '../../lib/errors';

const FORBIDDEN_CHARS = /[/\\\u0000-\u001f]/;

/** Validates and normalizes a file or folder name. */
export function sanitizeName(raw: string): string {
  const name = raw.normalize('NFC').trim();
  if (!name) throw badRequest('Name cannot be empty', 'INVALID_NAME');
  if (name.length > 255) throw badRequest('Name is too long (255 characters max)', 'INVALID_NAME');
  if (name === '.' || name === '..') throw badRequest('Invalid name', 'INVALID_NAME');
  if (FORBIDDEN_CHARS.test(name)) {
    throw badRequest('Name cannot contain / or \\ characters', 'INVALID_NAME');
  }
  return name;
}

/** "report.pdf" -> "report (2).pdf" */
export function numberedName(name: string, n: number): string {
  const ext = path.extname(name);
  const base = ext && ext !== name ? name.slice(0, -ext.length) : name;
  return `${base} (${n})${ext && ext !== name ? ext : ''}`;
}
