import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext, DragOverlay, PointerSensor, KeyboardSensor, closestCorners, useDroppable, useSensor, useSensors, MeasuringStrategy,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, verticalListSortingStrategy, useSortable, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlignLeft, ArrowLeft, Briefcase, CalendarDays, CheckSquare, Kanban, MoreHorizontal, Pencil, Plus, Star, Trash2, X, ArrowUpToLine, Check, CheckCircle2, RefreshCw, ListTodo, Maximize2, ArrowRightLeft,
} from 'lucide-react';
import { openContextMenu } from '../components/ContextMenu';
import { PRIORITY_TONE, TONE } from '../lib/constants';
import { iconOf, Page, Avatar, Popover, MenuItem, MenuSep, Empty, SearchInput } from '../components/ui';
import { BOARD_COLORS } from '../components/BoardModal';
import CardModal, { LABEL_COLORS } from '../components/CardModal';
import { boardsAPI, errorMessage } from '../lib/api';
import { assetUrl, cn, daysUntil, fmtShort } from '../lib/utils';
import { useEvent } from '../lib/hooks';
import { useApp, useT } from '../context/AppContext';

const L = (id) => `l${id}`;
const C = (id) => `c${id}`;
const num = (sid) => Number(String(sid).replace(/^\D+/, ''));

/* ── Card face ─────────────────────────────────────────── */
const CardFace = React.memo(function CardFace({ card, onOpen, onToggleDone, onMenu, dragging }) {
  const t = useT();
  const d = card.due_date ? daysUntil(card.due_date) : null;
  const checks = card.checklist || [];
  const doneChecks = checks.filter((x) => x.done).length;
  return (
    <div onClick={() => onOpen(card)} onContextMenu={onMenu ? (e) => onMenu(e, card) : undefined}
      className={cn('group relative rounded-2xl bg-card cursor-pointer select-none overflow-hidden ring-1 ring-line/60 transition-[box-shadow,transform] duration-150',
        dragging ? 'shadow-pop rotate-[2deg] scale-[1.02] ring-brand/40' : 'shadow-[0_1px_2px_rgb(var(--shadow)/.08)] hover:ring-brand/40 hover:shadow-soft')}>
      {card.cover && <div className={cn('h-8', LABEL_COLORS[card.cover]?.bg)} />}
      <div className="p-3">
        {card.labels?.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {card.labels.map((l, i) => (
              <span key={i} className={cn('h-[18px] min-w-[36px] px-2 rounded-full text-[10px] font-bold text-white flex items-center', LABEL_COLORS[l.color]?.bg)}>{l.text}</span>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2">
          <button onClick={(e) => { e.stopPropagation(); onToggleDone(card); }} onPointerDown={(e) => e.stopPropagation()}
            className={cn('shrink-0 mt-[1px] w-[18px] h-[18px] rounded-full grid place-items-center transition-all',
              card.done ? 'bg-ok text-white' : 'ring-[1.5px] ring-ink-3/60 opacity-0 group-hover:opacity-100 -ms-[26px] group-hover:ms-0')}>
            {card.done && <Check size={11} strokeWidth={3} />}
          </button>
          <p dir="auto" className={cn('text-sm font-medium leading-snug break-words min-w-0 flex-1 transition-all', card.done ? 'text-ink-3 line-through' : 'text-ink')}>{card.title}</p>
        </div>
        {(card.due_date || card.description || checks.length > 0 || card.client_id || card.task_id) && (
          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1.5 mt-2.5 text-[11px] text-ink-3">
            {card.due_date && (
              <span className={cn('inline-flex items-center gap-1 h-5 px-1.5 rounded-md font-semibold',
                card.done ? 'bg-ok/15 text-ok' : d < 0 ? 'bg-bad/15 text-bad' : d <= 1 ? 'bg-warn/15 text-warn' : '')}>
                <CalendarDays size={11} />{fmtShort(card.due_date)}
              </span>
            )}
            {card.task_id && card.task_priority && (
              <span className={cn('inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[10px] font-bold uppercase tracking-[0.06em]', TONE[PRIORITY_TONE[card.task_priority]]?.pill)} title={t('linkedTask')}>
                <ListTodo size={11} />{t(card.task_priority.toLowerCase())}
              </span>
            )}
            {card.description && <AlignLeft size={13} title={t('description')} />}
            {checks.length > 0 && <span className={cn('inline-flex items-center gap-1 font-semibold', doneChecks === checks.length && 'text-ok')}><CheckSquare size={12} />{doneChecks}/{checks.length}</span>}
            {card.client_id && <span className="ms-auto"><Avatar src={card.client_photo_url} name={card.client_name} icon={iconOf(card.client_avatar_icon)} size={22} /></span>}
          </div>
        )}
      </div>
    </div>
  );
});

function SortableCard({ card, onOpen, onToggleDone, onMenu, disabled }) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: C(card.id), data: { type: 'card' }, disabled });
  const { role, ...attrs } = attributes;
  return (
    <div ref={setNodeRef} {...attrs} {...listeners} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('outline-none', isDragging && 'opacity-30')}>
      <CardFace card={card} onOpen={onOpen} onToggleDone={onToggleDone} onMenu={onMenu} />
    </div>
  );
}

