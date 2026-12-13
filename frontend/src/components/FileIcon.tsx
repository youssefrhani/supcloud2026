import { File, FileImage, FileText, FileVideo, Folder } from 'lucide-react';
import type { DriveItem } from '../api/types';

export function FileIcon({ entry, size = 20 }: { entry: DriveItem; size?: number }) {
  if (entry.kind === 'folder') return <Folder size={size} className="file-icon folder" fill="currentColor" />;
  switch (entry.item.previewType) {
    case 'image':
      return <FileImage size={size} className="file-icon image" />;
    case 'video':
      return <FileVideo size={size} className="file-icon video" />;
    case 'pdf':
      return <FileText size={size} className="file-icon pdf" />;
    case 'text':
    case 'markdown':
      return <FileText size={size} className="file-icon text" />;
    default:
      return <File size={size} className="file-icon other" />;
  }
}
