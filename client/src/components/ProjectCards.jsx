import React from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, CalendarDays, CheckCircle2, Clock, Pencil, Trash2, Briefcase } from 'lucide-react';
import { iconOf, Avatar, Progress, StatusBadge, Tag, SelectTick } from './ui';
import { getProjectTypeIcon } from '../lib/projectTypes';
import { PRIORITY_TONE, toneOf } from '../lib/constants';
import { assetUrl, cn, daysUntil, fmtShort, money } from '../lib/utils';
import { useT } from '../context/AppContext';

export function DueLabel({ date, done, className }) {
  const t = useT();
  if (!date) return <span className={cn('text-ink-3', className)}>{t('noDeadline')}</span>;
  const d = daysUntil(date);
  if (done) return <span className={cn('text-ink-2', className)}>{fmtShort(date)}</span>;
  if (d < 0) return <span className={cn('text-bad font-semibold', className)}>{t('overdueBy', { n: -d })}</span>;
  if (d === 0) return <span className={cn('text-warn font-semibold', className)}>{t('dueToday')}</span>;
  if (d <= 7) return <span className={cn('text-ink font-semibold', className)}>{t('dueIn', { n: d })}</span>;
  return <span className={cn('text-ink-2', className)}>{fmtShort(date)}</span>;
}

