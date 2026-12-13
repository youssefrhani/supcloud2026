export interface StorageUsage {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
}

export interface Connection {
  provider: string;
  login: string | null;
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  hasPassword: boolean;
  createdAt: string;
  connections: Connection[];
  availableProviders: string[];
  storage: StorageUsage;
}

export type PreviewType = 'image' | 'video' | 'text' | 'markdown' | 'pdf';

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
}

export interface FileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  previewType: PreviewType | null;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
}

export interface FolderContents {
  folder: FolderItem | null;
  path: { id: string; name: string }[];
  folders: FolderItem[];
  files: FileItem[];
}

export interface FolderSummary {
  id: string;
  name: string;
  parentId: string | null;
}

export type ItemKind = 'file' | 'folder';

export type DriveItem =
  | { kind: 'folder'; item: FolderItem }
  | { kind: 'file'; item: FileItem };
