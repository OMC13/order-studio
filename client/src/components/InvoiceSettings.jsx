import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Save, Settings2, Trash2 } from 'lucide-react';
import { Modal, Field, Segmented } from './ui';
import { settingsAPI, uploadAPI, errorMessage } from '../lib/api';
import { assetUrl, cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

export function useInvoiceSettings() {
  const { dataVersion } = useApp();
  const [s, setS] = useState(null);
  const load = () => settingsAPI.get('invoice').then((r) => setS(r.data)).catch(() => setS({}));
  useEffect(() => { load(); }, [dataVersion]);
  return [s, load];
}

function ImageSlot({ label, hint, value, onChange }) {
  const { toast } = useApp();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    if (!file) return;
    setBusy(true);
    try { const r = await uploadAPI.asset(file); onChange(r.data.url); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); }
  };
  return (
    <div>
      <p className="text-[12px] font-semibold text-ink-2 mb-1.5">{label}</p>
      <div className="relative group">
        <button type="button" onClick={() => ref.current?.click()}
          className={cn('w-full h-28 rounded-2xl grid place-items-center overflow-hidden transition-colors', value ? 'bg-white ring-1 ring-line' : 'bg-soft hover:bg-raised border-2 border-dashed border-line')}>
          {busy ? <Loader2 className="animate-spin text-ink-3" /> : value ? <img src={assetUrl(value)} alt="" className="max-h-24 max-w-[90%] object-contain" />
            : <span className="flex flex-col items-center gap-1 text-ink-3 text-xs"><ImagePlus size={20} />{hint}</span>}
        </button>
        {value && <button type="button" onClick={() => onChange('')} className="absolute top-1.5 end-1.5 w-7 h-7 rounded-lg bg-card shadow-soft grid place-items-center text-bad opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={13} /></button>}
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}

export default function InvoiceSettingsModal({ open, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) settingsAPI.get('invoice').then((r) => setForm(r.data)).catch(() => {}); }, [open]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    setSaving(true);
    try { await settingsAPI.save('invoice', { ...form, next_number: Number(form.next_number) || 1, pad: Number(form.pad) || 0, decimals: Number(form.decimals) || 0 }); toast(t('saved')); bump(); onSaved?.(); onClose(); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setSaving(false); }
  };
  const inp = (k, ph, extra = {}) => <input className={cn('field', extra.mono && 'font-mono text-[13px]')} dir={extra.ltr ? 'ltr' : undefined} value={form[k] ?? ''} placeholder={ph} onChange={(e) => set(k, e.target.value)} type={extra.type} />;

  return (
    <Modal open={open} onClose={onClose} size="lg" icon={Settings2} title={t('invoiceSettings')} subtitle={t('invoiceSettingsSub')}
      footer={<><button className="btn btn-soft" onClick={onClose}>{t('cancel')}</button><button disabled={saving} className="btn btn-primary" onClick={save}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('save')}</button></>}>
      <div className="space-y-7 pt-2">
        <div>
          <p className="kicker mb-3">{t('stampSignature')}</p>
          <div className="grid sm:grid-cols-3 gap-4">
            <ImageSlot label={t('signature')} hint={t('uploadPng')} value={form.signature_url} onChange={(v) => set('signature_url', v)} />
            <ImageSlot label={t('stamp')} hint={t('uploadPng')} value={form.stamp_url} onChange={(v) => set('stamp_url', v)} />
            <ImageSlot label={t('logo')} hint={t('optional')} value={form.logo_url} onChange={(v) => set('logo_url', v)} />
          </div>
          <p className="text-[11px] text-ink-3 mt-2">{t('stampHint')}</p>
        </div>
        <div>
          <p className="kicker mb-3">{t('yourBusiness')}</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t('fullName')}>{inp('name', 'Omar Cherif')}</Field>
            <Field label={t('taxCode')}>{inp('tax_code', '1234567A', { mono: true })}</Field>
            <Field label={t('address')}>{inp('address')}</Field>
            <Field label={t('city')}>{inp('city', '3100 Kairouan')}</Field>
            <Field label={t('email')}>{inp('email', '', { ltr: true })}</Field>
            <Field label={t('phone')}>{inp('phone', '', { ltr: true })}</Field>
            <Field label={t('bankName')}>{inp('bank')}</Field>
            <Field label="IBAN">{inp('iban', 'TN59 …', { mono: true, ltr: true })}</Field>
          </div>
        </div>
        <div>
          <p className="kicker mb-3">{t('numbering')}</p>
          <div className="grid sm:grid-cols-4 gap-4">
            <Field label={t('prefix')} hint="{YYYY}" className="sm:col-span-2">{inp('prefix', 'FAC-{YYYY}-', { mono: true, ltr: true })}</Field>
            <Field label={t('nextNumber')}>{inp('next_number', '1', { type: 'number' })}</Field>
            <Field label={t('digits')}>{inp('pad', '6', { type: 'number' })}</Field>
            <Field label={t('currency')}>{inp('currency', 'DT')}</Field>
            <Field label={t('decimals')}>{inp('decimals', '3', { type: 'number' })}</Field>
            <Field label={t('defaultTva')}>{inp('tva', '0', { type: 'number' })}</Field>
            <Field label={t('accentColor')}>
              <div className="flex items-center gap-2"><input type="color" value={form.accent || '#111111'} onChange={(e) => set('accent', e.target.value)} className="w-11 h-11 rounded-xl bg-transparent cursor-pointer" /><span className="font-mono text-xs text-ink-3">{form.accent}</span></div>
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <Field label={t('invoiceLanguage')}>
              <Segmented value={form.language || 'fr'} onChange={(v) => set('language', v)} layoutId="inv-lang" className="w-full [&>button]:flex-1" options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
            </Field>
            <Field label={t('footerNote')}>{inp('footer_note', t('footerNotePh'))}</Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}
