import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Columns3, Briefcase, GanttChart, ListTodo, MousePointerClick, Pencil, Plus, Rows3, Trash2, AlertTriangle, Sun, Clock, CircleSlash, CheckCircle2 } from 'lucide-react';
import { openContextMenu } from '../components/ContextMenu';
import Marquee, { applyMarquee } from '../components/Marquee';
import { Check as CtxCheck, ExternalLink as CtxOpen, Pencil as CtxEdit, Briefcase as CtxProject, CheckSquare as CtxSelect, Trash2 as CtxDelete } from 'lucide-react';
import { Page, PageHeader, Segmented, SearchInput, Popover, MenuItem, Tag, TaskCheck, Empty, Skeletons, SelectTick, listContainer, listItem } from '../components/ui';
import { FilterChips, SelectionBar } from '../components/collection';
import { DueLabel } from '../components/ProjectCards';
import { tasksAPI, projectsAPI, errorMessage } from '../lib/api';
import { PRIORITY_TONE } from '../lib/constants';
import { usePersistentState, useLongPress, useSelection, useProgressive } from '../lib/hooks';
import { cn, daysUntil, parseDate, fmtShort } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function Tasks() {
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const nav = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = usePersistentState('os-tasks-filter', null);
  const [projectId, setProjectId] = usePersistentState('os-tasks-project', null);
  const [view, setView] = usePersistentState('os-tasks-view', 'board');
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const selection = useSelection();
  const longPress = useLongPress((id) => selection.begin(id));

  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([tasksAPI.getAll(), projectsAPI.getAll()]); setTasks(a.data); setProjects(b.data); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  // forget a saved project filter whose project no longer exists (deleted, other workspace)
  useEffect(() => { if (!loading && projectId && !projects.some((p) => p.id === projectId)) setProjectId(null); }, [loading, projects, projectId, setProjectId]);

  const isOverdue = (x) => !x.completed && x.due_date && daysUntil(x.due_date) < 0;
  const counts = { Active: tasks.filter((x) => !x.completed).length, Completed: tasks.filter((x) => x.completed).length, Overdue: tasks.filter(isOverdue).length };

  const visible = useMemo(() => {
    const q = search.toLowerCase();
    return tasks.filter((x) =>
      (!filter || (filter === 'Active' ? !x.completed : filter === 'Completed' ? x.completed : isOverdue(x))) &&
      (!projectId || x.project_id === projectId) &&
      (!q || [x.title, x.description, x.project_title, x.client_name].some((v) => v && v.toLowerCase().includes(q)))
    ).sort((a, b) => a.completed - b.completed || (parseDate(a.due_date) || 8.64e15) - (parseDate(b.due_date) || 8.64e15));
  }, [tasks, search, filter, projectId]);

  const pKey = `${search}|${filter}|${projectId}|${view}`;
  const todoAll = useMemo(() => visible.filter((x) => !x.completed), [visible]);
  const doneAll = useMemo(() => visible.filter((x) => x.completed), [visible]);
  const [todoShown, TodoMore] = useProgressive(todoAll, 40, pKey);
  const [doneShown, DoneMore] = useProgressive(doneAll, 40, pKey);
  const [listShown, ListMore] = useProgressive(visible, 60, pKey);

  const locked = (x) => ['Postponed', 'Canceled'].includes(x.project_status);
  const toggle = async (x) => {
    if (locked(x)) return toast(t('lockedTask'), 'error');
    setTasks((ts) => ts.map((y) => (y.id === x.id ? { ...y, completed: y.completed ? 0 : 1 } : y)));
    try { await tasksAPI.toggle(x.id); bump(); } catch (e) { toast(errorMessage(e), 'error'); load(); }
  };
  const remove = async (x) => {
    if (!(await confirm({ title: t('deleteTask'), message: x.title }))) return;
    try { await tasksAPI.delete(x.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const removeSelected = async () => {
    if (!(await confirm({ title: t('deleteNTasks', { n: selection.ids.length }), message: t('cannotUndo') }))) return;
    const results = await Promise.allSettled(selection.ids.map((id) => tasksAPI.delete(id)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    toast(failed ? t('someFailed', { n: failed }) : t('deleted'), failed ? 'error' : 'success');
    selection.exit(); bump();
  };
  const click = (x, e) => {
    if (longPress.consumed()) return;
    if (selection.mode) return selection.toggle(x.id);
    if (e.ctrlKey || e.metaKey) return selection.begin(x.id);
    nav(`/tasks/${x.id}`);
  };

  const taskMenu = (e, x) => openContextMenu(e, [
    { header: x.title },
    !locked(x) && { label: x.completed ? t('reopen') : t('markDone'), icon: CtxCheck, onClick: () => toggle(x) },
    { label: t('open'), icon: CtxOpen, onClick: () => nav(`/tasks/${x.id}`) },
    { label: t('edit'), icon: CtxEdit, onClick: () => requestCreate('task', { item: x }) },
    { label: t('openProject'), icon: CtxProject, onClick: () => nav(`/projects/${x.project_id}`) },
    { label: t('select'), icon: CtxSelect, onClick: () => selection.begin(x.id) },
    'sep',
    { label: t('delete'), icon: CtxDelete, danger: true, onClick: () => remove(x) },
  ]);

  // weekly pulse
  const weekTasks = tasks.filter((x) => { const d = daysUntil(x.due_date); return d !== null && d >= -7 && d <= 7; });
  const pulse = weekTasks.length ? Math.round((weekTasks.filter((x) => x.completed).length / weekTasks.length) * 100) : 0;
  const highLeft = tasks.filter((x) => !x.completed && x.priority === 'High').length;
  const upcoming = tasks.filter((x) => !x.completed && x.due_date && daysUntil(x.due_date) >= 0).sort((a, b) => parseDate(a.due_date) - parseDate(b.due_date)).slice(0, 3);

  const TaskCard = (x, { compact } = {}) => (
    <div key={x.id} className="rise" data-select-id={x.id}>
    <div draggable={view === 'board' && !selection.mode} onDragStart={() => setDragId(x.id)} onDragEnd={() => setDragId(null)}
      onClick={(e) => click(x, e)} {...longPress.bind(x.id)} onContextMenu={(e) => taskMenu(e, x)}
      className={cn('group relative p-5 rounded-3xl bg-card cursor-pointer select-none transition-all duration-200 hover:shadow-lift hover:-translate-y-0.5 dark:ring-1 dark:ring-line/60 dark:hover:ring-brand/40',
        x.completed && 'opacity-70 hover:opacity-100', dragId === x.id && 'opacity-40', selection.has(x.id) && 'ring-2 ring-brand', selection.mode && !selection.has(x.id) && 'opacity-50')}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <Tag tone={x.completed ? 'mute' : PRIORITY_TONE[x.priority || 'Medium']}>{t(`${(x.priority || 'Medium').toLowerCase()}Priority`)}</Tag>
        {selection.mode ? <SelectTick on={selection.has(x.id)} /> : <TaskCheck checked={!!x.completed} onChange={() => toggle(x)} disabled={locked(x)} />}
      </div>
      <p className={cn('font-display font-bold text-[1.05rem] leading-snug', x.completed ? 'line-through text-ink-3' : 'text-ink')}>{x.title}</p>
      {x.description && !compact && !x.completed && <p className="text-[13px] text-ink-2 mt-1.5 line-clamp-2">{x.description}</p>}
      <div className="flex items-center justify-between gap-3 mt-4 pt-3.5 border-t border-line/60">
        <span className="flex items-center gap-1.5 text-[12px] text-ink-2 min-w-0"><CalendarDays size={14} className="shrink-0" /><DueLabel date={x.due_date} done={!!x.completed} /></span>
        <span className="text-[11px] text-ink-3 truncate max-w-[50%]">{x.project_title}</span>
      </div>
      {!selection.mode && (
        <div className="absolute top-4 end-14 flex opacity-0 group-hover:opacity-100 transition-opacity" onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={(e) => { e.stopPropagation(); requestCreate('task', { item: x }); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-brand-soft"><Pencil size={13} /></button>
          <button onClick={(e) => { e.stopPropagation(); remove(x); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={13} /></button>
        </div>
      )}
    </div>
    </div>
  );

  const Row = (x) => (
    <div key={x.id} data-select-id={x.id} onClick={(e) => click(x, e)} {...longPress.bind(x.id)} onContextMenu={(e) => taskMenu(e, x)}
      className={cn('rise group grid grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_110px_120px_auto] items-center gap-4 px-4 py-3.5 rounded-2xl bg-card cursor-pointer select-none transition-all hover:shadow-lift dark:hover:ring-1 dark:hover:ring-brand/30',
        selection.has(x.id) && 'ring-2 ring-brand', selection.mode && !selection.has(x.id) && 'opacity-50')}>
      {selection.mode ? <SelectTick on={selection.has(x.id)} /> : <TaskCheck checked={!!x.completed} onChange={() => toggle(x)} disabled={locked(x)} />}
      <div className="min-w-0"><p className={cn('font-semibold truncate', x.completed ? 'line-through text-ink-3' : 'text-ink')}>{x.title}</p>{x.description && <p className="text-xs text-ink-3 truncate">{x.description}</p>}</div>
      <div className="hidden md:block min-w-0"><p className="text-[13px] text-ink-2 truncate">{x.project_title}</p><p className="text-[11px] text-ink-3 truncate">{x.client_name}</p></div>
      <span className="hidden md:block"><Tag tone={PRIORITY_TONE[x.priority || 'Medium']}>{t((x.priority || 'Medium').toLowerCase())}</Tag></span>
      <span className="hidden md:block text-xs"><DueLabel date={x.due_date} done={!!x.completed} /></span>
      <div className="flex opacity-0 group-hover:opacity-100 transition-opacity" onPointerDown={(e) => e.stopPropagation()}>
        <button onClick={(e) => { e.stopPropagation(); requestCreate('task', { item: x }); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-brand-soft"><Pencil size={14} /></button>
        <button onClick={(e) => { e.stopPropagation(); remove(x); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={14} /></button>
      </div>
    </div>
  );

  const groups = useMemo(() => {
    const g = { overdue: [], today: [], week: [], later: [], noDate: [], done: [] };
    listShown.forEach((x) => {
      if (x.completed) return g.done.push(x);
      const d = daysUntil(x.due_date);
      if (d === null) g.noDate.push(x); else if (d < 0) g.overdue.push(x); else if (d === 0) g.today.push(x); else if (d <= 7) g.week.push(x); else g.later.push(x);
    });
    return g;
  }, [listShown]);

  const proj = projects.find((p) => p.id === projectId);
  const boardCols = [['todo', t('toDo'), todoShown, 'bg-cyan', todoAll.length, TodoMore], ['done', t('done'), doneShown, 'bg-ok', doneAll.length, DoneMore]];

  return (
    <Page>
      <PageHeader eyebrow={t('workflowManagement')} title={t('currentTasks')} subtitle={t('tasksSub')}
        actions={<>
          <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>
          <button onClick={() => requestCreate('task', { projectId })} className="btn btn-primary h-11"><Plus size={18} />{t('newTask')}</button>
        </>} />

      <div className="flex flex-wrap items-center gap-3 mb-7">
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchTasks')} className="flex-1 min-w-[220px]" />
        <FilterChips allLabel={t('all')} total={tasks.length} value={filter} onChange={setFilter}
          options={[{ value: 'Active', label: t('active'), count: counts.Active, dot: 'bg-info' }, { value: 'Completed', label: t('completed'), count: counts.Completed, dot: 'bg-ok' }, { value: 'Overdue', label: t('overdue'), count: counts.Overdue, dot: 'bg-bad' }]} />
        <Popover width={280} align="end" trigger={<button className={cn('btn h-10', projectId ? 'btn-primary' : 'btn-soft')}><Briefcase size={16} /><span className="max-w-[140px] truncate">{proj?.title || t('allProjects')}</span></button>}>
          {(close) => (<div>
            <MenuItem active={!projectId} onClick={() => { setProjectId(null); close(); }}>{t('allProjects')}</MenuItem>
            {projects.filter((p) => tasks.some((x) => x.project_id === p.id)).map((p) => <MenuItem key={p.id} active={projectId === p.id} onClick={() => { setProjectId(p.id); close(); }} right={<span className="text-[11px] text-ink-3">{tasks.filter((x) => x.project_id === p.id && !x.completed).length}</span>}>{p.title}</MenuItem>)}
          </div>)}
        </Popover>
        <Segmented value={view} onChange={setView} layoutId="task-view" options={[{ value: 'board', icon: Columns3, label: t('board') }, { value: 'list', icon: Rows3, label: t('list') }, { value: 'timeline', icon: GanttChart, label: t('timelineView') }]} />
      </div>

      <Marquee onSelect={applyMarquee(selection)} className="min-h-[40vh]">
      {loading ? <div className="grid md:grid-cols-2 gap-5"><Skeletons count={4} className="h-44 rounded-3xl" /></div> : tasks.length === 0 ? (
        <Empty icon={ListTodo} title={t('noTasksYet')} text={t('noTasksText')} action={<button onClick={() => requestCreate('task')} className="btn btn-primary"><Plus size={16} />{t('newTask')}</button>} />
      ) : view === 'board' ? (
        <div className="grid md:grid-cols-2 gap-6">
          {boardCols.map(([key, label, list, dot, total, More]) => (
            <div key={key} onDragOver={(e) => { e.preventDefault(); setOver(key); }} onDragLeave={() => setOver(null)}
              onDrop={() => { setOver(null); const x = tasks.find((y) => y.id === dragId); if (x && !!x.completed !== (key === 'done')) toggle(x); }}
              className={cn('rounded-[28px] p-2 -m-2 transition-all', over === key && 'bg-brand-soft/60 ring-2 ring-brand/40')}>
              <div className="flex items-center gap-2.5 px-2 mb-4">
                <span className={cn('w-2 h-2 rounded-full', dot)} />
                <h3 className="font-display text-lg font-bold text-ink">{label}</h3>
                <span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{total}</span>
              </div>
              <div className="space-y-3.5">
                {list.map((x) => TaskCard(x))}
                {More}
                {key === 'todo' && (
                  <button onClick={() => requestCreate('task', { projectId })} className="w-full h-16 rounded-3xl flex items-center justify-center gap-2.5 text-sm font-semibold text-ink-2 hover:text-brand-ink hover:bg-brand-soft/50 transition-all" style={{ outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' }}>
                    <span className="w-7 h-7 rounded-full bg-ink-2 text-card grid place-items-center"><Plus size={15} /></span>{t('addTaskTo', { c: label })}
                  </button>
                )}
                {key === 'done' && list.length === 0 && <p className="text-sm text-ink-3 text-center py-10 rounded-3xl bg-soft/60">{t('dropToComplete')}</p>}
              </div>
            </div>
          ))}
        </div>
      ) : view === 'list' ? (
        visible.length === 0 ? <Empty icon={ListTodo} title={t('noMatches')} /> : (
          <div className="flex flex-col gap-2">{listShown.map(Row)}{ListMore}</div>
        )
      ) : (
        <div className="space-y-9">
          {[['overdue', t('overdue'), AlertTriangle, 'text-bad'], ['today', t('today'), Sun, 'text-warn'], ['week', t('thisWeek'), Clock, 'text-brand-ink'], ['later', t('later'), CalendarDays, 'text-ink-2'], ['noDate', t('noDueDate'), CircleSlash, 'text-ink-3'], ['done', t('completed'), CheckCircle2, 'text-ok']]
            .filter(([k]) => groups[k].length).map(([k, label, I, color]) => (
              <section key={k}>
                <h3 className={cn('flex items-center gap-2 font-display font-bold text-lg mb-3', color)}><I size={18} />{label}<span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{groups[k].length}</span></h3>
                <div className="flex flex-col gap-2 border-s-2 border-line/70 ps-4 ms-2">{groups[k].map(Row)}</div>
              </section>
            ))}
          {ListMore}
          {visible.length === 0 && <Empty icon={ListTodo} title={t('noMatches')} />}
        </div>
      )}
      </Marquee>

      {/* Pulse + upcoming */}
      {!loading && tasks.length > 0 && (
        <div className="grid lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] gap-6 mt-14">
          <div className="relative overflow-hidden rounded-[32px] hero-gradient text-white p-8 sm:p-10 shadow-glow">
            <div className="absolute -bottom-24 -end-16 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/70">{t('productivityPulse')}</p>
            <h3 className="font-display text-3xl sm:text-[2.6rem] font-extrabold tracking-[-0.035em] leading-[1.08] mt-4 max-w-lg">{t('pulseTitle', { n: pulse })}</h3>
            <p className="text-white/75 mt-3 text-[15px]">{highLeft ? t('pulseHigh', { n: highLeft }) : t('pulseClear')}</p>
            <button onClick={() => { setFilter('Overdue'); setView('list'); }} className="btn mt-7 bg-white text-[#2a1fb0] hover:bg-white/90 h-11">{t('reviewOverdue')}</button>
          </div>
          <div className="rounded-[32px] bg-raised/50 p-7">
            <h3 className="font-display text-2xl font-extrabold tracking-tight text-brand-ink">{t('upcomingDeadlines')}</h3>
            <div className="space-y-3 mt-5">
              {upcoming.length === 0 && <p className="text-sm text-ink-3">{t('nothingUpcoming')}</p>}
              {upcoming.map((x) => (
                <button key={x.id} onClick={() => nav(`/tasks/${x.id}`)} className="w-full flex items-center gap-3.5 text-start group">
                  <span className="w-12 h-12 rounded-2xl bg-card shadow-soft grid place-items-center text-brand-ink transition-transform group-hover:scale-105"><CalendarDays size={18} /></span>
                  <span className="min-w-0"><span className="block font-semibold text-sm text-ink truncate group-hover:text-brand-ink">{x.title}</span><span className="block text-xs text-ink-3">{daysUntil(x.due_date) === 0 ? t('today') : daysUntil(x.due_date) === 1 ? t('tomorrow') : fmtShort(x.due_date)} · {x.project_title}</span></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((x) => x.id)} onDelete={removeSelected} />
    </Page>
  );
}