/* ── Add card composer ─────────────────────────────────── */
function AddCard({ onAdd, onClose }) {
  const t = useT();
  const [v, setV] = useState('');
  const ref = useRef(null);
  const submit = async () => { if (!v.trim()) return; const title = v; setV(''); await onAdd(title); ref.current?.focus(); };
  return (
    <div className="fade-in">
      <textarea ref={ref} autoFocus rows={2} value={v} onChange={(e) => setV(e.target.value)} dir="auto"
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } if (e.key === 'Escape') onClose(); }}
        placeholder={t('cardTitlePh')} className="w-full rounded-2xl bg-card ring-1 ring-brand/40 p-3 text-sm text-ink outline-none resize-none placeholder:text-ink-3" />
      <div className="flex items-center gap-1.5 mt-1.5">
        <button onClick={submit} className="btn btn-primary btn-sm">{t('addCard')}</button>
        <button onClick={onClose} className="btn btn-ghost btn-icon h-8 w-8"><X size={16} /></button>
      </div>
    </div>
  );
}

/* ── List column ───────────────────────────────────────── */
function ListColumn({ list, cards, onOpenCard, onToggleDone, onCardMenu, onAddCard, onRename, onDelete, onSetDone, linked, filtering, overlay }) {
  const t = useT();
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: L(list.id), data: { type: 'list' }, disabled: filtering });
  const { setNodeRef: setBodyRef } = useDroppable({ id: `b${list.id}`, data: { type: 'body', listId: list.id } });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(list.title);
  useEffect(() => setTitle(list.title), [list.title]);
  const commit = () => { setEditing(false); if (title.trim() && title !== list.title) onRename(list, title.trim()); else setTitle(list.title); };
  const { role, ...attrs } = attributes;

  return (
    <div ref={overlay ? undefined : setNodeRef} style={overlay ? undefined : { transform: CSS.Translate.toString(transform), transition }}
      className={cn('shrink-0 w-[290px] max-h-full flex flex-col rounded-[22px] bg-soft/90 dark:bg-[#11161d] ring-1', list.is_done ? 'ring-ok/35' : 'ring-line/50', isDragging && 'opacity-40', overlay && 'shadow-pop rotate-[1.5deg]')}>
      <div {...attrs} {...listeners} className="flex items-center gap-2 px-3.5 pt-3 pb-2 cursor-grab active:cursor-grabbing">
        {editing ? (
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onBlur={commit} onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setTitle(list.title); setEditing(false); } }}
            className="flex-1 h-8 px-2 -mx-2 rounded-lg bg-card ring-2 ring-brand/40 text-sm font-bold text-ink outline-none" />
        ) : (
          <h3 onClick={() => setEditing(true)} className="flex-1 font-display font-bold text-[15px] text-ink truncate cursor-text flex items-center gap-1.5">
            {list.is_done && <CheckCircle2 size={15} className="text-ok shrink-0" title={t('doneList')} />}{list.title}
          </h3>
        )}
        <span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{cards.length}</span>
        <span onPointerDown={(e) => e.stopPropagation()}>
          <Popover width={210} align="end" trigger={<button className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-ink hover:bg-raised"><MoreHorizontal size={16} /></button>}>
            {(close) => (<div>
              <MenuItem icon={Plus} onClick={() => { close(); setAdding(true); }}>{t('addCard')}</MenuItem>
              <MenuItem icon={ArrowUpToLine} onClick={() => { close(); onAddCard(list, null, true); }}>{t('addCardTop')}</MenuItem>
              <MenuItem icon={Pencil} onClick={() => { close(); setEditing(true); }}>{t('renameList')}</MenuItem>
              <MenuItem icon={CheckCircle2} active={!!list.is_done} onClick={() => { close(); onSetDone(list, !list.is_done); }}>{t('markDoneList')}</MenuItem>
              <MenuSep />
              <MenuItem icon={Trash2} danger onClick={() => { close(); onDelete(list); }}>{t('deleteList')}</MenuItem>
            </div>)}
          </Popover>
        </span>
      </div>
      <div ref={setBodyRef} className="flex-1 min-h-[12px] overflow-y-auto px-2.5 pb-1 space-y-2">
        <SortableContext items={cards.map((c) => C(c.id))} strategy={verticalListSortingStrategy}>
          {cards.map((card) => <SortableCard key={card.id} card={card} onOpen={onOpenCard} onToggleDone={onToggleDone} onMenu={onCardMenu} disabled={filtering} />)}
        </SortableContext>
      </div>
      <div className="p-2.5 pt-1.5">
        {adding ? <AddCard onAdd={(title) => onAddCard(list, title)} onClose={() => setAdding(false)} /> : (
          <button onClick={() => setAdding(true)} className="w-full h-9 flex items-center gap-2 px-2.5 rounded-xl text-sm font-medium text-ink-2 hover:bg-raised hover:text-ink transition-colors">
            <Plus size={16} />{t('addCard')}
          </button>
        )}
      </div>
    </div>
  );
}

