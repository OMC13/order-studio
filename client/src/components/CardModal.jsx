import React, { useEffect, useState } from 'react';
import { AlignLeft, CalendarDays, Check, CheckSquare, PaintBucket, Plus, Tag as TagIcon, Trash2, UserRound, X, CreditCard } from 'lucide-react';
import { iconOf, Modal, Popover, SearchSelect, Avatar, Progress } from './ui';
import { clientsAPI } from '../lib/api';
import { cn, daysUntil, toInputDate } from '../lib/utils';
import { useT } from '../context/AppContext';

export const LABEL_COLORS = {
  green: { bg: 'bg-[#22a06b]' },
  yellow: { bg: 'bg-[#d9a400]' },
  orange: { bg: 'bg-[#e56910]' },
  red: { bg: 'bg-[#e2483d]' },
  purple: { bg: 'bg-[#8f7ee7]' },
  blue: { bg: 'bg-[#4c7cf0]' },
  sky: { bg: 'bg-[#2898bd]' },
  pink: { bg: 'bg-[#d75ba8]' },
};

const Section = ({ icon: Icon, title, children, right }) => (
  <div>
    <div className="flex items-center gap-2.5 mb-2.5">
      <Icon size={17} className="text-ink-2" />
      <h4 className="font-display font-bold text-ink flex-1">{title}</h4>
      {right}
    </div>
    <div className="ps-[27px]">{children}</div>
  </div>
);

