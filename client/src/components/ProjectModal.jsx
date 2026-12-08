import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, ImagePlus, Loader2, Save, Trash2, AlertCircle, Sparkles, UploadCloud } from 'lucide-react';
import { iconOf, Modal, Field, SearchSelect, Avatar, Segmented, StatusBadge } from './ui';
import { projectsAPI, clientsAPI, tasksAPI, uploadAPI, errorMessage } from '../lib/api';
import { PROJECT_TYPES } from '../lib/projectTypes';
import { PRIORITIES } from '../lib/constants';
import { assetUrl, cn, toInputDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

const EMPTY = { client_id: '', title: '', description: '', type: '', price: 0, start_date: '', deadline: '', status: 'Inactive', image_url: '', priority: 'Medium', notes: '', folder_path: '' };

export default function ProjectModal({ open, project, defaultClientId, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const [form, setForm] = useState(EMPTY);
  const [clients, setClients] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [taskCount, setTaskCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const uploadedThisSession = useRef([]);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    uploadedThisSession.current = [];
    Promise.all([clientsAPI.getAll(), projectsAPI.getAll()]).then(([c, p]) => { setClients(c.data); setAllProjects(p.data); }).catch(() => {});
    if (project) {
      setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(project).filter(([, v]) => v !== null)), start_date: toInputDate(project.start_date), deadline: toInputDate(project.deadline), priority: project.priority || 'Medium' });
      tasksAPI.getByProject(project.id).then((r) => setTaskCount(r.data.length)).catch(() => setTaskCount(project.totalTasks || 0));
    } else {
      setForm({ ...EMPTY, client_id: defaultClientId || '' });
      setTaskCount(0);
    }
  }, [open, project, defaultClientId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const typeOptions = useMemo(() => {
    const usage = (v) => allProjects.filter((p) => p.type === v).length;
    return [...PROJECT_TYPES]
      .map((x, i) => ({ ...x, usage: usage(x.value), i }))
      .sort((a, b) => b.usage - a.usage || a.i - b.i)
      .map((x) => ({ value: x.value, label: x.label, search: `${x.label} ${x.category}`, icon: x.icon, usage: x.usage, category: x.usage > 0 ? t('mostUsed') : x.category }));
  }, [allProjects, t]);

  const clientOptions = clients.map((c) => ({ value: c.id, label: c.full_name, search: `${c.full_name} ${c.company_name || ''}`, photo: c.photo_url, icon: c.avatar_icon, company: c.company_name }));

  const uploadCover = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 5 * 1024 * 1024) { setError(t('imageTooLarge')); return; }
    setUploading(true);
    try {
      const res = await uploadAPI.projectCover(file);
      uploadedThisSession.current.push(res.data.filename);
      set('image_url', res.data.coverUrl);
    } catch (e) { setError(errorMessage(e)); } finally { setUploading(false); }
  };

  const cleanupUnused = (keepUrl) => {
    uploadedThisSession.current.filter((f) => !keepUrl || !keepUrl.endsWith(f)).forEach((f) => uploadAPI.deleteProjectCover(f).catch(() => {}));
  };

  const close = () => { cleanupUnused(null); onClose(); };

  const submit = async (e) => {
    e?.preventDefault();
    if (!form.client_id) return setError(t('pickClient'));
    if (!form.title.trim()) return setError(t('titleRequired'));
    if (!form.type) return setError(t('pickType'));
    setSaving(true); setError('');
    try {
      const payload = { ...form, price: Number(form.price) || 0, start_date: form.start_date || null, deadline: form.deadline || null };
      const res = project ? await projectsAPI.update(project.id, payload) : await projectsAPI.create(payload);
      cleanupUnused(form.image_url);
      toast(project ? t('projectUpdated') : t('projectCreated'));
      bump();
      onSaved?.(res.data);
      onClose();
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };

  // Status rules (mirror the server): Inactive/Active/Completed are automatic; Postponed/Canceled are manual overrides.
  const original = project?.status;
  const statusOptions = !project ? [] : ['Postponed', 'Canceled'].includes(original)
    ? [taskCount > 0 ? 'Active' : 'Inactive', 'Postponed', 'Canceled']
    : [original, 'Postponed', 'Canceled'];

  const TypeIcon = PROJECT_TYPES.find((x) => x.value === form.type)?.icon;

  return (
    <Modal open={open} onClose={close} size="lg" icon={Briefcase}
      title={project ? t('editProject') : t('newProject')}
      subtitle={project ? project.title : t('newProjectSub')}
      footer={<>
        <button type="button" className="btn btn-soft" onClick={close}>{t('cancel')}</button>
        <button type="submit" form="project-form" disabled={saving || uploading} className="btn btn-primary min-w-[140px]">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('saveProject')}
        </button>
      </>}>
      <form id="project-form" onSubmit={submit} className="grid md:grid-cols-[1fr_300px] gap-6 pt-2">
        <div className="space-y-5">
          <Field label={`${t('client')} *`}>
            <SearchSelect value={form.client_id} onChange={(v) => set('client_id', v)} options={clientOptions} placeholder={t('selectClient')} searchPlaceholder={t('searchClients')}
              renderValue={(o) => <><Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={22} /><span className="truncate">{o.label}</span></>}
              renderOption={(o) => <span className="flex items-center gap-2.5"><Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={26} /><span className="min-w-0"><span className="block truncate text-ink">{o.label}</span>{o.company && <span className="block text-[11px] text-ink-3 truncate">{o.company}</span>}</span></span>} />
          </Field>
          <Field label={`${t('projectTitle')} *`}>
            <input className="field text-base font-semibold" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('projectTitlePh')} autoFocus={!project} />
          </Field>
          <Field label={t('description')}>
            <textarea className="field" rows={4} value={form.description || ''} onChange={(e) => set('description', e.target.value)} placeholder={t('descriptionPh')} />
          </Field>
          <Field label={t('localFolder')} hint={t('projectFolderHint')}>
            <div className="flex gap-2">
              <input className="field font-mono text-[13px]" dir="ltr" value={form.folder_path || ''} onChange={(e) => set('folder_path', e.target.value)} placeholder="D:\Projects\…" />
              {window.orderStudio?.pickFolder && <button type="button" onClick={async () => { const f = await window.orderStudio.pickFolder(); if (f) set('folder_path', f); }} className="btn btn-soft h-11 shrink-0">{t('browse')}</button>}
            </div>
          </Field>
          <Field label={`${t('type')} *`}>
            <SearchSelect value={form.type} onChange={(v) => set('type', v)} options={typeOptions} groupBy="category" placeholder={t('selectType')} searchPlaceholder={t('searchTypes')}
              renderValue={(o) => <>{TypeIcon && <TypeIcon size={16} className="text-brand-ink" />}<span className="truncate">{o.label}</span></>}
              renderOption={(o) => { const I = o.icon; return <span className="flex items-center gap-2.5">{I && <span className="w-7 h-7 rounded-lg bg-brand-soft text-brand-ink grid place-items-center"><I size={14} /></span>}<span className="flex-1 truncate">{o.label}</span>{o.usage > 0 && <span className="text-[10px] font-bold text-ink-3">{o.usage}×</span>}</span>; }} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t('startDate')}><input type="date" className="field" value={form.start_date || ''} onChange={(e) => set('start_date', e.target.value)} /></Field>
            <Field label={t('deadline')}><input type="date" className="field" value={form.deadline || ''} min={form.start_date || undefined} onChange={(e) => set('deadline', e.target.value)} /></Field>
          </div>
        </div>

        <div className="space-y-5">
          <Field label={t('cover')}>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); uploadCover(e.dataTransfer.files?.[0]); }}
              onClick={() => !form.image_url && fileRef.current?.click()}
              className={cn('relative aspect-[4/3] rounded-2xl overflow-hidden transition-all duration-300 group',
                form.image_url ? 'bg-raised' : 'cursor-pointer bg-soft ring-2 ring-dashed ring-line hover:ring-brand/50 hover:bg-brand-soft/40',
                dragOver && 'ring-brand bg-brand-soft/60 scale-[1.02]')}
              style={!form.image_url ? { outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' } : undefined}>
              <AnimatePresence mode="wait">
                {form.image_url ? (
                  <motion.div key="img" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
                    <img src={assetUrl(form.image_url)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} alt="" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button type="button" onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }} className="btn btn-sm bg-white/90 text-[#1a1530] hover:bg-white"><ImagePlus size={14} />{t('change')}</button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); set('image_url', ''); }} className="btn btn-sm bg-bad text-white"><Trash2 size={14} /></button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-3 p-4 text-center">
                    {uploading ? <Loader2 className="animate-spin text-brand-ink" /> : <UploadCloud size={28} className="transition-transform group-hover:-translate-y-1" />}
                    <p className="text-xs font-semibold">{uploading ? t('uploading') : t('dropCover')}</p>
                    <p className="text-[10px]">PNG, JPG, WEBP · 5MB</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { uploadCover(e.target.files?.[0]); e.target.value = ''; }} />
          </Field>

          <Field label={t('price')}>
            <input type="number" min="0" step="0.01" className="field text-lg font-display font-bold" value={form.price} onChange={(e) => set('price', e.target.value)} />
          </Field>

          <Field label={t('priority')}>
            <Segmented value={form.priority} onChange={(v) => set('priority', v)} className="w-full [&>button]:flex-1" layoutId="prio-seg"
              options={PRIORITIES.map((p) => ({ value: p, label: t(p.toLowerCase()) }))} />
          </Field>

          <Field label={t('status')} hint={!project ? t('statusNewHint') : ['Postponed', 'Canceled'].includes(original) ? t('statusRevertHint') : t('statusAutoHint')}>
            {!project ? (
              <div className="field flex items-center"><StatusBadge value="Inactive" label={t('Inactive')} /></div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {statusOptions.map((s) => {
                  const auto = s === original && !['Postponed', 'Canceled'].includes(s);
                  const on = form.status === s;
                  return (
                    <button type="button" key={s} onClick={() => set('status', s)}
                      className={cn('rounded-full transition-all', on ? 'ring-2 ring-brand ring-offset-2 ring-offset-card' : 'opacity-60 hover:opacity-100')}>
                      <StatusBadge value={s} label={auto ? `${t(s)} · ${t('auto')}` : t(s)} size="md" />
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="md:col-span-2">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-bad/10 text-bad text-sm font-medium"><AlertCircle size={16} />{error}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </Modal>
  );
}
