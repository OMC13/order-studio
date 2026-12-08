import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell, Briefcase, ChevronsLeft, ChevronsRight, HandCoins, Languages, LayoutGrid, ListTodo, Moon, Plus, Search,
  Clapperboard, ShoppingBag, Package, ShoppingCart, Settings, Sun, UserPlus, Users, Wallet, Clock, AlertTriangle, FolderPlus, ListPlus, StickyNote, Kanban, FolderOpen, Download, Loader2, Waypoints, ReceiptText, Plug, Copy, CheckCircle2, Unplug,
} from 'lucide-react';
import { Popover, MenuItem, MenuLabel, Avatar, Modal, Field, Segmented } from './ui';
import CommandPalette from './CommandPalette';
import ProjectModal from './ProjectModal';
import ClientModal from './ClientModal';
import TaskModal from './TaskModal';
import PaymentModal from './PaymentModal';
import { NoteModal, NoteView } from './Notes';
import BoardModal from './BoardModal';
import TitleBar from './TitleBar';
import { WorkspaceSwitcher, useWorkspace } from './Workspaces';
import { ContentModal, ProductModal, OrderModal, ExpenseModal } from './ModuleModals';
import { MODULES } from '../lib/workspaces';
import SupportButton from './Support';
import { useUpdates, UpdateBadge, UpdateModal, UpdateToast } from './Updates';
import { ContextMenuHost } from './ContextMenu';
import { projectsAPI, tasksAPI, systemAPI, errorMessage } from '../lib/api';
import { usePersistentState, useHotkey } from '../lib/hooks';
import { cn, daysUntil, fmtShort, parseDate } from '../lib/utils';
import { useApp, useCreateRequest } from '../context/AppContext';

const LANGS = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'ar', label: 'العربية', short: 'ع' },
];

