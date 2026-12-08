import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Kanban, Loader2, Save } from 'lucide-react';
import { Modal, Field, SearchSelect } from './ui';
import { boardsAPI, projectsAPI, errorMessage } from '../lib/api';
import { assetUrl, cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

export const BOARD_COLORS = {
  indigo: 'from-[#4f46e5] to-[#3525cd]',
  violet: 'from-[#a855f7] to-[#6d28d9]',
  sky: 'from-[#38bdf8] to-[#2563eb]',
  emerald: 'from-[#34d399] to-[#0f766e]',
  amber: 'from-[#fbbf24] to-[#ea580c]',
  rose: 'from-[#fb7185] to-[#be123c]',
  slate: 'from-[#64748b] to-[#1e293b]',
};

const TEMPLATES = {
  basic: ['toDo', 'doing', 'done'],
  creative: ['ideas', 'brief', 'inProduction', 'clientReview', 'delivered'],
  empty: [],
};

export default function BoardModal({ open, board, projectId, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const nav = useNavigate();
  const [form, setForm] = useState({});
  const [template, setTemplate] = useState('basic');
  const [projects, setProjects] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    projectsAPI.getAll().then((r) => setProjects(r.data)).catch(() => {});
    setForm(board ? { title: board.title, description: board.description || '', color: board.color || 'indigo', project_id: board.project_id || '', use_cover: board.use_cover !== 0 }
      : { title: '', description: '', color: 'indigo', project_id: projectId || '', use_cover: true });
    setTemplate('basic');
  }, [open, board, projectId]);

  const cover = projects.find((p) => p.id === form.project_id)?.image_url;
  const save = async (e) => {
    e?.preventDefault();
    if (!form.title?.trim()) return;
    setSaving(true);
    try {
      const payload = { ...form, project_id: form.project_id || null };
      if (board) { await boardsAPI.update(board.id, payload); toast(t('boardUpdated')); bump(); onSaved?.(); onClose(); }
      else {
        const r = await boardsAPI.create({ ...payload, lists: TEMPLATES[template].map((k) => t(k)) });
        toast(t('boardCreated')); bump(); onSaved?.(r.data); onClose(); nav(`/boards/${r.data.id}`);
      }
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };

  return (
    <Modal open={open} onClose={onClose} icon={Kanban} title={board ? t('editBoard') : t('newBoard')} subtitle={t('boardSub')}
      footer={<>
        <button type="button" className="btn btn-soft" onClick={onClose}>{t('cancel')}</button>
        <button type="submit" form="board-form" disabled={saving || !form.title?.trim()} className="btn btn-primary">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{board ? t('save') : t('createBoard')}</button>
      </>}>
      <form id="board-form" onSubmit={save} className="space-y-5 pt-2">
        <div className={cn('relative h-28 rounded-2xl bg-gradient-to-br p-4 flex items-end overflow-hidden transition-all duration-300', BOARD_COLORS[form.color || 'indigo'])}>
          {cover && form.use_cover && <><img src={assetUrl(cover)} alt="" className="absolute inset-0 w-full h-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" /></>}
          <p className="relative font-display text-xl font-extrabold text-white drop-shadow truncate">{form.title || t('boardTitlePh')}</p>
        </div>
        {cover && (
          <label className="flex items-center gap-2.5 text-sm font-medium text-ink-2 cursor-pointer">
            <input type="checkbox" checked={!!form.use_cover} onChange={(e) => setForm({ ...form, use_cover: e.target.checked })} />{t('useProjectCover')}
          </label>
        )}
        <Field label={`${t('boardTitle')} *`}><input autoFocus className="field text-base font-semibold" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('boardTitlePh')} /></Field>
        <Field label={cover && form.use_cover ? t('colorOptional') : t('color')}>
          <div className="flex flex-wrap gap-2.5">
            {Object.entries(BOARD_COLORS).map(([k, g]) => (
              <button type="button" key={k} onClick={() => setForm({ ...form, color: k })} className={cn('w-12 h-9 rounded-xl bg-gradient-to-br grid place-items-center transition-transform hover:scale-105', g, form.color === k && 'ring-2 ring-brand ring-offset-2 ring-offset-card')}>
                {form.color === k && <Check size={16} className="text-white" />}
              </button>
            ))}
          </div>
        </Field>
        <Field label={t('linkedProject')} hint={t('linkedProjectHint')}>
          <SearchSelect value={form.project_id} placeholder={t('noProject')}
            onChange={(v) => { const p = projects.find((x) => x.id === v); setForm((f) => ({ ...f, project_id: v, title: f.title?.trim() ? f.title : p?.title || '' })); }}
            renderOption={(o) => <span className="min-w-0"><span className="block truncate text-ink">{o.label}</span>{o.sub && <span className="block text-[11px] text-ink-3 truncate">{o.sub}</span>}</span>}
            options={[{ value: '', label: t('noProject') }, ...projects.map((p) => ({ value: p.id, label: p.title, sub: `${p.client_name || ''} · ${t(p.status)}`, search: `${p.title} ${p.client_name}` }))]} />
        </Field>
        <Field label={t('description')}><textarea rows={2} className="field" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        {!board && (
          <Field label={t('startWith')}>
            <div className="grid sm:grid-cols-3 gap-2">
              {Object.entries(TEMPLATES).map(([k, lists]) => (
                <button type="button" key={k} onClick={() => setTemplate(k)} className={cn('p-3 rounded-2xl text-start transition-all', template === k ? 'bg-brand-soft ring-2 ring-brand/50' : 'bg-soft hover:bg-raised')}>
                  <p className="text-sm font-bold text-ink">{t(`tpl_${k}`)}</p>
                  <p className="text-[11px] text-ink-3 mt-0.5 line-clamp-2">{lists.length ? lists.map((x) => t(x)).join(' · ') : t('tplEmptyHint')}</p>
                </button>
              ))}
            </div>
          </Field>
        )}
      </form>
    </Modal>
  );
}
