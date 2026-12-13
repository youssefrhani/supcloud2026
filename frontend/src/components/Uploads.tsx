import { X } from 'lucide-react';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { driveApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { formatBytes } from '../utils/format';
import { errorMessage } from '../utils/messages';

type Status = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';

interface UploadTask {
  id: number;
  file: File;
  folderId: string | null;
  loaded: number;
  status: Status;
  error?: string;
  abort?: () => void;
}

interface UploadsState {
  enqueue: (files: File[], folderId: string | null) => void;
  /** Incremented each time an upload completes, so views can reload. */
  completed: number;
}

const UploadsContext = createContext<UploadsState>({ enqueue: () => {}, completed: 0 });
const MAX_PARALLEL = 3;
let nextId = 1;

export function UploadsProvider({ children }: { children: ReactNode }) {
  const { refresh } = useAuth();
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [completed, setCompleted] = useState(0);
  const tasksRef = useRef<UploadTask[]>([]);

  const update = useCallback((id: number, patch: Partial<UploadTask>) => {
    tasksRef.current = tasksRef.current.map((t) => (t.id === id ? { ...t, ...patch } : t));
    setTasks(tasksRef.current);
  }, []);

  const pump = useCallback(() => {
    const running = tasksRef.current.filter((t) => t.status === 'uploading').length;
    const next = tasksRef.current.filter((t) => t.status === 'queued').slice(0, MAX_PARALLEL - running);
    for (const task of next) {
      const { promise, abort } = driveApi.upload(task.folderId, task.file, (loaded) =>
        update(task.id, { loaded }),
      );
      update(task.id, { status: 'uploading', abort });
      promise
        .then(() => {
          update(task.id, { status: 'done', loaded: task.file.size });
          setCompleted((c) => c + 1);
          refresh().catch(() => {});
        })
        .catch((err) => {
          const current = tasksRef.current.find((t) => t.id === task.id);
          if (current?.status !== 'cancelled') update(task.id, { status: 'error', error: errorMessage(err) });
        })
        .finally(pump);
    }
  }, [refresh, update]);

  const enqueue = useCallback(
    (files: File[], folderId: string | null) => {
      const added = files.map((file) => ({ id: nextId++, file, folderId, loaded: 0, status: 'queued' as Status }));
      tasksRef.current = [...tasksRef.current, ...added];
      setTasks(tasksRef.current);
      pump();
    },
    [pump],
  );

  const cancel = (task: UploadTask) => {
    update(task.id, { status: 'cancelled' });
    task.abort?.();
  };

  const active = tasks.some((t) => t.status === 'queued' || t.status === 'uploading');
  const clear = () => {
    tasksRef.current = tasksRef.current.filter((t) => t.status === 'queued' || t.status === 'uploading');
    setTasks(tasksRef.current);
  };
  const doneCount = tasks.filter((t) => t.status === 'done').length;

  return (
    <UploadsContext.Provider value={{ enqueue, completed }}>
      {children}
      {tasks.length > 0 && (
        <section className="upload-panel" aria-label="Imports en cours">
          <header>
            <span>
              {active ? 'Import en cours' : 'Imports terminés'} · {doneCount}/{tasks.length}
            </span>
            {!active && (
              <button className="icon-btn" onClick={clear} aria-label="Fermer">
                <X size={16} />
              </button>
            )}
          </header>
          <div className="upload-list">
            {tasks.map((task) => {
              const percent = task.file.size ? Math.round((task.loaded / task.file.size) * 100) : 100;
              return (
                <div key={task.id} className={`upload-item ${task.status}`}>
                  <div className="upload-row">
                    <span className="name" title={task.file.name}>
                      {task.file.name}
                    </span>
                    <span className="upload-status">
                      {task.status === 'queued' && 'En attente'}
                      {task.status === 'uploading' && `${percent} %`}
                      {task.status === 'done' && formatBytes(task.file.size)}
                      {task.status === 'cancelled' && 'Annulé'}
                      {task.status === 'error' && 'Échec'}
                    </span>
                    {(task.status === 'queued' || task.status === 'uploading') && (
                      <button className="icon-btn" onClick={() => cancel(task)} aria-label="Annuler">
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="upload-progress">
                    <div style={{ width: `${task.status === 'error' ? 100 : percent}%` }} />
                  </div>
                  {task.error && <div className="upload-status">{task.error}</div>}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </UploadsContext.Provider>
  );
}

export const useUploads = () => useContext(UploadsContext);