export default function CardModal({ card, listTitle, onClose, onPatch, onDelete }) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [newItem, setNewItem] = useState('');
  const [clients, setClients] = useState([]);

  useEffect(() => {
    if (!card) return;
    setTitle(card.title); setDesc(card.description || '');
  }, [card?.id]);
  useEffect(() => { if (card && !clients.length) clientsAPI.getAll().then((r) => setClients(r.data)).catch(() => {}); }, [card]);

  if (!card) return <Modal open={false} onClose={onClose} />;

  const labels = card.labels || [];
  const checklist = card.checklist || [];
  const done = checklist.filter((x) => x.done).length;
  const d = card.due_date ? daysUntil(card.due_date) : null;

  const toggleLabel = (color) => {
    const has = labels.find((l) => l.color === color);
    onPatch(card, { labels: has ? labels.filter((l) => l.color !== color) : [...labels, { color, text: '' }] });
  };
  const setLabelText = (color, text) => onPatch(card, { labels: labels.map((l) => (l.color === color ? { ...l, text } : l)) });
  const setChecklist = (list) => onPatch(card, { checklist: list });
  const addItem = () => { if (!newItem.trim()) return; setChecklist([...checklist, { id: Date.now(), text: newItem.trim(), done: false }]); setNewItem(''); };

  return (
    <Modal open={!!card} onClose={() => { if (desc !== (card.description || '')) onPatch(card, { description: desc }); onClose(); }} size="lg">
      <button onClick={() => { if (desc !== (card.description || '')) onPatch(card, { description: desc }); onClose(); }} className="absolute top-4 end-4 z-10 w-9 h-9 rounded-xl grid place-items-center bg-card/80 text-ink-2 hover:text-ink hover:bg-raised"><X size={18} /></button>
      {card.cover && <div className={cn('h-24 -mx-6 sm:-mx-8 rounded-t-3xl', LABEL_COLORS[card.cover]?.bg)} />}
      <div className="pt-6 grid md:grid-cols-[1fr_200px] gap-7">
        <div className="space-y-7 min-w-0">
          <div className="flex items-start gap-3">
            <button onClick={() => onPatch(card, { done: !card.done })} className={cn('mt-1.5 w-6 h-6 rounded-full grid place-items-center shrink-0 transition-all', card.done ? 'bg-ok text-white' : 'ring-2 ring-ink-3/50 hover:ring-ok')}>
              {card.done && <Check size={14} strokeWidth={3} />}
            </button>
            <div className="flex-1 min-w-0">
              <textarea value={title} rows={1} dir="auto" onChange={(e) => setTitle(e.target.value)}
                onBlur={() => { if (title.trim() && title !== card.title) onPatch(card, { title: title.trim() }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                className={cn('w-full bg-transparent font-display text-2xl font-extrabold tracking-tight outline-none resize-none rounded-lg focus:bg-soft px-1 -mx-1', card.done ? 'text-ink-3 line-through' : 'text-ink')} />
              <p className="text-sm text-ink-3 mt-0.5">{t('inList')} <b className="text-ink-2">{listTitle}</b></p>
            </div>
          </div>

          {/* badges row */}
          {(labels.length > 0 || card.due_date || card.client_id) && (
            <div className="flex flex-wrap gap-6">
              {labels.length > 0 && (
                <div><p className="kicker mb-1.5">{t('labels')}</p>
                  <div className="flex flex-wrap gap-1.5">{labels.map((l) => <span key={l.color} className={cn('h-8 min-w-[48px] px-3 rounded-lg text-xs font-bold text-white flex items-center', LABEL_COLORS[l.color]?.bg)}>{l.text}</span>)}</div>
                </div>
              )}
              {card.due_date && (
                <div><p className="kicker mb-1.5">{t('dueDate')}</p>
                  <span className={cn('h-8 px-3 rounded-lg text-sm font-semibold inline-flex items-center gap-2 bg-soft text-ink', card.done ? 'bg-ok/15 text-ok' : d < 0 ? 'bg-bad/15 text-bad' : d <= 1 ? 'bg-warn/15 text-warn' : '')}>
                    <CalendarDays size={14} />{toInputDate(card.due_date)}{card.done ? ` · ${t('done')}` : d < 0 ? ` · ${t('overdue')}` : ''}
                  </span>
                </div>
              )}
              {card.client_id && (
                <div><p className="kicker mb-1.5">{t('client')}</p>
                  <span className="h-8 ps-1 pe-3 rounded-lg bg-soft text-sm font-semibold text-ink inline-flex items-center gap-2"><Avatar src={card.client_photo_url} name={card.client_name} icon={iconOf(card.client_avatar_icon)} size={24} />{card.client_name}</span>
                </div>
              )}
            </div>
          )}

          <Section icon={AlignLeft} title={t('description')}>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => { if (desc !== (card.description || '')) onPatch(card, { description: desc }); }}
              rows={5} dir="auto" placeholder={t('cardDescPh')} className="field" />
          </Section>

          <Section icon={CheckSquare} title={t('checklist')} right={checklist.length > 0 && <span className="text-xs font-bold text-ink-3">{Math.round((done / checklist.length) * 100)}%</span>}>
            {checklist.length > 0 && <Progress value={(done / checklist.length) * 100} barClass={done === checklist.length ? 'bg-ok' : undefined} className="mb-3" />}
            <div className="space-y-1">
              {checklist.map((it) => (
                <div key={it.id} className="group flex items-center gap-3 px-2 py-1.5 -mx-2 rounded-xl hover:bg-soft">
                  <button onClick={() => setChecklist(checklist.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
                    className={cn('w-5 h-5 rounded-md grid place-items-center shrink-0', it.done ? 'bg-ok text-white' : 'ring-2 ring-ink-3/40')}>{it.done && <Check size={12} strokeWidth={3} />}</button>
                  <span dir="auto" className={cn('flex-1 text-sm', it.done ? 'line-through text-ink-3' : 'text-ink')}>{it.text}</span>
                  <button onClick={() => setChecklist(checklist.filter((x) => x.id !== it.id))} className="opacity-0 group-hover:opacity-100 text-ink-3 hover:text-bad"><X size={15} /></button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-2">
              <input value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addItem()} placeholder={t('addItemPh')} className="field h-10" />
              <button onClick={addItem} className="btn btn-soft h-10"><Plus size={15} />{t('add')}</button>
            </div>
          </Section>
        </div>

        {/* side actions */}
        <div className="space-y-2">
          <p className="kicker mb-2">{t('addToCard')}</p>
          <Popover width={250} align="end" wrapClass="flex w-full" trigger={<button className="btn btn-soft w-full justify-start"><TagIcon size={15} />{t('labels')}</button>}>
            <div className="p-1.5 space-y-1.5">
              {Object.entries(LABEL_COLORS).map(([k, c]) => {
                const l = labels.find((x) => x.color === k);
                return (
                  <div key={k} className="flex items-center gap-2">
                    <button onClick={() => toggleLabel(k)} className={cn('w-5 h-5 rounded-md grid place-items-center shrink-0', l ? 'bg-brand text-brand-on' : 'ring-2 ring-ink-3/40')}>{l && <Check size={12} strokeWidth={3} />}</button>
                    {l ? (
                      <input defaultValue={l.text} onBlur={(e) => e.target.value !== l.text && setLabelText(k, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        placeholder={t('labelName')} className={cn('flex-1 h-8 px-2.5 rounded-lg text-xs font-bold text-white placeholder:text-white/70 outline-none', c.bg)} />
                    ) : <button onClick={() => toggleLabel(k)} className={cn('flex-1 h-8 rounded-lg', c.bg)} />}
                  </div>
                );
              })}
            </div>
          </Popover>
          <label className="btn btn-soft w-full justify-start relative cursor-pointer">
            <CalendarDays size={15} />{card.due_date ? toInputDate(card.due_date) : t('dueDate')}
            <input type="date" value={toInputDate(card.due_date)} onChange={(e) => onPatch(card, { due_date: e.target.value || null })} className="absolute inset-0 opacity-0 cursor-pointer" />
          </label>
          {card.due_date && <button onClick={() => onPatch(card, { due_date: null })} className="btn btn-ghost btn-sm w-full justify-start"><X size={13} />{t('removeDate')}</button>}
          <div className="w-full">
            <SearchSelect value={card.client_id || ''} onChange={(v) => onPatch(card, { client_id: v || null })} placeholder={t('client')} width={260}
              options={[{ value: '', label: t('noClient') }, ...clients.map((c) => ({ value: c.id, label: c.full_name, photo: c.photo_url, icon: c.avatar_icon }))]}
              renderValue={(o) => <><UserRound size={15} className="text-ink-2" /><span className="truncate">{o.value ? o.label : t('client')}</span></>}
              renderOption={(o) => <span className="flex items-center gap-2">{o.value ? <Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={22} /> : <UserRound size={16} />}{o.label}</span>} />
          </div>
          <Popover width={210} align="end" wrapClass="flex w-full" trigger={<button className="btn btn-soft w-full justify-start"><PaintBucket size={15} />{t('cover')}</button>}>
            {(close) => (
              <div className="p-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {Object.entries(LABEL_COLORS).map(([k, c]) => <button key={k} onClick={() => { onPatch(card, { cover: k }); close(); }} className={cn('h-9 rounded-lg', c.bg, card.cover === k && 'ring-2 ring-brand ring-offset-2 ring-offset-card')} />)}
                </div>
                {card.cover && <button onClick={() => { onPatch(card, { cover: null }); close(); }} className="btn btn-ghost btn-sm w-full mt-2">{t('removeCover')}</button>}
              </div>
            )}
          </Popover>
          <div className="h-px bg-line/70 my-3" />
          <button onClick={() => onPatch(card, { done: !card.done })} className={cn('btn w-full justify-start', card.done ? 'bg-ok/15 text-ok' : 'btn-soft')}><Check size={15} />{card.done ? t('markIncomplete') : t('markComplete')}</button>
          <button onClick={() => onDelete(card)} className="btn btn-danger w-full justify-start"><Trash2 size={15} />{t('delete')}</button>
        </div>
      </div>
    </Modal>
  );
}
