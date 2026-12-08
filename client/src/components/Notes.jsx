import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AtSign, Briefcase, Check, ListTodo, Loader2, Palette, Pencil, Pin, PinOff, Star, StickyNote, Trash2, X, Copy, Maximize2 } from 'lucide-react';
import { openContextMenu } from './ContextMenu';
import { iconOf, Avatar, Modal, Popover, MenuLabel } from './ui';
import { notesAPI, clientsAPI, projectsAPI, tasksAPI, errorMessage } from '../lib/api';
import { cn, parseDate } from '../lib/utils';
import { useEvent } from '../lib/hooks';
import { useApp, useT, useLang } from '../context/AppContext';

/* ── Colours ─────────────────────────────────────────────── */
export const NOTE_COLORS = {
  default: { card: 'bg-card', dot: 'bg-card ring-2 ring-line' },
  yellow: { card: 'bg-amber-50 dark:bg-amber-300/[.08]', dot: 'bg-amber-300' },
  rose: { card: 'bg-rose-50 dark:bg-rose-400/[.09]', dot: 'bg-rose-300' },
  sky: { card: 'bg-sky-100/60 dark:bg-sky-400/[.09]', dot: 'bg-sky-300' },
  mint: { card: 'bg-emerald-50 dark:bg-emerald-400/[.08]', dot: 'bg-emerald-300' },
  violet: { card: 'bg-purple-100/70 dark:bg-purple-400/[.10]', dot: 'bg-purple-300' },
};

/* ── Things you can tag (cached, refreshed when data changes) ─ */
let cache = { at: -1, items: [] };
function useTaggables() {
  const { dataVersion } = useApp();
  const [items, setItems] = useState(cache.items);
  useEffect(() => {
    if (cache.at === dataVersion && cache.items.length) return;
    Promise.all([clientsAPI.getAll(), projectsAPI.getAll(), tasksAPI.getAll()]).then(([c, p, t]) => {
      const list = [
        ...c.data.map((x) => ({ kind: 'client', id: x.id, label: x.full_name, sub: x.company_name, photo: x.photo_url, icon: x.avatar_icon })),
        ...p.data.map((x) => ({ kind: 'project', id: x.id, label: x.title, sub: x.client_name, photo: x.client_photo_url, icon: x.client_avatar_icon, client_id: x.client_id })),
        ...t.data.filter((x) => !x.completed).map((x) => ({ kind: 'task', id: x.id, label: x.title, sub: x.project_title })),
      ];
      cache = { at: dataVersion, items: list };
      setItems(list);
    }).catch(() => {});
  }, [dataVersion]);
  return items;
}

const KindIcon = ({ kind, size = 12 }) => (kind === 'project' ? <Briefcase size={size} /> : kind === 'task' ? <ListTodo size={size} /> : <AtSign size={size} />);

