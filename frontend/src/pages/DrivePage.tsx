import {
  ChevronRight,
  Download,
  Eye,
  FileArchive,
  FolderInput,
  FolderPlus,
  FolderOpen,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { driveApi } from '../api/endpoints';
import type { DriveItem, FolderContents, ItemKind } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog, PromptDialog } from '../components/Dialogs';
import { FileIcon } from '../components/FileIcon';
import { ItemMenu, type MenuAction } from '../components/ItemMenu';
import { MoveDialog } from '../components/MoveDialog';
import { PreviewModal } from '../components/PreviewModal';
import { useToast } from '../components/Toasts';
import { useUploads } from '../components/Uploads';
import { formatBytes, formatDate, startDownload } from '../utils/format';
import { errorMessage } from '../utils/messages';

const DRAG_TYPE = 'application/x-supcloud-item';

type Dialog =
  | { type: 'newFolder' }
  | { type: 'rename'; entry: DriveItem }
  | { type: 'move'; entry: DriveItem }
  | { type: 'trash'; entry: DriveItem }
  | null;

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
const hasItem = (e: DragEvent) => Array.from(e.dataTransfer.types).includes(DRAG_TYPE);

export function DrivePage() {
  const { folderId = null } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { refresh: refreshUser } = useAuth();
  const { enqueue, completed } = useUploads();

  const [contents, setContents] = useState<FolderContents | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const dragged = useRef<{ kind: ItemKind; id: string } | null>(null);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setContents(await driveApi.contents(folderId));
      setNotFound(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else toast('error', errorMessage(err));
    }
  }, [folderId, toast]);

  useEffect(() => {
    setContents(null);
    load();
  }, [load]);

  // Reload when an upload finishes (it may target the folder on screen).
  useEffect(() => {
    if (completed > 0) load();
  }, [completed, load]);

  const entries: DriveItem[] = useMemo(
    () => [
      ...(contents?.folders ?? []).map((item) => ({ kind: 'folder' as const, item })),
      ...(contents?.files ?? []).map((item) => ({ kind: 'file' as const, item })),
    ],
    [contents],
  );
  const previewable = useMemo(() => (contents?.files ?? []).filter((f) => f.previewType), [contents]);

  // ---------- actions ----------
  const run = async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action();
      if (success) toast('success', success);
      await load();
    } catch (err) {
      toast('error', errorMessage(err));
      throw err;
    }
  };

  const open = (entry: DriveItem) => {
    if (entry.kind === 'folder') {
      navigate(`/folders/${entry.item.id}`);
    } else if (entry.item.previewType) {
      setPreviewIndex(previewable.findIndex((f) => f.id === entry.item.id));
    } else {
      startDownload(driveApi.downloadUrl(entry.item.id));
    }
  };

  const move = (kind: ItemKind, id: string, targetId: string | null) =>
    run(() => driveApi.move(kind, id, targetId), 'Élément déplacé');

  const uploadFiles = (files: FileList | File[] | null, targetId: string | null = folderId) => {
    if (files && files.length > 0) enqueue(Array.from(files), targetId);
  };

  const actionsFor = (entry: DriveItem): MenuAction[] => {
    const actions: MenuAction[] = [];
    if (entry.kind === 'folder') {
      actions.push(
        { label: 'Ouvrir', icon: <FolderOpen size={16} />, onClick: () => open(entry) },
        {
          label: 'Télécharger (ZIP)',
          icon: <FileArchive size={16} />,
          onClick: () => startDownload(driveApi.zipUrl(entry.item.id)),
        },
      );
    } else {
      if (entry.item.previewType) actions.push({ label: 'Aperçu', icon: <Eye size={16} />, onClick: () => open(entry) });
      actions.push({
        label: 'Télécharger',
        icon: <Download size={16} />,
        onClick: () => startDownload(driveApi.downloadUrl(entry.item.id)),
      });
    }
    actions.push(
      { label: 'Renommer', icon: <Pencil size={16} />, onClick: () => setDialog({ type: 'rename', entry }) },
      { label: 'Déplacer vers…', icon: <FolderInput size={16} />, onClick: () => setDialog({ type: 'move', entry }) },
      {
        label: 'Mettre à la corbeille',
        icon: <Trash2 size={16} />,
        danger: true,
        separatorBefore: true,
        onClick: () => setDialog({ type: 'trash', entry }),
      },
    );
    return actions;
  };

  // ---------- drag and drop ----------
  // Rows can be dragged onto a folder row or a breadcrumb item to move them.
  // Files dragged from the computer are uploaded (into a folder row if dropped on one).
  const onItemDragStart = (e: DragEvent, entry: DriveItem) => {
    dragged.current = { kind: entry.kind, id: entry.item.id };
    e.dataTransfer.setData(DRAG_TYPE, entry.item.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onItemDragEnd = () => {
    dragged.current = null;
    setDropTarget(null);
  };

  const targetProps = (targetId: string | null) => {
    const key = targetId ?? 'root';
    const accepts = (e: DragEvent) =>
      (hasItem(e) && dragged.current?.id !== targetId) || (hasFiles(e) && targetId !== folderId);
    return {
      onDragOver: (e: DragEvent) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = hasItem(e) ? 'move' : 'copy';
        setDropTarget(key);
      },
      onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
      onDrop: (e: DragEvent) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setDropTarget(null);
        setDraggingFiles(false);
        dragDepth.current = 0;
        const item = dragged.current;
        if (hasItem(e) && item) {
          move(item.kind, item.id, targetId).catch(() => {});
        } else if (hasFiles(e)) {
          uploadFiles(e.dataTransfer.files, targetId);
        }
      },
    };
  };

  const zoneProps = {
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current++;
      setDraggingFiles(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDraggingFiles(false);
    },
    onDragOver: (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDraggingFiles(false);
      uploadFiles(e.dataTransfer.files);
    },
  };

  // ---------- render ----------
  if (notFound) {
    return (
      <div className="empty-state">
        <p>Ce dossier n'existe pas ou a été supprimé.</p>
        <button className="btn" onClick={() => navigate('/')}>
          Retour à mes fichiers
        </button>
      </div>
    );
  }

  const path = contents?.path ?? [];

  return (
    <>
      <div className="page-header">
        <nav className="breadcrumb" aria-label="Fil d'Ariane">
          <button
            className={`${path.length === 0 ? 'current' : ''} ${dropTarget === 'root' ? 'drop-target' : ''}`}
            onClick={() => navigate('/')}
            {...targetProps(null)}
          >
            Mes fichiers
          </button>
          {path.map((p, i) => (
            <span key={p.id} style={{ display: 'contents' }}>
              <ChevronRight size={18} className="sep" />
              <button
                className={`${i === path.length - 1 ? 'current' : ''} ${dropTarget === p.id ? 'drop-target' : ''}`}
                onClick={() => navigate(`/folders/${p.id}`)}
                {...(i === path.length - 1 ? {} : targetProps(p.id))}
              >
                {p.name}
              </button>
            </span>
          ))}
        </nav>
        <div className="toolbar">
          <button className="btn" onClick={() => setDialog({ type: 'newFolder' })}>
            <FolderPlus size={17} /> Nouveau dossier
          </button>
          <button className="btn btn-primary" onClick={() => fileInput.current?.click()}>
            <Upload size={17} /> Importer
          </button>
          <button
            className="btn"
            onClick={() => startDownload(driveApi.zipUrl(folderId))}
            title="Télécharger ce dossier en ZIP"
            disabled={entries.length === 0}
          >
            <FileArchive size={17} /> Télécharger (ZIP)
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              uploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className={`drive ${draggingFiles ? 'dragging-files' : ''}`} {...zoneProps}>
        {contents === null ? (
          <p className="muted">Chargement…</p>
        ) : entries.length === 0 ? (
          <div className="empty-state">
            <Upload size={36} />
            <p>Ce dossier est vide.</p>
            <p>Glissez-déposez des fichiers ici ou utilisez le bouton « Importer ».</p>
          </div>
        ) : (
          <table className="file-table">
            <thead>
              <tr>
                <th>Nom</th>
                <th className="col-size">Taille</th>
                <th className="col-date">Modifié</th>
                <th className="col-actions" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const isFolder = entry.kind === 'folder';
                const rowTarget = isFolder ? targetProps(entry.item.id) : {};
                return (
                  <tr
                    key={`${entry.kind}-${entry.item.id}`}
                    draggable
                    onDragStart={(e) => onItemDragStart(e, entry)}
                    onDragEnd={onItemDragEnd}
                    onDoubleClick={() => open(entry)}
                    className={`${dropTarget === entry.item.id ? 'drop-target' : ''} ${
                      dragged.current?.id === entry.item.id ? 'dragging' : ''
                    }`}
                    {...rowTarget}
                  >
                    <td>
                      <div className="item-name">
                        <FileIcon entry={entry} />
                        <button onClick={() => open(entry)} title={entry.item.name}>
                          {entry.item.name}
                        </button>
                      </div>
                    </td>
                    <td className="col-size">{entry.kind === 'file' ? formatBytes(entry.item.size) : '—'}</td>
                    <td className="col-date">{formatDate(entry.item.updatedAt)}</td>
                    <td className="col-actions">
                      <ItemMenu label={entry.item.name} actions={actionsFor(entry)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {draggingFiles && <div className="drop-hint">Déposez les fichiers pour les importer</div>}
      </div>

      {dialog?.type === 'newFolder' && (
        <PromptDialog
          title="Nouveau dossier"
          label="Nom du dossier"
          initialValue="Nouveau dossier"
          confirmLabel="Créer"
          onSubmit={(name) => run(() => driveApi.createFolder(name, folderId), 'Dossier créé')}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'rename' && (
        <PromptDialog
          title="Renommer"
          label="Nouveau nom"
          initialValue={dialog.entry.item.name}
          confirmLabel="Renommer"
          onSubmit={(name) => run(() => driveApi.rename(dialog.entry.kind, dialog.entry.item.id, name), 'Élément renommé')}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'move' && (
        <MoveDialog
          entry={dialog.entry}
          onMove={(targetId) => move(dialog.entry.kind, dialog.entry.item.id, targetId)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'trash' && (
        <ConfirmDialog
          title="Mettre à la corbeille"
          message={`« ${dialog.entry.item.name} » sera déplacé dans la corbeille. Vous pourrez le restaurer depuis la corbeille.`}
          confirmLabel="Mettre à la corbeille"
          danger
          onConfirm={() =>
            run(() => driveApi.trash(dialog.entry.kind, dialog.entry.item.id), 'Élément mis à la corbeille').then(
              () => refreshUser(),
            )
          }
          onClose={() => setDialog(null)}
        />
      )}
      {previewIndex !== null && previewIndex >= 0 && (
        <PreviewModal
          files={previewable}
          index={previewIndex}
          onIndexChange={setPreviewIndex}
          onClose={() => setPreviewIndex(null)}
        />
      )}
    </>
  );
}
