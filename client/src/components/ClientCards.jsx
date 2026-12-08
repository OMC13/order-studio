import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { ArrowUpRight, FolderOpen, Mail, Pencil, Trash2 } from 'lucide-react';
import { iconOf, Avatar, Progress, StatusBadge, SelectTick } from './ui';
import { toneOf } from '../lib/constants';
import { cn, money, fmtShort } from '../lib/utils';
import { useT } from '../context/AppContext';

const Actions = ({ client, onEdit, onDelete, onFolder, className }) => {
  const t = useT();
  return (
    <div className={cn('flex items-center gap-1', className)} onPointerDown={(e) => e.stopPropagation()}>
      {client.folder_path && <button title={t('openFolder')} onClick={(e) => { e.stopPropagation(); onFolder(); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-2 hover:text-brand-ink hover:bg-brand-soft transition-colors"><FolderOpen size={15} /></button>}
      <button title={t('edit')} onClick={(e) => { e.stopPropagation(); onEdit(); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-2 hover:text-brand-ink hover:bg-brand-soft transition-colors"><Pencil size={15} /></button>
      <button title={t('delete')} onClick={(e) => { e.stopPropagation(); onDelete(); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-2 hover:text-bad hover:bg-bad/10 transition-colors"><Trash2 size={15} /></button>
    </div>
  );
};

export const ClientCard = React.memo(function ClientCard({ client: c, onOpen, onEdit, onDelete, onFolder, selecting, selected, overlay }) {
  const t = useT();
  const pct = c.project_count ? Math.round(((c.activeCount || 0) / c.project_count) * 100) : 0;
  return (
    <div onClick={(e) => onOpen(c, e)}
      className={cn('group relative surface p-6 h-full flex flex-col cursor-pointer select-none', !overlay && 'surface-hover',
        selecting && !selected && 'opacity-60 scale-[.98]', selected && 'ring-2 ring-brand ring-offset-2 ring-offset-canvas')}>
      <div className="flex items-start gap-4">
        <div className="relative">
          <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={52} rounded="rounded-2xl" className="transition-transform duration-300 group-hover:scale-105" />
          <span className={cn('absolute -bottom-1 -end-1 w-4 h-4 rounded-full ring-[3px] ring-card', toneOf(c.status).dot)} />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="font-display text-[1.08rem] font-extrabold tracking-tight text-ink truncate group-hover:text-brand-ink transition-colors">{c.full_name}</h3>
          <p className="text-[13px] text-ink-2 truncate">{[c.company_name, c.email].filter(Boolean).join(' • ') || '—'}</p>
        </div>
      </div>
      <div className="mt-6">
        <div className="flex items-center justify-between text-[13px] mb-2">
          <span className="text-ink-2">{t('currentProjects')}</span>
          <span className="font-bold text-ink">{t('nActive', { n: c.activeCount || 0 })}</span>
        </div>
        <Progress value={pct} />
        <div className="flex items-center justify-between text-[13px] mt-4">
          <span className="text-ink-2">{t('nextDeadline')}</span>
          <span className={cn('font-semibold', c.overdue ? 'text-bad' : c.nextDeadline ? 'text-brand-ink' : 'text-ink-3')}>
            {c.overdue ? t('overdue') : c.nextDeadline ? fmtShort(c.nextDeadline) : '—'}
          </span>
        </div>
      </div>
      <div className="mt-auto pt-5">
        <div className="h-px bg-line/70 mb-4" />
        <div className="flex items-end justify-between">
          <div>
            <p className="kicker">{t('lifetimeValue')}</p>
            <p className="font-display text-xl font-extrabold text-ink mt-1">{money(c.lifetime || 0)}</p>
          </div>
          <StatusBadge value={c.status} label={t(c.status)} />
        </div>
      </div>
      {!selecting && !overlay && <Actions client={c} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} onFolder={() => onFolder(c)} className="absolute top-4 end-4 opacity-0 group-hover:opacity-100 transition-all glass rounded-xl" />}
      <AnimatePresence>{selecting && <div className="absolute top-4 end-4"><SelectTick on={selected} /></div>}</AnimatePresence>
    </div>
  );
});

export const ClientBubble = React.memo(function ClientBubble({ client: c, onOpen, selecting, selected }) {
  const t = useT();
  return (
    <div onClick={(e) => onOpen(c, e)} className={cn('group flex flex-col items-center text-center cursor-pointer select-none py-2', selecting && !selected && 'opacity-50')}>
      <div className={cn('relative p-1 rounded-full ring-2 transition-all duration-300 group-hover:scale-105 group-hover:shadow-glow', selected ? 'ring-brand' : toneOf(c.status).ring)}>
        <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={92} />
        {selecting && <div className="absolute top-0 end-0"><SelectTick on={selected} /></div>}
        <span className="absolute bottom-1 end-1 min-w-6 h-6 px-1.5 rounded-full bg-card shadow-soft text-[10px] font-bold text-ink grid place-items-center">{c.project_count || 0}</span>
      </div>
      <p className="font-display font-bold text-sm text-ink mt-3 truncate max-w-full group-hover:text-brand-ink transition-colors">{c.full_name}</p>
      <p className="text-[11px] text-ink-3 truncate max-w-full">{c.company_name || t(c.status)}</p>
    </div>
  );
});

export const ClientRow = React.memo(function ClientRow({ client: c, onOpen, onEdit, onDelete, onFolder, selecting, selected, overlay }) {
  const t = useT();
  return (
    <div onClick={(e) => onOpen(c, e)}
      className={cn('group grid grid-cols-[auto_minmax(0,2fr)_auto] md:grid-cols-[auto_minmax(0,2fr)_120px_130px_110px_auto] items-center gap-5 px-5 py-4 rounded-3xl bg-card cursor-pointer select-none transition-all duration-200',
        !overlay && 'hover:shadow-lift hover:-translate-y-px dark:hover:ring-1 dark:hover:ring-brand/30', selected && 'ring-2 ring-brand', selecting && !selected && 'opacity-60')}>
      <div className="relative">
        <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={56} rounded="rounded-2xl" />
        {selecting && <div className="absolute -top-2 -start-2"><SelectTick on={selected} /></div>}
      </div>
      <div className="min-w-0">
        <p className="font-display text-lg font-extrabold tracking-tight text-ink truncate group-hover:text-brand-ink transition-colors">{c.full_name}</p>
        <p className="text-[13px] text-ink-2 truncate">{c.email || c.company_name || '—'}</p>
      </div>
      <div className="hidden md:block"><p className="kicker mb-1">{t('status')}</p><StatusBadge value={c.status} label={t(c.status)} /></div>
      <div className="hidden md:block"><p className="kicker mb-1">{t('revenue')}</p><p className="font-display font-bold text-ink">{money(c.lifetime || 0)}</p></div>
      <div className="hidden md:block"><p className="kicker mb-1">{t('projects')}</p><p className="font-bold text-ink text-sm">{c.activeCount || 0}<span className="text-ink-3 font-medium"> / {c.project_count || 0}</span></p></div>
      <div className="flex items-center gap-2 justify-end">
        {c.email && !selecting && (
          <a href={`mailto:${c.email}`} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} title={c.email}
            className="hidden sm:grid w-10 h-10 rounded-xl bg-soft place-items-center text-ink-2 hover:text-brand-ink hover:bg-brand-soft transition-colors"><Mail size={17} /></a>
        )}
        {!selecting && !overlay && <Actions client={c} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} onFolder={() => onFolder(c)} className="opacity-0 group-hover:opacity-100 transition-opacity" />}
        <span className="hidden lg:inline-flex btn btn-soft h-10 group-hover:bg-brand group-hover:text-brand-on">{t('viewDetails')}<ArrowUpRight size={15} className="rtl:-scale-x-100" /></span>
      </div>
    </div>
  );
});
