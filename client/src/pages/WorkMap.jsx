import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Waypoints, ZoomIn, ZoomOut, Maximize, ListTodo, StickyNote, CheckCheck, ExternalLink, Pencil, Plus, FolderPlus, Search, X,
  Map as MapIcon, RotateCcw, Users, Briefcase, Layers, Check, Mail, Phone, CalendarDays, ReceiptText, MousePointer2, Hand, Circle,
} from 'lucide-react';
import { Avatar, iconOf, Segmented, Empty, StatusBadge, Progress, Tag, TaskCheck } from '../components/ui';
import { openContextMenu } from '../components/ContextMenu';
import { NOTE_COLORS } from '../components/Notes';
import { clientsAPI, projectsAPI, tasksAPI, notesAPI, errorMessage } from '../lib/api';
import { getProjectTypeIcon } from '../lib/projectTypes';
import { PRIORITY_TONE } from '../lib/constants';
import { usePersistentState } from '../lib/hooks';
import { cn, fmtShort, money } from '../lib/utils';
import { useApp } from '../context/AppContext';

/* Geometry */
const CLIENT_R = 34;
const PROJ_R = 17;
const PROJ_R_SMALL = 12;
const TASK_R = 8;
const NOTE_W = 104;
const NOTE_H = 70;
const ARCHIVED_PROJECT = ['Completed', 'Canceled', 'Postponed'];
const STATUS_COLOR = { Active: 'rgb(var(--ok))', Inactive: 'rgb(var(--ink-3))', Completed: 'rgb(var(--info))', Postponed: 'rgb(var(--warn))', Canceled: 'rgb(var(--bad))' };
const TYPE_COLOR = { client: 'rgb(var(--brand))', project: 'rgb(var(--ok))', task: 'rgb(var(--ink-3))', note: 'rgb(var(--warn))' };

// One client as a little solar system — positions relative to the client
function buildCluster(client, projects, tasksByProject, notes, opts) {
  const n = projects.length;
  const ring1 = Math.max(120, 44 + n * 18);
  const out = { projects: [], tasks: [], notes: [] };
  let maxR = CLIENT_R + 30;
  const withNotes = notes.length > 0;
  const start = withNotes ? -Math.PI / 2 + 0.95 : -Math.PI / 2 + Math.PI / Math.max(2, n);
  const span = withNotes ? Math.PI * 2 - 1.9 : Math.PI * 2;
  projects.forEach((p, i) => {
    let a = withNotes ? (n === 1 ? start + span * 0.25 : start + (span * i) / (n - 1)) : start + (span * i) / n;
    if (Math.abs(Math.sin(a) - 1) < 0.02) a += 0.35;
    const archived = ARCHIVED_PROJECT.includes(p.status);
    const x = Math.cos(a) * ring1; const y = Math.sin(a) * ring1;
    out.projects.push({ p, x, y, archived });
    maxR = Math.max(maxR, ring1 + 70);
    const ts = (tasksByProject.get(p.id) || []).filter((t) => opts.done || !t.completed);
    const fan = Math.min(Math.PI * 0.95, Math.max(0.4, ts.length * 0.2));
    ts.forEach((tk, j) => {
      const row = Math.floor(j / 12); const col = j % 12; const inRow = Math.min(12, ts.length - row * 12);
      const ta = a + (inRow === 1 ? 0 : -fan / 2 + (fan * col) / (inRow - 1));
      const rr = 58 + Math.min(ts.length, 12) * 2.4 + row * 22;
      out.tasks.push({ tk, x: Math.cos(ta) * rr, y: Math.sin(ta) * rr }); // relative to the project
      maxR = Math.max(maxR, ring1 + rr + 30);
    });
  });
  const shown = notes.slice(0, 3);
  shown.forEach((note, i) => {
    const x = (i - (shown.length - 1) / 2) * (NOTE_W + 12);
    const y = -ring1 - 70 - NOTE_H / 2;
    out.notes.push({ note, x, y, more: i === shown.length - 1 ? notes.length - shown.length : 0 });
    maxR = Math.max(maxR, Math.hypot(Math.abs(x) + NOTE_W / 2, Math.abs(y) + NOTE_H / 2) + 20);
  });
  return { client, out, radius: maxR };
}

function packClusters(clusters) {
  const total = clusters.reduce((s, c) => s + (c.radius * 2) ** 2, 0);
  const rowW = Math.max(1400, Math.sqrt(total) * 1.5);
  let x = 0; let y = 0; let rowH = 0;
  return [...clusters].sort((a, b) => b.radius - a.radius).map((c) => {
    const d = c.radius * 2;
    if (x > 0 && x + d > rowW) { x = 0; y += rowH + 40; rowH = 0; }
    const o = { ...c, cx: x + c.radius, cy: y + c.radius };
    x += d + 40; rowH = Math.max(rowH, d);
    return o;
  });
}

const Nested = ({ icon: I, size, color, ...rest }) => <I width={size} height={size} x={-size / 2} y={-size / 2} color={color} strokeWidth={2.2} {...rest} />;