const Actions = ({ onEdit, onDelete, className }) => {
  const t = useT();
  return (
    <div className={cn('flex items-center gap-1', className)} onPointerDown={(e) => e.stopPropagation()}>
      <button title={t('edit')} onClick={(e) => { e.stopPropagation(); onEdit(); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-2 hover:text-brand-ink hover:bg-brand-soft transition-colors"><Pencil size={15} /></button>
      <button title={t('delete')} onClick={(e) => { e.stopPropagation(); onDelete(); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-2 hover:text-bad hover:bg-bad/10 transition-colors"><Trash2 size={15} /></button>
    </div>
  );
};

const TypeTile = ({ type, size = 44, className }) => {
  const Icon = getProjectTypeIcon(type) || Briefcase;
  return (
    <div style={{ width: size, height: size }} className={cn('rounded-2xl bg-brand-soft text-brand-ink grid place-items-center shrink-0 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3', className)}>
      <Icon size={size * 0.45} />
    </div>
  );
};

const progressBar = (p) => (p.status === 'Completed' ? 'bg-ok' : p.status === 'Canceled' ? 'bg-bad/60' : p.status === 'Postponed' ? 'bg-warn' : undefined);

/* ── Grid card ─────────────────────────────────────────────── */
export const ProjectCard = React.memo(function ProjectCard({ project: p, onOpen, onEdit, onDelete, selecting, selected, overlay }) {
  const t = useT();
  const prio = p.priority || 'Medium';
  return (
    <div onClick={(e) => onOpen(p, e)}
      className={cn('group relative h-full flex flex-col surface overflow-hidden cursor-pointer select-none',
        !overlay && 'surface-hover', selecting && !selected && 'opacity-60 scale-[.98]', selected && 'ring-2 ring-brand ring-offset-2 ring-offset-canvas')}>
      {p.image_url ? (
        <div className="relative h-44 overflow-hidden">
          <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" draggable={false} className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/0 to-black/10" />
          <div className="absolute top-3 start-3"><StatusBadge value={p.status} label={t(p.status)} className="glass !text-ink" /></div>
        </div>
      ) : (
        <div className="flex items-start justify-between px-6 pt-6">
          <TypeTile type={p.type} />
          <StatusBadge value={p.status} label={t(p.status)} />
        </div>
      )}
      <div className="flex-1 flex flex-col px-6 pt-5 pb-5">
        <div className="flex items-center gap-2 mb-2.5">
          <Tag tone={PRIORITY_TONE[prio]}>{t(prio.toLowerCase())}</Tag>
          {p.type && <span className="text-[11px] text-ink-3 font-medium truncate">{p.type}</span>}
        </div>
        <h3 className="font-display text-[1.2rem] font-extrabold tracking-tight leading-snug text-ink group-hover:text-brand-ink transition-colors line-clamp-2">{p.title}</h3>
        {p.description && <p className="text-[13px] text-ink-2 mt-1.5 leading-relaxed line-clamp-2">{p.description}</p>}
        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between mb-2">
            <span className="kicker">{t('progress')}</span>
            <span className="text-xs font-bold text-ink">{p.progress || 0}%</span>
          </div>
          <Progress value={p.progress || 0} barClass={progressBar(p)} />
          <div className="flex items-center justify-between mt-2 text-[11px] text-ink-3">
            <span>{t('tasksOf', { a: p.completedTasks || 0, b: p.totalTasks || 0 })}</span>
            <span className="flex items-center gap-1"><Clock size={12} /><DueLabel date={p.deadline} done={p.status === 'Completed'} /></span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 px-6 py-3.5 bg-soft/60">
        <Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={28} />
        <span className="text-[13px] font-medium text-ink-2 truncate flex-1">{p.client_name}</span>
        <span className="relative">
          <span className={cn('font-display font-bold text-ink text-sm transition-all duration-200', !selecting && !overlay && 'group-hover:opacity-0 group-hover:-translate-y-1')}>{money(p.price)}</span>
          {!selecting && !overlay && (
            <Actions onEdit={() => onEdit(p)} onDelete={() => onDelete(p)} className="absolute -end-1.5 top-1/2 -translate-y-1/2 opacity-0 translate-y-0 group-hover:opacity-100 transition-all duration-200" />
          )}
        </span>
      </div>
      <AnimatePresence>{selecting && <div className="absolute top-3 end-3"><SelectTick on={selected} /></div>}</AnimatePresence>
    </div>
  );
});

/* ── Compact card ──────────────────────────────────────────── */
export const ProjectCompact = React.memo(function ProjectCompact({ project: p, onOpen, onEdit, onDelete, selecting, selected, overlay }) {
  const t = useT();
  return (
    <div onClick={(e) => onOpen(p, e)}
      className={cn('group relative surface p-4 cursor-pointer select-none h-full flex flex-col', !overlay && 'surface-hover',
        selecting && !selected && 'opacity-60', selected && 'ring-2 ring-brand ring-offset-2 ring-offset-canvas')}>
      <div className="flex items-center gap-3">
        {p.image_url ? <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" draggable={false} className="w-11 h-11 rounded-xl object-cover" /> : <TypeTile type={p.type} size={44} />}
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-bold text-[15px] text-ink truncate group-hover:text-brand-ink transition-colors">{p.title}</h3>
          <p className="text-xs text-ink-3 truncate">{p.client_name}</p>
        </div>
        {selecting ? <SelectTick on={selected} /> : <span className={cn('w-2.5 h-2.5 rounded-full', toneOf(p.status).dot)} title={t(p.status)} />}
      </div>
      <Progress value={p.progress || 0} className="mt-4" barClass={progressBar(p)} height="h-1" />
      <div className="flex items-center justify-between mt-2.5 text-[11px]">
        <span className="text-ink-3">{p.progress || 0}% · <DueLabel date={p.deadline} done={p.status === 'Completed'} /></span>
        <span className="font-bold text-ink">{money(p.price)}</span>
      </div>
      {!selecting && !overlay && <Actions onEdit={() => onEdit(p)} onDelete={() => onDelete(p)} className="absolute top-2 end-2 opacity-0 group-hover:opacity-100 transition-opacity glass rounded-xl" />}
    </div>
  );
});

/* ── List row ──────────────────────────────────────────────── */
export const ProjectRow = React.memo(function ProjectRow({ project: p, onOpen, onEdit, onDelete, selecting, selected, overlay }) {
  const t = useT();
  return (
    <div onClick={(e) => onOpen(p, e)}
      className={cn('group relative grid grid-cols-[auto_minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_auto] md:grid-cols-[auto_minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_110px_100px_auto] items-center gap-4 px-4 py-3 rounded-2xl bg-card cursor-pointer select-none transition-all duration-200',
        !overlay && 'hover:shadow-lift hover:-translate-y-px dark:hover:ring-1 dark:hover:ring-brand/30', selected && 'ring-2 ring-brand', selecting && !selected && 'opacity-60')}>
      {selecting ? <SelectTick on={selected} /> : p.image_url ? <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" draggable={false} className="w-11 h-11 rounded-xl object-cover" /> : <TypeTile type={p.type} size={44} />}
      <div className="min-w-0">
        <p className="font-display font-bold text-ink truncate group-hover:text-brand-ink transition-colors">{p.title}</p>
        <p className="text-xs text-ink-3 truncate">{p.type || '—'}</p>
      </div>
      <div className="flex items-center gap-2 min-w-0"><Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={24} /><span className="text-[13px] text-ink-2 truncate">{p.client_name}</span></div>
      <div className="min-w-0">
        <div className="flex justify-between text-[11px] mb-1"><span className="text-ink-3">{p.completedTasks || 0}/{p.totalTasks || 0}</span><span className="font-bold text-ink">{p.progress || 0}%</span></div>
        <Progress value={p.progress || 0} height="h-1" barClass={progressBar(p)} />
      </div>
      <span className="hidden md:block text-xs"><DueLabel date={p.deadline} done={p.status === 'Completed'} /></span>
      <span className="hidden md:block font-display font-bold text-sm text-ink text-end">{money(p.price)}</span>
      <div className="flex items-center gap-2 justify-end">
        <StatusBadge value={p.status} label={t(p.status)} />
        {!selecting && !overlay && <Actions onEdit={() => onEdit(p)} onDelete={() => onDelete(p)} className="opacity-0 group-hover:opacity-100 transition-opacity" />}
      </div>
    </div>
  );
});

/* ── Featured hero card (first active project) ─────────────── */
export function FeaturedProject({ project: p, onOpen }) {
  const t = useT();
  if (!p) return null;
  const d = daysUntil(p.deadline);
  return (
    <motion.div whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} onClick={(e) => onOpen(p, e)}
      className="relative overflow-hidden rounded-3xl hero-gradient text-white p-7 sm:p-8 cursor-pointer shadow-glow group min-h-[260px] flex flex-col">
      {p.image_url && <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-luminosity transition-transform duration-[1.2s] group-hover:scale-105" />}
      <div className="absolute -bottom-24 -end-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
      <div className="relative flex items-center gap-2">
        <span className="h-6 px-2.5 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-[0.14em] flex items-center">{t('spotlight')}</span>
        {p.priority === 'High' && <span className="h-6 px-2.5 rounded-full bg-white text-[#2a1fb0] text-[10px] font-bold uppercase tracking-[0.14em] flex items-center">{t('highPriority')}</span>}
      </div>
      <h3 className="relative font-display text-3xl sm:text-[2.2rem] font-extrabold tracking-[-0.03em] leading-tight mt-5 max-w-xl">{p.title}</h3>
      {p.description && <p className="relative text-white/75 mt-2 max-w-lg line-clamp-2 text-[15px]">{p.description}</p>}
      <div className="relative mt-auto pt-7">
        <div className="flex justify-between text-sm mb-2"><span className="text-white/80">{t('projectProgress')}</span><span className="font-bold">{p.progress || 0}%</span></div>
        <div className="h-2 rounded-full bg-white/15 overflow-hidden"><motion.div initial={{ width: 0 }} animate={{ width: `${p.progress || 0}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} className="h-full rounded-full bg-white" /></div>
        <div className="flex items-center justify-between mt-5">
          <div className="flex items-center gap-2.5"><Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={30} ring /><span className="text-sm font-medium text-white/90">{p.client_name}</span></div>
          <span className="flex items-center gap-1.5 text-sm text-white/85">
            <CalendarDays size={15} />
            {p.deadline ? (d < 0 ? t('overdueBy', { n: -d }) : d === 0 ? t('dueToday') : t('dueIn', { n: d })) : t('noDeadline')}
            <ArrowUpRight size={16} className="ms-2 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100" />
          </span>
        </div>
      </div>
    </motion.div>
  );
}

/* ── Kanban board by status ────────────────────────────────── */
export function ProjectBoard({ projects, onOpen, onMove, columns }) {
  const t = useT();
  const [dragId, setDragId] = React.useState(null);
  const [over, setOver] = React.useState(null);
  return (
    <div className="grid grid-flow-col auto-cols-[minmax(270px,1fr)] gap-5 overflow-x-auto pb-4 -mx-1 px-1">
      {columns.map((status) => {
        const list = projects.filter((p) => p.status === status);
        return (
          <div key={status}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }}
            onDragLeave={() => setOver((o) => (o === status ? null : o))}
            onDrop={(e) => { e.preventDefault(); setOver(null); const p = projects.find((x) => x.id === dragId); if (p && p.status !== status) onMove(p, status); setDragId(null); }}
            className={cn('rounded-3xl p-3 transition-all duration-200 min-h-[300px]', over === status ? 'bg-brand-soft/70 ring-2 ring-brand/40' : 'bg-soft/60')}>
            <div className="flex items-center gap-2 px-2 pt-1 pb-3">
              <span className={cn('w-2 h-2 rounded-full', toneOf(status).dot)} />
              <span className="font-display font-bold text-ink">{t(status)}</span>
              <span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{list.length}</span>
            </div>
            <div className="space-y-3">
              <AnimatePresence>
                {list.map((p) => (
                  <motion.div key={p.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
                  <div draggable onDragStart={() => setDragId(p.id)} onDragEnd={() => setDragId(null)}
                    onClick={() => onOpen(p)}
                    className={cn('group bg-card rounded-2xl p-4 shadow-soft cursor-grab active:cursor-grabbing transition-shadow hover:shadow-lift dark:ring-1 dark:ring-line/60', dragId === p.id && 'opacity-40')}>
                    <div className="flex items-center justify-between mb-2.5">
                      <Tag tone={PRIORITY_TONE[p.priority || 'Medium']}>{t((p.priority || 'Medium').toLowerCase())}</Tag>
                      {p.status === 'Completed' && <CheckCircle2 size={16} className="text-ok" />}
                    </div>
                    <p className={cn('font-display font-bold text-ink leading-snug', p.status === 'Completed' && 'line-through decoration-ink-3/60')}>{p.title}</p>
                    <p className="text-xs text-ink-3 mt-0.5 truncate">{p.client_name}</p>
                    <Progress value={p.progress || 0} className="mt-3" height="h-1" barClass={progressBar(p)} />
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-line/60 text-[11px]">
                      <span className="flex items-center gap-1 text-ink-3"><Clock size={12} /><DueLabel date={p.deadline} done={p.status === 'Completed'} /></span>
                      <span className="font-bold text-ink">{money(p.price)}</span>
                    </div>
                  </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {list.length === 0 && <div className="h-24 rounded-2xl grid place-items-center text-xs text-ink-3" style={{ outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' }}>{t('dropHere')}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const ProjectLink = ({ id, children, className }) => <Link to={`/projects/${id}`} className={className}>{children}</Link>;
