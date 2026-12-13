import { MoreVertical } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  danger?: boolean;
  separatorBefore?: boolean;
}

/** "⋮" button opening a small dropdown of actions for a row. */
export function ItemMenu({ actions, label }: { actions: MenuAction[]; label: string }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    const rect = wrapRef.current?.getBoundingClientRect();
    // Open upwards when the row is close to the bottom of the window.
    setUp(Boolean(rect && window.innerHeight - rect.bottom < 280));
    setOpen((o) => !o);
  };

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button className="icon-btn" onClick={toggle} aria-label={`Actions pour ${label}`} aria-expanded={open}>
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className={`menu ${up ? 'up' : ''}`} role="menu">
          {actions.map((action) => (
            <div key={action.label}>
              {action.separatorBefore && <hr />}
              <button
                role="menuitem"
                className={action.danger ? 'danger' : ''}
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
              >
                {action.icon}
                {action.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
