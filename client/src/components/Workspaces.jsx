import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, ChevronsUpDown, Loader2, Pencil, Plus, Save, Trash2, Eye, EyeOff } from 'lucide-react';
import { Popover, MenuLabel, Modal, Field } from './ui';
import { workspacesAPI, errorMessage } from '../lib/api';
import { MODULES, MODULE_KEYS, TEMPLATES, WS_ICONS, WS_COLORS, modulesOf, labelOf } from '../lib/workspaces';
import { cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

const WorkspaceContext = createContext(null);
export const useWorkspace = () => useContext(WorkspaceContext);

export function WorkspaceProvider({ children }) {
  const { t, lang, toast, bump } = useApp();
  const nav = useNavigate();
  const [reg, setReg] = useState(null);
  const [switching, setSwitching] = useState(false);
  const load = useCallback(() => workspacesAPI.list().then((r) => setReg(r.data)).catch(() => setReg({ active: 'main', list: [{ id: 'main', name: 'Freelance', template: 'freelance' }] })), []);
  useEffect(() => { load(); }, [load]);
  const active = reg?.list.find((w) => w.id === reg.active) || null;
  const modules = useMemo(() => modulesOf(active), [active]);
  const label = useCallback((key) => labelOf(active, key, t, lang), [active, t, lang]);

  const switchTo = useCallback(async (id) => {
    if (id === reg?.active) return;
    setSwitching(true);
    try { const r = await workspacesAPI.activate(id); setReg(r.data); nav('/'); bump(); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setSwitching(false); }
  }, [reg, nav, bump, toast]);

  const value = useMemo(() => ({ reg, active, modules, label, switchTo, switching, reload: load, setReg }), [reg, active, modules, label, switchTo, switching, load]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function WsIcon({ ws, size = 36, className }) {
  const I = WS_ICONS[ws?.icon] || WS_ICONS.layers;
  return (
    <span style={{ width: size, height: size }} className={cn('shrink-0 rounded-xl grid place-items-center text-white bg-gradient-to-br shadow-soft', WS_COLORS[ws?.color] || WS_COLORS.indigo, className)}>
      <I size={Math.round(size * 0.5)} />
    </span>
  );
}

/* Sidebar switcher (top of the sidebar) */
export function WorkspaceSwitcher({ collapsed }) {
  const { t } = useApp();
  const { reg, active, switchTo, switching } = useWorkspace();
  const [edit, setEdit] = useState(null); // null | 'new' | workspace
  if (!reg) return <div className="h-14" />;
  return (
    <>
      <Popover width={290} align="start" wrapClass="flex w-full" trigger={(open) => (
        <button className={cn('w-full flex items-center gap-3 p-2 rounded-2xl transition-colors text-start', open ? 'bg-card shadow-soft dark:bg-raised' : 'hover:bg-card/70 dark:hover:bg-raised/50')} title={collapsed ? active?.name : undefined}>
          <WsIcon ws={active} size={36} />
          {!collapsed && (
            <>
              <span className="flex-1 min-w-0 leading-tight">
                <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-ink-3">{t('workspace')}</span>
                <span className="block text-[14px] font-bold text-ink truncate">{active?.name}</span>
              </span>
              {switching ? <Loader2 size={16} className="animate-spin text-ink-3" /> : <ChevronsUpDown size={16} className="text-ink-3" />}
            </>
          )}
        </button>
      )}>
        {(close) => (
          <div>
            <MenuLabel>{t('workspaces')}</MenuLabel>
            {reg.list.map((w) => (
              <div key={w.id} className={cn('group flex items-center gap-2.5 p-1.5 rounded-xl cursor-pointer transition-colors', w.id === reg.active ? 'bg-brand-soft' : 'hover:bg-raised/70')}
                onClick={() => { close(); switchTo(w.id); }}>
                <WsIcon ws={w} size={30} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold text-ink truncate">{w.name}</span>
                  <span className="block text-[11px] text-ink-3 truncate">{t(`tpl_ws_${w.template || 'custom'}`)}</span>
                </span>
                <button onClick={(e) => { e.stopPropagation(); close(); setEdit(w); }} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-card hover:text-ink" title={t('edit')}><Pencil size={13} /></button>
                {w.id === reg.active && <Check size={15} className="text-brand-ink me-1" />}
              </div>
            ))}
            <div className="h-px bg-line/70 my-1.5 mx-1" />
            <button onClick={() => { close(); setEdit('new'); }} className="w-full flex items-center gap-2.5 px-2.5 h-10 rounded-xl text-[13px] font-semibold text-brand-ink hover:bg-brand-soft transition-colors">
              <Plus size={16} />{t('newWorkspace')}
            </button>
          </div>
        )}
      </Popover>
      <WorkspaceModal open={!!edit} workspace={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
    </>
  );
}

/* Create / edit a workspace: template, name, icon, colour, sections (on/off, order, custom names) */
export function WorkspaceModal({ open, workspace, onClose }) {
  const { t, lang, toast, confirm } = useApp();
  const { reload, switchTo, reg } = useWorkspace();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    if (workspace) {
      const mods = modulesOf(workspace);
      setForm({ name: workspace.name, template: workspace.template || 'custom', icon: workspace.icon || 'layers', color: workspace.color || 'indigo', modules: mods, labels: workspace.labels || {} });
    } else setForm({ name: '', template: 'freelance', icon: TEMPLATES.freelance.icon, color: TEMPLATES.freelance.color, modules: TEMPLATES.freelance.modules, labels: {} });
  }, [open, workspace]);
  if (!form) return null;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const pickTemplate = (k) => set({ template: k, icon: TEMPLATES[k].icon, color: TEMPLATES[k].color, modules: TEMPLATES[k].modules, labels: {}, name: form.name || t(`tpl_ws_${k}`) });
  const order = [...form.modules, ...MODULE_KEYS.filter((k) => !form.modules.includes(k))];
  const toggle = (k) => set({ modules: form.modules.includes(k) ? form.modules.filter((x) => x !== k) : [...form.modules, k] });
  const move = (k, d) => {
    const list = [...form.modules]; const i = list.indexOf(k); const j = i + d;
    if (i < 0 || j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; set({ modules: list });
  };
  const fake = { template: form.template, labels: form.labels };

  const save = async () => {
    if (!form.name.trim()) return toast(t('nameRequired'), 'error');
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      if (workspace) { await workspacesAPI.update(workspace.id, payload); await reload(); }
      else { const r = await workspacesAPI.create(payload); await reload(); await switchTo(r.data.id); }
      toast(t('saved')); onClose();
    } catch (e) { toast(errorMessage(e), 'error'); } finally { setSaving(false); }
  };
  const remove = async () => {
    if (!(await confirm({ title: t('deleteWorkspace'), message: t('deleteWorkspaceMsg', { name: workspace.name }) }))) return;
    try { await workspacesAPI.remove(workspace.id); await reload(); onClose(); if (reg?.active === workspace.id) window.location.assign('/'); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title={workspace ? t('editWorkspace') : t('newWorkspace')} subtitle={t('workspaceSub')}
      footer={<>
        {workspace && workspace.id !== 'main' && <button className="btn btn-ghost text-bad me-auto" onClick={remove}><Trash2 size={15} />{t('delete')}</button>}
        <button className="btn btn-soft" onClick={onClose}>{t('cancel')}</button>
        <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{workspace ? t('save') : t('createWorkspace')}</button>
      </>}>
      <div className="space-y-6 pt-2">
        {!workspace && (
          <div className="grid sm:grid-cols-2 gap-3">
            {Object.keys(TEMPLATES).map((k) => (
              <button key={k} onClick={() => pickTemplate(k)} className={cn('flex items-start gap-3 p-3.5 rounded-2xl text-start transition-all', form.template === k ? 'bg-brand-soft ring-2 ring-brand/50' : 'bg-soft hover:bg-raised')}>
                <WsIcon ws={TEMPLATES[k]} size={40} />
                <span className="min-w-0"><span className="block font-bold text-ink text-sm">{t(`tpl_ws_${k}`)}</span><span className="block text-[12px] text-ink-3 leading-snug mt-0.5">{t(`tpl_ws_${k}_desc`)}</span></span>
              </button>
            ))}
          </div>
        )}
        <div className="grid sm:grid-cols-[1fr_auto] gap-4 items-end">
          <Field label={t('workspaceName')}><input className="field text-base font-semibold" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={t(`tpl_ws_${form.template}`)} /></Field>
          <WsIcon ws={form} size={48} className="rounded-2xl" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('icon')}>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(WS_ICONS).map(([k, I]) => <button key={k} onClick={() => set({ icon: k })} className={cn('w-9 h-9 rounded-xl grid place-items-center transition-colors', form.icon === k ? 'bg-brand text-brand-on' : 'bg-soft text-ink-2 hover:bg-raised')}><I size={16} /></button>)}
            </div>
          </Field>
          <Field label={t('color')}>
            <div className="flex flex-wrap gap-2">
              {Object.entries(WS_COLORS).map(([k, g]) => <button key={k} onClick={() => set({ color: k })} className={cn('w-10 h-9 rounded-xl bg-gradient-to-br grid place-items-center', g, form.color === k && 'ring-2 ring-brand ring-offset-2 ring-offset-card')}>{form.color === k && <Check size={15} className="text-white" />}</button>)}
            </div>
          </Field>
        </div>
        <div>
          <p className="kicker mb-1">{t('sections')}</p>
          <p className="text-[12px] text-ink-3 mb-3">{t('sectionsHint')}</p>
          <div className="space-y-1.5">
            {order.map((k) => {
              const on = form.modules.includes(k); const M = MODULES[k];
              return (
                <div key={k} className={cn('flex items-center gap-2 p-1.5 ps-2 rounded-xl transition-opacity', on ? 'bg-soft' : 'bg-soft/40 opacity-60')}>
                  <div className="flex flex-col">
                    <button disabled={!on} onClick={() => move(k, -1)} className="w-6 h-4 grid place-items-center text-ink-3 hover:text-ink disabled:opacity-20"><ChevronUp size={14} /></button>
                    <button disabled={!on} onClick={() => move(k, 1)} className="w-6 h-4 grid place-items-center text-ink-3 hover:text-ink disabled:opacity-20"><ChevronDown size={14} /></button>
                  </div>
                  <M.icon size={16} className="text-ink-2 shrink-0" />
                  <input className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-transparent hover:bg-card focus:bg-card text-sm font-semibold text-ink outline-none"
                    value={typeof form.labels[k] === 'string' ? form.labels[k] : labelOf(fake, k, t, lang)}
                    onChange={(e) => set({ labels: { ...form.labels, [k]: e.target.value } })} title={t('renameSection')} />
                  <button onClick={() => toggle(k)} disabled={k === 'dashboard'} className={cn('w-8 h-8 rounded-lg grid place-items-center hover:bg-card disabled:opacity-40', on ? 'text-brand-ink' : 'text-ink-3')}>{on ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
