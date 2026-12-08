import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink as CtxOpen, Eye as CtxPeek, Pencil as CtxEdit, FolderPlus as CtxProject, StickyNote as CtxNote, FolderOpen as CtxFolder, ReceiptText as CtxInvoice, CheckSquare as CtxSelect, Trash2 as CtxDelete } from 'lucide-react';
import { openContextMenu } from '../components/ContextMenu';
import { useNavigate } from 'react-router-dom';
import Marquee, { applyMarquee } from '../components/Marquee';
import { useWorkspace } from '../components/Workspaces';
import { ArrowDownAZ, ArrowDownUp, CalendarClock, CircleDollarSign, CircleUserRound, Briefcase, LayoutGrid, ListChecks, MousePointerClick, Rows3, Search, UserPlus, Users } from 'lucide-react';
import { Page, PageHeader, Segmented, SearchInput, Empty, Skeletons, CountUp, listContainer, listItem } from '../components/ui';
import { CustomToolbar, FilterChips, SortMenu, SaveOrderBar, SelectionBar, SortableCollection } from '../components/collection';
import { ClientCard, ClientBubble, ClientRow } from '../components/ClientCards';
import { ClientDrawer } from '../components/Drawers';
import { clientsAPI, projectsAPI, clientSortsAPI, systemAPI, errorMessage } from '../lib/api';
import { CLIENT_STATUSES, TONE, STATUS_TONE } from '../lib/constants';
import { usePersistentState, useLongPress, useSelection, useCustomSorts, useEvent, useProgressive } from '../lib/hooks';
import { applyOrder, cn, compactMoney, mergeOrder, parseDate, daysUntil } from '../lib/utils';
import { useApp } from '../context/AppContext';

const GRID = {
  grid: 'grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5',
  circle: 'grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8 gap-x-4 gap-y-6',
  list: 'flex flex-col gap-3',
};

