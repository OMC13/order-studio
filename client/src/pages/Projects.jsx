import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Marquee, { applyMarquee } from '../components/Marquee';
import { useWorkspace } from '../components/Workspaces';
import { ExternalLink as CtxOpen, Eye as CtxPeek, Pencil as CtxEdit, ListPlus as CtxTask, Kanban as CtxBoard, ReceiptText as CtxInvoice, PauseCircle as CtxPause, XCircle as CtxCancel, PlayCircle as CtxResume, CheckSquare as CtxSelect, Trash2 as CtxDelete } from 'lucide-react';
import { openContextMenu } from '../components/ContextMenu';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownAZ, CalendarClock, CircleDollarSign, Columns3, FolderKanban, Grid2x2, LayoutGrid, ListChecks, Plus, Rows3,
  Search, Shapes, Flag, ArrowDownUp, MousePointerClick, Zap, CheckCircle2, Wallet,
} from 'lucide-react';
import { Page, PageHeader, Segmented, SearchInput, Popover, MenuItem, MenuLabel, Empty, Skeletons, CountUp, listContainer, listItem } from '../components/ui';
import { CustomToolbar, FilterChips, SortMenu, SaveOrderBar, SelectionBar, SortableCollection } from '../components/collection';
import { ProjectCard, ProjectCompact, ProjectRow, ProjectBoard, FeaturedProject } from '../components/ProjectCards';
import { ProjectDrawer } from '../components/Drawers';
import { projectsAPI, projectSortsAPI, errorMessage } from '../lib/api';
import { PROJECT_STATUSES, PRIORITIES, TONE, STATUS_TONE, PRIORITY_TONE } from '../lib/constants';
import { getProjectTypeIcon } from '../lib/projectTypes';
import { usePersistentState, useLongPress, useSelection, useCustomSorts, useEvent, useProgressive } from '../lib/hooks';
import { applyOrder, cn, mergeOrder, money, parseDate, daysUntil } from '../lib/utils';
import { useApp } from '../context/AppContext';

const GRID = {
  grid: 'grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5',
  compact: 'grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4',
  list: 'flex flex-col gap-2.5',
};

