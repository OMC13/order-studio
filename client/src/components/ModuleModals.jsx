import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, FolderOpen, ImagePlus, Loader2, Package, Plus, Save, ShoppingBag, ShoppingCart, Trash2, X } from 'lucide-react';
import { Modal, Field, SearchSelect, Segmented, Avatar, iconOf } from './ui';
import { SocialIcon } from './SocialIcon';
import { contentAPI, productsAPI, ordersAPI, expensesAPI, clientsAPI, uploadAPI, systemAPI, errorMessage } from '../lib/api';
import { CONTENT_STAGES, PLATFORMS, CONTENT_FORMATS, ORDER_STATUSES, ORDER_CHANNELS } from '../lib/workspaces';
import { assetUrl, cn, money, toInputDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

/* ── shared bits ─────────────────────────────── */
export function FolderField({ value, onChange, label, hint }) {
  const { t, toast } = useApp();
  return (
    <Field label={label || t('localFolder')} hint={hint}>
      <div className="flex gap-2">
        <input className="field font-mono text-[13px]" dir="ltr" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="D:\Folder\…" />
        {window.orderStudio?.pickFolder && <button type="button" onClick={async () => { const f = await window.orderStudio.pickFolder(); if (f) onChange(f); }} className="btn btn-soft h-11 shrink-0">{t('browse')}</button>}
        <button type="button" disabled={!value} onClick={() => systemAPI.openFolder(value).catch((e) => toast(errorMessage(e), 'error'))} className="btn btn-soft h-11 shrink-0"><FolderOpen size={16} /></button>
      </div>
    </Field>
  );
}
export const openFolder = (path, toast) => systemAPI.openFolder(path).catch((e) => toast?.(errorMessage(e), 'error'));

function ImageField({ value, onChange, label, aspect = 'aspect-video' }) {
  const { t, toast } = useApp();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f) => { if (!f) return; setBusy(true); try { onChange((await uploadAPI.asset(f)).data.url); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(false); } };
  return (
    <Field label={label}>
      <div className="relative group">
        <button type="button" onClick={() => ref.current?.click()} className={cn('w-full rounded-2xl overflow-hidden grid place-items-center bg-soft hover:bg-raised transition-colors', aspect)}>
          {busy ? <Loader2 className="animate-spin text-ink-3" /> : value ? <img src={assetUrl(value)} alt="" className="w-full h-full object-cover" /> : <span className="flex flex-col items-center gap-1 text-ink-3 text-xs"><ImagePlus size={20} />{t('upload')}</span>}
        </button>
        {value && <button type="button" onClick={() => onChange('')} className="absolute top-2 end-2 w-8 h-8 rounded-lg bg-card/90 grid place-items-center text-bad opacity-0 group-hover:opacity-100"><Trash2 size={14} /></button>}
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </Field>
  );
}

function useClients(open) {
  const [clients, setClients] = useState([]);
  useEffect(() => { if (open) clientsAPI.getAll().then((r) => setClients(r.data)).catch(() => {}); }, [open]);
  return clients;
}
const clientOptions = (clients, none) => [{ value: '', label: none }, ...clients.map((c) => ({ value: c.id, label: c.full_name, photo: c.photo_url, icon: c.avatar_icon, search: `${c.full_name} ${c.company_name || ''}` }))];
const renderClient = (o) => <span className="flex items-center gap-2">{o.value ? <Avatar src={o.photo} icon={iconOf(o.icon)} name={o.label} size={22} /> : null}<span className="truncate">{o.label}</span></span>;

function useForm(open, item, empty) {
  const [form, setForm] = useState(empty);
  useEffect(() => { if (open) setForm(item ? { ...empty, ...Object.fromEntries(Object.entries(item).map(([k, v]) => [k, v ?? empty[k] ?? ''])) } : empty); }, [open, item]);
  return [form, (k, v) => setForm((f) => ({ ...f, [k]: v })), setForm];
}
function Footer({ onClose, saving, form, label }) {
  const { t } = useApp();
  return <><button type="button" className="btn btn-soft" onClick={onClose}>{t('cancel')}</button><button type="submit" form={form} disabled={saving} className="btn btn-primary min-w-[120px]">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{label || t('save')}</button></>;
}
function useSave(api, item, onSaved, onClose, okKey) {
  const { t, toast, bump } = useApp();
  const [saving, setSaving] = useState(false);
  const save = async (payload) => {
    setSaving(true);
    try { const r = item?.id ? await api.update(item.id, payload) : await api.create(payload); toast(t(okKey)); bump(); onSaved?.(r.data); onClose(); }
    catch (e) { toast(errorMessage(e), 'error'); } finally { setSaving(false); }
  };
  return [saving, save];
}

