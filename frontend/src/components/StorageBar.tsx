import type { StorageUsage } from '../api/types';
import { formatBytes } from '../utils/format';

export function StorageBar({ storage }: { storage: StorageUsage }) {
  const percent = storage.quotaBytes ? (storage.usedBytes / storage.quotaBytes) * 100 : 0;
  const level = percent > 90 ? 'danger' : percent > 75 ? 'warning' : '';
  return (
    <div className="storage">
      <div className="storage-bar" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`storage-fill ${level}`} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      <p className="storage-text">
        {formatBytes(storage.usedBytes)} utilisés sur {formatBytes(storage.quotaBytes)}
      </p>
      <p className="storage-text muted">{formatBytes(storage.remainingBytes)} disponibles</p>
    </div>
  );
}
