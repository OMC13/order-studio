import React, { useEffect, useState } from 'react';
import { AlertCircle, ListTodo, Loader2, Save } from 'lucide-react';
import { Modal, Field, SearchSelect, Segmented, StatusBadge } from './ui';
import { tasksAPI, projectsAPI, errorMessage } from '../lib/api';
import { PRIORITIES } from '../lib/constants';
import { toInputDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

const EMPTY = { project_id: '', title: '', description: '', due_date: '', priority: 'Medium', completed: 0 };

export default function TaskModal({ open, task, projectId, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const [form, setForm] = useState(EMPTY);
  const [projects, setProjects] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    projectsAPI.getAll().then((r) => setProjects(r.data)).catch(() => {});
    setForm(task ? { ...EMPTY, ...task, due_date: toInputDate(task.due_date), description: task.description || '' } : { ...EMPTY, project_id: projectId || '' });
  }, [open, task, projectId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e) => {
    e?.preventDefault();
    if (!form.project_id) return setError(t('pickProject'));
    if (!form.title.trim()) return setError(t('titleRequired'));
    setSaving(true); setError('');
    try {
      const payload = { ...form, title: form.title.trim(), due_date: form.due_date || null };
      const res = task ? await tasksAPI.update(task.id, payload) : await tasksAPI.create(payload);
      toast(task ? t('taskUpdated') : t('taskCreated'));
      bump();
      onSaved?.(res.data);
      onClose();
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };

  // Tasks can't be added to postponed / canceled projects (server rule)
  const options = projects
    .filter((p) => task || !['Postponed', 'Canceled'].includes(p.status))
    .map((p) => ({ value: p.id, label: p.title, search: `${p.title} ${p.client_name || ''}`, client: p.client_name, status: p.status }));

  return (
    <Modal open={open} onClose={onClose} icon={ListTodo} title={task ? t('editTask') : t('newTask')} subtitle={task ? task.title : t('newTaskSub')}
      footer={<>
        <button type="button" className="btn btn-soft" onClick={onClose}>{t('cancel')}</button>
        <button type="submit" form="task-form" disabled={saving} className="btn btn-primary min-w-[130px]">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('saveTask')}</button>
      </>}>
      <form id="task-form" onSubmit={submit} className="space-y-5 pt-2">
        <Field label={`${t('project')} *`}>
          {task ? (
            <div className="field flex items-center text-ink-2">{projects.find((p) => p.id === form.project_id)?.title || task.project_title || '—'}</div>
          ) : (
            <SearchSelect value={form.project_id} onChange={(v) => set('project_id', v)} options={options} placeholder={t('selectProject')} searchPlaceholder={t('searchProjects')}
              renderOption={(o) => <span className="flex items-center gap-2"><span className="flex-1 min-w-0"><span className="block truncate text-ink">{o.label}</span><span className="block text-[11px] text-ink-3 truncate">{o.client}</span></span><StatusBadge value={o.status} label={t(o.status)} dot={false} /></span>} />
          )}
        </Field>
        <Field label={`${t('taskTitle')} *`}><input autoFocus className="field text-base font-semibold" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('taskTitlePh')} /></Field>
        <Field label={t('description')}><textarea rows={4} className="field" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder={t('descriptionPh')} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('dueDate')}><input type="date" className="field" value={form.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field>
          <Field label={t('priority')}>
            <Segmented value={form.priority} onChange={(v) => set('priority', v)} className="w-full [&>button]:flex-1" layoutId="task-prio" options={PRIORITIES.map((p) => ({ value: p, label: t(p.toLowerCase()) }))} />
          </Field>
        </div>
        {error && <div className="flex items-center gap-2 p-3 rounded-xl bg-bad/10 text-bad text-sm font-medium"><AlertCircle size={16} />{error}</div>}
      </form>
    </Modal>
  );
}
