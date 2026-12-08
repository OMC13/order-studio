import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';

// Right-click menus. Anywhere: onContextMenu={(e) => openContextMenu(e, items)}
// items: [{ label, icon, onClick, danger, hint }, 'sep', { header: 'Title' }]
let listener = null;
export function openContextMenu(e, items) {
  const el = e.target;
  // keep the native menu (copy / paste / spelling) inside text fields
  if (el.closest?.('input, textarea, [contenteditable="true"]')) return;
  e.preventDefault();
  e.stopPropagation();
  const list = (typeof items === 'function' ? items() : items).filter(Boolean);
  if (list.length) listener?.({ x: e.clientX, y: e.clientY, items: list, at: Date.now() });
}
// handy for cards: <div {...ctx(() => items)} />
export const ctx = (items) => ({ onContextMenu: (e) => openContextMenu(e, items) });

export function ContextMenuHost() {
  const [menu, setMenu] = useState(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const ref = useRef(null);
  useEffect(() => { listener = setMenu; return () => { listener = null; }; }, []);
  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const w = ref.current.offsetWidth; const h = ref.current.offsetHeight;
    setPos({ left: Math.max(6, Math.min(menu.x, window.innerWidth - w - 6)), top: Math.max(6, menu.y + h > window.innerHeight - 6 ? menu.y - h : menu.y) });
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e) => e.key === 'Escape' && close();
    const onDown = (e) => { if (!ref.current?.contains(e.target)) close(); };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close); window.removeEventListener('resize', close); document.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  return createPortal(
      menu && (
        <div key={menu.at} ref={ref} role="menu" onContextMenu={(e) => e.preventDefault()} style={{ left: pos.left, top: pos.top, transformOrigin: 'top left' }}
          className="pop-in fixed z-[95] min-w-[210px] max-w-[300px] p-1.5 rounded-2xl bg-card shadow-pop ring-1 ring-line/60">
          {menu.items.map((it, i) => {
            if (it === 'sep') return <div key={i} className="h-px bg-line/70 my-1.5 mx-1" />;
            if (it.header) return <p key={i} className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-3 truncate">{it.header}</p>;
            const Icon = it.icon;
            return (
              <button key={i} type="button" disabled={it.disabled} onClick={() => { setMenu(null); it.onClick?.(); }}
                className={cn('w-full flex items-center gap-2.5 px-2.5 h-9 rounded-xl text-[13px] font-medium text-start transition-colors disabled:opacity-40',
                  it.danger ? 'text-bad hover:bg-bad/10' : 'text-ink-2 hover:bg-raised/70 hover:text-ink')}>
                {Icon ? <Icon size={15} className="shrink-0" /> : <span className="w-[15px]" />}
                <span className="flex-1 truncate">{it.label}</span>
                {it.hint && <span className="text-[11px] text-ink-3">{it.hint}</span>}
              </button>
            );
          })}
        </div>
      ),
    document.body
  );
}
