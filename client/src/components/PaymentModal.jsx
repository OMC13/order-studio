import React, { useEffect, useState } from 'react';
import { AlertCircle, HandCoins, Loader2, Save } from 'lucide-react';
import { Modal, Field, SearchSelect, Segmented } from './ui';
import { financeAPI, projectsAPI, errorMessage } from '../lib/api';
import { PAYMENT_STATUSES } from '../lib/constants';
import { toInputDate, money } from '../lib/utils';
import { useApp } from '../context/AppContext';

export default function PaymentModal({ open, payment, projectId, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const [form, setForm] = useState({});
  const [projects, setProjects] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    projectsAPI.getAll().then((r) => setProjects(r.data)).catch(() => {});
    setForm(payment
      ? { ...payment, payment_date: toInputDate(payment.payment_date), notes: payment.notes || '' }
      : { project_id: projectId || '', amount: '', status: 'Received', payment_date: new Date().toISOString().slice(0, 10), notes: '' });
  }, [open, payment, projectId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async (e) => {
    e?.preventDefault();
    if (!form.project_id) return setError(t('pickProject'));
    if (!(Number(form.amount) > 0)) return setError(t('amountRequired'));
    setSaving(true);
    try {
      const payload = { ...form, amount: Number(form.amount), payment_date: form.payment_date || null };
      payment ? await financeAPI.update(payment.id, payload) : await financeAPI.create(payload);
      toast(t('paymentSaved')); bump(); onSaved?.(); onClose();
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };
  const proj = projects.find((p) => p.id === form.project_id);

  return (
    <Modal open={open} onClose={onClose} size="sm" icon={HandCoins} title={payment ? t('editPayment') : t('recordPayment')} subtitle={t('paymentSub')}
      footer={<>
        <button type="button" className="btn btn-soft" onClick={onClose}>{t('cancel')}</button>
        <button type="submit" form="pay-form" disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('save')}</button>
      </>}>
      <form id="pay-form" onSubmit={submit} className="space-y-5 pt-2">
        <Field label={`${t('project')} *`}>
          {payment ? <div className="field flex items-center text-ink-2">{payment.project_title || proj?.title}</div> : (
            <SearchSelect value={form.project_id} onChange={(v) => set('project_id', v)} placeholder={t('selectProject')}
              options={projects.map((p) => ({ value: p.id, label: p.title, search: `${p.title} ${p.client_name}`, client: p.client_name, price: p.price }))}
              renderOption={(o) => <span className="flex items-center gap-2"><span className="flex-1 min-w-0"><span className="block truncate text-ink">{o.label}</span><span className="block text-[11px] text-ink-3">{o.client}</span></span><span className="text-[11px] font-bold text-ink-3">{money(o.price)}</span></span>} />
          )}
        </Field>
        <Field label={`${t('amount')} *`} hint={proj ? `${t('projectPrice')}: ${money(proj.price)}` : null}>
          <input type="number" min="0" step="0.01" autoFocus className="field text-xl font-display font-bold" value={form.amount ?? ''} onChange={(e) => set('amount', e.target.value)} placeholder="0" />
        </Field>
        <Field label={t('status')}>
          <Segmented value={form.status} onChange={(v) => set('status', v)} className="w-full [&>button]:flex-1" layoutId="pay-status" options={PAYMENT_STATUSES.map((s) => ({ value: s, label: t(s) }))} />
        </Field>
        <Field label={t('date')}><input type="date" className="field" value={form.payment_date || ''} onChange={(e) => set('payment_date', e.target.value)} /></Field>
        <Field label={t('notes')}><input className="field" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder={t('paymentNotesPh')} /></Field>
        {error && <div className="flex items-center gap-2 p-3 rounded-xl bg-bad/10 text-bad text-sm font-medium"><AlertCircle size={16} />{error}</div>}
      </form>
    </Modal>
  );
}
