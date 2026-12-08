import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

/* Clients as circles (active = focus their tasks, potential = open profile) */
function ClientCircles({ clients, focusId, onClick, onMenu, faded, badge }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-5">
      {clients.map((c, i) => (
        <button key={c.id} onClick={() => onClick(c)} onContextMenu={(e) => onMenu(e, c)} style={{ animationDelay: `${Math.min(i, 14) * 30}ms` }}
          className="rise group w-[84px] flex flex-col items-center text-center">
          <span className={cn('relative rounded-full p-[3px] transition-all duration-300 group-hover:-translate-y-1', focusId === c.id ? 'bg-gradient-to-br from-brand-2 to-brand shadow-glow' : 'bg-line/60 group-hover:bg-brand/40')}>
            <span className="block rounded-full p-[2px] bg-canvas">
              <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={64} className={cn(faded && 'opacity-80 group-hover:opacity-100 transition-opacity')} />
            </span>
            {badge?.(c) > 0 && <span className="absolute -bottom-0.5 -end-0.5 min-w-[22px] h-[22px] px-1 rounded-full bg-brand text-brand-on text-[11px] font-bold grid place-items-center ring-[3px] ring-canvas">{badge(c)}</span>}
          </span>
          <span className="mt-2 text-[12.5px] font-semibold text-ink leading-tight line-clamp-2 group-hover:text-brand-ink transition-colors">{c.full_name}</span>
          {c.company_name && <span className="text-[10.5px] text-ink-3 truncate max-w-full">{c.company_name}</span>}
        </button>
      ))}
    </div>
  );
}

