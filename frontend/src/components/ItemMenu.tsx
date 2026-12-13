import { MoreVertical } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  danger?: boolean;
  separatorBefore?: boolean;
}

const GAP = 4;
const MARGIN = 8;

/**
 * "⋮" button opening a small dropdown of actions for a row.
 * The dropdown is positioned against the viewport so the table's
 * `overflow: hidden` (needed for its rounded corners) cannot clip it.
 */
export function ItemMenu({ actions, label }: { actions: MenuAction[]; label: string }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !button || !menu) return;
    const rect = button.getBoundingClientRect();
    const height = menu.offsetHeight;
    // Open below the button, or above it when there is not enough room.
    let top = rect.bottom + GAP;
    if (top + height > window.innerHeight - MARGIN) {
      top = Math.max(MARGIN, rect.top - height - GAP);
    }
    menu.style.top = `${top}px`;
    menu.style.right = `${Math.max(MARGIN, window.innerWidth - rect.right)}px`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    // The menu is fixed on screen, so close it rather than let it drift away from its row.
    const close = () => setOpen(false);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        ref={buttonRef}
        className="icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Actions pour ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="menu" role="menu" ref={menuRef}>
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
