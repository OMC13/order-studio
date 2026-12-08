// Shared building blocks for the Projects & Clients collections:
// customizable toolbar, sort menu with saved custom orders, drag-to-arrange grid,
// selection bar and the "save order" bar.
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  DndContext, DragOverlay, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, verticalListSortingStrategy, useSortable, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDownUp, ArrowDown, ArrowUp, Bookmark, Check, CheckSquare, Eye, EyeOff, GripVertical, LayoutTemplate,
  RotateCcw, Save, SlidersHorizontal, Trash2, X, Hand,
} from 'lucide-react';
import { Popover, MenuItem, MenuLabel, MenuSep, Modal, Field, spring } from './ui';
import { toolbarConfigsAPI } from '../lib/api';
import { usePersistentState } from '../lib/hooks';
import { useApp } from '../context/AppContext';
import { cn } from '../lib/utils';

/* ═════════════ Sortable (drag to arrange) ═════════════ */
function SortableCell({ id, disabled, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const { 'aria-disabled': _ad, role: _r, ...attrs } = attributes;
  return (
    <div ref={setNodeRef} {...attrs} {...listeners}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : 1, touchAction: 'manipulation' }}
      className={cn('outline-none', isDragging && 'z-10')}>
      {children}
    </div>
  );
}

export function SortableCollection({ items, onReorder, disabled, className, renderItem, layout = 'grid' }) {
  const [activeId, setActiveId] = useState(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const ids = items.map((i) => i.id);
  const active = items.find((i) => i.id === activeId);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={(e) => setActiveId(e.active.id)}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={({ active: a, over }) => {
        setActiveId(null);
        if (over && a.id !== over.id) onReorder(arrayMove(ids, ids.indexOf(a.id), ids.indexOf(over.id)));
      }}
    >
      <SortableContext items={ids} strategy={layout === 'list' ? verticalListSortingStrategy : rectSortingStrategy}>
        <div className={className}>
          {items.map((item) => (
            <SortableCell key={item.id} id={item.id} disabled={disabled}>{renderItem(item)}</SortableCell>
          ))}
        </div>
      </SortableContext>
      {createPortal(
        <DragOverlay dropAnimation={{ duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' }}>
          {active ? <div className="rotate-[1.5deg] scale-[1.03] shadow-pop rounded-3xl cursor-grabbing">{renderItem(active, true)}</div> : null}
        </DragOverlay>,
        document.body
      )}
    </DndContext>
  );
}

/* ═════════════ Sort menu ═════════════ */
export function SortMenu({ options, sortType, setSortType, direction, setDirection, custom }) {
  const { t, confirm, toast } = useApp();
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState([]);
  const current = sortType === 'custom' ? (custom.active?.name || t('customOrder')) : options.find((o) => o.value === sortType)?.label;
  const DirIcon = direction === 'asc' ? ArrowUp : ArrowDown;

  const del = async (ids, label) => {
    const ok = await confirm({ title: t('deleteSavedOrders'), message: label });
    if (!ok) return;
    await custom.remove(ids);
    if (ids.includes(custom.activeId) && sortType === 'custom') setSortType('alphabet');
    setPicked([]); setPicking(false);
    toast(t('deleted'));
  };

  return (
    <Popover width={300} align="end" trigger={(open) => (
      <button className={cn('btn btn-soft h-10', open && 'bg-raised')}>
        <ArrowDownUp size={16} />
        <span className="max-w-[140px] truncate">{current}</span>
        {sortType !== 'custom' && <DirIcon size={14} className="text-ink-3" />}
      </button>
    )}>
      {(close) => (
        <div>
          <MenuLabel>{t('sortBy')}</MenuLabel>
          {options.map((o) => (
            <MenuItem key={o.value} icon={o.icon} active={sortType === o.value}
              onClick={() => { if (sortType === o.value) setDirection(direction === 'asc' ? 'desc' : 'asc'); else setSortType(o.value); }}
              right={sortType === o.value ? <span className="flex items-center gap-1 text-[11px] font-bold uppercase">{direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}{t(direction)}</span> : null}>
              {o.label}
            </MenuItem>
          ))}
          <MenuSep />
          <div className="flex items-center justify-between pe-1">
            <MenuLabel>{t('savedOrders')}</MenuLabel>
            {custom.sorts.length > 0 && (
              <button onClick={() => { setPicking(!picking); setPicked([]); }} className="text-[11px] font-semibold text-brand-ink hover:underline px-2">
                {picking ? t('cancel') : t('select')}
              </button>
            )}
          </div>
          {custom.sorts.length === 0 && (
            <p className="px-2.5 pb-2 text-xs text-ink-3 leading-relaxed flex gap-2"><Hand size={14} className="shrink-0 mt-0.5" />{t('dragHint')}</p>
          )}
          {custom.sorts.map((s) => (
            <MenuItem key={s.id} icon={picking ? undefined : Bookmark}
              active={!picking && sortType === 'custom' && custom.activeId === s.id}
              onClick={() => {
                if (picking) setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]));
                else { custom.apply(s); setSortType('custom'); close(); }
              }}
              right={picking ? (
                <span className={cn('w-4 h-4 rounded grid place-items-center', picked.includes(s.id) ? 'bg-brand text-brand-on' : 'ring-2 ring-ink-3/40')}>{picked.includes(s.id) && <Check size={11} strokeWidth={3} />}</span>
              ) : (
                <span role="button" onClick={(e) => { e.stopPropagation(); del([s.id], s.name); }} className="opacity-0 group-hover:opacity-100 hover:text-bad p-1 -m-1"><Trash2 size={13} /></span>
              )}
              className="group">
              {s.name}
            </MenuItem>
          ))}
          {picking && (
            <div className="flex gap-2 p-1.5 pt-2">
              <button disabled={!picked.length} onClick={() => del(picked, `${picked.length}`)} className="btn btn-danger btn-sm flex-1"><Trash2 size={13} />{t('deleteSelected')} ({picked.length})</button>
              <button onClick={() => del(custom.sorts.map((s) => s.id), t('all'))} className="btn btn-ghost btn-sm">{t('deleteAll')}</button>
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}

/* ═════════════ Unsaved order bar + save dialog ═════════════ */
export function SaveOrderBar({ custom, onSaved }) {
  const { t, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('new');
  const [name, setName] = useState('');
  const [target, setTarget] = useState(null);

  useEffect(() => {
    if (open) {
      const d = new Date();
      setName(`${t('order')} ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`);
      setMode(custom.activeId ? 'update' : 'new');
      setTarget(custom.activeId);
    }
  }, [open]);

  const submit = async () => {
    try {
      if (mode === 'update' && target) {
        const s = custom.sorts.find((x) => x.id === target);
        await custom.saveInto(target, s?.name || name);
      } else {
        if (!name.trim()) return;
        await custom.saveNew(name.trim());
      }
      onSaved?.();
      setOpen(false);
      toast(t('orderSaved'));
    } catch { toast(t('error'), 'error'); }
  };

  return (
    <>
      <FloatingBar show={custom.dirty}>
        <span className="w-2 h-2 rounded-full bg-warn animate-pulse-dot" />
        <span className="text-sm font-semibold text-ink">{t('unsavedOrder')}</span>
        <div className="flex items-center gap-1.5 ms-2">
          <button onClick={custom.reset} className="btn btn-ghost btn-sm"><RotateCcw size={14} />{t('reset')}</button>
          <button onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Save size={14} />{t('saveOrder')}</button>
        </div>
      </FloatingBar>
      <Modal open={open} onClose={() => setOpen(false)} title={t('saveOrder')} subtitle={t('saveOrderSub')} icon={Bookmark} size="sm"
        footer={<><button className="btn btn-soft" onClick={() => setOpen(false)}>{t('cancel')}</button><button className="btn btn-primary" onClick={submit}><Save size={15} />{t('save')}</button></>}>
        <div className="space-y-4">
          {custom.sorts.length > 0 && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-raised/60">
              {['new', 'update'].map((m) => (
                <button key={m} onClick={() => setMode(m)} className={cn('h-9 rounded-xl text-sm font-semibold transition-all', mode === m ? 'bg-card shadow-soft text-brand-ink' : 'text-ink-2')}>
                  {m === 'new' ? t('saveAsNew') : t('updateExisting')}
                </button>
              ))}
            </div>
          )}
          {mode === 'new' ? (
            <Field label={t('name')}><input autoFocus className="field" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>
          ) : (
            <div className="space-y-1.5">
              {custom.sorts.map((s) => (
                <button key={s.id} onClick={() => setTarget(s.id)}
                  className={cn('w-full flex items-center gap-3 px-3.5 h-11 rounded-xl text-sm font-medium transition-all text-start', target === s.id ? 'bg-brand-soft text-brand-ink ring-2 ring-brand/40' : 'bg-soft text-ink hover:bg-raised')}>
                  <Bookmark size={15} /><span className="flex-1 truncate">{s.name}</span>{target === s.id && <Check size={15} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

/* ═════════════ Floating bar (bottom center) ═════════════ */
export function FloatingBar({ show, children }) {
  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div initial={{ y: 90, opacity: 0, x: '-50%' }} animate={{ y: 0, opacity: 1, x: '-50%' }} exit={{ y: 90, opacity: 0, x: '-50%' }} transition={spring}
          className="fixed bottom-6 left-1/2 z-[55] glass shadow-pop ring-1 ring-line/60 rounded-2xl ps-4 pe-2 py-2 flex items-center gap-2 max-w-[94vw]">
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function SelectionBar({ selection, total, allIds, onDelete, extra }) {
  const { t } = useApp();
  const all = selection.ids.length === total && total > 0;
  return (
    <FloatingBar show={selection.mode}>
      <span className="grid place-items-center min-w-7 h-7 px-2 rounded-lg bg-brand text-brand-on text-xs font-bold">{selection.ids.length}</span>
      <span className="text-sm font-semibold text-ink me-1">{t('selected')}</span>
      <button onClick={() => selection.setIds(all ? [] : allIds)} className="btn btn-ghost btn-sm"><CheckSquare size={14} />{all ? t('deselectAll') : t('selectAll')}</button>
      {extra}
      <button disabled={!selection.ids.length} onClick={onDelete} className="btn btn-danger btn-sm"><Trash2 size={14} />{t('delete')}</button>
      <button onClick={selection.exit} className="btn btn-ghost btn-icon h-8 w-8"><X size={16} /></button>
    </FloatingBar>
  );
}

/* ═════════════ Customizable toolbar ═════════════
   elements: { id: { label, icon, node } }
   Layout = [{ id, visible }] persisted per scope; named layouts saved in toolbar_configs. */
const LEGACY_MAP = (cfg) =>
  Array.isArray(cfg)
    ? [...cfg].filter((x) => x.type !== 'ghost').sort((a, b) => (a.row || 1) - (b.row || 1)).map((x) => ({ id: x.id, visible: x.visible !== false }))
    : null;

const normalize = (layout, ids) => {
  const seen = new Set();
  const out = [];
  (layout || []).forEach((l) => { if (ids.includes(l.id) && !seen.has(l.id)) { seen.add(l.id); out.push({ id: l.id, visible: l.visible !== false }); } });
  ids.forEach((id) => { if (!seen.has(id)) out.push({ id, visible: true }); });
  return out;
};

function SortableRow({ item, el, onToggle }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const Icon = el.icon;
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex items-center gap-2.5 h-11 px-2 rounded-xl bg-card ring-1 ring-line/60', isDragging && 'shadow-lift z-10 relative ring-brand/40')}>
      <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing text-ink-3 hover:text-ink p-1"><GripVertical size={16} /></button>
      {Icon && <Icon size={16} className={item.visible ? 'text-brand-ink' : 'text-ink-3'} />}
      <span className={cn('flex-1 text-sm font-medium', !item.visible && 'text-ink-3 line-through')}>{el.label}</span>
      <button onClick={onToggle} className={cn('btn btn-icon h-8 w-8', item.visible ? 'btn-ghost' : 'text-ink-3 hover:bg-raised')}>{item.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
    </div>
  );
}

export function CustomToolbar({ scope, elements, defaultOrder, trailing }) {
  const { t, toast, confirm } = useApp();
  const ids = Object.keys(elements);
  const [layout, setLayout] = usePersistentState(`os-toolbar-${scope}`, defaultOrder.map((id) => ({ id, visible: true })));
  const [activeConfig, setActiveConfig] = usePersistentState(`os-toolbar-${scope}-config`, null);
  const [configs, setConfigs] = useState([]);
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const items = useMemo(() => normalize(layout, ids), [layout, ids.join()]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const loadConfigs = async () => {
    try {
      const res = await toolbarConfigsAPI.getAll();
      const list = (res.data?.data || res.data || []).map((c) => {
        if (c.config?.scope) return c.config.scope === scope ? { ...c, items: c.config.items } : null;
        const legacy = LEGACY_MAP(c.config);
        return legacy && scope === 'projects' ? { ...c, items: legacy } : null;
      }).filter(Boolean);
      setConfigs(list);
    } catch { setConfigs([]); }
  };
  useEffect(() => { if (open) loadConfigs(); }, [open]);

  const apply = (c) => { setLayout(normalize(c.items, ids)); setActiveConfig(c.id); toast(t('layoutApplied', { name: c.name })); };
  const saveNew = async () => {
    if (!newName.trim()) return;
    const res = await toolbarConfigsAPI.create({ name: newName.trim(), config: { scope, items } });
    setActiveConfig(res.data?.id); setNewName(''); loadConfigs(); toast(t('layoutSaved'));
  };
  const updateActive = async (c) => {
    await toolbarConfigsAPI.update(c.id, { name: c.name, config: { scope, items } });
    loadConfigs(); toast(t('layoutSaved'));
  };
  const remove = async (c) => {
    if (!(await confirm({ title: t('deleteLayout'), message: c.name }))) return;
    await toolbarConfigsAPI.delete(c.id);
    if (activeConfig === c.id) setActiveConfig(null);
    loadConfigs();
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnimatePresence initial={false}>
        {items.filter((i) => i.visible && elements[i.id]).map((i) => (
          <motion.div key={i.id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }} className={elements[i.id].grow ? 'flex-1 min-w-[220px]' : ''}>
            {elements[i.id].node}
          </motion.div>
        ))}
      </AnimatePresence>
      <div className="flex items-center gap-2 ms-auto">
        {trailing}
        <Popover open={open} onOpenChange={setOpen} width={330} align="end" trigger={
          <button title={t('customizeToolbar')} className={cn('btn btn-soft btn-icon h-10 w-10', open && 'bg-raised text-brand-ink')}><SlidersHorizontal size={17} /></button>
        }>
          <div className="p-1.5">
            <div className="flex items-center justify-between mb-2">
              <p className="font-display font-bold text-ink">{t('customizeToolbar')}</p>
              <button onClick={() => { setLayout(defaultOrder.map((id) => ({ id, visible: true }))); setActiveConfig(null); }} className="btn btn-ghost btn-sm"><RotateCcw size={13} />{t('reset')}</button>
            </div>
            <p className="text-xs text-ink-3 mb-3">{t('customizeHint')}</p>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
              if (over && active.id !== over.id) {
                const a = items.findIndex((x) => x.id === active.id), b = items.findIndex((x) => x.id === over.id);
                setLayout(arrayMove(items, a, b)); setActiveConfig(null);
              }
            }}>
              <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-1.5">
                  {items.map((item) => (
                    <SortableRow key={item.id} item={item} el={elements[item.id]} onToggle={() => { setLayout(items.map((x) => (x.id === item.id ? { ...x, visible: !x.visible } : x))); setActiveConfig(null); }} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
            <MenuSep />
            <MenuLabel>{t('savedLayouts')}</MenuLabel>
            {configs.length === 0 && <p className="text-xs text-ink-3 px-2.5 pb-2">{t('noSavedLayouts')}</p>}
            {configs.map((c) => (
              <MenuItem key={c.id} icon={LayoutTemplate} active={activeConfig === c.id} onClick={() => apply(c)} className="group"
                right={<span className="flex items-center gap-0.5">
                  <span role="button" title={t('overwrite')} onClick={(e) => { e.stopPropagation(); updateActive(c); }} className="p-1 rounded-md opacity-0 group-hover:opacity-100 hover:bg-raised"><Save size={13} /></span>
                  <span role="button" onClick={(e) => { e.stopPropagation(); remove(c); }} className="p-1 rounded-md opacity-0 group-hover:opacity-100 hover:text-bad hover:bg-bad/10"><Trash2 size={13} /></span>
                </span>}>
                {c.name}
              </MenuItem>
            ))}
            <div className="flex gap-2 mt-2">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveNew()} placeholder={t('layoutName')} className="field h-9 text-[13px]" />
              <button onClick={saveNew} disabled={!newName.trim()} className="btn btn-primary btn-sm h-9"><Save size={14} /></button>
            </div>
          </div>
        </Popover>
      </div>
    </div>
  );
}

/* ═════════════ Filter chips with counts ═════════════ */
export function FilterChips({ options, value, onChange, allLabel, total }) {
  return (
    <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-raised/50 overflow-x-auto no-scrollbar max-w-full">
      {allLabel && (
        <button onClick={() => onChange(null)} className={cn('relative chip bg-transparent', !value && 'text-brand-ink')}>
          {!value && <motion.span layoutId={`fc-${allLabel}`} transition={spring} className="absolute inset-0 rounded-full bg-card shadow-soft" />}
          <span className="relative">{allLabel}</span>
          {total !== undefined && <span className="relative text-[10px] opacity-60">{total}</span>}
        </button>
      )}
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} onClick={() => onChange(on ? null : o.value)} className={cn('relative chip bg-transparent', on && 'text-brand-ink')}>
            {on && <motion.span layoutId={`fc-${allLabel}`} transition={spring} className="absolute inset-0 rounded-full bg-card shadow-soft" />}
            {o.dot && <span className={cn('relative w-1.5 h-1.5 rounded-full', o.dot)} />}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && <span className="relative text-[10px] opacity-60">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