/* ── Content (videos / posts) ─────────────────── */
const EMPTY_CONTENT = { title: '', description: '', platforms: [], format: 'Reel', stage: 'Idea', publish_date: '', url: '', folder_path: '', cover_url: '', client_id: '', deal_amount: 0, views: 0, likes: 0, comments: 0, notes: '' };
export function ContentModal({ open, item, stage, onClose, onSaved }) {
  const { t } = useApp();
  const clients = useClients(open);
  const [form, set, setForm] = useForm(open, item, EMPTY_CONTENT);
  useEffect(() => { if (open && !item && stage) setForm((f) => ({ ...f, stage })); }, [open, stage]);
  const [saving, save] = useSave(contentAPI, item, onSaved, onClose, 'saved');
  const submit = (e) => { e.preventDefault(); if (!form.title.trim()) return; save({ ...form, client_id: form.client_id || null, publish_date: form.publish_date || null, deal_amount: Number(form.deal_amount) || 0, views: Number(form.views) || 0, likes: Number(form.likes) || 0, comments: Number(form.comments) || 0 }); };
  const togglePlatform = (p) => set('platforms', form.platforms.includes(p) ? form.platforms.filter((x) => x !== p) : [...form.platforms, p]);
  return (
    <Modal open={open} onClose={onClose} size="lg" icon={Clapperboard} title={item ? t('editContent') : t('newContent')} subtitle={t('contentSub')} footer={<Footer onClose={onClose} saving={saving} form="content-form" />}>
      <form id="content-form" onSubmit={submit} className="grid md:grid-cols-[1fr_260px] gap-6 pt-2">
        <div className="space-y-4">
          <Field label={`${t('title')} *`}><input autoFocus className="field text-base font-semibold" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('contentTitlePh')} /></Field>
          <Field label={t('platforms')}>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => <button type="button" key={p} onClick={() => togglePlatform(p)} className={cn('h-9 px-3 rounded-xl flex items-center gap-2 text-[13px] font-semibold transition-colors', form.platforms.includes(p) ? 'bg-brand text-brand-on' : 'bg-soft text-ink-2 hover:bg-raised')}><SocialIcon kind={p} size={14} />{t(p)}</button>)}
            </div>
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t('format')}><select className="field" value={form.format || ''} onChange={(e) => set('format', e.target.value)}>{CONTENT_FORMATS.map((f) => <option key={f} value={f}>{t(`fmt_${f.replace(/\s/g, '')}`)}</option>)}</select></Field>
            <Field label={t('publishDate')}><input type="date" className="field" value={toInputDate(form.publish_date)} onChange={(e) => set('publish_date', e.target.value)} /></Field>
          </div>
          <Field label={t('stage')}><Segmented value={form.stage} onChange={(v) => set('stage', v)} size="sm" className="flex-wrap" options={CONTENT_STAGES.map((s) => ({ value: s, label: t(`stage_${s}`) }))} /></Field>
          <Field label={t('description')}><textarea rows={3} className="field" value={form.description || ''} onChange={(e) => set('description', e.target.value)} placeholder={t('contentDescPh')} /></Field>
          <FolderField value={form.folder_path} onChange={(v) => set('folder_path', v)} hint={t('contentFolderHint')} />
          <Field label={t('postLink')}><input className="field" dir="ltr" value={form.url || ''} onChange={(e) => set('url', e.target.value)} placeholder="https://…" /></Field>
        </div>
        <div className="space-y-4">
          <ImageField label={t('cover')} value={form.cover_url} onChange={(v) => set('cover_url', v)} aspect="aspect-[9/12]" />
          <Field label={t('sponsor')}><SearchSelect value={form.client_id} onChange={(v) => set('client_id', v)} placeholder={t('noSponsor')} options={clientOptions(clients, t('noSponsor'))} renderOption={renderClient} renderValue={renderClient} /></Field>
          {form.client_id && <Field label={t('dealAmount')}><input type="number" className="field" value={form.deal_amount} onChange={(e) => set('deal_amount', e.target.value)} /></Field>}
          <div className="grid grid-cols-3 gap-2">
            {['views', 'likes', 'comments'].map((k) => <Field key={k} label={t(k)}><input type="number" min="0" className="field h-10 px-2" value={form[k]} onChange={(e) => set(k, e.target.value)} /></Field>)}
          </div>
        </div>
      </form>
    </Modal>
  );
}

