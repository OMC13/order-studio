import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, CornerDownLeft, LayoutGrid, ListTodo, Moon, Plus, Search, Sun, Users, Wallet, HandCoins, StickyNote, Kanban } from 'lucide-react';
import { clientsAPI, projectsAPI, tasksAPI } from '../lib/api';
import { Avatar } from './ui';
import { cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function CommandPalette({ open, onClose }) {
  const { t, requestCreate, toggleTheme, isDark } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [data, setData] = useState({ clients: [], projects: [], tasks: [] });
  const [idx, setIdx] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQ(''); setIdx(0);
    Promise.all([clientsAPI.getAll(), projectsAPI.getAll(), tasksAPI.getAll()])
      .then(([c, p, tk]) => setData({ clients: c.data, projects: p.data, tasks: tk.data }))
      .catch(() => {});
  }, [open]);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const has = (...v) => v.some((x) => x && String(x).toLowerCase().includes(s));
    const out = [];
    const actions = [
      { group: t('actions'), icon: Plus, label: t('newProject'), run: () => requestCreate('project') },
      { group: t('actions'), icon: Plus, label: t('newClient'), run: () => requestCreate('client') },
      { group: t('actions'), icon: Plus, label: t('newTask'), run: () => requestCreate('task') },
      { group: t('actions'), icon: HandCoins, label: t('recordPayment'), run: () => requestCreate('payment') },
      { group: t('actions'), icon: StickyNote, label: t('newNote'), run: () => requestCreate('note') },
      { group: t('actions'), icon: Kanban, label: t('newBoard'), run: () => requestCreate('board') },
      { group: t('goTo'), icon: LayoutGrid, label: t('dashboard'), run: () => nav('/') },
      { group: t('goTo'), icon: StickyNote, label: t('quickNotes'), run: () => nav('/notes') },
      { group: t('goTo'), icon: Briefcase, label: t('projects'), run: () => nav('/projects') },
      { group: t('goTo'), icon: Kanban, label: t('boards'), run: () => nav('/boards') },
      { group: t('goTo'), icon: ListTodo, label: t('tasks'), run: () => nav('/tasks') },
      { group: t('goTo'), icon: Users, label: t('clients'), run: () => nav('/clients') },
      { group: t('goTo'), icon: Wallet, label: t('finance'), run: () => nav('/finance') },
      { group: t('actions'), icon: isDark ? Sun : Moon, label: isDark ? t('lightMode') : t('darkMode'), run: toggleTheme },
    ];
    if (!s) return actions;
    data.projects.filter((p) => has(p.title, p.client_name, p.description, p.type)).slice(0, 6)
      .forEach((p) => out.push({ group: t('projects'), icon: Briefcase, label: p.title, sub: p.client_name, run: () => nav(`/projects/${p.id}`) }));
    data.clients.filter((c) => has(c.full_name, c.company_name, c.email)).slice(0, 6)
      .forEach((c) => out.push({ group: t('clients'), avatar: c, label: c.full_name, sub: c.company_name || c.email, run: () => nav(`/clients/${c.id}`) }));
    data.tasks.filter((x) => has(x.title, x.description, x.project_title)).slice(0, 6)
      .forEach((x) => out.push({ group: t('tasks'), icon: ListTodo, label: x.title, sub: x.project_title, done: x.completed, run: () => nav(`/tasks/${x.id}`) }));
    actions.filter((a) => has(a.label)).forEach((a) => out.push(a));
    return out;
  }, [q, data, t, isDark]);

  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${idx}"]`)?.scrollIntoView({ block: 'nearest' }); }, [idx]);

  const run = (it) => { onClose(); setTimeout(() => it.run(), 10); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    if (e.key === 'Enter' && items[idx]) run(items[idx]);
    if (e.key === 'Escape') onClose();
  };

  let lastGroup = null;
  return createPortal(
    open && (
        <div className="fixed inset-0 z-[85] flex items-start justify-center pt-[12vh] px-4">
          <div className="absolute inset-0 bg-[#0b0a1f]/40 fade-in" onClick={onClose} />
          <div className="relative w-full max-w-2xl bg-card rounded-3xl shadow-pop ring-1 ring-line/60 overflow-hidden pop-in">
            <div className="flex items-center gap-3 px-5 h-16">
              <Search size={20} className="text-brand-ink" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={t('searchEverything')}
                className="flex-1 bg-transparent outline-none text-[17px] text-ink placeholder:text-ink-3" />
              <kbd className="text-[10px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-1">ESC</kbd>
            </div>
            <div ref={listRef} className="max-h-[52vh] overflow-y-auto px-2 pb-2 border-t border-line/60">
              {items.length === 0 && <p className="text-center text-sm text-ink-3 py-10">{t('noResults')}</p>}
              {items.map((it, i) => {
                const header = it.group !== lastGroup ? (lastGroup = it.group) : null;
                const Icon = it.icon;
                return (
                  <React.Fragment key={i}>
                    {header && <p className="kicker px-3 pt-3 pb-1.5">{header}</p>}
                    <button data-i={i} onMouseMove={() => setIdx(i)} onClick={() => run(it)}
                      className={cn('w-full flex items-center gap-3 px-3 h-12 rounded-xl text-start transition-colors', idx === i ? 'bg-brand-soft' : '')}>
                      {it.avatar ? <Avatar src={it.avatar.photo_url} name={it.avatar.full_name} size={28} /> : <span className={cn('w-8 h-8 rounded-lg grid place-items-center', idx === i ? 'bg-card text-brand-ink' : 'bg-soft text-ink-2')}><Icon size={16} /></span>}
                      <span className="flex-1 min-w-0">
                        <span className={cn('block text-sm font-semibold truncate', it.done ? 'line-through text-ink-3' : 'text-ink')}>{it.label}</span>
                        {it.sub && <span className="block text-[11px] text-ink-3 truncate">{it.sub}</span>}
                      </span>
                      {idx === i && <CornerDownLeft size={15} className="text-brand-ink" />}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      ),
    document.body
  );
}
