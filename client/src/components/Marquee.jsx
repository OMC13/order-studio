import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Box selection with the mouse, like the Windows desktop.
// Press on an empty spot inside the area and drag: every item with data-select-id that the box touches is selected.
// Shift / Ctrl add to the current selection.
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], [contenteditable="true"], [data-no-marquee]';

export default function Marquee({ onSelect, children, className, disabled }) {
  const ref = useRef(null);
  const g = useRef(null);
  const [box, setBox] = useState(null);

  const itemsIn = (r) => {
    const out = [];
    ref.current?.querySelectorAll('[data-select-id]').forEach((el) => {
      const b = el.getBoundingClientRect();
      if (b.right >= r.left && b.left <= r.right && b.bottom >= r.top && b.top <= r.bottom) {
        const id = el.getAttribute('data-select-id');
        out.push(/^\d+$/.test(id) ? Number(id) : id);
      }
    });
    return out;
  };
  const rectOf = (s, x, y) => ({ left: Math.min(s.x, x), top: Math.min(s.y, y), right: Math.max(s.x, x), bottom: Math.max(s.y, y) });

  const onPointerDown = (e) => {
    if (disabled || e.button !== 0 || e.target.closest('[data-select-id]') || e.target.closest(INTERACTIVE)) return;
    const scroller = document.getElementById('main-scroll');
    g.current = { x: e.clientX, y: e.clientY, sy: scroller?.scrollTop || 0, moved: false, additive: e.shiftKey || e.ctrlKey || e.metaKey, scroller };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const s = g.current; if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    s.moved = true;
    // scroll the page when the box reaches the top / bottom edge
    if (s.scroller) {
      const r = s.scroller.getBoundingClientRect();
      if (e.clientY > r.bottom - 40) s.scroller.scrollTop += 14;
      else if (e.clientY < r.top + 40) s.scroller.scrollTop -= 14;
    }
    const dy = (s.scroller?.scrollTop || 0) - s.sy; // keep the start point attached to the content
    const start = { x: s.x, y: s.y - dy };
    const r = rectOf(start, e.clientX, e.clientY);
    setBox(r);
    s.ids = itemsIn(r);
    ref.current?.querySelectorAll('[data-select-id]').forEach((el) => el.toggleAttribute('data-marquee', s.ids.includes(/^\d+$/.test(el.getAttribute('data-select-id')) ? Number(el.getAttribute('data-select-id')) : el.getAttribute('data-select-id'))));
  };
  const end = () => {
    const s = g.current; g.current = null;
    ref.current?.querySelectorAll('[data-marquee]').forEach((el) => el.removeAttribute('data-marquee'));
    setBox(null);
    if (s?.moved) onSelect(s.ids || [], s.additive);
  };

  return (
    <div ref={ref} className={className} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end}>
      {children}
      {box && createPortal(
        <div className="fixed z-[75] pointer-events-none rounded-md border border-brand/70 bg-brand/10"
          style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} />,
        document.body
      )}
    </div>
  );
}

// merge helper for useSelection
export const applyMarquee = (selection) => (ids, additive) => {
  if (!ids.length && !additive) { selection.exit(); return; }
  selection.begin();
  selection.setIds((cur) => (additive ? [...new Set([...cur, ...ids])] : ids));
};