export default function Projects() {
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const { label: wsLabel } = useWorkspace();
  const nav = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = usePersistentState('os-projects-status', null);
  const [priority, setPriority] = usePersistentState('os-projects-priority', null);
  const [type, setType] = usePersistentState('os-projects-type', null);
  const [view, setView] = usePersistentState('os-projects-view', 'grid');
  const [sortType, setSortType] = usePersistentState('os-projects-sort', 'alphabet');
  const [direction, setDirection] = usePersistentState('os-projects-dir', 'asc');
  const [drawer, setDrawer] = useState(null);
  const custom = useCustomSorts(projectSortsAPI, 'os-projects-custom-id');
  const selection = useSelection();
  const longPress = useLongPress((id) => selection.begin(id));

  const load = useCallback(async () => {
    try { const r = await projectsAPI.getAll(); setProjects(r.data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const existingTypes = useMemo(() => [...new Set(projects.map((p) => p.type).filter(Boolean))].sort(), [projects]);
  useEffect(() => { if (type && projects.length && !existingTypes.includes(type)) setType(null); }, [existingTypes]);

  // Sorted (unfiltered) list — used for drag reordering
  const sorted = useMemo(() => {
    if (sortType === 'custom') return applyOrder(projects, custom.order);
    const cmp = {
      alphabet: (a, b) => (a.title || '').localeCompare(b.title || ''),
      date: (a, b) => (parseDate(a.created_at) || 0) - (parseDate(b.created_at) || 0),
      deadline: (a, b) => (parseDate(a.deadline) || 8.64e15) - (parseDate(b.deadline) || 8.64e15),
      tasks: (a, b) => (a.totalTasks || 0) - (b.totalTasks || 0),
      price: (a, b) => (a.price || 0) - (b.price || 0),
      progress: (a, b) => (a.progress || 0) - (b.progress || 0),
    }[sortType] || (() => 0);
    const list = [...projects].sort(cmp);
    return direction === 'desc' ? list.reverse() : list;
  }, [projects, sortType, direction, custom.order]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sorted.filter((p) =>
      (!status || p.status === status) &&
      (!type || p.type === type) &&
      (!priority || (p.priority || 'Medium') === priority) &&
      (!q || [p.title, p.client_name, p.description, p.type].some((v) => v && v.toLowerCase().includes(q))));
  }, [sorted, search, status, type, priority]);

  const [rendered, Sentinel] = useProgressive(visible, 48, `${search}|${status}|${type}|${priority}|${view}|${sortType}|${direction}`);
  const indexOf = useMemo(() => new Map(visible.map((x, i) => [x.id, i])), [visible]);
  const counts = useMemo(() => Object.fromEntries(PROJECT_STATUSES.map((s) => [s, projects.filter((p) => p.status === s).length])), [projects]);

  const featured = useMemo(() => projects.filter((p) => p.status === 'Active')
    .sort((a, b) => (b.priority === 'High') - (a.priority === 'High') || (parseDate(a.deadline) || 8.64e15) - (parseDate(b.deadline) || 8.64e15))[0], [projects]);

  const onReorder = (subsetNew) => {
    custom.arrange(mergeOrder(sorted.map((p) => p.id), subsetNew));
    setSortType('custom');
  };

  const open = useEvent((p, e) => {
    if (longPress.consumed()) return;
    if (selection.mode) return selection.toggle(p.id);
    if (e && (e.ctrlKey || e.metaKey)) return selection.begin(p.id);
    setDrawer(p);
  });
  const edit = useEvent((p) => requestCreate('project', { item: p }));
  const remove = useEvent(async (p) => {
    if (!(await confirm({ title: t('deleteProject'), message: t('deleteProjectMsg', { name: p.title }) }))) return;
    try { await projectsAPI.delete(p.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
 });
  const removeSelected = async () => {
    const n = selection.ids.length;
    if (!(await confirm({ title: t('deleteNProjects', { n }), message: t('cannotUndo') }))) return;
    try { await Promise.all(selection.ids.map((id) => projectsAPI.delete(id))); toast(t('deleted')); selection.exit(); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const move = async (p, newStatus) => {
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, status: newStatus } : x)));
    try { await projectsAPI.updateStatus(p.id, newStatus); toast(t('statusChanged', { s: t(newStatus) })); bump(); }
    catch (e) { toast(errorMessage(e), 'error'); load(); }
  };

  const projectMenu = useEvent((e, p) => openContextMenu(e, [
    { header: p.title },
    { label: t('viewDetails'), icon: CtxOpen, onClick: () => nav(`/projects/${p.id}`) },
    { label: t('quickView'), icon: CtxPeek, onClick: () => setDrawer(p) },
    { label: t('editProject'), icon: CtxEdit, onClick: () => edit(p) },
    'sep',
    { label: t('newTask'), icon: CtxTask, onClick: () => requestCreate('task', { projectId: p.id }) },
    { label: t('newBoard'), icon: CtxBoard, onClick: () => requestCreate('board', { projectId: p.id }) },
    { label: t('createInvoice'), icon: CtxInvoice, onClick: () => nav(`/invoices/new?project=${p.id}`) },
    'sep',
    ...(['Postponed', 'Canceled'].includes(p.status)
      ? [{ label: t('resume'), icon: CtxResume, onClick: () => move(p, 'Active') }]
      : [{ label: t('postpone'), icon: CtxPause, onClick: () => move(p, 'Postponed') }, { label: t('cancelProject'), icon: CtxCancel, onClick: () => move(p, 'Canceled') }]),
    { label: t('select'), icon: CtxSelect, onClick: () => selection.begin(p.id) },
    'sep',
    { label: t('delete'), icon: CtxDelete, danger: true, onClick: () => remove(p) },
  ]));

  const Card = view === 'list' ? ProjectRow : view === 'compact' ? ProjectCompact : ProjectCard;
  const filtering = !!(search || status || type || priority);

  const TypeIcon = type ? getProjectTypeIcon(type) : Shapes;
  const elements = {
    search: { label: t('search'), icon: Search, grow: true, node: <SearchInput value={search} onChange={setSearch} placeholder={t('searchProjects')} /> },
    status: { label: t('statusFilter'), icon: ListChecks, node: (
      <FilterChips allLabel={t('all')} total={projects.length} value={status} onChange={setStatus}
        options={PROJECT_STATUSES.map((s) => ({ value: s, label: t(s), count: counts[s], dot: TONE[STATUS_TONE[s]].dot }))} />
    ) },
    priority: { label: t('priorityFilter'), icon: Flag, node: (
      <FilterChips allLabel={t('anyPriority')} value={priority} onChange={setPriority}
        options={PRIORITIES.map((p) => ({ value: p, label: t(p.toLowerCase()), dot: TONE[PRIORITY_TONE[p]].dot }))} />
    ) },
    type: { label: t('typeFilter'), icon: Shapes, node: (
      <Popover width={280} trigger={(o) => (
        <button className={cn('btn h-10', type ? 'btn-primary' : 'btn-soft', o && !type && 'bg-raised')}>{TypeIcon && <TypeIcon size={16} />}<span className="max-w-[150px] truncate">{type || t('allTypes')}</span></button>
      )}>
        {(close) => (<div>
          <MenuItem active={!type} onClick={() => { setType(null); close(); }}>{t('allTypes')}</MenuItem>
          <MenuLabel>{t('typesInUse')}</MenuLabel>
          {existingTypes.map((x) => { const I = getProjectTypeIcon(x); return <MenuItem key={x} icon={I} active={type === x} onClick={() => { setType(x); close(); }} right={<span className="text-[11px] text-ink-3">{projects.filter((p) => p.type === x).length}</span>}>{x}</MenuItem>; })}
        </div>)}
      </Popover>
    ) },
    sort: { label: t('sortOptions'), icon: ArrowDownUp, node: (
      <SortMenu sortType={sortType} setSortType={setSortType} direction={direction} setDirection={setDirection} custom={custom}
        options={[
          { value: 'alphabet', label: t('sortAlphabet'), icon: ArrowDownAZ },
          { value: 'date', label: t('sortCreated'), icon: CalendarClock },
          { value: 'deadline', label: t('sortDeadline'), icon: Flag },
          { value: 'tasks', label: t('sortTasks'), icon: ListChecks },
          { value: 'progress', label: t('sortProgress'), icon: Zap },
          { value: 'price', label: t('sortPrice'), icon: CircleDollarSign },
        ]} />
    ) },
    view: { label: t('viewMode'), icon: LayoutGrid, node: (
      <Segmented value={view} onChange={setView} layoutId="proj-view" options={[
        { value: 'grid', icon: LayoutGrid, title: t('viewGrid') },
        { value: 'compact', icon: Grid2x2, title: t('viewCompact') },
        { value: 'list', icon: Rows3, title: t('viewList') },
        { value: 'board', icon: Columns3, title: t('viewBoard') },
      ]} />
    ) },
  };

  const totalValue = projects.reduce((s, p) => s + (p.price || 0), 0);
  const doneTasks = projects.reduce((s, p) => s + (p.completedTasks || 0), 0);

  return (
    <Page>
      <PageHeader eyebrow={t('workspaceManagement')} title={wsLabel('projects')} subtitle={t('projectsSub')}
        actions={<>
          <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>
          <button onClick={() => requestCreate('project')} className="btn btn-primary h-11"><Plus size={18} />{t('newProject')}</button>
        </>} />

      {/* Spotlight row */}
      <AnimatePresence>
        {!loading && featured && !filtering && view !== 'board' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }} className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 mb-8">
            <FeaturedProject project={featured} onOpen={() => setDrawer(featured)} />
            <div className="surface p-7 flex flex-col">
              <p className="kicker">{t('globalStatus')}</p>
              <div className="space-y-5 mt-5">
                {[[Zap, 'info', counts.Active, t('activeProjects')], [CheckCircle2, 'ok', doneTasks, t('completedTasks')], [Wallet, 'violet', null, t('portfolioValue')]].map(([I, tone, v, l], i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className={cn('w-12 h-12 rounded-2xl grid place-items-center', TONE[tone].pill)}><I size={21} /></div>
                    <div><p className="font-display text-2xl font-extrabold text-ink leading-none">{v === null ? money(totalValue) : <CountUp value={v} />}</p><p className="text-[13px] text-ink-2 mt-1">{l}</p></div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mb-6">
        <CustomToolbar scope="projects" elements={elements} defaultOrder={['search', 'status', 'priority', 'type', 'sort', 'view']} />
      </div>

      {loading ? (
        <div className={GRID.grid}><Skeletons count={8} className="h-[360px] rounded-3xl" /></div>
      ) : visible.length === 0 ? (
        <Empty icon={FolderKanban} title={projects.length ? t('noMatches') : t('noProjectsYet')} text={projects.length ? t('noMatchesText') : t('noProjectsText')}
          action={projects.length ? <button className="btn btn-soft" onClick={() => { setSearch(''); setStatus(null); setType(null); setPriority(null); }}>{t('clearFilters')}</button> : <button className="btn btn-primary" onClick={() => requestCreate('project')}><Plus size={16} />{t('newProject')}</button>} />
      ) : view === 'board' ? (
        <ProjectBoard projects={visible} onOpen={(p) => setDrawer(p)} onMove={move} columns={status ? [status] : PROJECT_STATUSES} />
      ) : (
        <Marquee key={view} onSelect={applyMarquee(selection)} className="min-h-[50vh]">
          <SortableCollection items={rendered} onReorder={onReorder} disabled={selection.mode} className={GRID[view]} layout={view}
            renderItem={(p, overlay) => (
              <div data-select-id={overlay ? undefined : p.id} className={overlay ? 'h-full' : 'h-full rise'} style={overlay ? undefined : { animationDelay: `${Math.min(indexOf.get(p.id) || 0, 12) * 28}ms` }} {...(overlay ? {} : longPress.bind(p.id))} onContextMenu={overlay ? undefined : (e) => projectMenu(e, p)}>
                <Card project={p} overlay={overlay} onOpen={open} onEdit={edit} onDelete={remove}
                  selecting={selection.mode} selected={selection.has(p.id)} />
              </div>
            )} />
          {Sentinel}
        </Marquee>
      )}

      {!loading && visible.length > 0 && view !== 'board' && (
        <p className="text-center text-xs text-ink-3 mt-8">{t('showingN', { a: visible.length, b: projects.length })} · {t('dragTip')}</p>
      )}

      <SaveOrderBar custom={custom} />
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((p) => p.id)} onDelete={removeSelected} />
      <ProjectDrawer project={drawer} open={!!drawer} onClose={() => setDrawer(null)} onEdit={edit} onDelete={remove} onChanged={load} />
    </Page>
  );
}