function AddList({ onAdd }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  const submit = async () => { if (!v.trim()) return; await onAdd(v.trim()); setV(''); };
  if (!open) return (
    <button onClick={() => setOpen(true)} className="shrink-0 w-[290px] h-12 flex items-center gap-2 px-4 rounded-[22px] bg-card/60 dark:bg-card/40 ring-1 ring-line/50 text-sm font-semibold text-ink-2 hover:bg-card hover:text-ink transition-colors">
      <Plus size={17} />{t('addList')}
    </button>
  );
  return (
    <div className="shrink-0 w-[290px] p-2.5 rounded-[22px] bg-soft ring-1 ring-line/50 fade-in">
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') setOpen(false); }}
        placeholder={t('listTitlePh')} className="w-full h-10 px-3 rounded-xl bg-card ring-1 ring-brand/40 text-sm font-semibold text-ink outline-none" />
      <div className="flex items-center gap-1.5 mt-2">
        <button onClick={submit} className="btn btn-primary btn-sm">{t('addList')}</button>
        <button onClick={() => setOpen(false)} className="btn btn-ghost btn-icon h-8 w-8"><X size={16} /></button>
      </div>
    </div>
  );
}

/* ── Board page ────────────────────────────────────────── */
export default function BoardView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, requestCreate, confirm, toast, bump, dataVersion } = useApp();
  const [board, setBoard] = useState(null);
  const [lists, setLists] = useState([]); // [{...list, cards:[...]}]
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [openCard, setOpenCard] = useState(null);
  const [search, setSearch] = useState('');
  const snapshot = useRef(null);

  const load = useCallback(async () => {
    try { const r = await boardsAPI.get(id); setBoard(r.data); setLists(r.data.lists); } catch { setBoard(null); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load, dataVersion]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const persist = (next) => boardsAPI.saveLayout(id, next.map((l) => ({ id: l.id, cards: l.cards.map((c) => c.id) })))
    .then((r) => {
      if (r.data?.errors?.length) { toast(r.data.errors[0], 'error'); load(); }
      else if (board?.project_id) {
        // a task moved in / out of the done list → refresh the done marks and the rest of the app
        const doneIds = (ls) => new Set((ls.find((l) => l.is_done)?.cards || []).filter((c) => c.task_id).map((c) => c.id));
        const a = doneIds(snapshot.current || []); const b = doneIds(next);
        const moved = a.size !== b.size || [...a].some((x) => !b.has(x));
        if (moved) { toast(t('tasksSynced')); bump(); }
      }
    })
    .catch((e) => { toast(errorMessage(e), 'error'); load(); });
  const listOfCard = (cid, ls = lists) => ls.find((l) => l.cards.some((c) => c.id === cid));

  const onDragStart = ({ active: a }) => {
    snapshot.current = lists;
    const type = a.data.current?.type;
    if (type === 'card') { const cid = num(a.id); setActive({ type, card: listOfCard(cid).cards.find((c) => c.id === cid) }); }
    else setActive({ type: 'list', list: lists.find((l) => l.id === num(a.id)) });
  };

  const onDragOver = ({ active: a, over }) => {
    if (!over || a.data.current?.type !== 'card') return;
    const cid = num(a.id);
    const overType = over.data.current?.type;
    setLists((ls) => {
      const from = listOfCard(cid, ls);
      const to = overType === 'card' ? listOfCard(num(over.id), ls) : overType === 'body' ? ls.find((l) => l.id === over.data.current.listId) : overType === 'list' ? ls.find((l) => l.id === num(over.id)) : null;
      if (!from || !to || from.id === to.id) return ls;
      const card = from.cards.find((c) => c.id === cid);
      const idx = overType === 'card' ? to.cards.findIndex((c) => c.id === num(over.id)) : to.cards.length;
      return ls.map((l) => {
        if (l.id === from.id) return { ...l, cards: l.cards.filter((c) => c.id !== cid) };
        if (l.id === to.id) { const cards = [...l.cards]; cards.splice(idx < 0 ? cards.length : idx, 0, { ...card, list_id: to.id }); return { ...l, cards }; }
        return l;
      });
    });
  };

  const onDragEnd = ({ active: a, over }) => {
    setActive(null);
    if (!over) { if (snapshot.current) setLists(snapshot.current); return; }
    let next = lists;
    if (a.data.current?.type === 'list') {
      const ids = lists.map((l) => L(l.id));
      const target = over.data.current?.type === 'list' ? over.id : over.data.current?.type === 'body' ? L(over.data.current.listId) : over.data.current?.type === 'card' ? L(listOfCard(num(over.id)).id) : null;
      if (target && target !== a.id) next = arrayMove(lists, ids.indexOf(a.id), ids.indexOf(target));
    } else {
      const cid = num(a.id);
      const l = listOfCard(cid);
      if (over.data.current?.type === 'card' && l) {
        const oi = l.cards.findIndex((c) => c.id === num(over.id));
        const ai = l.cards.findIndex((c) => c.id === cid);
        if (oi >= 0 && ai !== oi) next = lists.map((x) => (x.id === l.id ? { ...x, cards: arrayMove(x.cards, ai, oi) } : x));
      }
    }
    setLists(next);
    if (JSON.stringify(next.map((l) => [l.id, l.cards.map((c) => c.id)])) !== JSON.stringify((snapshot.current || []).map((l) => [l.id, l.cards.map((c) => c.id)]))) persist(next);
  };

  const patchCard = useEvent(async (card, data) => {
    setLists((ls) => ls.map((l) => ({ ...l, cards: l.cards.map((c) => (c.id === card.id ? { ...c, ...data } : c)) })));
    try {
      const r = await boardsAPI.updateCard(card.id, data);
      setLists((ls) => ls.map((l) => ({ ...l, cards: l.cards.map((c) => (c.id === card.id ? r.data : c)) })));
      setOpenCard((oc) => (oc && oc.id === card.id ? r.data : oc));
      if (card.task_id && ('done' in data || 'title' in data || 'due_date' in data)) bump();
    } catch (e) { toast(errorMessage(e), 'error'); load(); }
  });
  const toggleDone = useEvent((card) => patchCard(card, { done: !card.done }));
  const openCardModal = useEvent((card) => setOpenCard(card));

  const addCard = useEvent(async (list, title, top) => {
    const name = title ?? t('newCard');
    try {
      const r = await boardsAPI.addCard(list.id, name, !!top);
      setLists((ls) => ls.map((l) => (l.id === list.id ? { ...l, cards: top ? [r.data, ...l.cards] : [...l.cards, r.data] } : l)));
      if (top || title === null) setOpenCard(r.data);
      if (board?.project_id) bump();
    } catch (e) { toast(errorMessage(e), 'error'); }
  });
  const renameList = useEvent(async (list, title) => {
    setLists((ls) => ls.map((l) => (l.id === list.id ? { ...l, title } : l)));
    try { await boardsAPI.renameList(list.id, title); } catch (e) { toast(errorMessage(e), 'error'); }
  });
  const deleteList = useEvent(async (list) => {
    if (!(await confirm({ title: t('deleteListQ'), message: t('deleteListMsg', { name: list.title, n: list.cards.length }) }))) return;
    setLists((ls) => ls.filter((l) => l.id !== list.id));
    try { await boardsAPI.deleteList(list.id); } catch (e) { toast(errorMessage(e), 'error'); load(); }
  });
  const addList = async (title) => {
    try { const r = await boardsAPI.addList(id, title); setLists((ls) => [...ls, r.data]); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const setDoneList = useEvent(async (list, on) => {
    try { await boardsAPI.setDoneList(list.id, on); await load(); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  });
  const moveCardTo = (card, list) => {
    const next = lists.map((l) => ({ ...l, cards: l.cards.filter((c) => c.id !== card.id) })).map((l) => (l.id === list.id ? { ...l, cards: [...l.cards, { ...card, list_id: l.id }] } : l));
    snapshot.current = lists; setLists(next); persist(next);
  };
  const cardMenu = useEvent((e, card) => openContextMenu(e, [
    { header: card.title },
    { label: t('open'), icon: Maximize2, onClick: () => setOpenCard(card) },
    { label: card.done ? t('markNotDone') : t('markDone'), icon: Check, onClick: () => toggleDone(card) },
    card.task_id && { label: t('openTask'), icon: ListTodo, onClick: () => nav(`/tasks/${card.task_id}`) },
    'sep', { header: t('moveTo') },
    ...lists.filter((l) => l.id !== card.list_id && !l.cards.some((c) => c.id === card.id)).map((l) => ({ label: l.title, icon: l.is_done ? CheckCircle2 : ArrowRightLeft, onClick: () => moveCardTo(card, l) })),
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: () => deleteCard(card) },
  ]));
  const deleteCard = async (card) => {
    if (!(await confirm({ title: t('deleteCard'), message: card.task_id ? `${card.title} — ${t('deleteCardTask')}` : card.title }))) return;
    setOpenCard(null);
    setLists((ls) => ls.map((l) => ({ ...l, cards: l.cards.filter((c) => c.id !== card.id) })));
    try { await boardsAPI.deleteCard(card.id); if (card.task_id) bump(); } catch (e) { toast(errorMessage(e), 'error'); load(); }
  };
  const star = async () => { setBoard((b) => ({ ...b, starred: !b.starred })); await boardsAPI.update(id, { starred: !board.starred }); };
  const delBoard = async () => {
    if (!(await confirm({ title: t('deleteBoard'), message: t('deleteBoardMsg', { name: board.title }) }))) return;
    await boardsAPI.delete(id); bump(); nav('/boards');
  };

  const q = search.trim().toLowerCase();
  const shown = useMemo(() => (q ? lists.map((l) => ({ ...l, cards: l.cards.filter((c) => c.title.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q) || c.labels.some((x) => (x.text || '').toLowerCase().includes(q))) })) : lists), [lists, q]);

  if (loading) return <Page><div className="skeleton h-12 w-1/3 mb-8" /><div className="flex gap-4"><div className="skeleton w-[290px] h-96 rounded-3xl" /><div className="skeleton w-[290px] h-72 rounded-3xl" /><div className="skeleton w-[290px] h-80 rounded-3xl" /></div></Page>;
  if (!board) return <Page><Empty icon={Kanban} title={t('boardNotFound')} action={<Link to="/boards" className="btn btn-primary">{t('boards')}</Link>} /></Page>;

  const total = lists.reduce((s, l) => s + l.cards.length, 0);
  const cardList = openCard ? lists.find((l) => l.cards.some((c) => c.id === openCard.id)) : null;

  return (
    <div className="h-[calc(100vh-76px-var(--titlebar,0px))] flex flex-col">
      {/* Header */}
      <div className="relative shrink-0 px-5 sm:px-8 lg:px-10 pt-5 pb-5">
        {board.project_cover && board.use_cover !== 0
          ? <img src={assetUrl(board.project_cover)} alt="" className="absolute inset-x-0 top-0 h-44 w-full object-cover opacity-40 dark:opacity-30 pointer-events-none" style={{ maskImage: 'linear-gradient(to bottom, black 30%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black 30%, transparent)' }} />
          : <div className={cn('absolute inset-x-0 top-0 h-40 opacity-[.13] dark:opacity-25 bg-gradient-to-b pointer-events-none', BOARD_COLORS[board.color] || BOARD_COLORS.indigo)} style={{ maskImage: 'linear-gradient(to bottom, black, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, black, transparent)' }} />}
        <div className="relative flex flex-wrap items-center gap-3">
          <Link to="/boards" className="btn btn-ghost btn-icon h-10 w-10"><ArrowLeft size={18} className="rtl:-scale-x-100" /></Link>
          {board.project_cover && board.use_cover !== 0
            ? <img src={assetUrl(board.project_cover)} alt="" className="w-10 h-10 rounded-xl object-cover shadow-soft" />
            : <div className={cn('w-10 h-10 rounded-xl bg-gradient-to-br grid place-items-center text-white shadow-soft', BOARD_COLORS[board.color] || BOARD_COLORS.indigo)}><Kanban size={18} /></div>}
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-[1.7rem] font-extrabold tracking-[-0.03em] text-ink truncate leading-tight">{board.title}</h1>
            <p className="text-xs text-ink-3 flex items-center gap-2">
              {t('nLists', { n: lists.length })} · {t('nCards', { n: total })}
              {board.project_id && <Link to={`/projects/${board.project_id}`} className="inline-flex items-center gap-1 text-brand-ink font-semibold hover:underline"><Briefcase size={12} />{board.project_title}</Link>}
              {board.project_id && <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full bg-ok/10 text-ok font-semibold" title={t('syncedHint')}><RefreshCw size={10} />{t('syncedTasks')}</span>}
            </p>
          </div>
          <button onClick={star} className={cn('btn btn-icon h-9 w-9', board.starred ? 'text-warn' : 'btn-ghost')}><Star size={17} fill={board.starred ? 'currentColor' : 'none'} /></button>
          <div className="ms-auto flex items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder={t('filterCards')} className="w-56 hidden md:block" />
            <button onClick={() => requestCreate('board', { item: board, onSaved: load })} className="btn btn-soft h-10"><Pencil size={15} />{t('edit')}</button>
            <button onClick={delBoard} className="btn btn-danger btn-icon h-10 w-10"><Trash2 size={16} /></button>
          </div>
        </div>
      </div>

      {/* Lists */}
      <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden px-5 sm:px-8 lg:px-10 pb-6">
        <DndContext sensors={sensors} collisionDetection={closestCorners} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setActive(null); if (snapshot.current) setLists(snapshot.current); }}>
          <div className="h-full flex items-start gap-4">
            <SortableContext items={shown.map((l) => L(l.id))} strategy={horizontalListSortingStrategy}>
              {shown.map((l) => (
                <ListColumn key={l.id} list={l} cards={l.cards} filtering={!!q} onOpenCard={openCardModal} onToggleDone={toggleDone} onCardMenu={cardMenu}
                  onAddCard={addCard} onRename={renameList} onDelete={deleteList} onSetDone={setDoneList} linked={!!board.project_id} />
              ))}
            </SortableContext>
            {!q && <AddList onAdd={addList} />}
          </div>
          {createPortal(
            <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(.22,1,.36,1)' }}>
              {active?.type === 'card' && <div className="w-[266px]"><CardFace card={active.card} onOpen={() => {}} onToggleDone={() => {}} dragging /></div>}
              {active?.type === 'list' && (
                <div className="w-[290px] max-h-[70vh] overflow-hidden rounded-[22px] bg-soft dark:bg-[#11161d] ring-1 ring-brand/40 shadow-pop rotate-[1.5deg] p-2.5">
                  <p className="font-display font-bold text-[15px] text-ink px-1 pb-2">{active.list.title}</p>
                  <div className="space-y-2">{active.list.cards.slice(0, 6).map((c) => <CardFace key={c.id} card={c} onOpen={() => {}} onToggleDone={() => {}} />)}</div>
                </div>
              )}
            </DragOverlay>,
            document.body
          )}
        </DndContext>
      </div>

      <CardModal card={openCard} listTitle={cardList?.title} onClose={() => setOpenCard(null)} onPatch={patchCard} onDelete={deleteCard} />
    </div>
  );
}
