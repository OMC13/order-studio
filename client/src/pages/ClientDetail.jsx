import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowDownAZ, ArrowLeft, CalendarClock, CircleDollarSign, Flag, FolderOpen, LayoutGrid, Mail, MapPin, Pencil, Phone, Plus, Rows3, Trash2, Users, Briefcase, CheckCircle2, Wallet, Hourglass, StickyNote } from 'lucide-react';
import { iconOf, Page, Avatar, StatusBadge, Segmented, SearchInput, Empty, Stat, CountUp, Popover, MenuItem, listContainer, listItem } from '../components/ui';
import { FilterChips } from '../components/collection';
import { ProjectCard, ProjectRow } from '../components/ProjectCards';
import { ProjectDrawer } from '../components/Drawers';
import { SocialLinks } from '../components/SocialIcon';
import { clientsAPI, projectsAPI, systemAPI, notesAPI, errorMessage } from '../lib/api';
import { NoteCard, NOTE_GRID, useNoteActions } from '../components/Notes';
import { PROJECT_STATUSES, TONE, STATUS_TONE } from '../lib/constants';
import { usePersistentState } from '../lib/hooks';
import { cn, fmtDate, money, parseDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function ClientDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const [client, setClient] = useState(null);
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(null);
  const [view, setView] = usePersistentState('os-client-detail-view', 'grid');
  const [sort, setSort] = usePersistentState('os-client-detail-sort', 'date');
  const [drawer, setDrawer] = useState(null);
  const [notes, setNotes] = useState([]);
  const noteActions = useNoteActions();

  const load = useCallback(async () => {
    try {
      const [c, s, p] = await Promise.all([clientsAPI.getById(id), clientsAPI.getStats(id), projectsAPI.getAll()]);
      setClient(c.data); setStats(s.data); setProjects(p.data.filter((x) => x.client_id === Number(id)));
      notesAPI.getAll().then((r) => setNotes(r.data.filter((n) => n.tags.some((tag) => (tag.kind === 'client' && tag.id === Number(id)) || (tag.kind === 'project' && tag.client_id === Number(id)))))).catch(() => {});
    } catch { setClient(null); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load, dataVersion]);

  const visible = useMemo(() => {
    const q = search.toLowerCase();
    const cmp = {
      alphabet: (a, b) => a.title.localeCompare(b.title),
      date: (a, b) => (parseDate(b.created_at) || 0) - (parseDate(a.created_at) || 0),
      deadline: (a, b) => (parseDate(a.deadline) || 8.64e15) - (parseDate(b.deadline) || 8.64e15),
      price: (a, b) => (b.price || 0) - (a.price || 0),
    }[sort];
    return projects.filter((p) => (!status || p.status === status) && (!q || p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))).sort(cmp);
  }, [projects, search, status, sort]);

  if (loading) return <Page><div className="skeleton h-64 rounded-[32px] mb-8" /><div className="grid sm:grid-cols-4 gap-5"><div className="skeleton h-40 rounded-3xl" /><div className="skeleton h-40 rounded-3xl" /><div className="skeleton h-40 rounded-3xl" /><div className="skeleton h-40 rounded-3xl" /></div></Page>;
  if (!client) return <Page><Empty icon={Users} title={t('clientNotFound')} action={<Link to="/clients" className="btn btn-primary">{t('backToClients')}</Link>} /></Page>;
  const c = client;

  const del = async () => {
    if (!(await confirm({ title: t('deleteClient'), message: t('deleteClientMsg', { name: c.full_name }) }))) return;
    try { await clientsAPI.delete(c.id); toast(t('deleted')); bump(); nav('/clients'); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const delProject = async (p) => {
    if (!(await confirm({ title: t('deleteProject'), message: t('deleteProjectMsg', { name: p.title }) }))) return;
    try { await projectsAPI.delete(p.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const openFolder = async () => { try { await systemAPI.openFolder(c.folder_path); } catch (e) { toast(errorMessage(e), 'error'); } };
  const counts = Object.fromEntries(PROJECT_STATUSES.map((s) => [s, projects.filter((p) => p.status === s).length]));
  const sortLabels = { alphabet: t('sortAlphabet'), date: t('sortNewest'), deadline: t('sortDeadline'), price: t('sortPriceHigh') };

  return (
    <Page>
      <Link to="/clients" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-3 hover:text-brand-ink transition-colors mb-6 group"><ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1 rtl:-scale-x-100" />{t('clients')}</Link>

      {/* Profile hero */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-6 mb-8">
        <div className="surface p-7 sm:p-8 flex flex-col sm:flex-row gap-7">
          <div className="relative shrink-0">
            <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={168} rounded="rounded-[28px]" className="shadow-lift" />
            <span className="absolute bottom-3 start-3"><StatusBadge value={c.status} label={t(c.status)} className="glass !text-ink" /></span>
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-[2.2rem] sm:text-[2.6rem] font-extrabold tracking-[-0.04em] leading-[1.05] text-ink">{c.full_name}</h1>
                {c.company_name && <p className="text-brand-ink font-semibold mt-1">{c.company_name}</p>}
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button onClick={del} className="btn btn-danger btn-icon"><Trash2 size={16} /></button>
                <button onClick={() => requestCreate('client', { item: c })} className="btn btn-soft btn-icon"><Pencil size={16} /></button>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mt-5 text-sm text-ink-2">
              {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-2 hover:text-brand-ink"><Mail size={15} />{c.email}</a>}
              {c.phone && <a href={`tel:${c.phone}`} className="flex items-center gap-2 hover:text-brand-ink" dir="ltr"><Phone size={15} />{c.phone}</a>}
              {c.address && <span className="flex items-center gap-2"><MapPin size={15} />{c.address}</span>}
            </div>
            <SocialLinks client={c} className="mt-5" />
            <div className="flex flex-wrap gap-3 mt-auto pt-6">
              {c.folder_path && <button onClick={openFolder} className="btn h-11 bg-[#15132b] text-white hover:brightness-125 dark:bg-raised"><FolderOpen size={16} />{t('openFolder')}</button>}
              {c.email && <a href={`mailto:${c.email}`} className="btn btn-soft h-11"><Mail size={16} />{t('sendEmail')}</a>}
              <button onClick={() => requestCreate('project', { clientId: c.id })} className="btn btn-primary h-11"><Plus size={17} />{t('newProject')}</button>
            </div>
          </div>
        </div>
        <div className="relative overflow-hidden rounded-3xl hero-gradient text-white p-7 flex flex-col shadow-glow">
          <div className="absolute -bottom-20 -end-20 w-64 h-64 rounded-full bg-white/10 blur-3xl" />
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/65">{t('overview')}</p>
          <p className="font-display text-2xl font-extrabold mt-2">{t('totalPortfolioValue')}</p>
          <p className="font-display text-5xl font-extrabold tracking-tight mt-4"><CountUp value={projects.reduce((s, p) => s + (p.price || 0), 0)} format={(v) => money(Math.round(v))} /></p>
          <p className="text-white/70 text-sm mt-2">{t('clientSince', { d: fmtDate(c.created_at) })}</p>
          {c.notes && <div className="mt-auto pt-6"><p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/60 mb-2"><StickyNote size={13} />{t('notes')}</p><p className="text-sm text-white/85 line-clamp-4 whitespace-pre-wrap">{c.notes}</p></div>}
        </div>
      </motion.div>

      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid grid-cols-2 xl:grid-cols-4 gap-5 mb-12">
        <Stat icon={Briefcase} tone="info" label={t('totalProjects')} value={<CountUp value={stats?.totalProjects} />} />
        <Stat icon={Flag} tone="ok" label={t('active')} value={<CountUp value={stats?.activeProjects} />} />
        <Stat icon={Wallet} tone="violet" label={t('received')} value={money(stats?.totalRevenue)} />
        <Stat icon={Hourglass} tone="warn" label={t('pending')} value={money(stats?.pendingPayments)} />
      </motion.div>

      {/* Notes about this client */}
      <div className="mb-12">
        <div className="flex items-end justify-between gap-4 mb-4">
          <div><h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">{t('quickNotes')}</h2><p className="text-sm text-ink-3 mt-0.5">{t('clientNotesSub')}</p></div>
          <button onClick={() => requestCreate('note', { tags: [{ kind: 'client', id: c.id, label: c.full_name, photo: c.photo_url, icon: c.avatar_icon }] })} className="btn btn-soft h-10"><Plus size={16} />{t('addNote')}</button>
        </div>
        {notes.length === 0 ? <p className="text-sm text-ink-3 p-5 rounded-2xl bg-soft/60">{t('noClientNotes')}</p> : (
          <div className={NOTE_GRID}>
            {notes.map((n) => <NoteCard key={n.id} note={n} compact onEdit={noteActions.edit} onOpen={noteActions.open} onPatch={noteActions.patch} onDelete={noteActions.remove} />)}
          </div>
        )}
      </div>

      {/* Projects */}
      <div className="flex items-end justify-between gap-4 mb-5">
        <div><h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">{t('projects')}</h2><p className="text-sm text-ink-3 mt-0.5">{t('nOfClient', { n: projects.length })}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchProjects')} className="flex-1 min-w-[220px]" />
        <FilterChips allLabel={t('all')} total={projects.length} value={status} onChange={setStatus}
          options={PROJECT_STATUSES.filter((s) => counts[s]).map((s) => ({ value: s, label: t(s), count: counts[s], dot: TONE[STATUS_TONE[s]].dot }))} />
        <Popover width={220} align="end" trigger={<button className="btn btn-soft h-10"><ArrowDownAZ size={16} />{sortLabels[sort]}</button>}>
          {(close) => [['alphabet', ArrowDownAZ], ['date', CalendarClock], ['deadline', Flag], ['price', CircleDollarSign]].map(([k, I]) => <MenuItem key={k} icon={I} active={sort === k} onClick={() => { setSort(k); close(); }}>{sortLabels[k]}</MenuItem>)}
        </Popover>
        <Segmented value={view} onChange={setView} layoutId="cd-view" options={[{ value: 'grid', icon: LayoutGrid }, { value: 'list', icon: Rows3 }]} />
      </div>
      {visible.length === 0 ? (
        <Empty icon={Briefcase} title={projects.length ? t('noMatches') : t('noProjectsYet')} action={<button onClick={() => requestCreate('project', { clientId: c.id })} className="btn btn-primary"><Plus size={16} />{t('newProject')}</button>} />
      ) : (
        <motion.div key={view} variants={listContainer} initial="hidden" animate="show" className={view === 'list' ? 'flex flex-col gap-2.5' : 'grid sm:grid-cols-2 xl:grid-cols-3 gap-5'}>
          {visible.map((p) => {
            const C = view === 'list' ? ProjectRow : ProjectCard;
            return <motion.div key={p.id} variants={listItem}><C project={p} onOpen={() => setDrawer(p)} onEdit={() => requestCreate('project', { item: p })} onDelete={() => delProject(p)} /></motion.div>;
          })}
        </motion.div>
      )}
      <ProjectDrawer project={drawer} open={!!drawer} onClose={() => setDrawer(null)} onEdit={(p) => requestCreate('project', { item: p })} onDelete={delProject} onChanged={load} />
    </Page>
  );
}