function Logo({ collapsed }) {
  return (
    <div className="flex items-center gap-3 h-11">
      <motion.div whileHover={{ rotate: -8, scale: 1.06 }} className="relative w-11 h-11 shrink-0 rounded-2xl grid place-items-center shadow-glow" style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--brand-2)), rgb(var(--brand)))' }}>
        <span className="absolute w-4 h-4 rounded-[5px] bg-brand-on/55 top-[11px] start-[11px]" />
        <span className="absolute w-4 h-4 rounded-[5px] bg-brand-on top-[17px] start-[17px]" />
      </motion.div>
      <AnimatePresence>
        {!collapsed && (
          <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} className="leading-none whitespace-nowrap">
            <p className="font-display text-[1.35rem] font-extrabold tracking-[-0.04em] text-brand-ink">Order Studio</p>
            <p className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-ink-3 mt-1.5">Freelance Suite</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Notifications({ update, onUpdate }) {
  const { t, dataVersion } = useApp();
  const nav = useNavigate();
  const [items, setItems] = useState([]);
  const [seen, setSeen] = usePersistentState('os-notif-seen', []);

  const load = useCallback(async () => {
    try {
      const [p, tk] = await Promise.all([projectsAPI.getAll(), tasksAPI.getAll()]);
      const out = [];
      p.data.forEach((x) => {
        if (!x.deadline || ['Completed', 'Canceled'].includes(x.status)) return;
        const d = daysUntil(x.deadline);
        if (d <= 2) out.push({ id: `p${x.id}-${x.deadline}`, kind: 'project', title: x.title, sub: x.client_name, date: x.deadline, d, link: `/projects/${x.id}` });
      });
      tk.data.forEach((x) => {
        if (!x.due_date || x.completed || ['Canceled', 'Postponed'].includes(x.project_status)) return;
        const d = daysUntil(x.due_date);
        if (d <= 2) out.push({ id: `t${x.id}-${x.due_date}`, kind: 'task', title: x.title, sub: x.project_title, date: x.due_date, d, link: `/tasks/${x.id}` });
      });
      out.sort((a, b) => parseDate(a.date) - parseDate(b.date));
      setItems(out);
    } catch { /* offline */ }
  }, []);
  useEffect(() => { load(); const i = setInterval(load, 60000); return () => clearInterval(i); }, [load, dataVersion]);
  const unread = items.filter((i) => !seen.includes(i.id)).length + (update?.available && !seen.includes(`upd-${update.version}`) ? 1 : 0);

  return (
    <Popover width={360} align="end" onOpenChange={undefined} trigger={(open) => (
      <button onClick={() => setTimeout(() => setSeen([...items.map((i) => i.id), ...(update?.available ? [`upd-${update.version}`] : [])]), 1200)} className={cn('relative btn btn-ghost btn-icon h-10 w-10', open && 'bg-raised text-ink')} title={t('notifications')}>
        <Bell size={19} />
        <AnimatePresence>{unread > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute top-1.5 end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center ring-2 ring-canvas">{unread > 99 ? '99+' : unread}</motion.span>}</AnimatePresence>
      </button>
    )}>
      {(close) => (
        <div>
          <div className="px-2.5 pt-1.5 pb-2 flex items-center justify-between"><p className="font-display font-bold text-ink">{t('notifications')}</p><span className="text-[11px] text-ink-3">{t('next48h')}</span></div>
          {update?.available && (
            <button onClick={() => { close(); onUpdate(); }} className="w-full flex items-start gap-3 p-2.5 rounded-xl bg-brand-soft/60 hover:bg-brand-soft text-start transition-colors mb-1">
              <span className="w-9 h-9 rounded-xl grid place-items-center shrink-0 bg-brand text-brand-on"><Download size={16} /></span>
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-ink">{t('updateAvailable')}</span><span className="block text-[11px] text-ink-3">Order Studio {update.version}</span></span>
            </button>
          )}
          {items.length === 0 && !update?.available && <div className="py-8 text-center text-sm text-ink-3">{t('allClear')}</div>}
          {items.slice(0, 40).map((n) => (
            <button key={n.id} onClick={() => { close(); nav(n.link); }} className="w-full flex items-start gap-3 p-2.5 rounded-xl hover:bg-raised/70 text-start transition-colors">
              <span className={cn('w-9 h-9 rounded-xl grid place-items-center shrink-0', n.d < 0 ? 'bg-bad/10 text-bad' : 'bg-warn/15 text-warn')}>{n.d < 0 ? <AlertTriangle size={16} /> : <Clock size={16} />}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-ink truncate">{n.title}</span>
                <span className="block text-[11px] text-ink-3 truncate">{n.kind === 'task' ? t('task') : t('project')} · {n.sub}</span>
              </span>
              <span className={cn('text-[11px] font-bold whitespace-nowrap', n.d < 0 ? 'text-bad' : 'text-warn')}>{n.d < 0 ? t('overdue') : n.d === 0 ? t('today') : fmtShort(n.date)}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

function SettingsModal({ open, onClose, onUpdates }) {
  const { t, settings, setSettings, lang, setLang, isDark, toggleTheme, toast, bump, confirm } = useApp();
  const [form, setForm] = useState(settings);
  const [info, setInfo] = useState(null);
  const [importPath, setImportPath] = useState('D:\\Home\\Coding Projects\\Ordio\\Order Studio\\server');
  const [importing, setImporting] = useState(false);
  useEffect(() => { if (open) { setForm(settings); systemAPI.info().then((r) => setInfo(r.data)).catch(() => {}); } }, [open]);
  const doImport = async () => {
    if (!(await confirm({ title: t('importOrdioQ'), message: t('importOrdioMsg'), danger: false, confirmLabel: t('import') }))) return;
    setImporting(true);
    try { const r = await systemAPI.importOrdio(importPath); toast(t('importDone', { n: r.data.projects })); bump(); onClose(); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setImporting(false); }
  };
  const save = () => { setSettings(form); onClose(); };
  return (
    <Modal open={open} onClose={onClose} size="sm" icon={Settings} title={t('settings')} subtitle={t('settingsSub')}
      footer={<><button className="btn btn-soft" onClick={onClose}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
      <div className="space-y-5 pt-2">
        <Field label={t('yourName')} hint={t('yourNameHint')}><input className="field" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Omar" /></Field>
        <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
          <Field label={t('currency')}><input className="field" value={form.currency || ''} onChange={(e) => setForm({ ...form, currency: e.target.value })} placeholder="$ / TND / €" /></Field>
          <Segmented value={form.position || 'before'} onChange={(v) => setForm({ ...form, position: v })} layoutId="cur-pos"
            options={[{ value: 'before', label: `${form.currency || '$'}100` }, { value: 'after', label: `100 ${form.currency || '$'}` }]} />
        </div>
        <Field label={t('language')}>
          <Segmented value={lang} onChange={setLang} className="w-full [&>button]:flex-1" layoutId="lang-seg" options={LANGS.map((l) => ({ value: l.code, label: l.label }))} />
        </Field>
        <Field label={t('appearance')}>
          <Segmented value={isDark ? 'dark' : 'light'} onChange={(v) => (v === 'dark') !== isDark && toggleTheme()} className="w-full [&>button]:flex-1" layoutId="theme-seg"
            options={[{ value: 'light', label: t('light'), icon: Sun }, { value: 'dark', label: t('dark'), icon: Moon }]} />
        </Field>
        <div className="pt-4 border-t border-line/60 space-y-4">
          <p className="kicker">{t('yourData')}</p>
          {info && (
            <div className="flex items-center gap-2 p-2 ps-3 rounded-xl bg-soft">
              <span className="flex-1 font-mono text-[11px] text-ink-2 truncate" dir="ltr" title={info.dataDir}>{info.dataDir}</span>
              <button onClick={() => systemAPI.openDataFolder()} className="btn btn-soft btn-sm"><FolderOpen size={13} />{t('open')}</button>
            </div>
          )}
          <Field label={t('importOrdio')} hint={t('importOrdioHint')}>
            <div className="flex gap-2">
              <input className="field font-mono text-[12px]" dir="ltr" value={importPath} onChange={(e) => setImportPath(e.target.value)} />
              {window.orderStudio?.pickFolder && <button onClick={async () => { const f = await window.orderStudio.pickFolder(); if (f) setImportPath(f); }} className="btn btn-soft h-11 shrink-0">{t('browse')}</button>}
              <button onClick={doImport} disabled={importing || !importPath.trim()} className="btn btn-soft h-11 shrink-0">{importing ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}{t('import')}</button>
            </div>
          </Field>
          <ClaudeConnect />
          <div className="flex items-center justify-between gap-3">
            {info?.version && <p className="text-[11px] text-ink-3">Order Studio {info.version}</p>}
            {window.orderStudio?.checkUpdate && <button onClick={() => { onClose(); onUpdates(); }} className="btn btn-soft btn-sm"><Download size={13} />{t('checkUpdates')}</button>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* Connect Order Studio to Claude Desktop (MCP) */
function ClaudeConnect() {
  const { t, toast } = useApp();
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => systemAPI.mcpStatus().then((r) => setSt(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!st) return null;
  const act = async (fn, msg) => { setBusy(true); try { await fn(); toast(msg); await load(); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); } };
  const snippet = JSON.stringify(st.snippet, null, 2);
  return (
    <div className="rounded-2xl ring-1 ring-line/70 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className={cn('w-10 h-10 rounded-xl grid place-items-center shrink-0', st.connected ? 'bg-ok/15 text-ok' : 'bg-brand-soft text-brand-ink')}>{st.connected ? <CheckCircle2 size={18} /> : <Plug size={18} />}</span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-ink text-sm">{t('claudeConnect')}</p>
          <p className="text-[12px] text-ink-3 leading-relaxed">{st.connected ? (st.upToDate ? t('claudeConnected') : t('claudeOutdated')) : t('claudeConnectHint')}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => act(systemAPI.mcpInstall, t('claudeInstalled'))} className="btn btn-primary btn-sm">{busy ? <Loader2 size={13} className="animate-spin" /> : <Plug size={13} />}{st.connected ? t('claudeUpdate') : t('claudeConnectBtn')}</button>
        <button onClick={() => { navigator.clipboard?.writeText(snippet); toast(t('copied')); }} className="btn btn-soft btn-sm"><Copy size={13} />{t('copyConfig')}</button>
        {st.connected && <button disabled={busy} onClick={() => act(systemAPI.mcpUninstall, t('claudeRemoved'))} className="btn btn-ghost btn-sm text-bad"><Unplug size={13} />{t('disconnect')}</button>}
      </div>
      <p className="text-[11px] text-ink-3 leading-relaxed">{t('claudeRestart')}</p>
      <p className="font-mono text-[10.5px] text-ink-3 truncate" dir="ltr" title={st.configPath}>{st.configPath}</p>
    </div>
  );
}

/* Global editors so any screen (or the palette) can open them */
function GlobalModals() {
  const { createRequest, clearCreate } = useCreateRequest();
  const r = createRequest || {};
  return (
    <>
      <ProjectModal open={r.kind === 'project'} project={r.item} defaultClientId={r.clientId} onClose={clearCreate} onSaved={r.onSaved} />
      <ClientModal open={r.kind === 'client'} client={r.item} onClose={clearCreate} onSaved={r.onSaved} />
      <TaskModal open={r.kind === 'task'} task={r.item} projectId={r.projectId} onClose={clearCreate} onSaved={r.onSaved} />
      <PaymentModal open={r.kind === 'payment'} payment={r.item} projectId={r.projectId} onClose={clearCreate} onSaved={r.onSaved} />
      <NoteModal open={r.kind === 'note'} note={r.item} initialTags={r.tags} onClose={clearCreate} onSaved={r.onSaved} />
      <NoteView open={r.kind === 'noteView'} note={r.kind === 'noteView' ? r.item : null} onClose={clearCreate} />
      <ContentModal open={r.kind === 'content'} item={r.item} stage={r.stage} onClose={clearCreate} onSaved={r.onSaved} />
      <ProductModal open={r.kind === 'product'} item={r.item} onClose={clearCreate} onSaved={r.onSaved} />
      <OrderModal open={r.kind === 'order'} item={r.item} onClose={clearCreate} onSaved={r.onSaved} />
      <ExpenseModal open={r.kind === 'expense'} item={r.item} onClose={clearCreate} onSaved={r.onSaved} />
      <BoardModal open={r.kind === 'board'} board={r.item} projectId={r.projectId} onClose={clearCreate} onSaved={r.onSaved} />
    </>
  );
}

const MemoModals = React.memo(GlobalModals);

export default function Layout({ children }) {
  const { t, isDark, toggleTheme, lang, setLang, settings, requestCreate } = useApp();
  const [collapsed, setCollapsed] = usePersistentState('os-sidebar-collapsed', false);
  const [palette, setPalette] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const location = useLocation();
  useHotkey('mod+k', useCallback(() => setPalette((p) => !p), []));

  const ws = useWorkspace();
  const nav = ws.modules.map((k) => ({ to: MODULES[k].path, label: ws.label(k), icon: MODULES[k].icon, end: MODULES[k].end, key: k }));
  const has = (k) => ws.modules.includes(k);
  const isActive = (n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to));

  const desktop = !!window.orderStudio?.minimize;
  const updates = useUpdates();
  return (
    <div className="h-full flex flex-col">
    {desktop && <TitleBar />}
    <div className="flex-1 min-h-0 flex">
      {/* Sidebar */}
      <motion.aside animate={{ width: collapsed ? 92 : 272 }} transition={{ type: 'spring', stiffness: 300, damping: 34 }}
        className="hidden md:flex flex-col shrink-0 h-full bg-side px-4 py-5 relative z-20">
        {!window.orderStudio?.minimize && <div className="px-2.5 mb-5"><Logo collapsed={collapsed} /></div>}
        <WorkspaceSwitcher collapsed={collapsed} />
        <nav className="mt-4 space-y-1 overflow-y-auto min-h-0 -mx-1 px-1 pb-2 no-scrollbar">
          {nav.map((n) => {
            const active = isActive(n);
            return (
              <NavLink key={n.to} to={n.to} end={n.end} title={collapsed ? n.label : undefined}
                className={cn('relative flex items-center gap-3.5 h-11 px-4 rounded-2xl text-[15px] font-semibold transition-colors duration-200 group',
                  active ? 'text-brand-ink' : 'text-ink-2 hover:text-ink')}>
                {active && <motion.span layoutId="nav-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} className="absolute inset-0 rounded-2xl bg-card shadow-soft dark:bg-raised dark:shadow-none" />}
                {!active && <span className="absolute inset-0 rounded-2xl bg-card/0 group-hover:bg-card/60 dark:group-hover:bg-raised/40 transition-colors" />}
                <n.icon size={20} className={cn('relative shrink-0 transition-transform duration-200 group-hover:scale-110', active && 'drop-shadow-[0_2px_6px_rgb(var(--brand)/.35)]')} />
                {!collapsed && <span className="relative truncate">{n.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <Popover width={230} align="start" wrapClass="flex w-full" trigger={
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className={cn('btn btn-primary w-full h-12 text-[15px] rounded-2xl', collapsed && 'px-0')}>
              <Plus size={19} />{!collapsed && t('createNew')}
            </motion.button>
          }>
            {(close) => (
              <div>
                <MenuLabel>{t('create')}</MenuLabel>
                {has('content') && <MenuItem icon={Clapperboard} onClick={() => { close(); requestCreate('content'); }}>{t('contentItem')}</MenuItem>}
                {has('orders') && <MenuItem icon={ShoppingBag} onClick={() => { close(); requestCreate('order'); }}>{t('order')}</MenuItem>}
                {has('products') && <MenuItem icon={Package} onClick={() => { close(); requestCreate('product'); }}>{t('product')}</MenuItem>}
                {has('expenses') && <MenuItem icon={ShoppingCart} onClick={() => { close(); requestCreate('expense'); }}>{t('expense')}</MenuItem>}
                {has('projects') && <MenuItem icon={FolderPlus} onClick={() => { close(); requestCreate('project'); }}>{ws.label('projects')}</MenuItem>}
                {has('clients') && <MenuItem icon={UserPlus} onClick={() => { close(); requestCreate('client'); }}>{ws.label('clients')}</MenuItem>}
                {has('projects') && <MenuItem icon={ListPlus} onClick={() => { close(); requestCreate('task'); }}>{t('task')}</MenuItem>}
                {has('finance') && <MenuItem icon={HandCoins} onClick={() => { close(); requestCreate('payment'); }}>{t('payment')}</MenuItem>}
                <MenuItem icon={StickyNote} onClick={() => { close(); requestCreate('note'); }}>{t('note')}</MenuItem>
                {has('boards') && <MenuItem icon={Kanban} onClick={() => { close(); requestCreate('board'); }}>{t('board')}</MenuItem>}
              </div>
            )}
          </Popover>
          <div className="h-px bg-line/70 mx-2" />
          <button onClick={() => setSettingsOpen(true)} title={t('settings')} className="w-full flex items-center gap-3.5 h-11 px-4 rounded-2xl text-[14px] font-semibold text-ink-2 hover:text-ink hover:bg-card/60 dark:hover:bg-raised/40 transition-colors">
            <Settings size={19} className="shrink-0" />{!collapsed && t('settings')}
          </button>
          <button onClick={() => setCollapsed(!collapsed)} className="w-full flex items-center gap-3.5 h-11 px-4 rounded-2xl text-[14px] font-semibold text-ink-3 hover:text-ink hover:bg-card/60 dark:hover:bg-raised/40 transition-colors">
            {collapsed ? <ChevronsRight size={19} className="shrink-0 rtl:-scale-x-100" /> : <ChevronsLeft size={19} className="shrink-0 rtl:-scale-x-100" />}{!collapsed && t('collapse')}
          </button>
        </div>
      </motion.aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        <header className="shrink-0 h-[76px] flex items-center gap-3 px-5 sm:px-8 lg:px-10 sticky top-0 z-10 bg-canvas">
          <button onClick={() => setPalette(true)} className="group flex-1 max-w-xl h-12 flex items-center gap-3 px-4 rounded-2xl bg-soft dark:bg-card text-ink-3 hover:ring-2 hover:ring-brand/20 transition-all text-start">
            <Search size={18} className="group-hover:text-brand-ink transition-colors" />
            <span className="flex-1 text-[14px] truncate">{t('searchWorkspace')}</span>
            <kbd className="hidden sm:inline text-[10px] font-bold bg-card dark:bg-raised rounded-md px-1.5 py-1">Ctrl K</kbd>
          </button>
          <div className="flex items-center gap-1 ms-auto">
            <UpdateBadge info={updates.info} onClick={() => updates.setOpen(true)} />
            <SupportButton />
            <Notifications update={updates.info} onUpdate={() => updates.setOpen(true)} />
            <button onClick={toggleTheme} className="btn btn-ghost btn-icon h-10 w-10" title={isDark ? t('lightMode') : t('darkMode')}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={isDark ? 'sun' : 'moon'} initial={{ rotate: -90, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 90, opacity: 0, scale: 0.6 }} transition={{ duration: 0.25 }}>
                  {isDark ? <Sun size={19} /> : <Moon size={19} />}
                </motion.span>
              </AnimatePresence>
            </button>
            <Popover width={190} align="end" trigger={<button className="btn btn-ghost h-10 px-2.5 gap-1.5"><Languages size={18} /><span className="text-xs font-bold">{LANGS.find((l) => l.code === lang)?.short}</span></button>}>
              {(close) => LANGS.map((l) => <MenuItem key={l.code} active={lang === l.code} onClick={() => { setLang(l.code); close(); }}>{l.label}</MenuItem>)}
            </Popover>
            <div className="w-px h-8 bg-line mx-2 hidden sm:block" />
            <button onClick={() => setSettingsOpen(true)} className="flex items-center gap-3 ps-1 pe-1 sm:pe-1 rounded-2xl hover:bg-raised/50 transition-colors py-1">
              <span className="hidden sm:block text-end leading-tight">
                <span className="block text-sm font-bold text-ink">{settings.name || t('you')}</span>
                <span className="block text-[11px] text-ink-3">{t('localWorkspace')}</span>
              </span>
              <Avatar name={settings.name || 'O S'} size={40} rounded="rounded-2xl" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden" id="main-scroll">
          <div key={location.pathname}>{children}</div>
        </main>

        {/* Mobile bottom nav */}
        <nav className="md:hidden shrink-0 flex overflow-x-auto [&>a]:min-w-[64px] [&>a]:flex-1 glass ring-1 ring-line/50 mx-3 mb-3 rounded-2xl p-1">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={cn('relative flex flex-col items-center justify-center gap-0.5 h-14 rounded-xl text-[10px] font-semibold', isActive(n) ? 'text-brand-ink' : 'text-ink-3')}>
              {isActive(n) && <motion.span layoutId="mnav" className="absolute inset-0 rounded-xl bg-brand-soft" />}
              <n.icon size={19} className="relative" /><span className="relative">{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onUpdates={() => updates.setOpen(true)} />
      <UpdateToast info={updates.info} onOpen={() => updates.setOpen(true)} />
      <UpdateModal open={updates.open} onClose={() => updates.setOpen(false)} info={updates.info} setInfo={updates.setInfo} />
      <MemoModals />
      <ContextMenuHost />
    </div>
    </div>
  );
}