import { AnimatePresence, motion } from 'framer-motion';
import { Clapperboard, CalendarDays, ShoppingBag, ShoppingCart, Package, ArrowUpRight, Briefcase, CheckCheck, Crosshair, ListTodo, Pencil, Plus, Trash2, Users, Wallet, X, Sparkles, Star, StickyNote, SlidersHorizontal, Eye, EyeOff, ChevronUp, ChevronDown, Columns2, Square, RotateCcw, UserPlus, ExternalLink, FolderPlus, Check } from 'lucide-react';
import { iconOf, Page, PageHeader, Stat, CountUp, Avatar, Progress, Tag, TaskCheck, Empty, Skeletons, Popover, MenuItem, MenuLabel, Modal, listContainer, listItem } from '../components/ui';
import { openContextMenu } from '../components/ContextMenu';
import { usePersistentState } from '../lib/hooks';
import { useNavigate } from 'react-router-dom';
import { ProjectDrawer } from '../components/Drawers';
import { DueLabel } from '../components/ProjectCards';
import { dashboardAPI, tasksAPI, projectsAPI, clientsAPI, notesAPI, contentAPI, ordersAPI, businessAPI, errorMessage } from '../lib/api';
import DashboardGrid from '../components/DashboardGrid';
import { useWorkspace } from '../components/Workspaces';
import { SocialIcon } from '../components/SocialIcon';
import { CONTENT_STAGES } from '../lib/workspaces';
import { assetUrl, compactMoney } from '../lib/utils';
import { NoteCard, useNoteActions, NOTE_GRID } from '../components/Notes';
import { PRIORITY_TONE } from '../lib/constants';
import { cn, daysUntil, fmtDate, greetingKey, money, monthDay, parseDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function Dashboard() {
  const { t, settings, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const [data, setData] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [notes, setNotes] = useState([]);
  const noteActions = useNoteActions();
  const [loading, setLoading] = useState(true);
  const [projectFilter, setProjectFilter] = useState(null);
  const [focusClient, setFocusClient] = useState(null);
  const [drawer, setDrawer] = useState(null);

  const ws = useWorkspace();
  const has = (k) => ws.modules.includes(k);
  const [content, setContent] = useState([]);
  const [orders, setOrders] = useState([]);
  const [biz, setBiz] = useState(null);
  const load = useCallback(async () => {
    try {
      const [o, tk, p, c, n] = await Promise.all([dashboardAPI.getOverview(), tasksAPI.getAll(), projectsAPI.getAll(), clientsAPI.getAll(), notesAPI.getAll()]);
      setData(o.data); setTasks(tk.data); setProjects(p.data); setClients(c.data); setNotes(n.data.filter((x) => x.important));
      contentAPI.getAll().then((r) => setContent(r.data)).catch(() => {});
      ordersAPI.getAll().then((r) => setOrders(r.data)).catch(() => {});
      businessAPI.stats().then((r) => setBiz(r.data)).catch(() => {});
    } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const activeProjectIds = useMemo(() => new Set(projects.filter((p) => p.status === 'Active').map((p) => p.id)), [projects]);
  const openTasks = useMemo(() => tasks.filter((x) => !x.completed && activeProjectIds.has(x.project_id)), [tasks, activeProjectIds]);
  const streamTasks = useMemo(() => {
    let list = openTasks;
    if (projectFilter) list = list.filter((x) => x.project_id === projectFilter);
    else if (focusClient) list = list.filter((x) => projects.find((p) => p.id === x.project_id)?.client_id === focusClient);
    return [...list].sort((a, b) => (parseDate(a.due_date) || 8.64e15) - (parseDate(b.due_date) || 8.64e15));
  }, [openTasks, projectFilter, focusClient, projects]);

  const weekDue = openTasks.filter((x) => { const d = daysUntil(x.due_date); return d !== null && d <= 7; }).length;
  const timeline = useMemo(() => [...(data?.activeProjects || [])].sort((a, b) => (parseDate(a.deadline) || 8.64e15) - (parseDate(b.deadline) || 8.64e15)), [data]);
  const activeClients = useMemo(() => clients.filter((c) => c.status === 'Active').map((c) => ({ ...c, active: projects.filter((p) => p.client_id === c.id && p.status === 'Active').length })).sort((a, b) => b.active - a.active), [clients, projects]);

  const toggle = async (task) => {
    try {
      setTasks((ts) => ts.map((x) => (x.id === task.id ? { ...x, completed: 1 } : x)));
      await tasksAPI.toggle(task.id);
      toast(t('taskDone'));
      bump();
    } catch (e) { toast(errorMessage(e), 'error'); load(); }
  };
  const removeTask = async (task) => {
    if (!(await confirm({ title: t('deleteTask'), message: task.title }))) return;
    try { await tasksAPI.delete(task.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const deleteProject = async (p) => {
    if (!(await confirm({ title: t('deleteProject'), message: t('deleteProjectMsg', { name: p.title }) }))) return;
    try { await projectsAPI.delete(p.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  const name = settings.name ? settings.name.split(' ')[0] : '';
  const focused = clients.find((c) => c.id === focusClient);
  const filteredProject = projects.find((p) => p.id === projectFilter);
  const potentialClients = useMemo(() => clients.filter((c) => c.status === 'Potential'), [clients]);
  const nav = useNavigate();
  const [customize, setCustomize] = useState(false);

  const clientMenu = (e, c) => openContextMenu(e, [
    { header: c.full_name },
    { label: t('openClient'), icon: ExternalLink, onClick: () => nav(`/clients/${c.id}`) },
    c.status === 'Active' && { label: focusClient === c.id ? t('clearFocus') : t('focusTasks'), icon: Crosshair, onClick: () => { setFocusClient(focusClient === c.id ? null : c.id); setProjectFilter(null); } },
    { label: t('editClient'), icon: Pencil, onClick: () => requestCreate('client', { item: c }) },
    { label: t('newProject'), icon: FolderPlus, onClick: () => requestCreate('project', { clientId: c.id }) },
    { label: t('addNote'), icon: StickyNote, onClick: () => requestCreate('note', { tags: [{ kind: 'client', id: c.id, label: c.full_name, photo: c.photo_url, icon: c.avatar_icon }] }) },
  ]);
  const projectMenu = (e, p) => openContextMenu(e, [
    { header: p.title },
    { label: t('viewDetails'), icon: ExternalLink, onClick: () => nav(`/projects/${p.id}`) },
    { label: t('showTasks'), icon: ListTodo, onClick: () => { setProjectFilter(projectFilter === p.id ? null : p.id); setFocusClient(null); } },
    { label: t('editProject'), icon: Pencil, onClick: () => requestCreate('project', { item: p }) },
    { label: t('newTask'), icon: Plus, onClick: () => requestCreate('task', { projectId: p.id }) },
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: () => deleteProject(p) },
  ]);
  const taskMenu = (e, task) => openContextMenu(e, [
    { header: task.title },
    { label: t('markDone'), icon: Check, onClick: () => toggle(task) },
    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('task', { item: task }) },
    { label: t('openProject'), icon: ExternalLink, onClick: () => nav(`/projects/${task.project_id}`) },
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: () => removeTask(task) },
  ]);

  const sections = {
    notes: notes.length > 0 && (
        <section className="rounded-[28px] p-5 sm:p-6 bg-warn/[.07] ring-1 ring-warn/25 fade-in">
          <div className="flex items-center justify-between mb-4">
            <h2 className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-ink">
              <span className="w-8 h-8 rounded-xl bg-warn/15 text-warn grid place-items-center"><Star size={16} fill="currentColor" /></span>
              {t('importantNotes')}<span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{notes.length}</span>
            </h2>
            <Link to="/notes" className="text-sm font-bold text-brand-ink hover:underline flex items-center gap-1">{t('allNotes')}<ArrowUpRight size={15} className="rtl:-scale-x-100" /></Link>
          </div>
          <div className={NOTE_GRID}>
            {notes.slice(0, 8).map((n) => <NoteCard key={n.id} note={n} compact onEdit={noteActions.edit} onOpen={noteActions.open} onPatch={noteActions.patch} onDelete={noteActions.remove} />)}
          </div>
        </section>
    ),
    stats: (
      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5">
        {loading ? <Skeletons count={4} className="h-[168px] rounded-3xl" /> : <>
          <Stat icon={Briefcase} tone="info" label={t('activeProjects')} value={<CountUp value={data?.stats?.activeProjects} />} sub={t('ofTotal', { n: data?.stats?.totalProjects || 0 })} onClick={() => {}} />
          <Stat icon={ListTodo} tone="warn" label={t('openTasks')} value={<CountUp value={openTasks.length} />} sub={t('dueThisWeek', { n: weekDue })} />
          <Stat icon={Users} tone="violet" label={t('clients')} value={<CountUp value={data?.stats?.totalClients} />} sub={t('nActive', { n: data?.stats?.activeClients || 0 })} />
          <Stat hero icon={Wallet} label={t('totalIncome')} value={<CountUp value={data?.financial?.total_income || 0} format={(v) => money(Math.round(v))} />} sub={t('pendingAmount', { v: money(data?.financial?.pending_payments || 0) })} />
        </>}
      </motion.div>
    ),
    timeline: (
        <section>
          <div className="flex items-end justify-between mb-5">
            <div><h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">{t('projectTimeline')}</h2><p className="text-sm text-ink-3 mt-0.5">{t('timelineSub')}</p></div>
            <Link to="/projects" className="text-sm font-bold text-brand-ink hover:underline flex items-center gap-1">{t('viewAll')}<ArrowUpRight size={15} className="rtl:-scale-x-100" /></Link>
          </div>
          {loading ? <div className="space-y-3"><Skeletons count={3} className="h-24 rounded-2xl" /></div> : timeline.length === 0 ? (
            <Empty icon={Sparkles} title={t('noActiveProjects')} text={t('noActiveProjectsText')} action={<button onClick={() => requestCreate('project')} className="btn btn-primary"><Plus size={16} />{t('newProject')}</button>} />
          ) : (
            <motion.div variants={listContainer} initial="hidden" animate="show" className="space-y-3">
              {timeline.map((p) => {
                const md = monthDay(p.deadline);
                const d = daysUntil(p.deadline);
                return (
                  <motion.div key={p.id} variants={listItem} onClick={() => setDrawer(p)} onContextMenu={(e) => projectMenu(e, p)}
                    className={cn('group flex items-center gap-5 p-4 pe-5 rounded-3xl bg-card cursor-pointer transition-all duration-300 hover:shadow-lift hover:-translate-y-0.5 dark:hover:ring-1 dark:hover:ring-brand/30',
                      projectFilter === p.id && 'ring-2 ring-brand')}>
                    <div className={cn('w-16 h-16 rounded-2xl grid place-items-center shrink-0 transition-colors', d !== null && d < 0 ? 'bg-bad/10' : 'bg-soft group-hover:bg-brand-soft')}>
                      <div className="text-center leading-none">
                        <p className={cn('text-[10px] font-bold tracking-wider', d !== null && d < 0 ? 'text-bad' : 'text-ink-3')}>{md.m}</p>
                        <p className={cn('font-display text-2xl font-extrabold mt-1', d !== null && d < 0 ? 'text-bad' : 'text-brand-ink')}>{md.d}</p>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display font-bold text-[1.05rem] text-ink truncate group-hover:text-brand-ink transition-colors">{p.title}</h3>
                        {p.priority === 'High' && <Tag tone="bad">{t('urgent')}</Tag>}
                      </div>
                      <p className="text-[13px] text-ink-3 truncate flex items-center gap-1.5 mt-0.5"><Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={16} />{p.client_name} · <DueLabel date={p.deadline} /></p>
                      <div className="flex items-center gap-3 mt-2.5"><Progress value={p.progress} height="h-1" className="flex-1" /><span className="text-[11px] font-bold text-ink-2 w-9 text-end">{p.progress}%</span></div>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); setProjectFilter(projectFilter === p.id ? null : p.id); setFocusClient(null); }} title={t('showTasks')}
                      className={cn('shrink-0 w-10 h-10 rounded-xl grid place-items-center transition-all', projectFilter === p.id ? 'bg-brand text-brand-on' : 'text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-brand-soft hover:text-brand-ink')}>
                      <ListTodo size={17} />
                    </button>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </section>
    ),
    activeClients: activeClients.length > 0 && (
      <section>
        <div className="flex items-end justify-between mb-5">
          <div><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('activeClients')}</h2><p className="text-sm text-ink-3 mt-0.5">{t('focusHint')}</p></div>
          <Link to="/clients" className="text-sm font-bold text-brand-ink hover:underline">{t('viewAll')}</Link>
        </div>
        <ClientCircles clients={activeClients} focusId={focusClient} badge={(c) => c.active} onMenu={clientMenu}
          onClick={(c) => { setFocusClient(focusClient === c.id ? null : c.id); setProjectFilter(null); }} />
      </section>
    ),
    potentialClients: (
      <section>
        <div className="flex items-end justify-between mb-5">
          <div><h2 className="font-display text-xl font-extrabold tracking-tight text-ink flex items-center gap-2">{t('potentialClients')}<span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{potentialClients.length}</span></h2><p className="text-sm text-ink-3 mt-0.5">{t('potentialHint')}</p></div>
          <button onClick={() => requestCreate('client')} className="btn btn-soft btn-sm"><UserPlus size={14} />{t('add')}</button>
        </div>
        {potentialClients.length === 0
          ? <p className="text-sm text-ink-3 py-6">{t('noPotential')}</p>
          : <ClientCircles clients={potentialClients} faded onMenu={clientMenu} onClick={(c) => nav(`/clients/${c.id}`)} />}
      </section>
    ),
    contentStats: (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5">
        <Stat icon={Clapperboard} tone="violet" label={t('inProgress')} value={<CountUp value={content.filter((c) => !['Idea', 'Published'].includes(c.stage)).length} />} sub={t('nIdeas', { n: content.filter((c) => c.stage === 'Idea').length })} />
        <Stat icon={CalendarDays} tone="warn" label={t('thisWeek')} value={<CountUp value={content.filter((c) => c.stage !== 'Published' && c.publish_date && daysUntil(c.publish_date) >= 0 && daysUntil(c.publish_date) <= 7).length} />} sub={t('toPublish')} />
        <Stat icon={CheckCheck} tone="ok" label={t('published')} value={<CountUp value={content.filter((c) => c.stage === 'Published').length} />} />
        <Stat hero icon={Wallet} label={t('brandDeals')} value={<CountUp value={content.reduce((s, c) => s + (c.deal_amount || 0), 0)} format={(v) => money(Math.round(v))} />} />
      </div>
    ),
    contentPipeline: (
      <section className="h-full rounded-[28px] bg-soft/70 dark:bg-card/60 p-5">
        <div className="flex items-center justify-between mb-4"><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('pipeline')}</h2><Link to="/content" className="text-sm font-bold text-brand-ink hover:underline">{t('viewAll')}</Link></div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2.5">
          {CONTENT_STAGES.map((s) => (
            <Link key={s} to="/content" className="rounded-2xl bg-card p-3.5 hover:shadow-lift transition-shadow">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-3">{t(`stage_${s}`)}</p>
              <p className="font-display text-2xl font-extrabold text-ink mt-1">{content.filter((c) => c.stage === s).length}</p>
            </Link>
          ))}
        </div>
      </section>
    ),
    upcomingContent: (
      <section className="h-full rounded-[28px] bg-soft/70 dark:bg-card/60 p-5">
        <div className="flex items-center justify-between mb-4"><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('upcomingPosts')}</h2><button onClick={() => requestCreate('content')} className="btn btn-soft btn-sm"><Plus size={14} />{t('add')}</button></div>
        <div className="space-y-2">
          {content.filter((c) => c.stage !== 'Published').sort((a, b) => (parseDate(a.publish_date) || 8.64e15) - (parseDate(b.publish_date) || 8.64e15)).slice(0, 8).map((c) => (
            <button key={c.id} onClick={() => requestCreate('content', { item: c })} className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-card text-start hover:shadow-soft transition-shadow">
              <span className="w-10 h-10 rounded-xl bg-soft overflow-hidden grid place-items-center text-ink-3 shrink-0">{c.cover_url ? <img src={assetUrl(c.cover_url)} alt="" className="w-full h-full object-cover" /> : <Clapperboard size={16} />}</span>
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate">{c.title}</span><span className="flex items-center gap-1.5 text-[11px] text-ink-3">{(c.platforms || []).map((p) => <SocialIcon key={p} kind={p} size={11} />)}{t(`stage_${c.stage}`)}</span></span>
              <span className="text-[11px] font-bold text-ink-2 whitespace-nowrap">{c.publish_date ? <DueLabel date={c.publish_date} /> : '—'}</span>
            </button>
          ))}
          {content.length === 0 && <p className="text-sm text-ink-3 py-6 text-center">{t('noContentYet')}</p>}
        </div>
      </section>
    ),
    salesStats: (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5">
        <Stat icon={ShoppingBag} tone="info" label={t('openOrders')} value={<CountUp value={biz?.open || 0} />} sub={t('nTotal', { n: biz?.orders || 0 })} />
        <Stat icon={Wallet} tone="ok" label={t('salesThisMonth')} value={<CountUp value={biz?.monthSales || 0} format={(v) => money(Math.round(v))} />} />
        <Stat icon={ShoppingCart} tone="warn" label={t('expensesModule')} value={<CountUp value={biz?.expenses || 0} format={(v) => money(Math.round(v))} />} />
        <Stat hero icon={Wallet} label={t('profit')} value={<CountUp value={biz?.profit || 0} format={(v) => money(Math.round(v))} />} sub={t('salesMinusExpenses')} />
      </div>
    ),
    recentOrders: (
      <section className="h-full rounded-[28px] bg-soft/70 dark:bg-card/60 p-5">
        <div className="flex items-center justify-between mb-4"><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('recentOrders')}</h2><button onClick={() => requestCreate('order')} className="btn btn-soft btn-sm"><Plus size={14} />{t('newOrder')}</button></div>
        <div className="space-y-2">
          {orders.slice(0, 8).map((o) => (
            <button key={o.id} onClick={() => requestCreate('order', { item: o })} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-card text-start hover:shadow-soft transition-shadow">
              <span className="font-mono text-[12px] font-semibold text-ink-2">{o.number}</span>
              <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">{o.customer_name || o.client_name || '—'}</span>
              <span className="text-[11px] text-ink-3">{t(`os_${o.status}`)}</span>
              <span className="font-display font-extrabold text-ink">{money(o.total)}</span>
            </button>
          ))}
          {orders.length === 0 && <p className="text-sm text-ink-3 py-6 text-center">{t('noOrdersYet')}</p>}
        </div>
      </section>
    ),
    lowStock: (
      <section className="h-full rounded-[28px] bg-soft/70 dark:bg-card/60 p-5">
        <div className="flex items-center justify-between mb-4"><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('lowStock')}</h2><Link to="/products" className="text-sm font-bold text-brand-ink hover:underline">{t('viewAll')}</Link></div>
        <div className="space-y-2">
          {(biz?.lowStock || []).map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-2xl bg-card">
              <span className="w-10 h-10 rounded-xl bg-soft overflow-hidden grid place-items-center text-ink-3">{p.image_url ? <img src={assetUrl(p.image_url)} alt="" className="w-full h-full object-cover" /> : <Package size={16} />}</span>
              <span className="flex-1 text-sm font-semibold text-ink truncate">{p.name}</span>
              <span className="text-xs font-bold text-bad">{t('nInStock', { n: p.stock })}</span>
            </div>
          ))}
          {!biz?.lowStock?.length && <p className="text-sm text-ink-3 py-6 text-center">{t('allGood')}</p>}
        </div>
      </section>
    ),
    upNext: (
        <section>
          <div className="rounded-[28px] bg-soft/70 dark:bg-card/60 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5"><h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('upNext')}</h2><span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{streamTasks.length}</span></div>
              <Popover width={260} align="end" trigger={<button className={cn('btn btn-sm', projectFilter || focusClient ? 'btn-primary' : 'btn-soft')}><Crosshair size={14} />{t('focus')}</button>}>
                {(close) => (
                  <div>
                    <MenuItem active={!projectFilter && !focusClient} onClick={() => { setProjectFilter(null); setFocusClient(null); close(); }}>{t('allActiveTasks')}</MenuItem>
                    {activeClients.length > 0 && <MenuLabel>{t('byClient')}</MenuLabel>}
                    {activeClients.map((c) => <MenuItem key={c.id} active={focusClient === c.id} onClick={() => { setFocusClient(c.id); setProjectFilter(null); close(); }}>{c.full_name}</MenuItem>)}
                    {timeline.length > 0 && <MenuLabel>{t('byProject')}</MenuLabel>}
                    {timeline.map((p) => <MenuItem key={p.id} active={projectFilter === p.id} onClick={() => { setProjectFilter(p.id); setFocusClient(null); close(); }}>{p.title}</MenuItem>)}
                  </div>
                )}
              </Popover>
            </div>
            <AnimatePresence>
              {(focused || filteredProject) && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="flex items-center gap-2 mb-3 ps-3 pe-1.5 h-9 rounded-xl bg-brand-soft text-brand-ink text-xs font-semibold">
                    <Crosshair size={13} /><span className="flex-1 truncate">{focused ? focused.full_name : filteredProject.title}</span>
                    <button onClick={() => { setFocusClient(null); setProjectFilter(null); }} className="w-6 h-6 rounded-md grid place-items-center hover:bg-card/60"><X size={13} /></button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="space-y-2 max-h-[620px] overflow-y-auto -mx-1 px-1">
              {loading ? <Skeletons count={4} className="h-[72px] rounded-2xl" /> : streamTasks.length === 0 ? (
                <div className="py-10 text-center"><div className="w-12 h-12 mx-auto rounded-2xl bg-ok/10 text-ok grid place-items-center mb-3"><CheckCheck size={22} /></div><p className="font-semibold text-ink text-sm">{t('allCaughtUp')}</p><p className="text-xs text-ink-3 mt-1">{t('allCaughtUpText')}</p></div>
              ) : (
                <AnimatePresence initial={false}>
                  {streamTasks.map((task) => (
                    <motion.div key={task.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}
                      onClick={() => requestCreate('task', { item: task })} onContextMenu={(e) => taskMenu(e, task)}
                      className="group flex items-start gap-3 p-3.5 rounded-2xl bg-card cursor-pointer transition-all hover:shadow-soft dark:hover:bg-raised/60">
                      <div className="pt-0.5"><TaskCheck checked={false} onChange={() => toggle(task)} /></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-ink leading-snug">{task.title}</p>
                        <p className="text-[11px] text-ink-3 mt-1 truncate">{task.project_title} · <DueLabel date={task.due_date} /></p>
                      </div>
                      <div className="relative flex flex-col items-end">
                        <Tag tone={PRIORITY_TONE[task.priority || 'Medium']} className="transition-opacity group-hover:opacity-0">{t((task.priority || 'Medium').toLowerCase())}</Tag>
                        <div className="absolute top-0 end-0 flex opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={(e) => { e.stopPropagation(); requestCreate('task', { item: task }); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-brand-soft"><Pencil size={13} /></button>
                          <button onClick={(e) => { e.stopPropagation(); removeTask(task); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={13} /></button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
            <Link to="/tasks" className="mt-4 btn btn-soft w-full h-11 bg-card dark:bg-raised/60 text-[13px] uppercase tracking-[0.12em]">{t('viewAllTasks')}</Link>
          </div>
        </section>
    ),
  };

  return (
    <Page>
      <PageHeader
        eyebrow={fmtDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}
        title={`${t(greetingKey())}${name ? `, ${name}` : ''}.`}
        subtitle={loading ? ' ' : has('projects') ? t('dashSubtitle', { tasks: weekDue, projects: data?.stats?.activeProjects || 0 }) : ws.active?.name}
        actions={<>
          <button onClick={() => setCustomize(!customize)} className={cn('btn h-11', customize ? 'btn-primary' : 'btn-soft')} title={t('customizeDashboard')}><SlidersHorizontal size={17} /><span className="hidden xl:inline">{t('customize')}</span></button>
          <button onClick={() => requestCreate('note')} className="btn btn-soft h-11"><StickyNote size={17} />{t('quickNote')}</button>
          {has('projects') && <button onClick={() => requestCreate('task')} className="btn btn-soft h-11"><Plus size={17} />{t('newTask')}</button>}
          {has('content') && <button onClick={() => requestCreate('content')} className="btn btn-primary h-11"><Plus size={17} />{t('newContent')}</button>}
          {has('orders') && <button onClick={() => requestCreate('order')} className="btn btn-primary h-11"><Plus size={17} />{t('newOrder')}</button>}
          {has('projects') && !has('content') && !has('orders') && <button onClick={() => requestCreate('project')} className="btn btn-primary h-11"><Plus size={17} />{t('newProject')}</button>}
        </>}
      />

      <DashboardGrid key={ws.active?.id || 'main'} storageKey={`os-dash-${ws.active?.id || 'main'}`} editing={customize} setEditing={setCustomize} widgets={[
        ...(has('content') ? [{ id: 'contentStats', title: t('statsWidget'), node: sections.contentStats, w: 12, h: 4 }] : []),
        ...(has('orders') ? [{ id: 'salesStats', title: t('statsWidget'), node: sections.salesStats, w: 12, h: 4 }] : []),
        ...(has('projects') ? [{ id: 'stats', title: t('statsWidget'), node: sections.stats, w: 12, h: 4 }] : []),
        ...(notes.length ? [{ id: 'notes', title: t('importantNotes'), node: sections.notes, w: 12, h: 7 }] : []),
        ...(has('content') ? [{ id: 'contentPipeline', title: t('pipeline'), node: sections.contentPipeline, w: 6, h: 5 }, { id: 'upcomingContent', title: t('upcomingPosts'), node: sections.upcomingContent, w: 6, h: 9 }] : []),
        ...(has('orders') ? [{ id: 'recentOrders', title: t('recentOrders'), node: sections.recentOrders, w: 7, h: 9 }] : []),
        ...(has('products') ? [{ id: 'lowStock', title: t('lowStock'), node: sections.lowStock, w: 5, h: 9 }] : []),
        ...(has('projects') ? [{ id: 'timeline', title: t('projectTimeline'), node: sections.timeline, w: 7, h: 11 }, { id: 'upNext', title: t('upNext'), node: sections.upNext, w: 5, h: 11 }] : []),
        ...(has('clients') ? [{ id: 'activeClients', title: t('activeClients'), node: sections.activeClients || <p className="text-sm text-ink-3">{t('noActiveClients')}</p>, w: 6, h: 6 }, { id: 'potentialClients', title: t('potentialClients'), node: sections.potentialClients, w: 6, h: 6 }] : []),
      ]} />

      <ProjectDrawer project={drawer} open={!!drawer} onClose={() => setDrawer(null)} onEdit={(p) => requestCreate('project', { item: p })} onDelete={deleteProject} onChanged={load} />
    </Page>
  );
}
