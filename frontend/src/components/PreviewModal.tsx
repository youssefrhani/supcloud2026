import DOMPurify from 'dompurify';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { marked } from 'marked';
import { useEffect, useState } from 'react';
import { driveApi } from '../api/endpoints';
import type { FileItem } from '../api/types';
import { startDownload } from '../utils/format';

function TextPreview({ file }: { file: FileItem }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setText(null);
    setFailed(false);
    fetch(driveApi.contentUrl(file.id), { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => !cancelled && setText(t))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  if (failed) return <p className="preview-message">Impossible de charger le fichier.</p>;
  if (text === null) return <p className="preview-message">Chargement…</p>;
  if (file.previewType === 'markdown') {
    // Rendered HTML is sanitized: a markdown file must not be able to run scripts.
    const html = DOMPurify.sanitize(marked.parse(text, { async: false }));
    return <div className="preview-doc markdown" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return (
    <div className="preview-doc">
      <pre className="plain">{text}</pre>
    </div>
  );
}

function PreviewBody({ file }: { file: FileItem }) {
  const url = driveApi.contentUrl(file.id);
  switch (file.previewType) {
    case 'image':
      return <img src={url} alt={file.name} />;
    case 'video':
      return <video src={url} controls autoPlay />;
    case 'pdf':
      return <iframe src={url} title={file.name} />;
    case 'text':
    case 'markdown':
      return <TextPreview file={file} />;
    default:
      return <p className="preview-message">Aperçu non disponible pour ce type de fichier.</p>;
  }
}

interface PreviewModalProps {
  files: FileItem[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/** Full-screen viewer; arrows (or ← →) move between the previewable files of the folder. */
export function PreviewModal({ files, index, onIndexChange, onClose }: PreviewModalProps) {
  const file = files[index];
  const hasPrev = index > 0;
  const hasNext = index < files.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onIndexChange(index - 1);
      if (e.key === 'ArrowRight' && hasNext) onIndexChange(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, hasPrev, hasNext, onClose, onIndexChange]);

  if (!file) return null;

  return (
    <div className="preview-backdrop" role="dialog" aria-modal="true" aria-label={`Aperçu de ${file.name}`}>
      <div className="preview-bar">
        <span className="title">{file.name}</span>
        <span className="muted">
          {index + 1} / {files.length}
        </span>
        <button className="icon-btn" title="Télécharger" onClick={() => startDownload(driveApi.downloadUrl(file.id))}>
          <Download size={18} />
        </button>
        <button className="icon-btn" title="Fermer" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <div className="preview-stage" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <PreviewBody key={file.id} file={file} />
        {hasPrev && (
          <button className="preview-nav prev" onClick={() => onIndexChange(index - 1)} aria-label="Précédent">
            <ChevronLeft size={24} />
          </button>
        )}
        {hasNext && (
          <button className="preview-nav next" onClick={() => onIndexChange(index + 1)} aria-label="Suivant">
            <ChevronRight size={24} />
          </button>
        )}
      </div>
    </div>
  );
}