export default function Clients() {
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const { label: wsLabel } = useWorkspace();
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = usePersistentState('os-clients-status', null);
  const [view, setView] = usePersistentState('os-clients-view', 'grid');
  const [sortType, setSortType] = usePersistentState('os-clients-sort', 'alphabet');
  const [direction, setDirection] = usePersistentState('os-clients-dir', 'asc');
  const [drawer, setDrawer] = useState(null);
  const custom = useCustomSorts(clientSortsAPI, 'os-clients-custom-id');
  const selection = useSelection();
  const longPress = useLongPress((id) => selection.begin(id));

  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([clientsAPI.getAll(), projectsAPI.getAll()]);
      setClients(c.data); setProjects(p.data);
    } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  // Enrich clients with project stats
  const enriched = useMemo(() => clients.map((c) => {
    const ps = projects.filter((p) => p.client_id === c.id);
    const open = ps.filter((p) => !['Completed', 'Canceled'].includes(p.status) && p.deadline).sort((a, b) => parseDate(a.deadline) - parseDate(b.deadline));
    const next = open[0]?.deadline;
    return { ...c, activeCount: ps.filter((p) => p.status === 'Active').length, lifetime: ps.reduce((s, p) => s + (p.price || 0), 0), nextDeadline: next, overdue: next && daysUntil(next) < 0 };
  }), [clients, projects]);

  const sorted = useMemo(() => {
    if (sortType === 'custom') return applyOrder(enriched, custom.order);
    const cmp = {
      alphabet: (a, b) => (a.full_name || '').localeCompare(b.full_name || ''),
      date: (a, b) => (parseDate(a.created_at) || 0) - (parseDate(b.created_at) || 0),
      projects: (a, b) => (a.project_count || 0) - (b.project_count || 0),
      value: (a, b) => (a.lifetime || 0) - (b.lifetime || 0),
    }[sortType] || (() => 0);
    const list = [...enriched].sort(cmp);
    return direction === 'desc' ? list.reverse() : list;
  }, [enriched, sortType, direction, custom.order]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sorted.filter((c) => (!status || c.status === status) && (!q || [c.full_name, c.company_name, c.email, c.phone].some((v) => v && v.toLowerCase().includes(q))));
  }, [sorted, search, status]);
  const [rendered, Sentinel] = useProgressive(visible, 48, `${search}|${status}|${view}|${sortType}|${direction}`);
  const indexOf = useMemo(() => new Map(visible.map((x, i) => [x.id, i])), [visible]);
  const counts = useMemo(() => Object.fromEntries(CLIENT_STATUSES.map((s) => [s, clients.filter((c) => c.status === s).length])), [clients]);

  const onReorder = (subsetNew) => { custom.arrange(mergeOrder(sorted.map((c) => c.id), subsetNew)); setSortType('custom'); };
  const open = useEvent((c, e) => {
    if (longPress.consumed()) return;
    if (selection.mode) return selection.toggle(c.id);
    if (e && (e.ctrlKey || e.metaKey)) return selection.begin(c.id);
    setDrawer(c);
  });
  const edit = useEvent((c) => requestCreate('client', { item: c }));
  const folder = useEvent(async (c) => { try { await systemAPI.openFolder(c.folder_path); } catch (e) { toast(errorMessage(e), 'error'); } });
  const remove = useEvent(async (c) => {
    if (!(await confirm({ title: t('deleteClient'), message: t('deleteClientMsg', { name: c.full_name }) }))) return;
    try { await clientsAPI.delete(c.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
 });
  const removeSelected = async () => {
    const n = selection.ids.length;
    if (!(await confirm({ title: t('deleteNClients', { n }), message: t('deleteClientsMsg') }))) return;
    try { await Promise.all(selection.ids.map((id) => clientsAPI.delete(id))); toast(t('deleted')); selection.exit(); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  const navTo = useNavigate();
  const clientMenu = useEvent((e, c) => openContextMenu(e, [
    { header: c.full_name },
    { label: t('openClient'), icon: CtxOpen, onClick: () => navTo(`/clients/${c.id}`) },
    { label: t('quickView'), icon: CtxPeek, onClick: () => setDrawer(c) },
    { label: t('editClient'), icon: CtxEdit, onClick: () => edit(c) },
    'sep',
    { label: t('newProject'), icon: CtxProject, onClick: () => requestCreate('project', { clientId: c.id }) },
    { label: t('addNote'), icon: CtxNote, onClick: () => requestCreate('note', { tags: [{ kind: 'client', id: c.id, label: c.full_name, photo: c.photo_url, icon: c.avatar_icon }] }) },
    { label: t('createInvoice'), icon: CtxInvoice, onClick: () => navTo(`/invoices/new?client=${c.id}`) },
    c.folder_path && { label: t('openFolder'), icon: CtxFolder, onClick: () => folder(c) },
    { label: t('select'), icon: CtxSelect, onClick: () => selection.begin(c.id) },
    'sep',
    { label: t('delete'), icon: CtxDelete, danger: true, onClick: () => remove(c) },
  ]));
  const Card = view === 'list' ? ClientRow : view === 'circle' ? ClientBubble : ClientCard;
  const activeValue = enriched.filter((c) => c.status === 'Active').reduce((s, c) => s + c.lifetime, 0);

  const elements = {
    search: { label: t('search'), icon: Search, grow: true, node: <SearchInput value={search} onChange={setSearch} placeholder={t('searchClients')} /> },
    status: { label: t('statusFilter'), icon: ListChecks, node: (
      <FilterChips allLabel={t('allClients')} total={clients.length} value={status} onChange={setStatus}
        options={CLIENT_STATUSES.map((s) => ({ value: s, label: t(s), count: counts[s], dot: TONE[STATUS_TONE[s]].dot }))} />
    ) },
    sort: { label: t('sortOptions'), icon: ArrowDownUp, node: (
      <SortMenu sortType={sortType} setSortType={setSortType} direction={direction} setDirection={setDirection} custom={custom}
        options={[
          { value: 'alphabet', label: t('sortAlphabet'), icon: ArrowDownAZ },
          { value: 'date', label: t('sortCreated'), icon: CalendarClock },
          { value: 'projects', label: t('sortProjects'), icon: Briefcase },
          { value: 'value', label: t('sortValue'), icon: CircleDollarSign },
        ]} />
    ) },
    view: { label: t('viewMode'), icon: LayoutGrid, node: (
      <Segmented value={view} onChange={setView} layoutId="client-view" options={[
        { value: 'grid', icon: LayoutGrid, title: t('viewGrid') },
        { value: 'circle', icon: CircleUserRound, title: t('viewCircle') },
        { value: 'list', icon: Rows3, title: t('viewList') },
      ]} />
    ) },
  };

  return (
    <Page>
      <PageHeader eyebrow={t('directory')} title={wsLabel('clients') === t('clients') ? t('clientsTitle') : wsLabel('clients')} accent={wsLabel('clients') === t('clients') ? t('clientsAccent') : undefined} subtitle={t('clientsSub')}
        actions={<div className="flex flex-col items-end gap-4">
          <div className="hidden sm:flex gap-3">
            <div className="surface px-5 py-3.5 min-w-[150px]"><p className="kicker">{t('totalPartners')}</p><p className="font-display text-[1.7rem] font-extrabold text-ink leading-tight"><CountUp value={clients.length} /></p></div>
            <div className="surface px-5 py-3.5 min-w-[150px]"><p className="kicker !text-brand-ink">{t('activeValue')}</p><p className="font-display text-[1.7rem] font-extrabold text-ink leading-tight">{compactMoney(activeValue)}</p></div>
          </div>
          <div className="flex gap-3">
            <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>
            <button onClick={() => requestCreate('client')} className="btn btn-primary h-11"><UserPlus size={18} />{t('addClient')}</button>
          </div>
        </div>} />

      <div className="mb-6"><CustomToolbar scope="clients" elements={elements} defaultOrder={['search', 'status', 'sort', 'view']} /></div>

      {loading ? (
        <div className={GRID.grid}><Skeletons count={8} className="h-[300px] rounded-3xl" /></div>
      ) : visible.length === 0 ? (
        <Empty icon={Users} title={clients.length ? t('noMatches') : t('noClientsYet')} text={clients.length ? t('noMatchesText') : t('noClientsText')}
          action={clients.length ? <button className="btn btn-soft" onClick={() => { setSearch(''); setStatus(null); }}>{t('clearFilters')}</button> : <button className="btn btn-primary" onClick={() => requestCreate('client')}><UserPlus size={16} />{t('addClient')}</button>} />
      ) : (
        <Marquee key={view} onSelect={applyMarquee(selection)} className="min-h-[50vh]">
          <SortableCollection items={rendered} onReorder={onReorder} disabled={selection.mode} className={GRID[view]} layout={view}
            renderItem={(c, overlay) => (
              <div data-select-id={overlay ? undefined : c.id} className={overlay ? 'h-full' : 'h-full rise'} style={overlay ? undefined : { animationDelay: `${Math.min(indexOf.get(c.id) || 0, 12) * 28}ms` }} {...(overlay ? {} : longPress.bind(c.id))} onContextMenu={overlay ? undefined : (e) => clientMenu(e, c)}>
                <Card client={c} overlay={overlay} onOpen={open} onEdit={edit} onDelete={remove} onFolder={folder}
                  selecting={selection.mode} selected={selection.has(c.id)} />
              </div>
            )} />
          {Sentinel}
        </Marquee>
      )}
      {!loading && visible.length > 0 && <p className="text-center text-xs text-ink-3 mt-8">{t('showingN', { a: visible.length, b: clients.length })} · {t('dragTip')}</p>}

      <SaveOrderBar custom={custom} />
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((c) => c.id)} onDelete={removeSelected} />
      <ClientDrawer client={drawer} open={!!drawer} onClose={() => setDrawer(null)} onEdit={edit} onDelete={remove} onAddProject={(c) => requestCreate('project', { clientId: c.id })} />
    </Page>
  );
}
