import path from 'node:path';
import mime from 'mime-types';

export type PreviewType = 'image' | 'video' | 'text' | 'markdown' | 'pdf';

const PREVIEWS: Record<string, { type: PreviewType; contentType: string }> = {
  '.jpg': { type: 'image', contentType: 'image/jpeg' },
  '.jpeg': { type: 'image', contentType: 'image/jpeg' },
  '.png': { type: 'image', contentType: 'image/png' },
  '.gif': { type: 'image', contentType: 'image/gif' },
  '.webp': { type: 'image', contentType: 'image/webp' },
  '.mp4': { type: 'video', contentType: 'video/mp4' },
  '.webm': { type: 'video', contentType: 'video/webm' },
  '.txt': { type: 'text', contentType: 'text/plain; charset=utf-8' },
  '.log': { type: 'text', contentType: 'text/plain; charset=utf-8' },
  '.md': { type: 'markdown', contentType: 'text/plain; charset=utf-8' },
  '.markdown': { type: 'markdown', contentType: 'text/plain; charset=utf-8' },
  '.pdf': { type: 'pdf', contentType: 'application/pdf' },
};

/** MIME type derived from the extension; the type sent by the browser is not trusted. */
export function detectMimeType(fileName: string): string {
  return mime.lookup(fileName) || 'application/octet-stream';
}

/** How the web client can display the file, or null when it cannot be previewed. */
export function previewOf(fileName: string) {
  return PREVIEWS[path.extname(fileName).toLowerCase()] ?? null;
}
