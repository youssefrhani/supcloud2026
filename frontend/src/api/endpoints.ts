import { api, uploadWithProgress } from './client';
import type {
  FileItem,
  FolderContents,
  FolderItem,
  FolderSummary,
  ItemKind,
  StorageUsage,
  User,
} from './types';

const folderPath = (id: string | null) => (id ? id : 'root');

export const authApi = {
  me: () => api.get<User>('/auth/me'),
  providers: () => api.get<{ providers: string[] }>('/auth/providers'),
  login: (email: string, password: string) => api.post<User>('/auth/login', { email, password }),
  register: (email: string, name: string, password: string) =>
    api.post<User>('/auth/register', { email, name, password }),
  logout: () => api.post<void>('/auth/logout'),
  githubLoginUrl: '/api/auth/github',
  githubLinkUrl: '/api/auth/github?mode=link',
  unlinkGithub: () => api.delete<void>('/auth/github'),
};

export const usersApi = {
  storage: () => api.get<StorageUsage>('/users/me/storage'),
  updateName: (name: string) => api.patch<User>('/users/me', { name }),
  changePassword: (currentPassword: string | undefined, newPassword: string) =>
    api.put<void>('/users/me/password', { currentPassword, newPassword }),
};

export const driveApi = {
  contents: (folderId: string | null) => api.get<FolderContents>(`/folders/${folderPath(folderId)}`),
  allFolders: () => api.get<{ folders: FolderSummary[] }>('/folders'),
  createFolder: (name: string, parentId: string | null) =>
    api.post<FolderItem>('/folders', { name, parentId }),
  rename: (kind: ItemKind, id: string, name: string) =>
    api.patch<FolderItem | FileItem>(`/${kind}s/${id}`, { name }),
  move: (kind: ItemKind, id: string, parentId: string | null) =>
    api.patch<FolderItem | FileItem>(`/${kind}s/${id}`, { parentId }),
  trash: (kind: ItemKind, id: string) => api.delete<void>(`/${kind}s/${id}`),
  upload: (folderId: string | null, file: File, onProgress: (loaded: number, total: number) => void) => {
    const form = new FormData();
    form.append('files', file, file.name);
    const query = folderId ? `?folderId=${folderId}` : '';
    return uploadWithProgress<{ files: FileItem[] }>(`/files${query}`, form, onProgress);
  },
  downloadUrl: (fileId: string) => `/api/files/${fileId}/download`,
  contentUrl: (fileId: string) => `/api/files/${fileId}/content`,
  zipUrl: (folderId: string | null) => `/api/folders/${folderPath(folderId)}/zip`,
};

export const trashApi = {
  list: () => api.get<{ folders: FolderItem[]; files: FileItem[] }>('/trash'),
  restore: (kind: ItemKind, id: string) => api.post<FolderItem | FileItem>(`/trash/${kind}s/${id}/restore`),
  remove: (kind: ItemKind, id: string) => api.delete<void>(`/trash/${kind}s/${id}`),
  empty: () => api.delete<{ deleted: number }>('/trash'),
};
