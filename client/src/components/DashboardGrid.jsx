import React, { useMemo, useRef } from 'react';
import { Responsive, WidthProvider } from 'react-grid-layout';
import { GripVertical, Plus, RotateCcw, X, Check } from 'lucide-react';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { Popover, MenuItem, MenuLabel } from './ui';
import { usePersistentState } from '../lib/hooks';
import { cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

const Grid = WidthProvider(Responsive);
const COLS = { lg: 12, md: 12, sm: 6, xs: 1 };
const BREAKPOINTS = { lg: 1200, md: 900, sm: 600, xs: 0 };

// Widgets you can drag anywhere and resize; the others move out of the way. Saved per workspace.
// widgets: [{ id, title, node, w, h }] in default order · defaults: optional explicit lg layout
export default function DashboardGrid({ widgets, storageKey, editing, setEditing }) {
  const { t } = useApp();
  const [saved, setSaved] = usePersistentState(storageKey, null); // { layout: [], hidden: [] }
  const hidden = saved?.hidden || [];
  const shown = widgets.filter((w) => !hidden.includes(w.id));

  // default layout: flow the widgets left → right, top → bottom
  const defaults = useMemo(() => {
    let x = 0; let y = 0; let rowH = 0;
    return widgets.map((w) => {
      const ww = w.w || 6; const hh = w.h || 6;
      if (x + ww > 12) { x = 0; y += rowH; rowH = 0; }
      const l = { i: w.id, x, y, w: ww, h: hh, minW: w.minW || 3, minH: w.minH || 3 };
      x += ww; rowH = Math.max(rowH, hh);
      return l;
    });
  }, [widgets]);
  const lg = useMemo(() => {
    const byId = new Map((saved?.layout || []).map((l) => [l.i, l]));
    return shown.map((w) => {
      const d = defaults.find((l) => l.i === w.id);
      const s = byId.get(w.id);
      return s ? { ...d, ...s, minW: d.minW, minH: d.minH } : { ...d, y: Infinity };
    });
  }, [saved, shown, defaults]);
  const layouts = useMemo(() => ({
    lg, md: lg,
    sm: shown.map((w, i) => ({ i: w.id, x: 0, y: i * 10, w: 6, h: lg.find((l) => l.i === w.id)?.h || 6 })),
    xs: shown.map((w, i) => ({ i: w.id, x: 0, y: i * 10, w: 1, h: lg.find((l) => l.i === w.id)?.h || 6 })),
  }), [lg, shown]);

  const bp = useRef('lg');
  const save = (layout) => setSaved((s) => ({ ...(s || {}), layout: layout.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })) }));
  const hide = (id) => setSaved((s) => ({ ...(s || {}), hidden: [...new Set([...(s?.hidden || []), id])] }));
  const show = (id) => setSaved((s) => ({ ...(s || {}), hidden: (s?.hidden || []).filter((x) => x !== id) }));

  return (
    <div className={cn('relative -mx-3', editing && 'dash-editing')}>
      {editing && (
        <div className="sticky top-2 z-30 mx-3 mb-3 flex flex-wrap items-center gap-2 p-2 ps-4 rounded-2xl bg-card shadow-pop ring-1 ring-brand/30 fade-in">
          <span className="text-sm font-semibold text-ink me-auto">{t('dashEditHint')}</span>
          <Popover width={250} align="end" trigger={<button className="btn btn-soft btn-sm"><Plus size={14} />{t('addWidget')}</button>}>
            {(close) => (
              <div>
                <MenuLabel>{t('hiddenWidgets')}</MenuLabel>
                {hidden.length === 0 && <p className="text-xs text-ink-3 px-2.5 py-2">{t('allWidgetsShown')}</p>}
                {widgets.filter((w) => hidden.includes(w.id)).map((w) => <MenuItem key={w.id} icon={Plus} onClick={() => { show(w.id); close(); }}>{w.title}</MenuItem>)}
              </div>
            )}
          </Popover>
          <button onClick={() => setSaved(null)} className="btn btn-ghost btn-sm"><RotateCcw size={14} />{t('reset')}</button>
          <button onClick={() => setEditing(false)} className="btn btn-primary btn-sm"><Check size={14} />{t('done')}</button>
        </div>
      )}
      <Grid layouts={layouts} breakpoints={BREAKPOINTS} cols={COLS} rowHeight={40} margin={[24, 24]} containerPadding={[12, 0]}
        isDraggable={editing} isResizable={editing} draggableHandle=".widget-handle" draggableCancel="button, a, input, textarea"
        compactType="vertical" onBreakpointChange={(b) => { bp.current = b; }} onLayoutChange={(cur) => { if (editing && (bp.current === 'lg' || bp.current === 'md')) save(cur); }} useCSSTransforms resizeHandles={['se', 'e', 's']}>
        {shown.map((w) => (
          <div key={w.id} className={cn('min-w-0 relative', editing && 'rounded-[28px] bg-brand-soft/20')}>
            {editing && (
              <div className="widget-handle absolute inset-x-0 top-0 z-20 h-9 flex items-center gap-2 px-3 rounded-t-[26px] bg-brand/90 text-brand-on cursor-grab active:cursor-grabbing">
                <GripVertical size={15} /><span className="text-xs font-bold flex-1 truncate">{w.title}</span>
                <button onClick={() => hide(w.id)} className="w-6 h-6 rounded-md grid place-items-center hover:bg-white/20" title={t('hide')}><X size={14} /></button>
              </div>
            )}
            <div className={cn('h-full overflow-y-auto overflow-x-hidden no-scrollbar', editing && 'pt-10 pointer-events-none select-none')}>{w.node}</div>
          </div>
        ))}
      </Grid>
    </div>
  );
}
