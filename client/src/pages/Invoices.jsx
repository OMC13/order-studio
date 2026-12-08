import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, FileText, Pencil, Plus, ReceiptText, Send, Settings2, Trash2, CheckCircle2, Undo2 } from 'lucide-react';
import { Page, PageHeader, Avatar, iconOf, StatusBadge, SearchInput, Empty, Skeletons, Stat, CountUp, listContainer } from '../components/ui';
import { FilterChips } from '../components/collection';
import { openContextMenu } from '../components/ContextMenu';
import InvoiceSettingsModal from '../components/InvoiceSettings';
import { invoicesAPI, errorMessage } from '../lib/api';
import { fmtAmount } from '../lib/invoice';
import { cn, fmtDate } from '../lib/utils';
import { useProgressive } from '../lib/hooks';
import { useApp } from '../context/AppContext';
import { motion } from 'framer-motion';

export const INVOICE_STATUSES = ['Draft', 'Sent', 'Paid'];
const TONE = { Draft: 'Inactive', Sent: 'Pending', Paid: 'Received' }; // reuse badge colours

export async function exportInvoicePdf(inv) {
  const url = `${window.location.origin}/print/invoice/${inv.id}`;
  const name = `${inv.number || 'invoice'}${inv.client_name ? ` - ${inv.client_name}` : ''}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
  if (window.orderStudio?.savePdf) return window.orderStudio.savePdf(url, name);
  window.open(`${url}?print=1`, '_blank');
  return null;
}

export default function Invoices() {
  const { t, dataVersion, toast, confirm, bump } = useApp();
  const nav = useNavigate();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(null);
  const [search, setSearch] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(async () => {
    try { const r = await invoicesAPI.getAll(); setList(r.data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => list.filter((i) => (!status || i.status === status) && (!q || [i.number, i.client_name, i.client_company, i.project_title].some((v) => v && v.toLowerCase().includes(q)))), [list, status, q]);
  const [rows, More] = useProgressive(visible, 50, `${status}|${q}`);
  const counts = Object.fromEntries(INVOICE_STATUSES.map((s) => [s, list.filter((i) => i.status === s).length]));
  const sum = (s) => list.filter((i) => i.status === s).reduce((a, b) => a + (b.total || 0), 0);
  const cur = list[0]?.currency || 'DT';

  const setStatusOf = async (inv, s) => {
    try { await invoicesAPI.update(inv.id, { status: s }); toast(s === 'Paid' ? t('invoicePaid') : t('saved')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const duplicate = async (inv) => {
    try {
      const r = await invoicesAPI.create({ client_id: inv.client_id, project_id: inv.project_id, items: inv.items, notes: inv.notes, currency: inv.currency, decimals: inv.decimals, language: inv.language, stamp: inv.stamp, signature: inv.signature });
      bump(); nav(`/invoices/${r.data.id}`);
    } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const remove = async (inv) => {
    if (!(await confirm({ title: t('deleteInvoice'), message: `${inv.number} · ${inv.client_name || ''}` }))) return;
    try { await invoicesAPI.delete(inv.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };
  const pdf = async (inv) => { try { const p = await exportInvoicePdf(inv); if (p) toast(t('pdfSaved')); } catch (e) { toast(errorMessage(e), 'error'); } };
  const menu = (e, inv) => openContextMenu(e, [
    { header: inv.number },
    { label: t('edit'), icon: Pencil, onClick: () => nav(`/invoices/${inv.id}`) },
    { label: t('downloadPdf'), icon: Download, onClick: () => pdf(inv) },
    { label: t('duplicate'), icon: Copy, onClick: () => duplicate(inv) },
    'sep',
    inv.status !== 'Sent' && { label: t('markSent'), icon: Send, onClick: () => setStatusOf(inv, 'Sent') },
    inv.status !== 'Paid' && { label: t('markPaid'), icon: CheckCircle2, onClick: () => setStatusOf(inv, 'Paid') },
    inv.status !== 'Draft' && { label: t('backToDraft'), icon: Undo2, onClick: () => setStatusOf(inv, 'Draft') },
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: () => remove(inv) },
  ]);

  return (
    <Page>
      <PageHeader eyebrow={t('billing')} title={t('invoices')} subtitle={t('invoicesSub')}
        actions={<>
          <button onClick={() => setSettingsOpen(true)} className="btn btn-soft h-11"><Settings2 size={17} />{t('invoiceSettings')}</button>
          <button onClick={() => nav('/invoices/new')} className="btn btn-primary h-11"><Plus size={18} />{t('newInvoice')}</button>
        </>} />

      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid sm:grid-cols-3 gap-5 mb-8">
        <Stat icon={FileText} tone="info" label={t('Draft')} value={<CountUp value={counts.Draft || 0} />} sub={`${fmtAmount(sum('Draft'), 0)} ${cur}`} />
        <Stat icon={Send} tone="warn" label={t('Sent')} value={<CountUp value={counts.Sent || 0} />} sub={`${fmtAmount(sum('Sent'), 0)} ${cur}`} />
        <Stat hero icon={CheckCircle2} label={t('Paid')} value={<CountUp value={counts.Paid || 0} />} sub={`${fmtAmount(sum('Paid'), 0)} ${cur}`} />
      </motion.div>

      <div className="surface p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <FilterChips allLabel={t('all')} total={list.length} value={status} onChange={setStatus} options={INVOICE_STATUSES.map((s) => ({ value: s, label: t(s), count: counts[s] }))} />
          <SearchInput value={search} onChange={setSearch} placeholder={t('searchInvoices')} className="w-full sm:w-72" />
        </div>
        {loading ? <div className="space-y-2"><Skeletons count={4} className="h-14" /></div> : visible.length === 0 ? (
          <Empty icon={ReceiptText} title={list.length ? t('noMatches') : t('noInvoicesYet')} text={list.length ? null : t('noInvoicesText')} className="bg-transparent"
            action={!list.length && <button onClick={() => nav('/invoices/new')} className="btn btn-primary"><Plus size={16} />{t('newInvoice')}</button>} />
        ) : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr>{[t('invoiceNo'), t('client'), t('date'), t('amount'), t('status'), ''].map((h, i) => <th key={i} className={cn('kicker font-semibold pb-3 px-2 text-start', i === 5 && 'w-28')}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((inv) => (
                  <tr key={inv.id} onClick={() => nav(`/invoices/${inv.id}`)} onContextMenu={(e) => menu(e, inv)} className="group border-t border-line/50 hover:bg-soft/70 transition-colors cursor-pointer">
                    <td className="px-2 py-3.5 font-mono text-[13px] font-semibold text-ink" dir="ltr">{inv.number}</td>
                    <td className="px-2"><div className="flex items-center gap-3"><Avatar src={inv.client_photo_url} icon={iconOf(inv.client_avatar_icon)} name={inv.client_name} size={34} rounded="rounded-xl" /><div className="min-w-0"><p className="font-semibold text-ink truncate">{inv.client_company || inv.client_name}</p><p className="text-xs text-ink-3 truncate">{inv.project_title || '—'}</p></div></div></td>
                    <td className="px-2 text-ink-2">{fmtDate(inv.date)}</td>
                    <td className="px-2 font-display font-extrabold text-ink whitespace-nowrap">{fmtAmount(inv.total, inv.decimals)} {inv.currency}</td>
                    <td className="px-2"><StatusBadge value={TONE[inv.status]} label={t(inv.status)} /></td>
                    <td className="px-2" onClick={(e) => e.stopPropagation()}><div className="flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                      <button title={t('downloadPdf')} onClick={() => pdf(inv)} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-brand-soft"><Download size={14} /></button>
                      {inv.status !== 'Paid' && <button title={t('markPaid')} onClick={() => setStatusOf(inv, 'Paid')} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-ok hover:bg-ok/10"><CheckCircle2 size={14} /></button>}
                      <button title={t('delete')} onClick={() => remove(inv)} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={14} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {More}
          </div>
        )}
      </div>
      <InvoiceSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Page>
  );
}
