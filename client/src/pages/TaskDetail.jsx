import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock, Flag, ListTodo, Pencil, Trash2, CheckCircle2, Circle, Lock, Briefcase } from 'lucide-react';
import { iconOf, Page, Avatar, Progress, StatusBadge, Tag, Empty, listContainer, listItem } from '../components/ui';
import { DueLabel } from '../components/ProjectCards';
import { tasksAPI, projectsAPI, errorMessage } from '../lib/api';
import { PRIORITY_TONE } from '../lib/constants';
import { assetUrl, cn, fmtDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function TaskDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const [task, setTask] = useState(null);
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await tasksAPI.getById(id);
      setTask(r.data);
      const p = await projectsAPI.getById(r.data.project_id);
      setProject(p.data);
    } catch { setTask(null); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load, dataVersion]);

  if (loading) return <Page><div className="skeleton h-12 w-1/2 mb-6" /><div className="skeleton h-72 rounded-3xl" /></Page>;
  if (!task) return <Page><Empty icon={ListTodo} title={t('taskNotFound')} action={<Link to="/tasks" className="btn btn-primary">{t('backToTasks')}</Link>} /></Page>;

  const locked = ['Postponed', 'Canceled'].includes(project?.status);
  const toggle = async () => {
    try { await tasksAPI.toggle(task.id); toast(task.completed ? t('taskReopened') : t('taskDone')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const del = async () => {
    if (!(await confirm({ title: t('deleteTask'), message: task.title }))) return;
    try { await tasksAPI.delete(task.id); toast(t('deleted')); bump(); nav(-1); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const siblings = (project?.tasks || []).filter((x) => x.id !== task.id);

  return (
    <Page className="max-w-[1100px]">
      <button onClick={() => nav(-1)} className="inline-flex items-center gap-2 text-sm font-semibold text-ink-3 hover:text-brand-ink transition-colors mb-6 group"><ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1 rtl:-scale-x-100" />{t('back')}</button>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-3">
            <Tag tone={PRIORITY_TONE[task.priority || 'Medium']}>{t(`${(task.priority || 'Medium').toLowerCase()}Priority`)}</Tag>
            <span className={cn('text-[11px] font-bold uppercase tracking-[0.14em]', task.completed ? 'text-ok' : 'text-ink-3')}>{task.completed ? t('completed') : t('inProgress')}</span>
          </div>
          <h1 className={cn('font-display text-[2.3rem] sm:text-5xl font-extrabold tracking-[-0.04em] leading-[1.05] text-balance', task.completed ? 'text-ink-3 line-through decoration-[3px]' : 'text-ink')}>{task.title}</h1>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={del} disabled={locked} className="btn btn-danger btn-icon h-11 w-11"><Trash2 size={17} /></button>
          <button onClick={() => requestCreate('task', { item: task })} className="btn btn-soft h-11"><Pencil size={16} />{t('edit')}</button>
          <motion.button whileTap={{ scale: 0.95 }} onClick={toggle} disabled={locked} className={cn('btn h-11', task.completed ? 'btn-soft' : 'btn-primary')}>
            {task.completed ? <Circle size={17} /> : <CheckCircle2 size={17} />}{task.completed ? t('markIncomplete') : t('markComplete')}
          </motion.button>
        </div>
      </div>
      {locked && <div className="mb-6 flex items-center gap-2 p-3.5 rounded-2xl bg-warn/10 text-warn text-sm font-medium"><Lock size={16} />{t('lockedTask')}</div>}

      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-6">
          <motion.div variants={listItem} className="surface p-7">
            <p className="kicker mb-3">{t('description')}</p>
            {task.description ? <p className="text-[15px] leading-relaxed text-ink-2 whitespace-pre-wrap">{task.description}</p> : <p className="text-sm text-ink-3 italic">{t('noDescription')}</p>}
          </motion.div>
          <motion.div variants={listItem} className="grid sm:grid-cols-3 gap-4">
            {[[CalendarDays, t('dueDate'), task.due_date ? fmtDate(task.due_date) : '—'], [Clock, t('status'), <DueLabel date={task.due_date} done={!!task.completed} />], [Flag, t('priority'), t((task.priority || 'Medium').toLowerCase())]].map(([I, l, v], i) => (
              <div key={i} className="surface p-5"><div className="w-10 h-10 rounded-xl bg-brand-soft text-brand-ink grid place-items-center mb-3"><I size={17} /></div><p className="kicker">{l}</p><div className="font-display font-bold text-ink mt-1">{v}</div></div>
            ))}
          </motion.div>
          <motion.div variants={listItem} className="text-xs text-ink-3 flex gap-4 px-1"><span>{t('createdOn', { d: fmtDate(task.created_at) })}</span><span>{t('updatedOn', { d: fmtDate(task.updated_at) })}</span></motion.div>
        </div>

        {project && (
          <motion.div variants={listItem} className="surface overflow-hidden">
            <Link to={`/projects/${project.id}`} className="block group">
              <div className="relative h-32 overflow-hidden">
                {project.image_url ? <img src={assetUrl(project.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" /> : <div className="w-full h-full hero-gradient" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-3 start-4 end-4 flex items-end justify-between text-white">
                  <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">{t('project')}</p><p className="font-display font-extrabold text-lg truncate">{project.title}</p></div>
                  <ArrowUpRight size={18} className="shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100" />
                </div>
              </div>
            </Link>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between"><Link to={`/clients/${project.client_id}`} className="flex items-center gap-2 text-sm text-ink-2 hover:text-brand-ink"><Avatar src={project.client_photo_url} name={project.client_name} icon={iconOf(project.client_avatar_icon)} size={24} />{project.client_name}</Link><StatusBadge value={project.status} label={t(project.status)} /></div>
              <div><div className="flex justify-between text-xs mb-1.5"><span className="text-ink-3">{t('progress')}</span><span className="font-bold text-ink">{project.progress}%</span></div><Progress value={project.progress} /></div>
              {siblings.length > 0 && (
                <div>
                  <p className="kicker mb-2">{t('otherTasks')}</p>
                  <div className="space-y-1">
                    {siblings.slice(0, 6).map((x) => (
                      <Link key={x.id} to={`/tasks/${x.id}`} className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-soft transition-colors">
                        {x.completed ? <CheckCircle2 size={15} className="text-ok shrink-0" /> : <Circle size={15} className="text-ink-3 shrink-0" />}
                        <span className={cn('text-[13px] truncate', x.completed ? 'text-ink-3 line-through' : 'text-ink')}>{x.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </motion.div>
    </Page>
  );
}
