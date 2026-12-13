import type { File, Folder } from '@prisma/client';
import { previewOf } from './preview';

export function folderDto(folder: Folder) {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    trashedAt: folder.trashedAt,
  };
}

export function fileDto(file: File) {
  return {
    id: file.id,
    name: file.name,
    size: Number(file.size),
    mimeType: file.mimeType,
    previewType: previewOf(file.name)?.type ?? null,
    folderId: file.folderId,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    trashedAt: file.trashedAt,
  };
}
