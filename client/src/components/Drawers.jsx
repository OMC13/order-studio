import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, CalendarDays, Clock, FolderOpen, Mail, MapPin, Pencil, Phone, Plus, Tag as TagIcon, Trash2, Wallet, X, Flag } from 'lucide-react';
import { iconOf, Drawer, Avatar, Progress, StatusBadge, Tag, TaskCheck, listContainer, listItem } from './ui';
import { SocialLinks } from './SocialIcon';
import { DueLabel } from './ProjectCards';
import { tasksAPI, clientsAPI, systemAPI, errorMessage } from '../lib/api';
import { getProjectTypeIcon } from '../lib/projectTypes';
import { PRIORITY_TONE, toneOf } from '../lib/constants';
import { assetUrl, cn, fmtDate, money } from '../lib/utils';
import { useApp } from '../context/AppContext';

const Info = ({ icon: Icon, label, children }) => (
  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-card">
    <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-ink grid place-items-center shrink-0"><Icon size={16} /></div>
    <div className="min-w-0"><p className="kicker">{label}</p><div className="text-sm font-semibold text-ink mt-0.5 truncate">{children}</div></div>
  </div>
);

export function ProjectDrawer({ project, open, onClose, onEdit, onDelete, onChanged }) {
  const { t, toast, bump } = useApp();
  const nav = useNavigate();
  const [tasks, setTasks] = useState([]);
  useEffect(() => { if (open && project) tasksAPI.getByProject(project.id).then((r) => setTasks(r.data)).catch(() => setTasks([])); }, [open, project]);
  if (!project) return <Drawer open={false} onClose={onClose} />;
  const p = project;
  const TypeIcon = getProjectTypeIcon(p.type) || TagIcon;
  const done = tasks.filter((x) => x.completed).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const locked = ['Postponed', 'Canceled'].includes(p.status);

  const toggle = async (task) => {
    try { await tasksAPI.toggle(task.id); setTasks((ts) => ts.map((x) => (x.id === task.id ? { ...x, completed: x.completed ? 0 : 1 } : x))); bump(); onChanged?.(); }
    catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <Drawer open={open} onClose={onClose}>
      <div className="relative shrink-0 h-56 overflow-hidden">
        {p.image_url ? <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full hero-gradient" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10" />
        <button onClick={onClose} className="absolute top-4 end-4 w-9 h-9 rounded-xl glass grid place-items-center text-ink hover:scale-105 transition-transform"><X size={18} /></button>
        <div className="absolute bottom-0 inset-x-0 p-6">
          <div className="flex gap-2 mb-2"><StatusBadge value={p.status} label={t(p.status)} className="glass !text-ink" /><Tag tone={PRIORITY_TONE[p.priority || 'Medium']} className="glass">{t((p.priority || 'Medium').toLowerCase())}</Tag></div>
          <h2 className="font-display text-[1.7rem] font-extrabold tracking-tight text-white leading-tight">{p.title}</h2>
          <p className="text-white/80 text-sm mt-1 flex items-center gap-2"><Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={20} />{p.client_name}</p>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="surface p-5">
          <div className="flex items-end justify-between mb-3">
            <div><p className="kicker">{t('progress')}</p><p className="text-sm text-ink-2 mt-1">{t('tasksOf', { a: done, b: tasks.length })}</p></div>
            <p className="font-display text-4xl font-extrabold text-brand-ink">{progress}%</p>
          </div>
          <Progress value={progress} height="h-2.5" />
        </div>
        {p.description && <p className="text-[15px] leading-relaxed text-ink-2">{p.description}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Info icon={Wallet} label={t('price')}>{money(p.price)}</Info>
          <Info icon={TypeIcon} label={t('type')}>{p.type || '—'}</Info>
          <Info icon={CalendarDays} label={t('startDate')}>{fmtDate(p.start_date)}</Info>
          <Info icon={Flag} label={t('deadline')}><DueLabel date={p.deadline} done={p.status === 'Completed'} /></Info>
        </div>
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="font-display font-bold text-ink">{t('tasks')}</p>
            <span className="text-xs text-ink-3">{tasks.length}</span>
          </div>
          <motion.div variants={listContainer} initial="hidden" animate="show" className="space-y-2">
            {tasks.slice(0, 8).map((task) => (
              <motion.div key={task.id} variants={listItem} className="flex items-center gap-3 p-3 rounded-2xl bg-card">
                <TaskCheck checked={!!task.completed} onChange={() => toggle(task)} disabled={locked} />
                <span className={cn('flex-1 text-sm font-medium truncate', task.completed ? 'line-through text-ink-3' : 'text-ink')}>{task.title}</span>
                <span className="text-[11px]"><DueLabel date={task.due_date} done={!!task.completed} /></span>
              </motion.div>
            ))}
            {tasks.length === 0 && <p className="text-sm text-ink-3 p-4 rounded-2xl bg-soft text-center">{t('noTasksYet')}</p>}
          </motion.div>
        </div>
      </div>
      <div className="shrink-0 p-4 bg-card/80 flex items-center gap-2 shadow-[0_-1px_0_rgb(var(--line)/.6)]">
        <button onClick={() => { onClose(); onDelete(p); }} className="btn btn-danger btn-icon"><Trash2 size={17} /></button>
        <button onClick={() => { onClose(); onEdit(p); }} className="btn btn-soft"><Pencil size={16} />{t('edit')}</button>
        <button onClick={() => nav(`/projects/${p.id}`)} className="btn btn-primary flex-1">{t('openProject')}<ArrowUpRight size={16} className="rtl:-scale-x-100" /></button>
      </div>
    </Drawer>
  );
}

export function ClientDrawer({ client, open, onClose, onEdit, onDelete, onAddProject }) {
  const { t, toast } = useApp();
  const nav = useNavigate();
  const [full, setFull] = useState(null);
  useEffect(() => { if (open && client) clientsAPI.getById(client.id).then((r) => setFull(r.data)).catch(() => setFull(null)); }, [open, client]);
  if (!client) return <Drawer open={false} onClose={onClose} />;
  const c = { ...client, ...(full || {}) };
  const projects = full?.projects || [];
  const openFolder = async () => { try { await systemAPI.openFolder(c.folder_path); } catch (e) { toast(errorMessage(e), 'error'); } };

  return (
    <Drawer open={open} onClose={onClose}>
      <div className="relative shrink-0 px-6 pt-6 pb-7 hero-gradient text-white overflow-hidden">
        <div className="absolute -top-20 -end-20 w-64 h-64 rounded-full bg-white/10 blur-3xl" />
        <button onClick={onClose} className="absolute top-4 end-4 w-9 h-9 rounded-xl bg-white/15 grid place-items-center hover:bg-white/25 transition-colors"><X size={18} /></button>
        <div className="relative flex items-center gap-5 pt-4">
          <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={84} rounded="rounded-3xl" className="ring-4 ring-white/20" />
          <div className="min-w-0">
            <span className="h-6 px-2.5 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-[0.14em] inline-flex items-center gap-1.5"><span className={cn('w-1.5 h-1.5 rounded-full', toneOf(c.status).dot)} />{t(c.status)}</span>
            <h2 className="font-display text-[1.7rem] font-extrabold tracking-tight leading-tight mt-2 truncate">{c.full_name}</h2>
            {c.company_name && <p className="text-white/75 text-sm truncate">{c.company_name}</p>}
          </div>
        </div>
        <div className="relative grid grid-cols-3 gap-3 mt-6">
          {[[t('projects'), full?.stats?.totalProjects ?? c.project_count ?? 0], [t('active'), full?.stats?.activeProjects ?? 0], [t('value'), money(full?.stats?.totalRevenue ?? 0)]].map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-white/10 px-3 py-2.5"><p className="text-[10px] uppercase tracking-[0.14em] text-white/65 font-bold">{l}</p><p className="font-display font-extrabold text-lg truncate">{v}</p></div>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="space-y-2">
          {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-3 p-3 rounded-2xl bg-card hover:bg-brand-soft transition-colors"><Mail size={17} className="text-brand-ink" /><span className="text-sm font-medium text-ink truncate">{c.email}</span></a>}
          {c.phone && <a href={`tel:${c.phone}`} className="flex items-center gap-3 p-3 rounded-2xl bg-card hover:bg-brand-soft transition-colors"><Phone size={17} className="text-brand-ink" /><span className="text-sm font-medium text-ink">{c.phone}</span></a>}
          {c.address && <div className="flex items-center gap-3 p-3 rounded-2xl bg-card"><MapPin size={17} className="text-brand-ink" /><span className="text-sm font-medium text-ink">{c.address}</span></div>}
          {c.folder_path && (
            <button onClick={openFolder} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#14122b] dark:bg-black/40 text-white hover:brightness-125 transition-all text-start">
              <FolderOpen size={17} className="text-[#a5b4fc]" /><span className="text-[13px] font-mono truncate flex-1 text-white/80">{c.folder_path}</span><span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-white text-[#14122b]">{t('open')}</span>
            </button>
          )}
        </div>
        <SocialLinks client={c} />
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="font-display font-bold text-ink">{t('projects')}</p>
            <button onClick={() => { onClose(); onAddProject?.(c); }} className="btn btn-ghost btn-sm"><Plus size={14} />{t('add')}</button>
          </div>
          <motion.div variants={listContainer} initial="hidden" animate="show" className="space-y-2">
            {projects.map((p) => (
              <motion.button key={p.id} variants={listItem} onClick={() => nav(`/projects/${p.id}`)} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-card hover:shadow-soft hover:-translate-y-px transition-all text-start group">
                <span className={cn('w-2 h-2 rounded-full shrink-0', toneOf(p.status).dot)} />
                <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate group-hover:text-brand-ink">{p.title}</span><span className="block text-[11px] text-ink-3">{t(p.status)} · <DueLabel date={p.deadline} done={p.status === 'Completed'} /></span></span>
                <span className="text-sm font-bold text-ink">{money(p.price)}</span>
              </motion.button>
            ))}
            {full && projects.length === 0 && <p className="text-sm text-ink-3 p-4 rounded-2xl bg-soft text-center">{t('noProjectsYet')}</p>}
          </motion.div>
        </div>
        {c.notes && (
          <div><p className="font-display font-bold text-ink mb-2">{t('notes')}</p><p className="text-sm text-ink-2 leading-relaxed whitespace-pre-wrap p-4 rounded-2xl bg-card">{c.notes}</p></div>
        )}
      </div>
      <div className="shrink-0 p-4 bg-card/80 flex items-center gap-2 shadow-[0_-1px_0_rgb(var(--line)/.6)]">
        <button onClick={() => { onClose(); onDelete(c); }} className="btn btn-danger btn-icon"><Trash2 size={17} /></button>
        <button onClick={() => { onClose(); onEdit(c); }} className="btn btn-soft"><Pencil size={16} />{t('edit')}</button>
        <button onClick={() => nav(`/clients/${c.id}`)} className="btn btn-primary flex-1">{t('openProfile')}<ArrowUpRight size={16} className="rtl:-scale-x-100" /></button>
      </div>
    </Drawer>
  );
}