export default function WorkMap() {
  const { t, dataVersion, toast, requestCreate, bump } = useApp();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [filter, setFilter] = usePersistentState('os-map-filter', 'active');
  const [show, setShow] = usePersistentState('os-map-show', 'all');
  const [done, setDone] = usePersistentState('os-map-done', false);
  const [minimap, setMinimap] = usePersistentState('os-map-minimap', true);
  const [offsets, setOffsets] = usePersistentState('os-map-pos', {}); // key → {x,y}: client = absolute, others = offset from parent
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]); // node keys
  const [panelKey, setPanelKey] = useState(null);
  const [hover, setHover] = useState(null);
  const [marquee, setMarquee] = useState(null);
  const [drag, setDrag] = useState(null); // live drag delta {keys, dx, dy, alt}
  const wrap = useRef(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const gesture = useRef(null);
  const fitted = useRef(false);

  const load = useCallback(async () => {
    try {
      const [c, p, tk, n] = await Promise.all([clientsAPI.getAll(), projectsAPI.getAll(), tasksAPI.getAll(), notesAPI.getAll()]);
      setData({ clients: c.data, projects: p.data, tasks: tk.data, notes: n.data });
    } catch (e) { toast(errorMessage(e), 'error'); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); return () => ro.disconnect();
  }, [!!data]);

  /* ── Base layout: every node with its parent and default offset ── */
  const base = useMemo(() => {
    if (!data) return null;
    const q = query.trim().toLowerCase();
    const clients = data.clients.filter((c) => (filter === 'all' || (filter === 'active' ? c.status === 'Active' : ['Archived', 'Inactive'].includes(c.status)))
      && (!q || c.full_name.toLowerCase().includes(q) || (c.company_name || '').toLowerCase().includes(q)));
    const group = (list, key) => { const m = new Map(); list.forEach((x) => { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };
    const projByClient = group(data.projects, (p) => p.client_id);
    const tasksByProject = group(data.tasks, (x) => x.project_id);
    const notesByClient = new Map();
    data.notes.forEach((nt) => {
      new Set(nt.tags.map((tg) => (tg.kind === 'client' ? tg.id : tg.client_id)).filter(Boolean)).forEach((id) => {
        if (!notesByClient.has(id)) notesByClient.set(id, []); notesByClient.get(id).push(nt);
      });
    });
    const order = { Active: 0, Inactive: 1, Postponed: 2, Completed: 3, Canceled: 4 };
    const clusters = packClusters(clients.map((c) => buildCluster(c, (projByClient.get(c.id) || []).sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9)), tasksByProject, notesByClient.get(c.id) || [], { done })));
    const nodes = [];
    clusters.forEach(({ client: c, out, cx, cy }) => {
      const ck = `c${c.id}`;
      nodes.push({ key: ck, type: 'client', item: c, parent: null, bx: cx, by: cy, clientKey: ck, faded: c.status !== 'Active' });
      out.projects.forEach(({ p, x, y, archived }) => {
        const pk = `p${p.id}`;
        nodes.push({ key: pk, type: 'project', item: p, parent: ck, bx: x, by: y, clientKey: ck, archived });
        out.tasks.filter((tt) => tt.tk.project_id === p.id).forEach(({ tk, x: tx, y: ty }) => nodes.push({ key: `t${tk.id}`, type: 'task', item: tk, parent: pk, bx: tx, by: ty, clientKey: ck }));
      });
      out.notes.forEach(({ note, x, y, more }) => nodes.push({ key: `n${note.id}-${ck}`, type: 'note', item: note, parent: ck, bx: x, by: y, clientKey: ck, more }));
    });
    return nodes;
  }, [data, filter, done, query]);

  /* ── Resolve positions (saved offsets + live drag) ── */
  const nodes = useMemo(() => {
    if (!base) return [];
    const byKey = new Map(base.map((n) => [n.key, n]));
    const pos = new Map();
    const dragSet = drag ? new Set(drag.keys) : null;
    const resolve = (n) => {
      if (pos.has(n.key)) return pos.get(n.key);
      const o = offsets[n.key];
      let x; let y;
      if (!n.parent) { x = o ? o.x : n.bx; y = o ? o.y : n.by; } else {
        const pp = resolve(byKey.get(n.parent));
        x = pp.x + (o ? o.x : n.bx); y = pp.y + (o ? o.y : n.by);
      }
      if (dragSet?.has(n.key)) { x += drag.dx; y += drag.dy; }
      // Alt-drag of a parent: its children stay where they were
      if (drag?.alt && n.parent && dragSet?.has(n.parent) && !dragSet.has(n.key)) { x -= drag.dx; y -= drag.dy; }
      const p = { x, y }; pos.set(n.key, p); return p;
    };
    return base.map((n) => ({ ...n, ...resolve(n) }));
  }, [base, offsets, drag]);
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.key, n])), [nodes]);
  const visible = useMemo(() => nodes.filter((n) => show === 'all' || n.type === show.slice(0, -1)), [nodes, show]);
  const visibleKeys = useMemo(() => new Set(visible.map((n) => n.key)), [visible]);

  /* ── Fit / zoom ── */
  const bounds = useMemo(() => {
    if (!visible.length) return null;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    visible.forEach((n) => { const r = n.type === 'client' ? 60 : n.type === 'note' ? 70 : 30; x0 = Math.min(x0, n.x - r); y0 = Math.min(y0, n.y - r); x1 = Math.max(x1, n.x + r); y1 = Math.max(y1, n.y + r); });
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }, [visible]);
  const fit = useCallback(() => {
    if (!bounds) return;
    const W = size.w; const H = size.h;
    const k = Math.min(1.4, Math.max(0.12, Math.min((W - 80) / bounds.w, (H - 80) / bounds.h)));
    setView({ k, x: (W - bounds.w * k) / 2 - bounds.x0 * k, y: (H - bounds.h * k) / 2 - bounds.y0 * k });
  }, [bounds, size]);
  useLayoutEffect(() => { if (bounds && !fitted.current && size.w > 100) { fitted.current = true; fit(); } }, [bounds, fit, size]);
  useEffect(() => { fitted.current = false; }, [filter, query, show]);

  const zoomAt = (factor, cx, cy) => setView((v) => {
    const k = Math.min(4, Math.max(0.08, v.k * factor)); const f = k / v.k;
    return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
  });
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const onWheel = (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [!!data]);

  /* ── Pointer gestures ──
     middle button or Ctrl + drag = pan · drag a node = move it (with its children; Alt = alone)
     drag on empty space = box selection · click = select & show details · Ctrl/Shift + click = add to selection */
  const toWorld = (cx, cy) => { const r = wrap.current.getBoundingClientRect(); return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k }; };
  const nodeAt = (target) => target.closest?.('[data-key]')?.getAttribute('data-key');

  const onPointerDown = (e) => {
    if (e.target.closest('[data-ui]')) return;
    const key = nodeAt(e.target);
    if (e.button === 1 || (e.button === 0 && (e.ctrlKey || e.metaKey) && !key)) {
      e.preventDefault();
      gesture.current = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    } else if (e.button === 0 && key) {
      const additive = e.ctrlKey || e.metaKey || e.shiftKey;
      let keys = selected.includes(key) ? selected : additive ? [...selected, key] : [key];
      gesture.current = { type: 'node', key, keys, additive, sx: e.clientX, sy: e.clientY, moved: false, alt: e.altKey };
    } else if (e.button === 0) {
      const w = toWorld(e.clientX, e.clientY);
      gesture.current = { type: 'box', sx: e.clientX, sy: e.clientY, wx: w.x, wy: w.y, moved: false, additive: e.shiftKey };
    } else return;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const g = gesture.current; if (!g) return;
    const dx = e.clientX - g.sx; const dy = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;
    if (g.type === 'pan') setView((v) => ({ ...v, x: g.vx + dx, y: g.vy + dy }));
    else if (g.type === 'node') {
      // keep only the top-most selected nodes: children move with their parent
      const sel = new Set(g.keys);
      const tops = g.keys.filter((k) => { let n = nodeMap.get(k); while (n?.parent) { if (sel.has(n.parent)) return false; n = nodeMap.get(n.parent); } return true; });
      setDrag({ keys: tops, dx: dx / view.k, dy: dy / view.k, alt: g.alt });
    } else if (g.type === 'box') {
      const w = toWorld(e.clientX, e.clientY);
      setMarquee({ x0: Math.min(g.wx, w.x), y0: Math.min(g.wy, w.y), x1: Math.max(g.wx, w.x), y1: Math.max(g.wy, w.y) });
    }
  };
  const onPointerUp = () => {
    const g = gesture.current; gesture.current = null; if (!g) return;
    if (g.type === 'node') {
      if (!g.moved) {
        if (g.additive) setSelected((s) => (s.includes(g.key) ? s.filter((k) => k !== g.key) : [...s, g.key]));
        else { setSelected([g.key]); setPanelKey(g.key); }
      } else if (drag) {
        // commit the move into the saved offsets
        setOffsets((o) => {
          const next = { ...o };
          drag.keys.forEach((k) => {
            const n = nodeMap.get(k); if (!n) return;
            const cur = next[k] || (n.parent ? { x: n.bx, y: n.by } : { x: n.bx, y: n.by });
            next[k] = { x: cur.x + drag.dx, y: cur.y + drag.dy };
            if (drag.alt) nodes.filter((c) => c.parent === k).forEach((c) => {
              const co = next[c.key] || { x: c.bx, y: c.by };
              next[c.key] = { x: co.x - drag.dx, y: co.y - drag.dy };
            });
          });
          return next;
        });
        if (!selected.includes(g.key)) setSelected(g.keys);
      }
      setDrag(null);
    } else if (g.type === 'box') {
      if (!g.moved) { setSelected([]); setPanelKey(null); } else if (marquee) {
        const inside = visible.filter((n) => n.x >= marquee.x0 && n.x <= marquee.x1 && n.y >= marquee.y0 && n.y <= marquee.y1).map((n) => n.key);
        setSelected((s) => (g.additive ? [...new Set([...s, ...inside])] : inside));
      }
      setMarquee(null);
    }
  };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'Escape') { setSelected([]); setPanelKey(null); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && wrap.current?.matches(':hover')) { e.preventDefault(); setSelected(visible.map((n) => n.key)); }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  /* ── Menus ── */
  const openPage = (n) => (n.type === 'client' ? nav(`/clients/${n.item.id}`) : n.type === 'project' ? nav(`/projects/${n.item.id}`) : n.type === 'task' ? nav(`/tasks/${n.item.id}`) : requestCreate('noteView', { item: n.item }));
  const resetNode = (n) => setOffsets((o) => { const next = { ...o }; delete next[n.key]; return next; });
  const menu = (e, n) => openContextMenu(e, [
    { header: n.type === 'client' ? n.item.full_name : n.type === 'note' ? (n.item.content || '').slice(0, 40) : n.item.title },
    { label: t('showDetails'), icon: Layers, onClick: () => { setSelected([n.key]); setPanelKey(n.key); } },
    { label: t('open'), icon: ExternalLink, onClick: () => openPage(n) },
    n.type === 'client' && { label: t('editClient'), icon: Pencil, onClick: () => requestCreate('client', { item: n.item }) },
    n.type === 'client' && { label: t('newProject'), icon: FolderPlus, onClick: () => requestCreate('project', { clientId: n.item.id }) },
    n.type === 'client' && { label: t('addNote'), icon: StickyNote, onClick: () => requestCreate('note', { tags: [{ kind: 'client', id: n.item.id, label: n.item.full_name, photo: n.item.photo_url, icon: n.item.avatar_icon }] }) },
    n.type === 'project' && { label: t('editProject'), icon: Pencil, onClick: () => requestCreate('project', { item: n.item }) },
    n.type === 'project' && { label: t('newTask'), icon: Plus, onClick: () => requestCreate('task', { projectId: n.item.id }) },
    n.type === 'task' && { label: t('edit'), icon: Pencil, onClick: () => requestCreate('task', { item: n.item }) },
    n.type === 'note' && { label: t('edit'), icon: Pencil, onClick: () => requestCreate('note', { item: n.item }) },
    offsets[n.key] && 'sep',
    offsets[n.key] && { label: t('resetPosition'), icon: RotateCcw, onClick: () => resetNode(n) },
  ]);

  /* ── Render helpers ── */
  const showLabels = view.k > 0.5;
  const showTaskLabels = view.k > 1.3;
  const sel = new Set(selected);
  const dim = (n) => {
    if (!hover || drag) return false;
    if (hover.client !== n.clientKey) return true;
    if (!hover.project) return false;
    if (n.type === 'project') return n.key !== hover.project;
    if (n.type === 'task') return n.parent !== hover.project;
    return false;
  };
  const edges = visible.filter((n) => n.parent && visibleKeys.has(n.parent));
  const panel = panelKey ? nodeMap.get(panelKey) : null;
  useEffect(() => { if (panelKey && !nodeMap.has(panelKey)) setPanelKey(null); }, [nodeMap, panelKey]);
  const hasMoves = Object.keys(offsets).length > 0;

  return (
    <div className="h-[calc(100vh-76px-var(--titlebar,0px))] flex flex-col">
      <div className="shrink-0 px-5 sm:px-8 lg:px-10 pt-4 pb-4 flex flex-wrap items-center gap-3">
        <div className="me-auto">
          <h1 className="font-display text-[1.9rem] font-extrabold tracking-[-0.04em] text-ink leading-tight flex items-center gap-3"><Waypoints className="text-brand-ink" size={26} />{t('workMap')}</h1>
          <p className="text-sm text-ink-3">{t('workMapSub')}</p>
        </div>
        <div className="relative">
          <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchClients')} className="h-10 w-48 ps-9 pe-8 rounded-xl bg-soft dark:bg-card text-sm text-ink outline-none focus:ring-2 focus:ring-brand/30" />
          {query && <button onClick={() => setQuery('')} className="absolute end-2 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"><X size={14} /></button>}
        </div>
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'active', label: t('active') }, { value: 'all', label: t('all') }, { value: 'archived', label: t('Archived') }]} />
      </div>

      <div className="shrink-0 px-5 sm:px-8 lg:px-10 pb-3 flex flex-wrap items-center gap-3">
        <Segmented value={show} onChange={setShow} size="sm" options={[
          { value: 'all', label: t('everything'), icon: Layers }, { value: 'clients', label: t('clients'), icon: Users },
          { value: 'projects', label: t('projects'), icon: Briefcase }, { value: 'tasks', label: t('tasks'), icon: ListTodo }, { value: 'notes', label: t('notes'), icon: StickyNote },
        ]} />
        <button onClick={() => setDone(!done)} className={cn('h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors', done ? 'bg-brand-soft text-brand-ink' : 'bg-soft dark:bg-card text-ink-3 hover:text-ink')}><CheckCheck size={14} />{t('showCompleted')}</button>
        <span className="ms-auto hidden xl:flex items-center gap-3 text-[11px] text-ink-3">
          <span className="flex items-center gap-1"><MousePointer2 size={12} />{t('mapHintSelect')}</span>
          <span className="flex items-center gap-1"><Hand size={12} />{t('mapHintPan')}</span>
        </span>
      </div>

      <div ref={wrap} className="relative flex-1 min-h-0 mx-5 sm:mx-8 lg:mx-10 mb-6 rounded-[28px] bg-soft/60 dark:bg-[#0d1218] ring-1 ring-line/50 overflow-hidden select-none map-grid touch-none"
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${28 * view.k}px ${28 * view.k}px`, cursor: gesture.current?.type === 'pan' ? 'grabbing' : 'default' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }} onAuxClick={(e) => e.preventDefault()}>
        {!base ? <div className="absolute inset-0 grid place-items-center"><div className="skeleton w-40 h-40 rounded-full" /></div>
          : visible.length === 0 ? <div className="absolute inset-0 grid place-items-center"><Empty icon={Waypoints} title={t('mapEmpty')} text={t('mapEmptyText')} className="bg-transparent" /></div> : (
          <svg className="absolute inset-0 w-full h-full">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {/* edges */}
              {edges.map((n) => {
                const p = nodeMap.get(n.parent);
                const faded = dim(n) || dim(p);
                if (n.type === 'note') return <line key={`e${n.key}`} x1={p.x} y1={p.y} x2={n.x} y2={n.y + NOTE_H / 2} stroke="rgb(var(--warn))" strokeOpacity={faded ? 0.1 : 0.45} strokeWidth="1.3" strokeDasharray="3 4" />;
                if (n.type === 'task') return <line key={`e${n.key}`} x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke="rgb(var(--ink-3))" strokeOpacity={faded ? 0.06 : 0.3} strokeWidth="1" />;
                const mx = (p.x + n.x) / 2 - (n.y - p.y) * 0.12; const my = (p.y + n.y) / 2 + (n.x - p.x) * 0.12;
                return <path key={`e${n.key}`} d={`M${p.x} ${p.y} Q ${mx} ${my} ${n.x} ${n.y}`} fill="none" stroke={n.archived ? 'rgb(var(--ink-3))' : 'rgb(var(--brand))'} strokeOpacity={faded ? 0.1 : n.archived ? 0.3 : 0.55} strokeWidth={n.archived ? 1.2 : 2} />;
              })}

              {/* nodes */}
              {visible.map((n) => {
                const isSel = sel.has(n.key);
                const op = dim(n) ? 0.16 : (n.type === 'client' && n.faded) || n.archived ? 0.5 : 1;
                const common = { 'data-key': n.key, transform: `translate(${n.x} ${n.y})`, style: { opacity: op, transition: drag ? 'none' : 'opacity .2s' }, className: 'cursor-pointer map-node',
                  onContextMenu: (e) => menu(e, n), onDoubleClick: () => openPage(n), onMouseEnter: () => setHover({ client: n.clientKey, project: n.type === 'project' ? n.key : n.type === 'task' ? n.parent : null }), onMouseLeave: () => setHover(null) };
                if (n.type === 'task') {
                  const tk = n.item;
                  return (
                    <g key={n.key} {...common}>
                      {isSel && <circle r={TASK_R + 5} fill="none" stroke="rgb(var(--brand))" strokeWidth="2" />}
                      <circle r={TASK_R} fill={tk.completed ? 'rgb(var(--ok))' : 'rgb(var(--card))'} stroke={tk.completed ? 'rgb(var(--ok))' : tk.priority === 'High' ? 'rgb(var(--bad))' : tk.priority === 'Low' ? 'rgb(var(--info))' : 'rgb(var(--warn))'} strokeWidth="1.8" />
                      <Nested icon={tk.completed ? Check : ListTodo} size={9} color={tk.completed ? 'white' : 'rgb(var(--ink-2))'} />
                      <title>{tk.title}{tk.due_date ? ` · ${fmtShort(tk.due_date)}` : ''}</title>
                      {(showTaskLabels || isSel) && <text x={TASK_R + 5} y={3.5} fontSize="9" fill="rgb(var(--ink-2))" className="pointer-events-none" style={{ paintOrder: 'stroke', stroke: 'rgb(var(--canvas))', strokeWidth: 3 }}>{tk.title.length > 30 ? `${tk.title.slice(0, 29)}…` : tk.title}</text>}
                    </g>
                  );
                }
                if (n.type === 'project') {
                  const p = n.item; const r = n.archived ? PROJ_R_SMALL : PROJ_R; const col = STATUS_COLOR[p.status] || 'rgb(var(--brand))';
                  return (
                    <g key={n.key} {...common}>
                      <circle r={r + 6} fill={col} opacity={isSel ? 0.3 : 0.13} />
                      {isSel && <circle r={r + 9} fill="none" stroke="rgb(var(--brand))" strokeWidth="2.2" />}
                      <circle r={r} fill="rgb(var(--card))" stroke={col} strokeWidth={n.archived ? 1.6 : 2.6} />
                      {!n.archived && <circle r={r + 3} fill="none" stroke={col} strokeWidth="2.4" strokeDasharray={`${(2 * Math.PI * (r + 3) * (p.progress || 0)) / 100} 999`} transform="rotate(-90)" strokeLinecap="round" opacity=".9" />}
                      <Nested icon={getProjectTypeIcon(p.type) || Briefcase} size={n.archived ? 12 : 16} color={col} />
                      <title>{`${p.title} · ${t(p.status)} · ${p.progress || 0}%`}</title>
                      {showLabels && <text y={r + 16} textAnchor="middle" fontSize={n.archived ? 9.5 : 11.5} fontWeight="700" fill="rgb(var(--ink))" className="pointer-events-none" style={{ paintOrder: 'stroke', stroke: 'rgb(var(--canvas))', strokeWidth: 3.5 }}>{p.title.length > 26 ? `${p.title.slice(0, 25)}…` : p.title}</text>}
                    </g>
                  );
                }
                if (n.type === 'note') {
                  const nt = n.item;
                  return (
                    <g key={n.key} {...common} transform={`translate(${n.x - NOTE_W / 2} ${n.y})`}>
                      <foreignObject width={NOTE_W} height={NOTE_H} className="overflow-visible">
                        <div className={cn('w-full h-full p-1.5 pt-1 rounded-[3px] text-[8.5px] leading-[1.3] text-ink overflow-hidden sticky-note relative', nt.color && nt.color !== 'default' ? NOTE_COLORS[nt.color]?.card : 'bg-amber-100 dark:bg-amber-300/20', isSel && 'ring-2 ring-brand')}>
                          <span className="flex items-center gap-1 text-[7.5px] font-bold uppercase tracking-wider text-ink-3 mb-0.5"><StickyNote size={8} />{t('note')}{nt.important ? ' ★' : ''}</span>
                          <span className="line-clamp-4 whitespace-pre-wrap break-words">{nt.content}</span>
                          {n.more > 0 && <span className="absolute bottom-0.5 end-1 font-bold text-ink-3">+{n.more}</span>}
                        </div>
                      </foreignObject>
                    </g>
                  );
                }
                const c = n.item;
                return (
                  <g key={n.key} {...common}>
                    <circle r={CLIENT_R + 8} fill={c.status === 'Active' ? 'rgb(var(--brand))' : 'rgb(var(--ink-3))'} opacity={isSel ? 0.32 : 0.15} />
                    {isSel && <circle r={CLIENT_R + 12} fill="none" stroke="rgb(var(--brand))" strokeWidth="2.5" strokeDasharray="5 4" />}
                    <circle r={CLIENT_R + 3} fill="none" stroke={c.status === 'Active' ? 'rgb(var(--brand))' : 'rgb(var(--ink-3))'} strokeWidth="2.5" />
                    <foreignObject x={-CLIENT_R} y={-CLIENT_R} width={CLIENT_R * 2} height={CLIENT_R * 2} className="pointer-events-none">
                      <Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={CLIENT_R * 2} />
                    </foreignObject>
                    <g transform={`translate(${CLIENT_R * 0.72} ${CLIENT_R * 0.72})`}>
                      <circle r="9" fill="rgb(var(--card))" stroke={STATUS_COLOR[c.status] || 'rgb(var(--violet))'} strokeWidth="1.5" />
                      <Nested icon={Users} size={10} color="rgb(var(--ink-2))" />
                    </g>
                    <text y={CLIENT_R + 24} textAnchor="middle" fontSize="14" fontWeight="800" fill="rgb(var(--ink))" className="pointer-events-none" style={{ paintOrder: 'stroke', stroke: 'rgb(var(--canvas))', strokeWidth: 4 }}>{c.full_name}</text>
                    {c.company_name && showLabels && <text y={CLIENT_R + 39} textAnchor="middle" fontSize="10" fill="rgb(var(--ink-3))" className="pointer-events-none" style={{ paintOrder: 'stroke', stroke: 'rgb(var(--canvas))', strokeWidth: 3 }}>{c.company_name}</text>}
                    <title>{`${c.full_name} · ${t(c.status)}`}</title>
                  </g>
                );
              })}
              {marquee && <rect x={marquee.x0} y={marquee.y0} width={marquee.x1 - marquee.x0} height={marquee.y1 - marquee.y0} fill="rgb(var(--brand) / .08)" stroke="rgb(var(--brand))" strokeWidth={1 / view.k} strokeDasharray={`${4 / view.k} ${3 / view.k}`} />}
            </g>
          </svg>
        )}

        {/* controls */}
        <div data-ui className="absolute bottom-4 end-4 flex flex-col gap-1 p-1 rounded-2xl bg-card/95 shadow-pop ring-1 ring-line/50">
          <button title={t('zoomIn')} onClick={() => zoomAt(1.25, size.w / 2, size.h / 2)} className="w-9 h-9 rounded-xl grid place-items-center text-ink-2 hover:bg-raised hover:text-ink"><ZoomIn size={17} /></button>
          <button title={t('zoomOut')} onClick={() => zoomAt(0.8, size.w / 2, size.h / 2)} className="w-9 h-9 rounded-xl grid place-items-center text-ink-2 hover:bg-raised hover:text-ink"><ZoomOut size={17} /></button>
          <button title={t('fitView')} onClick={fit} className="w-9 h-9 rounded-xl grid place-items-center text-ink-2 hover:bg-raised hover:text-ink"><Maximize size={16} /></button>
          <button title={t('miniMap')} onClick={() => setMinimap(!minimap)} className={cn('w-9 h-9 rounded-xl grid place-items-center', minimap ? 'bg-brand-soft text-brand-ink' : 'text-ink-2 hover:bg-raised hover:text-ink')}><MapIcon size={16} /></button>
          {hasMoves && <button title={t('resetLayout')} onClick={() => setOffsets({})} className="w-9 h-9 rounded-xl grid place-items-center text-ink-2 hover:bg-raised hover:text-ink"><RotateCcw size={16} /></button>}
        </div>

        {minimap && bounds && <MiniMap nodes={visible} bounds={bounds} view={view} size={size} onJump={(wx, wy) => setView((v) => ({ ...v, x: size.w / 2 - wx * v.k, y: size.h / 2 - wy * v.k }))} />}

        <div data-ui className="absolute top-4 start-4 flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2 rounded-2xl bg-card/95 ring-1 ring-line/50 text-[11px] text-ink-2 pointer-events-none">
          {['Active', 'Inactive', 'Completed', 'Postponed', 'Canceled'].map((s) => <span key={s} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />{t(s)}</span>)}
          {selected.length > 1 && <span className="font-bold text-brand-ink">{t('nSelected', { n: selected.length })}</span>}
          <span className="text-ink-3">{Math.round(view.k * 100)}%</span>
        </div>

        {panel && <SidePanel n={panel} data={data} t={t} onClose={() => setPanelKey(null)} onOpen={() => openPage(panel)} requestCreate={requestCreate} nav={nav} bump={bump} toast={toast} />}
      </div>
    </div>
  );
}

/* ── Mini map: whole map + the visible area; click or drag to move there ── */
function MiniMap({ nodes, bounds, view, size, onJump }) {
  const W = 200; const H = 130; const pad = 8;
  const k = Math.min((W - pad * 2) / bounds.w, (H - pad * 2) / bounds.h);
  const ox = pad + ((W - pad * 2) - bounds.w * k) / 2 - bounds.x0 * k;
  const oy = pad + ((H - pad * 2) - bounds.h * k) / 2 - bounds.y0 * k;
  const vx = (-view.x / view.k) * k + ox; const vy = (-view.y / view.k) * k + oy;
  const vw = (size.w / view.k) * k; const vh = (size.h / view.k) * k;
  const dragging = useRef(false);
  const jump = (e) => { const r = e.currentTarget.getBoundingClientRect(); onJump((e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k); };
  return (
    <div data-ui className="absolute bottom-4 start-4 rounded-2xl bg-card/95 shadow-pop ring-1 ring-line/50 overflow-hidden fade-in">
      <svg width={W} height={H} className="block cursor-crosshair"
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); jump(e); }}
        onPointerMove={(e) => dragging.current && jump(e)} onPointerUp={() => { dragging.current = false; }}>
        {nodes.map((n) => (
          <circle key={n.key} cx={n.x * k + ox} cy={n.y * k + oy} r={n.type === 'client' ? 3.2 : n.type === 'project' ? 2 : 1.2} fill={TYPE_COLOR[n.type]} opacity={n.type === 'task' ? 0.6 : 0.9} />
        ))}
        <rect x={vx} y={vy} width={Math.max(4, vw)} height={Math.max(4, vh)} fill="rgb(var(--brand) / .08)" stroke="rgb(var(--brand))" strokeWidth="1.2" rx="3" />
      </svg>
    </div>
  );
}

/* ── Details of the clicked item, inside the map ── */
function SidePanel({ n, data, t, onClose, onOpen, requestCreate, nav, bump, toast }) {
  const Row = ({ icon: I, children }) => <div className="flex items-center gap-2.5 text-[13px] text-ink-2 min-w-0"><I size={14} className="text-ink-3 shrink-0" /><span className="truncate">{children}</span></div>;
  const toggleTask = async (tk) => { try { await tasksAPI.toggle(tk.id); bump(); } catch (e) { toast(errorMessage(e), 'error'); } };
  let body = null; let actions = null; let title = ''; let kind = '';
  if (n.type === 'client') {
    const c = n.item; kind = t('client'); title = c.full_name;
    const projects = data.projects.filter((p) => p.client_id === c.id);
    const openTasks = data.tasks.filter((x) => !x.completed && projects.some((p) => p.id === x.project_id)).length;
    body = (
      <>
        <div className="flex items-center gap-3"><Avatar src={c.photo_url} name={c.full_name} icon={iconOf(c.avatar_icon)} size={56} rounded="rounded-2xl" />
          <div className="min-w-0"><p className="font-display font-extrabold text-ink text-lg leading-tight truncate">{c.full_name}</p>{c.company_name && <p className="text-xs text-ink-3 truncate">{c.company_name}</p>}<StatusBadge value={c.status} label={t(c.status)} className="mt-1.5" /></div></div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          {[[projects.length, t('projects')], [projects.filter((p) => p.status === 'Active').length, t('active')], [openTasks, t('openTasks')]].map(([v, l]) => <div key={l} className="rounded-xl bg-soft p-2.5 text-center"><p className="font-display font-extrabold text-ink">{v}</p><p className="text-[10px] text-ink-3 truncate">{l}</p></div>)}
        </div>
        <div className="space-y-2 mt-4">{c.email && <Row icon={Mail}>{c.email}</Row>}{c.phone && <Row icon={Phone}>{c.phone}</Row>}</div>
        {projects.length > 0 && <div className="mt-4 space-y-1.5">{projects.slice(0, 8).map((p) => <div key={p.id} className="flex items-center gap-2 text-[13px]"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: STATUS_COLOR[p.status] }} /><span className="flex-1 truncate text-ink">{p.title}</span><span className="text-[11px] text-ink-3">{p.progress || 0}%</span></div>)}</div>}
      </>
    );
    actions = <><button onClick={() => requestCreate('client', { item: c })} className="btn btn-soft btn-sm"><Pencil size={13} />{t('edit')}</button><button onClick={() => requestCreate('project', { clientId: c.id })} className="btn btn-soft btn-sm"><FolderPlus size={13} />{t('project')}</button></>;
  } else if (n.type === 'project') {
    const p = n.item; kind = t('project'); title = p.title;
    const tasks = data.tasks.filter((x) => x.project_id === p.id);
    body = (
      <>
        <p className="font-display font-extrabold text-ink text-lg leading-tight">{p.title}</p>
        <p className="text-xs text-ink-3 mt-0.5">{p.client_name} · {p.type}</p>
        <div className="flex items-center gap-2 mt-2"><StatusBadge value={p.status} label={t(p.status)} />{p.priority && <Tag tone={PRIORITY_TONE[p.priority]}>{t(p.priority.toLowerCase())}</Tag>}</div>
        <div className="flex items-center gap-3 mt-4"><Progress value={p.progress} className="flex-1" /><span className="text-xs font-bold text-ink-2">{p.progress || 0}%</span></div>
        <div className="space-y-2 mt-4"><Row icon={ReceiptText}>{money(p.price || 0)}</Row>{p.deadline && <Row icon={CalendarDays}>{fmtShort(p.deadline)}</Row>}</div>
        {tasks.length > 0 && <div className="mt-4 space-y-1.5 max-h-[220px] overflow-y-auto -me-2 pe-2">{tasks.map((x) => (
          <div key={x.id} className="flex items-center gap-2.5"><TaskCheck checked={!!x.completed} onChange={() => toggleTask(x)} size={20} /><span className={cn('text-[13px] flex-1 truncate', x.completed ? 'line-through text-ink-3' : 'text-ink')}>{x.title}</span></div>
        ))}</div>}
      </>
    );
    actions = <><button onClick={() => requestCreate('project', { item: p })} className="btn btn-soft btn-sm"><Pencil size={13} />{t('edit')}</button><button onClick={() => requestCreate('task', { projectId: p.id })} className="btn btn-soft btn-sm"><Plus size={13} />{t('task')}</button><button onClick={() => nav(`/invoices/new?project=${p.id}`)} className="btn btn-soft btn-sm"><ReceiptText size={13} />{t('invoice')}</button></>;
  } else if (n.type === 'task') {
    const x = n.item; kind = t('task'); title = x.title;
    body = (
      <>
        <div className="flex items-start gap-3"><TaskCheck checked={!!x.completed} onChange={() => toggleTask(x)} size={24} /><p className={cn('font-display font-extrabold text-lg leading-tight', x.completed ? 'line-through text-ink-3' : 'text-ink')}>{x.title}</p></div>
        <div className="flex items-center gap-2 mt-3"><Tag tone={PRIORITY_TONE[x.priority || 'Medium']}>{t((x.priority || 'Medium').toLowerCase())}</Tag>{x.completed ? <StatusBadge value="Completed" label={t('Completed')} /> : null}</div>
        <div className="space-y-2 mt-4"><Row icon={Briefcase}>{x.project_title}</Row>{x.client_name && <Row icon={Users}>{x.client_name}</Row>}{x.due_date && <Row icon={CalendarDays}>{fmtShort(x.due_date)}</Row>}</div>
        {x.description && <p className="text-[13px] text-ink-2 mt-4 whitespace-pre-wrap leading-relaxed">{x.description}</p>}
      </>
    );
    actions = <button onClick={() => requestCreate('task', { item: x })} className="btn btn-soft btn-sm"><Pencil size={13} />{t('edit')}</button>;
  } else {
    const nt = n.item; kind = t('note'); title = (nt.content || '').slice(0, 30);
    body = <p dir="auto" className={cn('text-[14px] text-ink whitespace-pre-wrap leading-relaxed rounded-xl p-3 max-h-[360px] overflow-y-auto', NOTE_COLORS[nt.color]?.card || 'bg-soft')}>{nt.content}</p>;
    actions = <button onClick={() => requestCreate('note', { item: nt })} className="btn btn-soft btn-sm"><Pencil size={13} />{t('edit')}</button>;
  }
  return (
    <aside data-ui key={n.key} className="absolute top-4 end-16 max-h-[calc(100%-2rem)] w-[310px] max-w-[calc(100%-90px)] flex flex-col rounded-3xl bg-card shadow-pop ring-1 ring-line/60 overflow-hidden pop-in">
      <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-3 flex-1 truncate">{kind}</span>
        <button onClick={onClose} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:bg-raised hover:text-ink" title={t('close')}><X size={15} /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4" title={title}>{body}</div>
      <div className="px-4 py-3 border-t border-line/60 flex flex-wrap gap-2">
        <button onClick={onOpen} className="btn btn-primary btn-sm"><ExternalLink size={13} />{t('openPage')}</button>
        {actions}
      </div>
    </aside>
  );
}
