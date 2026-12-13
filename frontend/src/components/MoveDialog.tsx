import { ChevronRight, Folder, HardDrive } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { driveApi } from '../api/endpoints';
import type { DriveItem, FolderSummary } from '../api/types';
import { Modal } from './Modal';

interface MoveDialogProps {
  entry: DriveItem;
  onMove: (targetId: string | null) => Promise<void>;
  onClose: () => void;
}

/** Folder picker used by the "Move to…" action (alternative to drag and drop). */
export function MoveDialog({ entry, onMove, onClose }: MoveDialogProps) {
  const [folders, setFolders] = useState<FolderSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const currentParent = entry.kind === 'folder' ? entry.item.parentId : entry.item.folderId;

  useEffect(() => {
    driveApi.allFolders().then((r) => setFolders(r.folders));
  }, []);

  const children = useMemo(() => {
    const map = new Map<string | null, FolderSummary[]>();
    for (const f of folders ?? []) {
      const list = map.get(f.parentId) ?? [];
      list.push(f);
      map.set(f.parentId, list);
    }
    return map;
  }, [folders]);

  // A folder cannot be moved into itself: hide its own subtree.
  const renderLevel = (parentId: string | null, depth: number): React.ReactNode =>
    (children.get(parentId) ?? [])
      .filter((f) => !(entry.kind === 'folder' && f.id === entry.item.id))
      .map((f) => (
        <div key={f.id}>
          <button
            className={selected === f.id ? 'selected' : ''}
            style={{ paddingLeft: 8 + depth * 18 }}
            onClick={() => setSelected(f.id)}
          >
            {children.has(f.id) ? <ChevronRight size={14} /> : <span style={{ width: 14 }} />}
            <Folder size={16} /> {f.name}
          </button>
          {renderLevel(f.id, depth + 1)}
        </div>
      ));

  const submit = async () => {
    setBusy(true);
    try {
      await onMove(selected);
      onClose();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Déplacer « ${entry.item.name} »`} onClose={onClose} wide>
      <div className="folder-picker">
        <button className={selected === null ? 'selected' : ''} onClick={() => setSelected(null)}>
          <HardDrive size={16} /> Mes fichiers
        </button>
        {folders === null ? <p className="muted">Chargement…</p> : renderLevel(null, 1)}
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          Annuler
        </button>
        <button className="btn btn-primary" onClick={submit} disabled={busy || selected === currentParent}>
          Déplacer ici
        </button>
      </div>
    </Modal>
  );
}
