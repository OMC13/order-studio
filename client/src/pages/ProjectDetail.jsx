import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft, CalendarRange, CheckCircle2, Download, ExternalLink, File as FileIcon, FileText, Film, FolderOpen, HardDrive, Image as ImageIcon,
  Link2, Loader2, Music, Pencil, Plus, Save, Trash2, UploadCloud, Wallet, Flag, StickyNote, HandCoins, Shapes, Lock, Eye, Kanban,
} from 'lucide-react';
import { iconOf, Page, Avatar, Progress, StatusBadge, Tag, TaskCheck, Modal, Field, Empty, CountUp, listContainer, listItem } from '../components/ui';
import { DueLabel } from '../components/ProjectCards';
import { projectsAPI, tasksAPI, projectLinksAPI, projectFilesAPI, clientsAPI, financeAPI, systemAPI, boardsAPI, errorMessage } from '../lib/api';
import { BOARD_COLORS } from '../components/BoardModal';
import { getProjectTypeIcon } from '../lib/projectTypes';
import { PRIORITY_TONE } from '../lib/constants';
import { assetUrl, cn, fileKind, fileSize, fmtDate, money, parseDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

const KIND_ICON = { image: ImageIcon, video: Film, audio: Music, text: FileText, pdf: FileText, other: FileIcon };

function Card({ title, icon: Icon, action, children, className }) {
  return (
    <motion.section variants={listItem} className={cn('surface p-6', className)}>
      {title && (
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-display font-extrabold text-lg tracking-tight text-ink flex items-center gap-2.5">{Icon && <Icon size={18} className="text-brand-ink" />}{title}</h3>
          {action}
        </div>
      )}
      {children}
    </motion.section>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const [project, setProject] = useState(null);
  const [client, setClient] = useState(null);
  const [links, setLinks] = useState([]);
  const [boards, setBoards] = useState([]);
  const [files, setFiles] = useState([]);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linkModal, setLinkModal] = useState(null); // {id?, name, url}
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [dragFile, setDragFile] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [p, l, f] = await Promise.all([projectsAPI.getById(id), projectLinksAPI.getByProject(id), projectFilesAPI.getByProject(id)]);
      setProject(p.data); setNotes(p.data.notes || ''); setLinks(l.data); setFiles(f.data);
      boardsAPI.getAll().then((r) => setBoards(r.data.filter((b) => b.project_id === Number(id)))).catch(() => {});
      clientsAPI.getById(p.data.client_id).then((r) => setClient(r.data)).catch(() => setClient(null));
    } catch (e) { setProject(null); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load, dataVersion]);

  if (loading) return <Page><div className="skeleton h-14 w-2/3 mb-4" /><div className="skeleton h-8 w-1/3 mb-10" /><div className="grid lg:grid-cols-3 gap-6"><div className="skeleton h-80 lg:col-span-2 rounded-3xl" /><div className="skeleton h-80 rounded-3xl" /></div></Page>;
  if (!project) return <Page><Empty icon={Shapes} title={t('projectNotFound')} action={<Link to="/projects" className="btn btn-primary">{t('backToProjects')}</Link>} /></Page>;

  const p = project;
  const tasks = [...(p.tasks || [])].sort((a, b) => (parseDate(a.due_date) || 8.64e15) - (parseDate(b.due_date) || 8.64e15));
  const todo = tasks.filter((x) => !x.completed);
  const done = tasks.filter((x) => x.completed);
  const locked = ['Postponed', 'Canceled'].includes(p.status);
  const TypeIcon = getProjectTypeIcon(p.type) || Shapes;
  const received = (p.payments || []).filter((x) => x.status === 'Received').reduce((s, x) => s + x.amount, 0);
  const pending = (p.payments || []).filter((x) => x.status !== 'Received').reduce((s, x) => s + x.amount, 0);

  const toggle = async (task) => {
    try { await tasksAPI.toggle(task.id); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const delTask = async (task) => {
    if (!(await confirm({ title: t('deleteTask'), message: task.title }))) return;
    try { await tasksAPI.delete(task.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const delProject = async () => {
    if (!(await confirm({ title: t('deleteProject'), message: t('deleteProjectMsg', { name: p.title }) }))) return;
    try { await projectsAPI.delete(p.id); toast(t('deleted')); bump(); nav('/projects'); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const saveNotes = async () => {
    setSavingNotes(true);
    try { await projectsAPI.update(p.id, { ...p, notes }); toast(t('notesSaved')); } catch (e) { toast(errorMessage(e), 'error'); } finally { setSavingNotes(false); }
  };
  const saveLink = async () => {
    if (!linkModal?.name?.trim() || !linkModal?.url?.trim()) return;
    const url = /^https?:\/\//i.test(linkModal.url) ? linkModal.url : `https://${linkModal.url}`;
    try {
      linkModal.id ? await projectLinksAPI.update(linkModal.id, { name: linkModal.name, url }) : await projectLinksAPI.create({ project_id: p.id, name: linkModal.name, url });
      setLinkModal(null); load();
    } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const delLink = async (l) => {
    if (!(await confirm({ title: t('deleteLink'), message: l.name }))) return;
    await projectLinksAPI.delete(l.id); load();
  };
  const upload = async (list) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    setUploading(true);
    try { for (const f of arr) await projectFilesAPI.upload(p.id, f); toast(t('filesUploaded', { n: arr.length })); load(); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setUploading(false); }
  };
  const delFile = async (f) => {
    if (!(await confirm({ title: t('deleteFile'), message: f.name }))) return;
    await projectFilesAPI.delete(f.id); setPreview(null); load();
  };
  const delPayment = async (pay) => {
    if (!(await confirm({ title: t('deletePayment'), message: money(pay.amount) }))) return;
    await financeAPI.delete(pay.id); bump();
  };
  const folder = p?.folder_path || client?.folder_path;
  const openFolder = async () => { try { await systemAPI.openFolder(folder); } catch (e) { toast(errorMessage(e), 'error'); } };

  const renderTask = (task) => (
    <motion.div key={task.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
      onClick={() => nav(`/tasks/${task.id}`)}
      className={cn('group relative p-4 rounded-2xl bg-card cursor-pointer transition-all duration-200 ring-1 ring-line/50 hover:shadow-lift hover:-translate-y-0.5',
        task.completed && 'bg-soft/80 ring-transparent')}>
      <div className="flex items-start gap-3">
        <div className="pt-0.5"><TaskCheck checked={!!task.completed} onChange={() => toggle(task)} disabled={locked} /></div>
        <div className="flex-1 min-w-0">
          {!task.completed && <Tag tone={PRIORITY_TONE[task.priority || 'Medium']} className="mb-2">{t((task.priority || 'Medium').toLowerCase())}</Tag>}
          <p className={cn('font-semibold leading-snug', task.completed ? 'line-through text-ink-3' : 'text-ink')}>{task.title}</p>
          {task.description && !task.completed && <p className="text-[13px] text-ink-2 mt-1 line-clamp-2">{task.description}</p>}
          <p className="text-[11px] mt-2.5 text-ink-3">{task.completed ? t('completed') : <DueLabel date={task.due_date} />}</p>
        </div>
      </div>
      {!locked && (
        <div className="absolute top-3 end-3 flex opacity-0 group-hover:opacity-100 transition-opacity glass rounded-lg">
          <button onClick={(e) => { e.stopPropagation(); requestCreate('task', { item: task }); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink"><Pencil size={13} /></button>
          <button onClick={(e) => { e.stopPropagation(); delTask(task); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-bad"><Trash2 size={13} /></button>
        </div>
      )}
    </motion.div>
  );

  return (
    <Page>
      <Link to="/projects" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-3 hover:text-brand-ink transition-colors mb-6 group"><ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1 rtl:-scale-x-100 rtl:group-hover:translate-x-1" />{t('projects')}</Link>

      {/* Hero */}
      <div className="relative mb-10">
        {p.image_url && (
          <motion.div initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} className="relative h-56 sm:h-72 rounded-[32px] overflow-hidden mb-8 shadow-lift">
            <img src={assetUrl(p.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          </motion.div>
        )}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <StatusBadge value={p.status} label={t(p.status)} size="md" />
              <Tag tone={PRIORITY_TONE[p.priority || 'Medium']}>{t((p.priority || 'Medium').toLowerCase())}</Tag>
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">{t('createdOn', { d: fmtDate(p.created_at) })}</span>
            </div>
            <h1 className="font-display text-[2.4rem] sm:text-[3.4rem] font-extrabold tracking-[-0.045em] leading-[1.02] text-ink text-balance">{p.title}</h1>
            <Link to={`/clients/${p.client_id}`} className="inline-flex items-center gap-2.5 mt-4 text-ink-2 hover:text-brand-ink transition-colors">
              <Avatar src={p.client_photo_url} name={p.client_name} icon={iconOf(p.client_avatar_icon)} size={28} /><span className="text-[15px]">{t('forClient')} <b className="text-ink">{p.client_name}</b>{p.company_name && ` · ${p.company_name}`}</span>
            </Link>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={delProject} className="btn btn-danger btn-icon h-11 w-11"><Trash2 size={17} /></button>
            <button onClick={() => requestCreate('project', { item: p })} className="btn btn-soft h-11"><Pencil size={16} />{t('edit')}</button>
            <button disabled={locked} onClick={() => requestCreate('task', { projectId: p.id })} className="btn btn-primary h-11"><Plus size={17} />{t('addTask')}</button>
          </div>
        </div>
        {locked && <div className="mt-5 flex items-center gap-2 p-3.5 rounded-2xl bg-warn/10 text-warn text-sm font-medium"><Lock size={16} />{t('lockedHint', { s: t(p.status) })}</div>}
      </div>

      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* Progress */}
          <Card>
            <div className="flex items-end justify-between gap-4">
              <div><p className="kicker">{t('overallProgress')}</p><p className="font-display text-xl font-bold text-ink mt-1.5">{todo[0] ? todo[0].title : done.length ? t('allTasksDone') : t('noTasksYet')}</p><p className="text-xs text-ink-3 mt-0.5">{todo[0] ? t('nextMilestone') : ''}</p></div>
              <p className="font-display text-5xl font-extrabold text-brand-ink tracking-tight"><CountUp value={p.progress || 0} />%</p>
            </div>
            <Progress value={p.progress || 0} height="h-3" className="mt-5" barClass={p.status === 'Completed' ? 'bg-ok' : undefined} />
            <div className="flex justify-between text-xs text-ink-3 mt-3"><span>{t('nCompleted', { n: done.length })}</span><span>{t('nRemaining', { n: todo.length })}</span></div>
          </Card>

          {p.description && <Card title={t('brief')} icon={FileText}><p className="text-[15px] leading-relaxed text-ink-2 whitespace-pre-wrap">{p.description}</p></Card>}

          {/* Task breakdown */}
          <motion.section variants={listItem}>
            <div className="flex items-end justify-between mb-5 mt-2">
              <div><h2 className="font-display text-2xl font-extrabold tracking-tight text-ink">{t('taskBreakdown')}</h2><p className="text-sm text-ink-3 mt-0.5">{t('taskBreakdownSub')}</p></div>
            </div>
            <div className="grid md:grid-cols-2 gap-5">
              {[[t('toDo'), todo, 'bg-brand'], [t('done'), done, 'bg-ok']].map(([label, list, dot], col) => (
                <div key={label}>
                  <p className="flex items-center gap-2 mb-3 px-1 text-[12px] font-bold uppercase tracking-[0.16em] text-ink-2"><span className={cn('w-2 h-2 rounded-full', dot)} />{label} ({list.length})</p>
                  <div className="space-y-3">
                    <AnimatePresence initial={false}>{list.map((task) => renderTask(task))}</AnimatePresence>
                    {col === 0 && !locked && (
                      <button onClick={() => requestCreate('task', { projectId: p.id })} className="w-full h-14 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold text-ink-3 hover:text-brand-ink hover:bg-brand-soft/50 transition-all" style={{ outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' }}>
                        <Plus size={16} />{t('addTask')}
                      </button>
                    )}
                    {col === 1 && list.length === 0 && <p className="text-xs text-ink-3 text-center py-6 rounded-2xl bg-soft/60">{t('nothingDoneYet')}</p>}
                  </div>
                </div>
              ))}
            </div>
          </motion.section>

          {/* Files */}
          <Card title={t('files')} icon={FileIcon} action={<button onClick={() => fileRef.current?.click()} className="btn btn-soft btn-sm"><UploadCloud size={14} />{t('upload')}</button>}>
            <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
            <div onDragOver={(e) => { e.preventDefault(); setDragFile(true); }} onDragLeave={() => setDragFile(false)} onDrop={(e) => { e.preventDefault(); setDragFile(false); upload(e.dataTransfer.files); }}
              className={cn('rounded-2xl transition-all', dragFile && 'ring-2 ring-brand bg-brand-soft/40 p-2')}>
              {files.length === 0 ? (
                <button onClick={() => fileRef.current?.click()} className="w-full py-10 rounded-2xl flex flex-col items-center gap-2 text-ink-3 hover:text-brand-ink hover:bg-brand-soft/40 transition-colors" style={{ outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' }}>
                  {uploading ? <Loader2 className="animate-spin" /> : <UploadCloud size={26} />}<span className="text-sm font-semibold">{t('dropFiles')}</span><span className="text-[11px]">{t('maxFile')}</span>
                </button>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {uploading && <div className="flex items-center gap-3 p-3 rounded-2xl bg-soft"><Loader2 size={18} className="animate-spin text-brand-ink" /><span className="text-sm text-ink-2">{t('uploading')}</span></div>}
                  {files.map((f) => {
                    const kind = fileKind(f.name); const I = KIND_ICON[kind];
                    return (
                      <button key={f.id} onClick={() => setPreview(f)} className="group flex items-center gap-3 p-2.5 rounded-2xl bg-soft hover:bg-brand-soft/60 transition-colors text-start">
                        {kind === 'image' ? <img src={assetUrl(f.file_path)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="w-11 h-11 rounded-xl object-cover" /> : <span className="w-11 h-11 rounded-xl bg-card grid place-items-center text-brand-ink"><I size={18} /></span>}
                        <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate">{f.name}</span><span className="block text-[11px] text-ink-3">{fileSize(f.file_size)} · {fmtDate(f.created_at)}</span></span>
                        <Eye size={15} className="text-ink-3 opacity-0 group-hover:opacity-100 transition-opacity me-1" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-6 min-w-0">
          <Card className="bg-soft/80 dark:bg-card">
            <p className="kicker mb-5">{t('quickInfo')}</p>
            <div className="space-y-5">
              {[[Wallet, t('totalBudget'), money(p.price)], [CalendarRange, t('timeline'), `${fmtDate(p.start_date, { month: 'short', day: 'numeric' })} → ${fmtDate(p.deadline, { month: 'short', day: 'numeric', year: 'numeric' })}`], [Flag, t('deadline'), <DueLabel date={p.deadline} done={p.status === 'Completed'} />], [TypeIcon, t('type'), p.type || '—']].map(([I, l, v], i) => (
                <div key={i} className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-card dark:bg-raised text-brand-ink grid place-items-center shrink-0 shadow-soft dark:shadow-none"><I size={18} /></div>
                  <div className="min-w-0"><p className="kicker">{l}</p><div className="font-display font-bold text-ink truncate">{v}</div></div>
                </div>
              ))}
            </div>
          </Card>

          {/* Local workspace */}
          {folder && (
            <motion.section variants={listItem} className="rounded-3xl p-6 bg-[#15132b] dark:bg-[#0d1117] dark:ring-1 dark:ring-line/60 text-white relative overflow-hidden">
              <div className="absolute -top-16 -end-16 w-48 h-48 rounded-full bg-[#6d5dfc]/25 blur-3xl" />
              <div className="relative flex items-start justify-between">
                <div><h3 className="font-display font-extrabold text-lg">{t('localWorkspace')}</h3><p className="text-sm text-white/50">{p.folder_path ? t('projectFolder') : t('clientFolder')}</p></div>
                <div className="w-11 h-11 rounded-2xl bg-white/10 grid place-items-center"><FolderOpen size={19} className="text-[#a5b4fc]" /></div>
              </div>
              <div className="relative mt-5 flex items-center gap-2 p-2 ps-3 rounded-2xl bg-white/5 ring-1 ring-white/10">
                <HardDrive size={16} className="text-white/50 shrink-0" /><span className="flex-1 font-mono text-[12px] text-white/75 truncate" dir="ltr">{folder}</span>
                <button onClick={openFolder} className="btn btn-sm bg-white text-[#15132b] hover:bg-white/90">{t('open')}</button>
              </div>
            </motion.section>
          )}

          {/* Boards */}
          <Card title={t('boards')} icon={Kanban} action={<button onClick={() => requestCreate('board', { projectId: p.id })} className="btn btn-soft btn-sm"><Plus size={14} />{t('add')}</button>}>
            {boards.length === 0 ? <p className="text-sm text-ink-3">{t('noProjectBoards')}</p> : (
              <div className="space-y-2">
                {boards.map((b) => (
                  <Link key={b.id} to={`/boards/${b.id}`} className="flex items-center gap-3 p-2.5 rounded-xl bg-soft hover:bg-brand-soft/60 transition-colors">
                    <span className={cn('w-9 h-9 rounded-lg bg-gradient-to-br grid place-items-center text-white', BOARD_COLORS[b.color] || BOARD_COLORS.indigo)}><Kanban size={15} /></span>
                    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate">{b.title}</span><span className="block text-[11px] text-ink-3">{t('nCards', { n: b.card_count })} · {b.card_count ? Math.round((b.done_count / b.card_count) * 100) : 0}%</span></span>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Payments */}
          <Card title={t('financials')} icon={HandCoins} action={<button onClick={() => requestCreate('payment', { projectId: p.id })} className="btn btn-soft btn-sm"><Plus size={14} />{t('add')}</button>}>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3.5 rounded-2xl bg-ok/10"><p className="kicker !text-ok">{t('received')}</p><p className="font-display text-xl font-extrabold text-ink mt-1">{money(received)}</p></div>
              <div className="p-3.5 rounded-2xl bg-warn/10"><p className="kicker !text-warn">{t('outstanding')}</p><p className="font-display text-xl font-extrabold text-ink mt-1">{money(pending)}</p></div>
            </div>
            <Progress value={p.price ? (received / p.price) * 100 : 0} barClass="bg-ok" />
            <p className="text-[11px] text-ink-3 mt-2">{t('paidOfBudget', { a: money(received), b: money(p.price) })}</p>
            <div className="space-y-2 mt-4">
              {(p.payments || []).map((pay) => (
                <div key={pay.id} className="group flex items-center gap-3 p-2.5 rounded-xl hover:bg-soft transition-colors">
                  <StatusBadge value={pay.status} label={t(pay.status)} dot={false} />
                  <span className="flex-1 min-w-0 text-[12px] text-ink-3 truncate">{fmtDate(pay.payment_date)}{pay.notes && ` · ${pay.notes}`}</span>
                  <span className="font-bold text-sm text-ink">{money(pay.amount)}</span>
                  <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => requestCreate('payment', { item: { ...pay, project_title: p.title } })} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink"><Pencil size={13} /></button>
                    <button onClick={() => delPayment(pay)} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-bad"><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Links */}
          <Card title={t('links')} icon={Link2} action={<button onClick={() => setLinkModal({ name: '', url: '' })} className="btn btn-soft btn-sm"><Plus size={14} />{t('add')}</button>}>
            {links.length === 0 ? <p className="text-sm text-ink-3">{t('noLinks')}</p> : (
              <div className="space-y-2">
                {links.map((l) => (
                  <div key={l.id} className="group flex items-center gap-3 p-2.5 rounded-xl bg-soft hover:bg-brand-soft/60 transition-colors">
                    <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(l.url)}&sz=64`} alt="" className="w-8 h-8 rounded-lg bg-card p-1.5" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                    <a href={l.url} target="_blank" rel="noreferrer" className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink truncate hover:text-brand-ink">{l.name}</span><span className="block text-[11px] text-ink-3 truncate" dir="ltr">{l.url.replace(/^https?:\/\//, '')}</span></a>
                    <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                      <a href={l.url} target="_blank" rel="noreferrer" className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink"><ExternalLink size={13} /></a>
                      <button onClick={() => setLinkModal(l)} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink"><Pencil size={13} /></button>
                      <button onClick={() => delLink(l)} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:text-bad"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Notes */}
          <Card title={t('notes')} icon={StickyNote} action={notes !== (p.notes || '') && <button onClick={saveNotes} disabled={savingNotes} className="btn btn-primary btn-sm">{savingNotes ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}{t('save')}</button>}>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={6} placeholder={t('notesPh')} className="field" onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveNotes(); } }} />
            <p className="text-[11px] text-ink-3 mt-2">Ctrl + S</p>
          </Card>
        </div>
      </motion.div>

      {/* Link modal */}
      <Modal open={!!linkModal} onClose={() => setLinkModal(null)} size="sm" icon={Link2} title={linkModal?.id ? t('editLink') : t('addLink')}
        footer={<><button className="btn btn-soft" onClick={() => setLinkModal(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={saveLink}><Save size={15} />{t('save')}</button></>}>
        <div className="space-y-4 pt-2">
          <Field label={t('name')}><input autoFocus className="field" value={linkModal?.name || ''} onChange={(e) => setLinkModal({ ...linkModal, name: e.target.value })} placeholder="Figma, Drive, Brief…" /></Field>
          <Field label="URL"><input className="field" dir="ltr" value={linkModal?.url || ''} onChange={(e) => setLinkModal({ ...linkModal, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && saveLink()} placeholder="https://" /></Field>
        </div>
      </Modal>

      <FilePreview file={preview} onClose={() => setPreview(null)} onDelete={delFile} onSaved={load} />
    </Page>
  );
}

function FilePreview({ file, onClose, onDelete, onSaved }) {
  const { t, toast } = useApp();
  const [text, setText] = useState('');
  const [orig, setOrig] = useState('');
  const [saving, setSaving] = useState(false);
  const kind = file ? fileKind(file.name) : null;
  useEffect(() => {
    if (file && kind === 'text') fetch(assetUrl(file.file_path)).then((r) => r.text()).then((x) => { setText(x); setOrig(x); }).catch(() => setText(''));
  }, [file]);
  const save = async () => {
    setSaving(true);
    try { await projectFilesAPI.saveContent(file.id, text); setOrig(text); toast(t('fileSaved')); onSaved(); } catch (e) { toast(errorMessage(e), 'error'); } finally { setSaving(false); }
  };
  const url = file ? assetUrl(file.file_path) : '';
  return (
    <Modal open={!!file} onClose={onClose} size="lg" title={file?.name} subtitle={file ? `${fileSize(file.file_size)} · ${fmtDate(file.created_at)}` : ''}
      footer={file && <>
        <button onClick={() => onDelete(file)} className="btn btn-danger me-auto"><Trash2 size={15} />{t('delete')}</button>
        <a href={url} download={file.name} className="btn btn-soft"><Download size={15} />{t('download')}</a>
        {kind === 'text' && <button onClick={save} disabled={saving || text === orig} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}{t('save')}</button>}
      </>}>
      {file && (
        <div className="rounded-2xl overflow-hidden bg-soft">
          {kind === 'image' && <img src={url} alt="" className="w-full max-h-[65vh] object-contain" />}
          {kind === 'video' && <video src={url} controls className="w-full max-h-[65vh] bg-black" />}
          {kind === 'audio' && <div className="p-8"><audio src={url} controls className="w-full" /></div>}
          {kind === 'pdf' && <iframe title="pdf" src={url} className="w-full h-[65vh] bg-white" />}
          {kind === 'text' && <textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" className="w-full h-[55vh] p-5 bg-transparent font-mono text-[13px] leading-relaxed text-ink outline-none resize-none" />}
          {kind === 'other' && <div className="py-16 text-center"><FileIcon size={36} className="mx-auto text-ink-3" /><p className="text-sm text-ink-2 mt-3">{t('noPreview')}</p></div>}
        </div>
      )}
    </Modal>
  );
}
