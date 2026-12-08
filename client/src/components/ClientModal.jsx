import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Camera, FolderOpen, Loader2, Save, Trash2, UserRound } from 'lucide-react';
import { iconOf, Modal, Field, Avatar, StatusBadge, AVATAR_ICONS } from './ui';
import { SocialIcon } from './SocialIcon';
import { clientsAPI, uploadAPI, systemAPI, errorMessage } from '../lib/api';
import { SOCIALS } from '../lib/constants';
import { useApp } from '../context/AppContext';
import { cn } from '../lib/utils';

const EMPTY = { full_name: '', company_name: '', email: '', phone: '', address: '', photo_url: '', folder_path: '', facebook: '', instagram: '', linkedin: '', twitter: '', tiktok: '', youtube: '', website: '', notes: '', tax_id: '', avatar_icon: 'user' };

export default function ClientModal({ open, client, onClose, onSaved }) {
  const { t, toast, bump } = useApp();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const uploaded = useRef([]);

  useEffect(() => {
    if (!open) return;
    setError(''); uploaded.current = [];
    setForm(client ? { ...EMPTY, ...Object.fromEntries(Object.entries(client).map(([k, v]) => [k, v ?? ''])) } : EMPTY);
  }, [open, client]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const upload = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError(t('imageTooLarge'));
    setUploading(true);
    try {
      const res = await uploadAPI.clientPhoto(file);
      uploaded.current.push(res.data.filename);
      set('photo_url', res.data.photoUrl);
    } catch (e) { setError(errorMessage(e)); } finally { setUploading(false); }
  };
  const cleanup = (keep) => uploaded.current.filter((f) => !keep || !keep.endsWith(f)).forEach((f) => uploadAPI.deleteClientPhoto(f).catch(() => {}));
  const close = () => { cleanup(null); onClose(); };

  const submit = async (e) => {
    e?.preventDefault();
    if (!form.full_name.trim()) return setError(t('nameRequired'));
    setSaving(true); setError('');
    try {
      const payload = { ...form };
      Object.keys(payload).forEach((k) => { if (payload[k] === '') payload[k] = null; });
      payload.avatar_icon = form.avatar_icon || 'user';
      payload.full_name = form.full_name.trim();
      const res = client ? await clientsAPI.update(client.id, payload) : await clientsAPI.create({ ...payload, status: 'Potential' });
      cleanup(form.photo_url);
      toast(client ? t('clientUpdated') : t('clientCreated'));
      bump();
      onSaved?.(res.data);
      onClose();
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };

  const testFolder = async () => {
    try { await systemAPI.openFolder(form.folder_path); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <Modal open={open} onClose={close} size="lg" icon={UserRound}
      title={client ? t('editClient') : t('newClient')} subtitle={client ? client.full_name : t('newClientSub')}
      footer={<>
        <button type="button" className="btn btn-soft" onClick={close}>{t('cancel')}</button>
        <button type="submit" form="client-form" disabled={saving || uploading} className="btn btn-primary min-w-[140px]">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('saveClient')}
        </button>
      </>}>
      <form id="client-form" onSubmit={submit} className="space-y-7 pt-2">
        {/* Identity */}
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <div className="relative group shrink-0 mx-auto sm:mx-0">
            <button type="button" onClick={() => fileRef.current?.click()} className="relative block rounded-[28px] overflow-hidden">
              <Avatar src={form.photo_url} icon={iconOf(form.avatar_icon)} name={form.full_name || '?'} size={112} rounded="rounded-[28px]" />
              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center text-white">
                {uploading ? <Loader2 className="animate-spin" /> : <Camera size={22} />}
              </span>
            </button>
            {form.photo_url && (
              <button type="button" onClick={() => set('photo_url', '')} className="absolute -top-2 -end-2 w-8 h-8 rounded-full bg-card shadow-lift grid place-items-center text-bad opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={14} /></button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            {!form.photo_url && (
              <div className="mt-3 w-[112px]">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-3 mb-1.5 text-center">{t('avatarIcon')}</p>
                <div className="grid grid-cols-4 gap-1">
                  {[...Object.keys(AVATAR_ICONS), 'initials'].map((k) => {
                    const I = AVATAR_ICONS[k]; const on = (form.avatar_icon || 'user') === k;
                    return (
                      <button key={k} type="button" title={k === 'initials' ? t('initials') : k === 'user' ? t('recommended') : k} onClick={() => set('avatar_icon', k)}
                        className={cn('h-6 rounded-md grid place-items-center text-[9px] font-bold transition-colors', on ? 'bg-brand text-brand-on' : 'bg-soft text-ink-2 hover:bg-raised hover:text-ink')}>
                        {I ? <I size={13} /> : 'AB'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <div className="flex-1 w-full grid sm:grid-cols-2 gap-4">
            <Field label={`${t('fullName')} *`} className="sm:col-span-2"><input autoFocus={!client} className="field text-base font-semibold" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Lina Haddad" /></Field>
            <Field label={t('company')}><input className="field" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} placeholder="Lumina Creative Lab" /></Field>
            <Field label={t('status')}>
              <div className="field flex items-center gap-2">
                <StatusBadge value={client?.status || 'Potential'} label={t(client?.status || 'Potential')} />
                <span className="text-[11px] text-ink-3">{t('auto')}</span>
              </div>
            </Field>
          </div>
        </div>

        <Section title={t('contact')}>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t('email')}><input type="email" className="field" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@company.com" /></Field>
            <Field label={t('phone')}><input className="field" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+216 …" /></Field>
            <Field label={t('address')}><input className="field" value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label={t('taxId')} hint={t('taxIdHint')}><input className="field font-mono" value={form.tax_id} onChange={(e) => set('tax_id', e.target.value)} placeholder="1234567A" /></Field>
            <Field label={t('localFolder')} hint={t('localFolderHint')} className="sm:col-span-2">
              <div className="flex gap-2">
                <input className="field font-mono text-[13px]" value={form.folder_path} onChange={(e) => set('folder_path', e.target.value)} placeholder="D:\Clients\Lumina" />
                {window.orderStudio?.pickFolder && <button type="button" onClick={async () => { const f = await window.orderStudio.pickFolder(); if (f) set('folder_path', f); }} className="btn btn-soft h-11 shrink-0">{t('browse')}</button>}
                <button type="button" disabled={!form.folder_path} onClick={testFolder} className="btn btn-soft h-11 shrink-0"><FolderOpen size={16} />{t('open')}</button>
              </div>
            </Field>
          </div>
        </Section>

        <Section title={t('socialLinks')}>
          <div className="grid sm:grid-cols-2 gap-3">
            {SOCIALS.map((s) => (
              <div key={s} className="relative">
                <span className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-3"><SocialIcon kind={s} size={16} /></span>
                <input className="field ps-10" value={form[s]} onChange={(e) => set(s, e.target.value)} placeholder={t(s)} />
              </div>
            ))}
          </div>
        </Section>

        <Section title={t('notes')}>
          <textarea className="field" rows={4} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder={t('notesPh')} />
        </Section>

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <div className="flex items-center gap-2 p-3 rounded-xl bg-bad/10 text-bad text-sm font-medium"><AlertCircle size={16} />{error}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </Modal>
  );
}

const Section = ({ title, children }) => (
  <div>
    <p className="kicker mb-3 flex items-center gap-3">{title}<span className="flex-1 h-px bg-line/70" /></p>
    {children}
  </div>
);