export function TagChip({ tag, onRemove, onClick, size = 'md' }) {
  const sm = size === 'sm';
  return (
    <span onClick={onClick} className={cn('inline-flex items-center gap-1.5 rounded-full bg-raised/80 dark:bg-raised text-ink font-semibold max-w-full transition-colors',
      sm ? 'h-6 ps-0.5 pe-2 text-[11px]' : 'h-7 ps-1 pe-2.5 text-xs', onClick && 'cursor-pointer hover:bg-brand-soft hover:text-brand-ink')}>
      {tag.kind === 'client' || (tag.kind === 'project' && tag.photo)
        ? <Avatar src={tag.photo} icon={tag.kind === 'client' ? iconOf(tag.icon) : undefined} name={tag.kind === 'client' ? tag.label : tag.sub || tag.label} size={sm ? 20 : 22} />
        : <span className={cn('rounded-full bg-card grid place-items-center text-brand-ink', sm ? 'w-5 h-5' : 'w-[22px] h-[22px]')}><KindIcon kind={tag.kind} size={11} /></span>}
      {tag.kind !== 'client' && <span className="text-ink-3 -me-0.5"><KindIcon kind={tag.kind} size={10} /></span>}
      <span className={cn('truncate', tag.done && 'line-through text-ink-3')}>{tag.label}</span>
      {onRemove && <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="-me-1 w-4 h-4 rounded-full grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><X size={11} /></button>}
    </span>
  );
}

/* ── Composer: textarea with @mentions, colour, important, pin ─ */
export function NoteComposer({ note, initialTags = [], onSaved, onCancel, autoFocus, compact }) {
  const t = useT();
  const { toast, bump } = useApp();
  const items = useTaggables();
  const [content, setContent] = useState(note?.content || '');
  const [tags, setTags] = useState(note?.tags || initialTags);
  const [color, setColor] = useState(note?.color || 'default');
  const [important, setImportant] = useState(!!note?.important);
  const [pinned, setPinned] = useState(!!note?.pinned);
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(!!autoFocus || !!note);
  const [mention, setMention] = useState(null); // { query, start }
  const [mIdx, setMIdx] = useState(0);
  const ta = useRef(null);
  const caret = useRef(null);
  useLayoutEffect(() => {
    if (caret.current !== null && ta.current) { ta.current.focus(); ta.current.setSelectionRange(caret.current, caret.current); caret.current = null; }
  }, [content]);

  // auto-grow textarea
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 420) + 'px'; } }, [content, focused]);

  const matches = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    const taken = new Set(tags.map((x) => `${x.kind}:${x.id}`));
    return items.filter((x) => !taken.has(`${x.kind}:${x.id}`) && (!q || x.label.toLowerCase().includes(q) || (x.sub || '').toLowerCase().includes(q))).slice(0, 8);
  }, [mention, items, tags]);

  const detect = (value, caret) => {
    const before = value.slice(0, caret);
    const m = /(^|\s)@([^\s@]{0,40})$/.exec(before);
    if (m) { setMention({ query: m[2], start: caret - m[2].length - 1 }); setMIdx(0); } else setMention(null);
  };

  const addTag = (item) => {
    setTags((ts) => [...ts, item]);
    if (mention) {
      // replace "@query" with the tagged name, keep typing right after it
      const end = ta.current?.selectionStart ?? content.length;
      const insert = `${item.label} `;
      const next = content.slice(0, mention.start) + insert + content.slice(end).replace(/^ /, '');
      caret.current = mention.start + insert.length;
      setContent(next);
      setMention(null);
    }
  };

  const reset = () => { setContent(''); setTags(initialTags); setColor('default'); setImportant(false); setPinned(false); setFocused(!!autoFocus); };

  const save = async () => {
    if (!content.trim() && !tags.length) return;
    setSaving(true);
    try {
      const payload = { content: content.trim(), tags: tags.map(({ kind, id }) => ({ kind, id })), color, important, pinned };
      const res = note ? await notesAPI.update(note.id, payload) : await notesAPI.create(payload);
      toast(note ? t('noteUpdated') : t('noteSaved'));
      bump();
      onSaved?.(res.data);
      if (!note) reset();
    } catch (e) { toast(errorMessage(e), 'error'); } finally { setSaving(false); }
  };

  const onKey = (e) => {
    if (mention && matches.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMIdx((i) => (i + 1) % matches.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMIdx((i) => (i - 1 + matches.length) % matches.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); addTag(matches[mIdx]); return; }
    }
    if (e.key === 'Escape') { if (mention) setMention(null); else onCancel?.(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
  };

  const open = focused || content || tags.length;

  return (
    <div className={cn('relative rounded-3xl transition-all duration-300', NOTE_COLORS[color].card, !note && 'shadow-soft dark:ring-1 dark:ring-line/60', important && 'ring-2 ring-warn/60')}>
      <div className="px-5 pt-4">
        <textarea ref={ta} autoFocus={autoFocus} value={content} rows={open ? 3 : 1}
          onFocus={() => setFocused(true)}
          onChange={(e) => { setContent(e.target.value); detect(e.target.value, e.target.selectionStart); }}
          onClick={(e) => detect(e.target.value, e.target.selectionStart)}
          onKeyDown={onKey} dir="auto"
          placeholder={t('notePlaceholder')}
          className={cn('w-full bg-transparent outline-none resize-none text-ink placeholder:text-ink-3 leading-relaxed', compact ? 'text-sm' : 'text-[15px]')} />
        {/* mention dropdown */}
        <AnimatePresence>
          {mention && matches.length > 0 && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
              className="absolute z-30 start-4 end-4 mt-1 glass rounded-2xl shadow-pop ring-1 ring-line/60 p-1.5 max-h-72 overflow-y-auto">
              <p className="kicker px-2.5 pt-1.5 pb-1">{t('tagSomething')}</p>
              {matches.map((m, i) => (
                <button key={`${m.kind}${m.id}`} type="button" onMouseDown={(e) => { e.preventDefault(); addTag(m); }} onMouseMove={() => setMIdx(i)}
                  className={cn('w-full flex items-center gap-2.5 px-2.5 h-11 rounded-xl text-start', i === mIdx && 'bg-brand-soft')}>
                  {m.kind === 'client' ? <Avatar src={m.photo} icon={iconOf(m.icon)} name={m.label} size={28} /> : <span className="w-7 h-7 rounded-lg bg-soft grid place-items-center text-brand-ink"><KindIcon kind={m.kind} size={14} /></span>}
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate">{m.label}</span>{m.sub && <span className="block text-[11px] text-ink-3 truncate">{m.sub}</span>}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-3">{t(m.kind)}</span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-5 pb-1 pt-2">
          {tags.map((tag) => <TagChip key={`${tag.kind}${tag.id}`} tag={tag} onRemove={() => setTags((ts) => ts.filter((x) => !(x.kind === tag.kind && x.id === tag.id)))} />)}
        </div>
      )}
      {open ? (
        <div className="flex items-center gap-1 px-3 py-2.5 mt-1">
          <TagPicker items={items} tags={tags} onPick={addTag} />
          <button type="button" title={t('markImportant')} onClick={() => setImportant(!important)}
            className={cn('btn btn-icon h-9 w-9', important ? 'bg-warn/15 text-warn' : 'btn-ghost')}><Star size={17} fill={important ? 'currentColor' : 'none'} /></button>
          <button type="button" title={pinned ? t('unpin') : t('pin')} onClick={() => setPinned(!pinned)}
            className={cn('btn btn-icon h-9 w-9', pinned ? 'bg-brand-soft text-brand-ink' : 'btn-ghost')}><Pin size={16} fill={pinned ? 'currentColor' : 'none'} /></button>
          <ColorPicker value={color} onChange={setColor} />
          <span className="hidden sm:block text-[11px] text-ink-3 ms-2">{t('noteHint')}</span>
          <div className="ms-auto flex items-center gap-2">
            {(onCancel || (!note && (content || tags.length))) && <button type="button" onClick={() => { if (!note) reset(); onCancel?.(); }} className="btn btn-ghost btn-sm">{t('cancel')}</button>}
            <button type="button" disabled={saving || (!content.trim() && !tags.length)} onClick={save} className="btn btn-primary btn-sm h-9 px-4">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}{note ? t('save') : t('addNote')}
            </button>
          </div>
        </div>
      ) : <div className="h-3" />}
    </div>
  );
}

function TagPicker({ items, tags, onPick }) {
  const t = useT();
  const [q, setQ] = useState('');
  const taken = new Set(tags.map((x) => `${x.kind}:${x.id}`));
  const list = items.filter((x) => !taken.has(`${x.kind}:${x.id}`) && (!q || x.label.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
  return (
    <Popover width={300} trigger={<button type="button" title={t('tag')} className="btn btn-ghost btn-icon h-9 w-9"><AtSign size={17} /></button>}>
      {(close) => (
        <div>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchToTag')} className="w-full h-9 px-3 mb-1.5 rounded-xl bg-soft text-sm outline-none text-ink placeholder:text-ink-3" />
          {['client', 'project', 'task'].map((k) => {
            const g = list.filter((x) => x.kind === k);
            if (!g.length) return null;
            return (
              <div key={k}>
                <MenuLabel>{t(`${k}s`)}</MenuLabel>
                {g.map((m) => (
                  <button key={m.id} type="button" onClick={() => { onPick(m); close(); setQ(''); }} className="w-full flex items-center gap-2.5 px-2.5 h-10 rounded-xl hover:bg-raised/70 text-start">
                    {k === 'client' ? <Avatar src={m.photo} icon={iconOf(m.icon)} name={m.label} size={24} /> : <span className="w-6 h-6 rounded-md bg-soft grid place-items-center text-brand-ink"><KindIcon kind={k} size={12} /></span>}
                    <span className="flex-1 min-w-0 text-[13px] font-medium text-ink truncate">{m.label}</span>
                  </button>
                ))}
              </div>
            );
          })}
          {!list.length && <p className="text-xs text-ink-3 text-center py-4">{t('noResults')}</p>}
        </div>
      )}
    </Popover>
  );
}

function ColorPicker({ value, onChange }) {
  const t = useT();
  return (
    <Popover width={196} trigger={<button type="button" title={t('color')} className="btn btn-ghost btn-icon h-9 w-9"><Palette size={17} /></button>}>
      {(close) => (
        <div className="flex flex-wrap gap-2 p-1.5">
          {Object.entries(NOTE_COLORS).map(([k, c]) => (
            <button key={k} type="button" onClick={() => { onChange(k); close(); }} className={cn('w-7 h-7 rounded-full grid place-items-center transition-transform hover:scale-110', c.dot, value === k && 'ring-2 ring-brand ring-offset-2 ring-offset-card')}>
              {value === k && <Check size={13} className="text-ink" />}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

/* ── Note card ───────────────────────────────────────────── */
const relTime = (d, t, lang) => {
  const dt = parseDate(d);
  if (!dt) return '';
  const s = (Date.now() - dt.getTime()) / 1000;
  if (s < 60) return t('justNow');
  if (s < 3600) return t('minutesAgo', { n: Math.floor(s / 60) });
  if (s < 86400) return t('hoursAgo', { n: Math.floor(s / 3600) });
  if (s < 86400 * 7) return t('daysAgo', { n: Math.floor(s / 86400) });
  return dt.toLocaleDateString(lang === 'ar' ? 'ar-TN' : lang === 'fr' ? 'fr-FR' : 'en-US', { month: 'short', day: 'numeric' });
};

// make links clickable
const linkify = (text) => text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
  /^https?:\/\//.test(part) ? <a key={i} href={part} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-brand-ink underline underline-offset-2 break-all">{part}</a> : part);

// Sticky-note grid: every note is the same square size
export const NOTE_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-5';

export const NoteCard = React.memo(function NoteCard({ note: n, onEdit, onPatch, onDelete, onOpen, compact }) {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const go = (tag) => nav(tag.kind === 'client' ? `/clients/${tag.id}` : tag.kind === 'project' ? `/projects/${tag.id}` : `/tasks/${tag.id}`);
  const menu = (e) => openContextMenu(e, [
    { header: (n.content || '').slice(0, 40) || t('note') },
    { label: t('open'), icon: Maximize2, onClick: () => (onOpen || onEdit)(n) },
    { label: t('edit'), icon: Pencil, onClick: () => onEdit(n) },
    { label: n.important ? t('unmarkImportant') : t('markImportant'), icon: Star, onClick: () => onPatch(n, { important: !n.important }) },
    { label: n.pinned ? t('unpin') : t('pin'), icon: n.pinned ? PinOff : Pin, onClick: () => onPatch(n, { pinned: !n.pinned }) },
    { label: t('copyText'), icon: Copy, onClick: () => navigator.clipboard?.writeText(n.content || '') },
    'sep',
    ...Object.keys(NOTE_COLORS).map((c) => ({ label: t(`color_${c}`), icon: () => <span className={cn('w-3.5 h-3.5 rounded-full', NOTE_COLORS[c].dot)} />, onClick: () => onPatch(n, { color: c }) })),
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: () => onDelete(n) },
  ]);
  return (
    <div onClick={() => (onOpen || onEdit)(n)} onContextMenu={menu}
      className={cn('sticky-note group relative aspect-square flex flex-col rounded-md p-4 pt-5 cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:rotate-[-0.6deg]',
        NOTE_COLORS[n.color]?.card || 'bg-card', n.color === 'default' && 'dark:ring-1 dark:ring-line/60', n.important && 'ring-2 ring-warn/60')}>
      <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-4 rounded-[2px] bg-white/60 dark:bg-white/10 rotate-[-2deg] shadow-sm pointer-events-none" />
      {(n.important || n.pinned) && <div className="absolute top-2.5 end-2.5 flex items-center gap-1.5">
        {n.pinned && <Pin size={13} className="text-brand-ink" fill="currentColor" />}
        {n.important && <Star size={13} className="text-warn" fill="currentColor" />}
      </div>}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        {n.content && <p dir="auto" className={cn('text-ink whitespace-pre-wrap break-words leading-relaxed', compact ? 'text-[13px] line-clamp-6' : 'text-[14px] line-clamp-[7]')}>{linkify(n.content)}</p>}
      </div>
      {n.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2 max-h-[52px] overflow-hidden" onClick={(e) => e.stopPropagation()}>
          {n.tags.slice(0, 4).map((tag) => <TagChip key={`${tag.kind}${tag.id}`} tag={tag} size="sm" onClick={() => go(tag)} />)}
          {n.tags.length > 4 && <span className="h-6 px-1.5 text-[11px] font-bold text-ink-3 grid place-items-center">+{n.tags.length - 4}</span>}
        </div>
      )}
      <div className="flex items-center justify-between mt-2 h-7">
        <span className="text-[11px] text-ink-3">{relTime(n.updated_at, t, lang)}</span>
        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
          <button title={t('markImportant')} onClick={() => onPatch(n, { important: !n.important })} className={cn('w-7 h-7 rounded-md grid place-items-center hover:bg-black/5 dark:hover:bg-white/10', n.important ? 'text-warn' : 'text-ink-3')}><Star size={14} fill={n.important ? 'currentColor' : 'none'} /></button>
          <button title={t('edit')} onClick={() => onEdit(n)} className="w-7 h-7 rounded-md grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-black/5 dark:hover:bg-white/10"><Pencil size={13} /></button>
          <button title={t('delete')} onClick={() => onDelete(n)} className="w-7 h-7 rounded-md grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={13} /></button>
        </div>
      </div>
    </div>
  );
});

/* ── Full view of one note (click on a sticky note) ───────────── */
export function NoteView({ open, note, onClose }) {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const actions = useNoteActions();
  const [n, setN] = useState(note);
  useEffect(() => { if (note) setN(note); }, [note]);
  if (!n) return null;
  const patch = (data) => { setN((x) => ({ ...x, ...data })); actions.patch(n, data); };
  const go = (tag) => { onClose(); nav(tag.kind === 'client' ? `/clients/${tag.id}` : tag.kind === 'project' ? `/projects/${tag.id}` : `/tasks/${tag.id}`); };
  const fmt = (d) => { const x = parseDate(d); return x ? x.toLocaleString(lang === 'ar' ? 'ar-TN' : lang === 'fr' ? 'fr-FR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
  return (
    <Modal open={open} onClose={onClose} size="md" className={cn('overflow-hidden', NOTE_COLORS[n.color]?.card)}>
      <div className="pt-6 relative">
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          {n.important && <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-warn/15 text-warn text-[10px] font-bold uppercase tracking-[0.1em]"><Star size={11} fill="currentColor" />{t('important')}</span>}
          {n.pinned && <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-brand-soft text-brand-ink text-[10px] font-bold uppercase tracking-[0.1em]"><Pin size={11} fill="currentColor" />{t('pinned')}</span>}
          <span className="text-[12px] text-ink-3 ms-auto">{t('createdOn', { d: fmt(n.created_at) })}{n.updated_at !== n.created_at && ` · ${t('updatedOn', { d: fmt(n.updated_at) })}`}</span>
        </div>
        <p dir="auto" className="text-ink text-[16px] whitespace-pre-wrap break-words leading-relaxed max-h-[52vh] overflow-y-auto">{linkify(n.content || '')}</p>
        {n.tags.length > 0 && (
          <div className="mt-6">
            <p className="kicker mb-2">{t('tagged')}</p>
            <div className="flex flex-wrap gap-1.5">{n.tags.map((tag) => <TagChip key={`${tag.kind}${tag.id}`} tag={tag} onClick={() => go(tag)} />)}</div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-7 pt-5 border-t border-line/50">
          <div className="flex items-center gap-1.5 me-2">
            {Object.keys(NOTE_COLORS).map((c) => <button key={c} title={t(`color_${c}`)} onClick={() => patch({ color: c })} className={cn('w-6 h-6 rounded-full transition-transform hover:scale-110', NOTE_COLORS[c].dot, n.color === c && 'ring-2 ring-offset-2 ring-brand ring-offset-card')} />)}
          </div>
          <button onClick={() => patch({ important: !n.important })} className={cn('btn btn-sm', n.important ? 'btn-primary' : 'btn-soft')}><Star size={13} fill={n.important ? 'currentColor' : 'none'} />{t('important')}</button>
          <button onClick={() => patch({ pinned: !n.pinned })} className={cn('btn btn-sm', n.pinned ? 'btn-primary' : 'btn-soft')}><Pin size={13} />{n.pinned ? t('unpin') : t('pin')}</button>
          <button onClick={() => navigator.clipboard?.writeText(n.content || '')} className="btn btn-soft btn-sm"><Copy size={13} />{t('copyText')}</button>
          <span className="flex-1" />
          <button onClick={() => { onClose(); actions.remove(n); }} className="btn btn-ghost btn-sm text-bad"><Trash2 size={13} />{t('delete')}</button>
          <button onClick={() => { onClose(); actions.edit(n); }} className="btn btn-primary btn-sm"><Pencil size={13} />{t('edit')}</button>
        </div>
      </div>
    </Modal>
  );
}

/* ── Modal used for editing (and for "New note" from anywhere) ─ */
export function NoteModal({ open, note, initialTags, onClose, onSaved }) {
  const t = useT();
  return (
    <Modal open={open} onClose={onClose} icon={StickyNote} title={note ? t('editNote') : t('newNote')} subtitle={t('noteModalSub')}>
      {open && <div className="pt-2"><NoteComposer note={note} initialTags={initialTags} autoFocus onCancel={onClose} onSaved={(n) => { onSaved?.(n); onClose(); }} /></div>}
    </Modal>
  );
}

/* Hook shared by every screen that lists notes */
export function useNoteActions() {
  const { t, toast, confirm, bump, requestCreate } = useApp();
  const edit = useEvent((n) => requestCreate('note', { item: n }));
  const open = useEvent((n) => requestCreate('noteView', { item: n }));
  const patch = useEvent(async (n, data) => { try { await notesAPI.update(n.id, data); bump(); } catch (e) { toast(errorMessage(e), 'error'); } });
  const remove = useEvent(async (n) => {
    if (!(await confirm({ title: t('deleteNote'), message: (n.content || '').slice(0, 80) }))) return;
    try { await notesAPI.delete(n.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  });
  return { edit, open, patch, remove };
}