/* ── Products ─────────────────────────────────── */
const EMPTY_PRODUCT = { name: '', sku: '', category: '', price: 0, cost: 0, stock: 0, low_stock: 3, image_url: '', folder_path: '', description: '', active: true };
export function ProductModal({ open, item, onClose, onSaved }) {
  const { t } = useApp();
  const [form, set] = useForm(open, item, EMPTY_PRODUCT);
  const [saving, save] = useSave(productsAPI, item, onSaved, onClose, 'saved');
  const submit = (e) => { e.preventDefault(); if (!form.name.trim()) return; save({ ...form, price: Number(form.price) || 0, cost: Number(form.cost) || 0, stock: Number(form.stock) || 0, low_stock: Number(form.low_stock) || 0, active: !!form.active }); };
  const margin = Number(form.price) ? Math.round(((Number(form.price) - Number(form.cost)) / Number(form.price)) * 100) : 0;
  return (
    <Modal open={open} onClose={onClose} size="lg" icon={Package} title={item ? t('editProduct') : t('newProduct')} footer={<Footer onClose={onClose} saving={saving} form="product-form" />}>
      <form id="product-form" onSubmit={submit} className="grid md:grid-cols-[1fr_240px] gap-6 pt-2">
        <div className="space-y-4">
          <Field label={`${t('name')} *`}><input autoFocus className="field text-base font-semibold" value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t('sku')}><input className="field font-mono" value={form.sku || ''} onChange={(e) => set('sku', e.target.value)} /></Field>
            <Field label={t('category')}><input className="field" value={form.category || ''} onChange={(e) => set('category', e.target.value)} /></Field>
            <Field label={t('sellPrice')}><input type="number" step="any" className="field" value={form.price} onChange={(e) => set('price', e.target.value)} /></Field>
            <Field label={t('costPrice')} hint={`${t('margin')}: ${margin}%`}><input type="number" step="any" className="field" value={form.cost} onChange={(e) => set('cost', e.target.value)} /></Field>
            <Field label={t('inStock')}><input type="number" className="field" value={form.stock} onChange={(e) => set('stock', e.target.value)} /></Field>
            <Field label={t('lowStockAt')}><input type="number" className="field" value={form.low_stock} onChange={(e) => set('low_stock', e.target.value)} /></Field>
          </div>
          <Field label={t('description')}><textarea rows={3} className="field" value={form.description || ''} onChange={(e) => set('description', e.target.value)} /></Field>
          <FolderField value={form.folder_path} onChange={(v) => set('folder_path', v)} hint={t('productFolderHint')} />
        </div>
        <div className="space-y-4">
          <ImageField label={t('photo')} value={form.image_url} onChange={(v) => set('image_url', v)} aspect="aspect-square" />
          <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={!!form.active} onChange={(e) => set('active', e.target.checked)} />{t('activeProduct')}</label>
        </div>
      </form>
    </Modal>
  );
}

