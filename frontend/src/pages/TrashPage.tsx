import { RotateCcw, Trash2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { trashApi } from '../api/endpoints';
import type { DriveItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/Dialogs';
import { FileIcon } from '../components/FileIcon';
import { useToast } from '../components/Toasts';
import { formatBytes, formatDate } from '../utils/format';
import { errorMessage } from '../utils/messages';

type Pending = { type: 'delete'; entry: DriveItem } | { type: 'empty' } | null;

export function TrashPage() {
  const toast = useToast();
  const { refresh: refreshUser } = useAuth();
  const [entries, setEntries] = useState<DriveItem[] | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(async () => {
    try {
      const { folders, files } = await trashApi.list();
      setEntries([
        ...folders.map((item) => ({ kind: 'folder' as const, item })),
        ...files.map((item) => ({ kind: 'file' as const, item })),
      ]);
    } catch (err) {
      toast('error', errorMessage(err));
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast('success', success);
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      toast('error', errorMessage(err));
      throw err;
    }
  };

  const restore = (entry: DriveItem) =>
    run(() => trashApi.restore(entry.kind, entry.item.id), `« ${entry.item.name} » a été restauré`).catch(() => {});

  return (
    <>
      <div className="page-header">
        <h1>Corbeille</h1>
        <button
          className="btn btn-danger"
          disabled={!entries || entries.length === 0}
          onClick={() => setPending({ type: 'empty' })}
        >
          <Trash2 size={17} /> Vider la corbeille
        </button>
      </div>
      <p className="muted" style={{ marginTop: -8 }}>
        Les éléments de la corbeille occupent toujours votre espace de stockage jusqu'à leur suppression définitive.
      </p>

      {entries === null ? (
        <p className="muted">Chargement…</p>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <Trash2 size={36} />
          <p>La corbeille est vide.</p>
        </div>
      ) : (
        <table className="file-table">
          <thead>
            <tr>
              <th>Nom</th>
              <th className="col-size">Taille</th>
              <th className="col-date">Supprimé le</th>
              <th className="col-actions" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={`${entry.kind}-${entry.item.id}`}>
                <td>
                  <div className="item-name">
                    <FileIcon entry={entry} />
                    <span>{entry.item.name}</span>
                  </div>
                </td>
                <td className="col-size">{entry.kind === 'file' ? formatBytes(entry.item.size) : 'Dossier'}</td>
                <td className="col-date">{entry.item.trashedAt && formatDate(entry.item.trashedAt)}</td>
                <td className="col-actions">
                  <button className="btn" onClick={() => restore(entry)}>
                    <RotateCcw size={16} /> Restaurer
                  </button>{' '}
                  <button
                    className="icon-btn"
                    title="Supprimer définitivement"
                    aria-label={`Supprimer définitivement ${entry.item.name}`}
                    onClick={() => setPending({ type: 'delete', entry })}
                  >
                    <XCircle size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {pending?.type === 'delete' && (
        <ConfirmDialog
          title="Supprimer définitivement"
          message={`« ${pending.entry.item.name} »${
            pending.entry.kind === 'folder' ? ' et tout son contenu seront supprimés' : ' sera supprimé'
          } définitivement. Cette action est irréversible.`}
          confirmLabel="Supprimer définitivement"
          danger
          onConfirm={() =>
            run(() => trashApi.remove(pending.entry.kind, pending.entry.item.id), 'Élément supprimé définitivement')
          }
          onClose={() => setPending(null)}
        />
      )}
      {pending?.type === 'empty' && (
        <ConfirmDialog
          title="Vider la corbeille"
          message="Tous les éléments de la corbeille seront supprimés définitivement. Cette action est irréversible."
          confirmLabel="Vider la corbeille"
          danger
          onConfirm={() => run(() => trashApi.empty(), 'Corbeille vidée')}
          onClose={() => setPending(null)}
        />
      )}
    </>
  );
}
