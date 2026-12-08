import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CheckCircle2, ChevronDown, ChevronUp, Download, Loader2, Plus, Save, Settings2, Stamp, PenLine, Trash2 } from 'lucide-react';
import { Avatar, iconOf, Field, SearchSelect, Segmented, Empty } from '../components/ui';
import InvoiceSheet from '../components/InvoiceSheet';
import InvoiceSettingsModal, { useInvoiceSettings } from '../components/InvoiceSettings';
import { exportInvoicePdf, INVOICE_STATUSES } from './Invoices';
import { invoicesAPI, clientsAPI, projectsAPI, errorMessage } from '../lib/api';
import { fmtAmount, invoiceTotals } from '../lib/invoice';
import { cn, toInputDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

const today = () => new Date().toISOString().slice(0, 10);
const blankItem = (tva = 0) => ({ ref: '', description: '', details: '', qty: 1, unit: 'pcs', price: 0, tva });
const projectItem = (p, tva = 0) => ({ ref: `P-${String(p.id).padStart(5, '0')}`, description: p.title || '', details: p.description || '', qty: 1, unit: 'pcs', price: Number(p.price) || 0, tva });

export default function InvoiceEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { t, toast, bump } = useApp();
  const [settings, reloadSettings] = useInvoiceSettings();
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [inv, setInv] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    Promise.all([clientsAPI.getAll(), projectsAPI.getAll()]).then(([c, p]) => { setClients(c.data); setProjects(p.data); }).catch(() => {});
  }, []);

  // load or prepare the invoice
  useEffect(() => {
    if (!settings) return;
    if (!isNew) {
      invoicesAPI.get(id).then((r) => { setInv(r.data); setDirty(false); }).catch(() => setMissing(true));
      return;
    }
    if (inv) return;
    invoicesAPI.nextNumber().then((r) => setInv((cur) => cur || {
      number: r.data.number, client_id: Number(params.get('client')) || null, project_id: Number(params.get('project')) || null,
      date: today(), due_date: '', status: 'Draft', currency: settings.currency || 'DT', decimals: settings.decimals ?? 3,
      language: settings.language || 'fr', stamp: true, signature: true, notes: '', items: [],
    }));
  }, [id, settings]);

  // a project passed in the URL becomes the first line
  useEffect(() => {
    if (!isNew || !inv || inv.items.length || !inv.project_id || !projects.length) return;
    const p = projects.find((x) => x.id === inv.project_id);
    if (p) setInv((x) => ({ ...x, client_id: x.client_id || p.client_id, items: [projectItem(p, settings?.tva || 0)] }));
  }, [inv?.project_id, projects]);

  const set = (patch) => { setInv((x) => ({ ...x, ...patch })); setDirty(true); };
  const setItem = (i, patch) => set({ items: inv.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const moveItem = (i, d) => { const items = [...inv.items]; const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; set({ items }); };
  const client = clients.find((c) => c.id === inv?.client_id);
  const clientProjects = useMemo(() => projects.filter((p) => !inv?.client_id || p.client_id === inv.client_id), [projects, inv?.client_id]);
  const totals = inv ? invoiceTotals(inv.items, Number(inv.decimals ?? 3)) : null;

  const save = async () => {
    if (!inv.client_id) { toast(t('pickClientFirst'), 'error'); return null; }
    setSaving(true);
    try {
      const payload = { ...inv, items: inv.items.map((it) => ({ ...it, qty: Number(it.qty) || 0, price: Number(it.price) || 0, tva: Number(it.tva) || 0 })) };
      const r = isNew ? await invoicesAPI.create(payload) : await invoicesAPI.update(id, payload);
      setInv(r.data); setDirty(false); bump();
      toast(isNew ? t('invoiceCreated') : t('saved'));
      if (isNew) nav(`/invoices/${r.data.id}`, { replace: true });
      return r.data;
    } catch (e) { toast(errorMessage(e), 'error'); return null; } finally { setSaving(false); }
  };
  const pdf = async () => {
    const saved = dirty || isNew ? await save() : inv;
    if (!saved) return;
    try { const p = await exportInvoicePdf({ ...saved, client_name: client?.full_name }); if (p) toast(t('pdfSaved')); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  // scale the A4 preview to its column
  const previewBox = useRef(null);
  const [scale, setScale] = useState(0.6);
  useLayoutEffect(() => {
    const el = previewBox.current; if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / 794)));
    ro.observe(el); return () => ro.disconnect();
  }, [!!inv]);

  if (missing) return <div className="p-10"><Empty icon={Briefcase} title={t('invoiceNotFound')} action={<Link to="/invoices" className="btn btn-primary">{t('invoices')}</Link>} /></div>;
  if (!inv || !settings) return <div className="p-10"><div className="skeleton h-12 w-1/3 mb-6" /><div className="skeleton h-[600px] rounded-3xl" /></div>;
  const needsSetup = !settings.name || (!settings.signature_url && !settings.stamp_url);

  return (
    <div className="max-w-[1500px] mx-auto px-5 sm:px-8 lg:px-10 pt-5 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <Link to="/invoices" className="btn btn-ghost btn-icon h-10 w-10"><ArrowLeft size={18} className="rtl:-scale-x-100" /></Link>
        <div className="me-auto min-w-0">
          <h1 className="font-display text-[1.8rem] font-extrabold tracking-[-0.04em] text-ink leading-tight">{isNew ? t('newInvoice') : inv.number}</h1>
          <p className="text-sm text-ink-3">{client ? client.full_name : t('pickClientFirst')}{dirty && <span className="text-warn font-semibold"> · {t('unsaved')}</span>}</p>
        </div>
        <Segmented value={inv.status} onChange={(v) => set({ status: v })} layoutId="inv-status" options={INVOICE_STATUSES.map((s) => ({ value: s, label: t(s) }))} />
        <button onClick={() => setSettingsOpen(true)} className="btn btn-soft btn-icon h-11 w-11" title={t('invoiceSettings')}><Settings2 size={17} /></button>
        <button onClick={pdf} className="btn btn-soft h-11"><Download size={16} />{t('downloadPdf')}</button>
        <button onClick={save} disabled={saving} className="btn btn-primary h-11 min-w-[120px]">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{t('save')}</button>
      </div>

      {needsSetup && (
        <button onClick={() => setSettingsOpen(true)} className="w-full mb-6 flex items-center gap-3 p-3.5 ps-4 rounded-2xl bg-brand-soft text-brand-ink text-sm font-semibold text-start hover:brightness-95 transition">
          <Stamp size={18} />{t('invoiceSetupHint')}
        </button>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-8 items-start">
        {/* Editor */}
        <div className="space-y-6">
          <div className="surface p-6 grid sm:grid-cols-2 gap-4">
            <Field label={`${t('client')} *`} className="sm:col-span-2">
              <SearchSelect value={inv.client_id} onChange={(v) => set({ client_id: v, project_id: projects.find((p) => p.id === inv.project_id)?.client_id === v ? inv.project_id : null })} placeholder={t('selectClient')}
                renderValue={(o) => <><Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={22} /><span className="truncate">{o.label}</span></>}
                renderOption={(o) => <span className="flex items-center gap-2.5"><Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={26} /><span className="min-w-0"><span className="block truncate text-ink">{o.label}</span>{o.company && <span className="block text-[11px] text-ink-3 truncate">{o.company}</span>}</span></span>}
                options={clients.map((c) => ({ value: c.id, label: c.full_name, company: c.company_name, photo: c.photo_url, icon: c.avatar_icon, search: `${c.full_name} ${c.company_name || ''}` }))} />
            </Field>
            {client && (!client.address || !client.tax_id) && (
              <p className="sm:col-span-2 -mt-2 text-[12px] text-warn">{t('clientMissingInfo')} <button className="underline font-semibold" onClick={() => nav(`/clients/${client.id}`)}>{t('openClient')}</button></p>
            )}
            <Field label={t('project')} className="sm:col-span-2">
              <SearchSelect value={inv.project_id || ''} onChange={(v) => set({ project_id: v || null })} placeholder={t('noProject')}
                options={[{ value: '', label: t('noProject') }, ...clientProjects.map((p) => ({ value: p.id, label: p.title, search: `${p.title} ${p.client_name}` }))]} />
            </Field>
            <Field label={t('invoiceNo')}><input className="field font-mono text-[13px]" dir="ltr" value={inv.number || ''} onChange={(e) => set({ number: e.target.value })} /></Field>
            <Field label={t('date')}><input type="date" className="field" value={toInputDate(inv.date)} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label={t('dueDate')}><input type="date" className="field" value={toInputDate(inv.due_date)} onChange={(e) => set({ due_date: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('currency')}><input className="field" value={inv.currency || ''} onChange={(e) => set({ currency: e.target.value })} /></Field>
              <Field label={t('decimals')}><input type="number" min={0} max={3} className="field" value={inv.decimals ?? 3} onChange={(e) => set({ decimals: Number(e.target.value) })} /></Field>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
              <Segmented value={inv.language || 'fr'} onChange={(v) => set({ language: v })} layoutId="inv-lang-ed" size="sm" options={[{ value: 'fr', label: 'FR' }, { value: 'en', label: 'EN' }]} />
              <button type="button" onClick={() => set({ stamp: !inv.stamp })} className={cn('btn btn-sm', inv.stamp ? 'btn-primary' : 'btn-soft')}><Stamp size={13} />{t('stamp')}</button>
              <button type="button" onClick={() => set({ signature: !inv.signature })} className={cn('btn btn-sm', inv.signature ? 'btn-primary' : 'btn-soft')}><PenLine size={13} />{t('signature')}</button>
            </div>
          </div>

          {/* Lines */}
          <div className="surface p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-extrabold text-ink">{t('invoiceLines')}</h3>
              <div className="flex gap-2">
                {inv.project_id && <button onClick={() => { const p = projects.find((x) => x.id === inv.project_id); if (p) set({ items: [...inv.items, projectItem(p, settings.tva || 0)] }); }} className="btn btn-soft btn-sm"><Briefcase size={13} />{t('addFromProject')}</button>}
                <button onClick={() => set({ items: [...inv.items, blankItem(settings.tva || 0)] })} className="btn btn-primary btn-sm"><Plus size={14} />{t('addLine')}</button>
              </div>
            </div>
            {inv.items.length === 0 && <p className="text-sm text-ink-3 py-6 text-center rounded-2xl bg-soft/60">{t('noLines')}</p>}
            <div className="space-y-3">
              {inv.items.map((it, i) => (
                <div key={i} className="rounded-2xl bg-soft/70 p-3.5 group">
                  <div className="flex items-start gap-2">
                    <span className="w-6 h-6 mt-2.5 rounded-lg bg-card text-[11px] font-bold text-ink-2 grid place-items-center shrink-0">{i + 1}</span>
                    <div className="flex-1 grid grid-cols-6 gap-2">
                      <input className="field h-10 col-span-2 font-mono text-[12px]" placeholder={t('reference')} value={it.ref} onChange={(e) => setItem(i, { ref: e.target.value })} />
                      <input className="field h-10 col-span-4 font-semibold" placeholder={t('description')} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
                      <textarea rows={2} className="field col-span-6 text-[13px]" placeholder={t('lineDetails')} value={it.details} onChange={(e) => setItem(i, { details: e.target.value })} />
                      <label className="col-span-1"><span className="text-[10px] font-bold uppercase text-ink-3">{t('qty')}</span><input type="number" step="any" className="field h-10" value={it.qty} onChange={(e) => setItem(i, { qty: e.target.value })} /></label>
                      <label className="col-span-1"><span className="text-[10px] font-bold uppercase text-ink-3">{t('unit')}</span><input className="field h-10" value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} /></label>
                      <label className="col-span-2"><span className="text-[10px] font-bold uppercase text-ink-3">{t('unitPrice')}</span><input type="number" step="any" className="field h-10" value={it.price} onChange={(e) => setItem(i, { price: e.target.value })} /></label>
                      <label className="col-span-1"><span className="text-[10px] font-bold uppercase text-ink-3">TVA %</span><input type="number" step="any" className="field h-10" value={it.tva} onChange={(e) => setItem(i, { tva: e.target.value })} /></label>
                      <div className="col-span-1 flex flex-col justify-end items-end pb-2"><span className="text-[10px] font-bold uppercase text-ink-3">{t('total')}</span><span className="font-display font-extrabold text-ink text-sm whitespace-nowrap">{fmtAmount((Number(it.qty) || 0) * (Number(it.price) || 0), inv.decimals)}</span></div>
                    </div>
                    <div className="flex flex-col gap-0.5 opacity-40 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => moveItem(i, -1)} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:bg-card hover:text-ink"><ChevronUp size={14} /></button>
                      <button onClick={() => moveItem(i, 1)} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:bg-card hover:text-ink"><ChevronDown size={14} /></button>
                      <button onClick={() => set({ items: inv.items.filter((_, j) => j !== i) })} className="w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:bg-bad/10 hover:text-bad"><Trash2 size={13} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 pt-4 border-t border-line/60 flex flex-col items-end gap-1 text-sm">
              <div className="flex gap-8 text-ink-2"><span>{t('subtotal')}</span><span className="font-semibold w-36 text-end">{fmtAmount(totals.ht, inv.decimals)} {inv.currency}</span></div>
              <div className="flex gap-8 text-ink-2"><span>TVA</span><span className="font-semibold w-36 text-end">{fmtAmount(totals.tva, inv.decimals)} {inv.currency}</span></div>
              <div className="flex gap-8 text-ink font-display font-extrabold text-lg"><span>{t('netToPay')}</span><span className="w-36 text-end">{fmtAmount(totals.total, inv.decimals)} {inv.currency}</span></div>
            </div>
          </div>

          <div className="surface p-6">
            <Field label={t('notes')} hint={t('invoiceNotesHint')}><textarea rows={3} className="field" value={inv.notes || ''} onChange={(e) => set({ notes: e.target.value })} /></Field>
            {inv.status === 'Paid' && inv.project_id && <p className="mt-3 text-[12px] text-ok flex items-center gap-1.5"><CheckCircle2 size={14} />{inv.payment_id ? t('paymentRecorded') : t('paymentWillRecord')}</p>}
          </div>
        </div>

        {/* Live preview */}
        <div className="xl:sticky xl:top-4">
          <p className="kicker mb-3">{t('preview')}</p>
          <div ref={previewBox} className="w-full">
            <div className="rounded-xl overflow-hidden shadow-pop ring-1 ring-line/60 bg-white" style={{ width: 794 * scale, height: 1123 * scale }}>
              <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: 794 }}>
                <InvoiceSheet invoice={inv} seller={settings} client={client} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <InvoiceSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={reloadSettings} />
    </div>
  );
}