/* ── Orders ───────────────────────────────────── */
const EMPTY_ORDER = { client_id: '', customer_name: '', phone: '', address: '', channel: 'Facebook', items: [], shipping: 0, discount: 0, status: 'New', date: '', notes: '' };
export function OrderModal({ open, item, onClose, onSaved }) {
  const { t } = useApp();
  const clients = useClients(open);
  const [products, setProducts] = useState([]);
  useEffect(() => { if (open) productsAPI.getAll().then((r) => setProducts(r.data)).catch(() => {}); }, [open]);
  const [form, set] = useForm(open, item, { ...EMPTY_ORDER, date: new Date().toISOString().slice(0, 10) });
  const [saving, save] = useSave(ordersAPI, item, onSaved, onClose, 'saved');
  const items = Array.isArray(form.items) ? form.items : [];
  const setItem = (i, patch) => set('items', items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const total = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0) + (Number(form.shipping) || 0) - (Number(form.discount) || 0);
  const pickClient = (id) => {
    const c = clients.find((x) => x.id === id);
    set('client_id', id);
    if (c) { if (!form.customer_name) set('customer_name', c.full_name); if (!form.phone && c.phone) set('phone', c.phone); if (!form.address && c.address) set('address', c.address); }
  };
  const submit = (e) => {
    e.preventDefault();
    save({ ...form, client_id: form.client_id || null, items: items.filter((it) => it.name || it.product_id).map((it) => ({ ...it, qty: Number(it.qty) || 0, price: Number(it.price) || 0 })), shipping: Number(form.shipping) || 0, discount: Number(form.discount) || 0 });
  };
  return (
    <Modal open={open} onClose={onClose} size="lg" icon={ShoppingBag} title={item ? `${t('order')} ${item.number}` : t('newOrder')} subtitle={t('orderSub')} footer={<Footer onClose={onClose} saving={saving} form="order-form" />}>
      <form id="order-form" onSubmit={submit} className="space-y-5 pt-2">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('customer')}><SearchSelect value={form.client_id} onChange={pickClient} placeholder={t('newCustomer')} options={clientOptions(clients, t('newCustomer'))} renderOption={renderClient} renderValue={renderClient} /></Field>
          <Field label={t('name')}><input className="field" value={form.customer_name || ''} onChange={(e) => set('customer_name', e.target.value)} /></Field>
          <Field label={t('phone')}><input className="field" dir="ltr" value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} /></Field>
          <Field label={t('address')}><input className="field" value={form.address || ''} onChange={(e) => set('address', e.target.value)} /></Field>
          <Field label={t('channel')}><select className="field" value={form.channel} onChange={(e) => set('channel', e.target.value)}>{ORDER_CHANNELS.map((c) => <option key={c} value={c}>{t(`ch_${c}`)}</option>)}</select></Field>
          <Field label={t('date')}><input type="date" className="field" value={toInputDate(form.date)} onChange={(e) => set('date', e.target.value)} /></Field>
        </div>
        <Field label={t('status')}><Segmented value={form.status} onChange={(v) => set('status', v)} size="sm" className="flex-wrap" options={ORDER_STATUSES.map((s) => ({ value: s, label: t(`os_${s}`) }))} /></Field>
        <div>
          <div className="flex items-center justify-between mb-2"><p className="kicker">{t('items')}</p><button type="button" onClick={() => set('items', [...items, { product_id: null, name: '', qty: 1, price: 0 }])} className="btn btn-soft btn-sm"><Plus size={13} />{t('addLine')}</button></div>
          <div className="space-y-2">
            {items.length === 0 && <p className="text-sm text-ink-3 text-center py-4 rounded-2xl bg-soft/60">{t('noItems')}</p>}
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_70px_100px_90px_32px] gap-2 items-center">
                <SearchSelect value={it.product_id || ''} placeholder={it.name || t('pickProduct')}
                  onChange={(v) => { const p = products.find((x) => x.id === v); setItem(i, p ? { product_id: p.id, name: p.name, price: p.price } : { product_id: null }); }}
                  options={[{ value: '', label: t('customItem') }, ...products.map((p) => ({ value: p.id, label: p.name, search: `${p.name} ${p.sku || ''}`, stock: p.stock, price: p.price }))]}
                  renderOption={(o) => <span className="flex items-center gap-2 w-full"><span className="flex-1 truncate">{o.label}</span>{o.value ? <span className="text-[11px] text-ink-3">{o.stock} · {money(o.price)}</span> : null}</span>} />
                <input type="number" min="0" className="field h-11 px-2" value={it.qty} onChange={(e) => setItem(i, { qty: e.target.value })} title={t('qty')} />
                <input type="number" step="any" className="field h-11 px-2" value={it.price} onChange={(e) => setItem(i, { price: e.target.value })} title={t('price')} />
                <span className="text-sm font-bold text-ink text-end truncate">{money((Number(it.qty) || 0) * (Number(it.price) || 0))}</span>
                <button type="button" onClick={() => set('items', items.filter((_, j) => j !== i))} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:bg-bad/10 hover:text-bad"><X size={14} /></button>
                {!it.product_id && <input className="field h-9 col-span-5 text-sm" placeholder={t('itemName')} value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />}
              </div>
            ))}
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <Field label={t('shipping')}><input type="number" step="any" className="field" value={form.shipping} onChange={(e) => set('shipping', e.target.value)} /></Field>
          <Field label={t('discount')}><input type="number" step="any" className="field" value={form.discount} onChange={(e) => set('discount', e.target.value)} /></Field>
          <div className="h-11 rounded-xl bg-brand-soft flex items-center justify-between px-4"><span className="text-sm font-semibold text-brand-ink">{t('total')}</span><span className="font-display font-extrabold text-brand-ink">{money(total)}</span></div>
        </div>
        <Field label={t('notes')}><textarea rows={2} className="field" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} /></Field>
        <p className="text-[11px] text-ink-3">{t('stockHint')}</p>
      </form>
    </Modal>
  );
}

/* ── Purchases / expenses ─────────────────────── */
const EMPTY_EXPENSE = { title: '', supplier: '', category: '', amount: 0, date: '', product_id: '', qty: 0, notes: '' };
export function ExpenseModal({ open, item, onClose, onSaved }) {
  const { t } = useApp();
  const [products, setProducts] = useState([]);
  useEffect(() => { if (open) productsAPI.getAll().then((r) => setProducts(r.data)).catch(() => {}); }, [open]);
  const [form, set] = useForm(open, item, { ...EMPTY_EXPENSE, date: new Date().toISOString().slice(0, 10) });
  const [saving, save] = useSave(expensesAPI, item, onSaved, onClose, 'saved');
  const submit = (e) => { e.preventDefault(); if (!form.title.trim()) return; save({ ...form, amount: Number(form.amount) || 0, qty: Number(form.qty) || 0, product_id: form.product_id || null }); };
  return (
    <Modal open={open} onClose={onClose} size="md" icon={ShoppingCart} title={item ? t('editExpense') : t('newExpense')} subtitle={t('expenseSub')} footer={<Footer onClose={onClose} saving={saving} form="expense-form" />}>
      <form id="expense-form" onSubmit={submit} className="grid sm:grid-cols-2 gap-4 pt-2">
        <Field label={`${t('title')} *`} className="sm:col-span-2"><input autoFocus className="field text-base font-semibold" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={t('expenseTitlePh')} /></Field>
        <Field label={t('amount')}><input type="number" step="any" className="field text-lg font-bold" value={form.amount} onChange={(e) => set('amount', e.target.value)} /></Field>
        <Field label={t('date')}><input type="date" className="field" value={toInputDate(form.date)} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label={t('supplier')}><input className="field" value={form.supplier || ''} onChange={(e) => set('supplier', e.target.value)} /></Field>
        <Field label={t('category')}><input className="field" value={form.category || ''} onChange={(e) => set('category', e.target.value)} placeholder={t('expenseCatPh')} /></Field>
        <Field label={t('restockProduct')} hint={t('restockHint')}><SearchSelect value={form.product_id} onChange={(v) => set('product_id', v)} placeholder={t('none')} options={[{ value: '', label: t('none') }, ...products.map((p) => ({ value: p.id, label: p.name }))]} /></Field>
        {form.product_id && <Field label={t('qty')}><input type="number" className="field" value={form.qty} onChange={(e) => set('qty', e.target.value)} /></Field>}
        <Field label={t('notes')} className="sm:col-span-2"><textarea rows={2} className="field" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} /></Field>
      </form>
    </Modal>
  );
}
