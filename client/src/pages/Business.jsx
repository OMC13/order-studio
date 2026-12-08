import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FolderOpen, MousePointerClick, Package, Pencil, Plus, ShoppingBag, ShoppingCart, Trash2, TrendingUp, Wallet, Boxes } from 'lucide-react';
import { Page, PageHeader, SearchInput, Empty, Skeletons, Avatar, iconOf, Stat, CountUp, StatusBadge } from '../components/ui';
import { FilterChips, SelectionBar } from '../components/collection';
import Marquee, { applyMarquee } from '../components/Marquee';
import { openContextMenu } from '../components/ContextMenu';
import { useWorkspace } from '../components/Workspaces';
import { ordersAPI, productsAPI, expensesAPI, businessAPI, systemAPI, errorMessage } from '../lib/api';
import { ORDER_STATUSES } from '../lib/workspaces';
import { assetUrl, cn, fmtDate, money } from '../lib/utils';
import { useSelection } from '../lib/hooks';
import { useApp } from '../context/AppContext';

// order status → badge colour (reuses the app's status tones)
const OS_TONE = { New: 'Potential', Confirmed: 'Pending', Shipped: 'Completed', Delivered: 'Active', Paid: 'Received', Returned: 'Postponed', Canceled: 'Canceled' };

function useList(api) {
  const { dataVersion, toast } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { try { setItems((await api.getAll()).data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load, dataVersion]);
  return [items, loading, load];
}
function useBulkDelete(api, selection) {
  const { t, confirm, bump } = useApp();
  return async () => {
    if (!(await confirm({ title: t('deleteNItems', { n: selection.ids.length }), message: t('cannotUndo') }))) return;
    await Promise.allSettled(selection.ids.map((id) => api.delete(id))); selection.exit(); bump();
  };
}
const SelectBtn = ({ selection, t }) => <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>;

/* ── Orders ───────────────────────────────────── */
export function Orders() {
  const { t, requestCreate, confirm, bump, toast, dataVersion } = useApp();
  const { label } = useWorkspace();
  const [orders, loading] = useList(ordersAPI);
  const [stats, setStats] = useState(null);
  useEffect(() => { businessAPI.stats().then((r) => setStats(r.data)).catch(() => {}); }, [dataVersion]);
  const [status, setStatus] = useState(null);
  const [search, setSearch] = useState('');
  const selection = useSelection();
  const q = search.trim().toLowerCase();
  const visible = useMemo(() => orders.filter((o) => (!status || o.status === status) && (!q || [o.number, o.customer_name, o.client_name, o.phone, ...o.items.map((i) => i.name)].some((v) => v && String(v).toLowerCase().includes(q)))), [orders, status, q]);
  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, orders.filter((o) => o.status === s).length]));
  const setOrderStatus = async (o, s) => { try { await ordersAPI.update(o.id, { status: s }); bump(); } catch (e) { toast(errorMessage(e), 'error'); } };
  const menu = (e, o) => openContextMenu(e, [
    { header: `${o.number} · ${o.customer_name || o.client_name || ''}` },
    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('order', { item: o }) },
    'sep', { header: t('status') },
    ...ORDER_STATUSES.filter((s) => s !== o.status).map((s) => ({ label: t(`os_${s}`), onClick: () => setOrderStatus(o, s) })),
    'sep', { label: t('delete'), icon: Trash2, danger: true, onClick: async () => { if (await confirm({ title: t('deleteOrder'), message: o.number })) { await ordersAPI.delete(o.id); bump(); } } },
  ]);
  const click = (o, e) => { if (selection.mode || e.ctrlKey || e.metaKey) return selection.mode ? selection.toggle(o.id) : selection.begin(o.id); requestCreate('order', { item: o }); };

  return (
    <Page>
      <PageHeader eyebrow={t('sales')} title={label('orders')} subtitle={t('ordersSub')} actions={<><SelectBtn selection={selection} t={t} /><button onClick={() => requestCreate('order')} className="btn btn-primary h-11"><Plus size={18} />{t('newOrder')}</button></>} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">
        <Stat icon={ShoppingBag} tone="info" label={t('openOrders')} value={<CountUp value={stats?.open || 0} />} sub={t('nTotal', { n: stats?.orders || 0 })} />
        <Stat icon={TrendingUp} tone="ok" label={t('salesThisMonth')} value={<CountUp value={stats?.monthSales || 0} format={(v) => money(Math.round(v))} />} sub={`${t('allTime')}: ${money(Math.round(stats?.sales || 0))}`} />
        <Stat icon={Wallet} tone="warn" label={t('expensesModule')} value={<CountUp value={stats?.expenses || 0} format={(v) => money(Math.round(v))} />} />
        <Stat hero icon={TrendingUp} label={t('profit')} value={<CountUp value={stats?.profit || 0} format={(v) => money(Math.round(v))} />} sub={t('salesMinusExpenses')} />
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchOrders')} className="flex-1 min-w-[220px] max-w-md" />
        <FilterChips allLabel={t('all')} total={orders.length} value={status} onChange={setStatus} options={ORDER_STATUSES.map((s) => ({ value: s, label: t(`os_${s}`), count: counts[s] }))} />
      </div>
      <Marquee onSelect={applyMarquee(selection)} className="min-h-[40vh]">
        {loading ? <div className="space-y-2"><Skeletons count={5} className="h-16 rounded-2xl" /></div> : orders.length === 0 ? (
          <Empty icon={ShoppingBag} title={t('noOrdersYet')} text={t('noOrdersText')} action={<button onClick={() => requestCreate('order')} className="btn btn-primary"><Plus size={16} />{t('newOrder')}</button>} />
        ) : (
          <div className="flex flex-col gap-2">
            {visible.map((o) => (
              <div key={o.id} data-select-id={o.id} onClick={(e) => click(o, e)} onContextMenu={(e) => menu(e, o)}
                className={cn('grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[110px_minmax(0,1.4fr)_minmax(0,1.4fr)_100px_110px_120px] items-center gap-4 px-4 py-3 rounded-2xl bg-card cursor-pointer hover:shadow-lift transition-all', selection.has(o.id) && 'ring-2 ring-brand')}>
                <span className="font-mono text-[13px] font-semibold text-ink">{o.number}</span>
                <span className="hidden md:flex items-center gap-2.5 min-w-0">{o.client_id && <Avatar src={o.client_photo_url} icon={iconOf(o.client_avatar_icon)} name={o.client_name} size={28} />}<span className="min-w-0"><span className="block text-sm font-semibold text-ink truncate">{o.customer_name || o.client_name || '—'}</span><span className="block text-[11px] text-ink-3 truncate" dir="ltr">{o.phone}</span></span></span>
                <span className="hidden md:block text-[13px] text-ink-2 truncate">{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</span>
                <span className="hidden md:block text-xs text-ink-3">{t(`ch_${o.channel}`)} · {fmtDate(o.date, { month: 'short', day: 'numeric' })}</span>
                <span className="hidden md:block"><StatusBadge value={OS_TONE[o.status]} label={t(`os_${o.status}`)} /></span>
                <span className="font-display font-extrabold text-ink text-end">{money(o.total)}</span>
              </div>
            ))}
          </div>
        )}
      </Marquee>
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((o) => o.id)} onDelete={useBulkDelete(ordersAPI, selection)} />
    </Page>
  );
}

/* ── Products ─────────────────────────────────── */
export function Products() {
  const { t, requestCreate, confirm, bump, toast } = useApp();
  const { label } = useWorkspace();
  const [items, loading] = useList(productsAPI);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState(null);
  const selection = useSelection();
  const cats = [...new Set(items.map((p) => p.category).filter(Boolean))];
  const q = search.trim().toLowerCase();
  const visible = items.filter((p) => (!cat || p.category === cat) && (!q || [p.name, p.sku, p.category].some((v) => v && v.toLowerCase().includes(q))));
  const stockValue = items.reduce((s, p) => s + (p.stock || 0) * (p.cost || 0), 0);
  const low = items.filter((p) => p.active && p.stock <= (p.low_stock ?? 3));
  const folder = (p) => systemAPI.openFolder(p.folder_path).catch((e) => toast(errorMessage(e), 'error'));
  const menu = (e, p) => openContextMenu(e, [
    { header: p.name },
    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('product', { item: p }) },
    p.folder_path && { label: t('openFolder'), icon: FolderOpen, onClick: () => folder(p) },
    { label: t('restock'), icon: ShoppingCart, onClick: () => requestCreate('expense', { item: { title: `${t('restock')} · ${p.name}`, product_id: p.id, qty: 10, amount: (p.cost || 0) * 10 } }) },
    'sep', { label: t('delete'), icon: Trash2, danger: true, onClick: async () => { if (await confirm({ title: t('deleteProduct'), message: p.name })) { await productsAPI.delete(p.id); bump(); } } },
  ]);
  const click = (p, e) => { if (selection.mode || e.ctrlKey || e.metaKey) return selection.mode ? selection.toggle(p.id) : selection.begin(p.id); requestCreate('product', { item: p }); };
  return (
    <Page>
      <PageHeader eyebrow={t('catalog')} title={label('products')} subtitle={t('productsSub')} actions={<><SelectBtn selection={selection} t={t} /><button onClick={() => requestCreate('product')} className="btn btn-primary h-11"><Plus size={18} />{t('newProduct')}</button></>} />
      <div className="grid sm:grid-cols-3 gap-5 mb-8">
        <Stat icon={Package} tone="info" label={t('productsModule')} value={<CountUp value={items.length} />} sub={t('nActive', { n: items.filter((p) => p.active).length })} />
        <Stat icon={Boxes} tone="violet" label={t('stockValue')} value={<CountUp value={stockValue} format={(v) => money(Math.round(v))} />} sub={t('atCost')} />
        <Stat icon={AlertTriangle} tone="bad" label={t('lowStock')} value={<CountUp value={low.length} />} sub={low.slice(0, 2).map((p) => p.name).join(', ') || t('allGood')} />
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchProducts')} className="flex-1 min-w-[220px] max-w-md" />
        {cats.length > 0 && <FilterChips allLabel={t('all')} total={items.length} value={cat} onChange={setCat} options={cats.map((c) => ({ value: c, label: c, count: items.filter((p) => p.category === c).length }))} />}
      </div>
      <Marquee onSelect={applyMarquee(selection)} className="min-h-[40vh]">
        {loading ? <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5"><Skeletons count={8} className="h-64 rounded-3xl" /></div> : items.length === 0 ? (
          <Empty icon={Package} title={t('noProductsYet')} text={t('noProductsText')} action={<button onClick={() => requestCreate('product')} className="btn btn-primary"><Plus size={16} />{t('newProduct')}</button>} />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
            {visible.map((p, i) => (
              <div key={p.id} data-select-id={p.id} onClick={(e) => click(p, e)} onContextMenu={(e) => menu(e, p)} style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                className={cn('rise group rounded-3xl bg-card overflow-hidden cursor-pointer shadow-soft dark:ring-1 dark:ring-line/60 hover:-translate-y-1 hover:shadow-lift transition-all', !p.active && 'opacity-60', selection.has(p.id) && 'ring-2 ring-brand')}>
                <div className="aspect-[4/3] bg-soft grid place-items-center overflow-hidden">{p.image_url ? <img src={assetUrl(p.image_url)} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <Package size={32} className="text-ink-3" />}</div>
                <div className="p-4">
                  <div className="flex items-start gap-2"><p className="flex-1 font-display font-bold text-ink leading-snug">{p.name}</p><span className="font-display font-extrabold text-brand-ink">{money(p.price)}</span></div>
                  <div className="flex items-center gap-2 mt-2 text-[12px]">
                    <span className={cn('px-2 h-6 rounded-md grid place-items-center font-bold', p.stock <= (p.low_stock ?? 3) ? 'bg-bad/10 text-bad' : 'bg-ok/10 text-ok')}>{t('nInStock', { n: p.stock })}</span>
                    {p.category && <span className="text-ink-3 truncate">{p.category}</span>}
                    {p.folder_path && <button data-no-marquee onClick={(e) => { e.stopPropagation(); folder(p); }} className="ms-auto w-7 h-7 rounded-lg grid place-items-center text-ink-3 hover:bg-brand-soft hover:text-brand-ink" title={p.folder_path}><FolderOpen size={14} /></button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Marquee>
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((p) => p.id)} onDelete={useBulkDelete(productsAPI, selection)} />
    </Page>
  );
}

/* ── Expenses / purchases ─────────────────────── */
export function Expenses() {
  const { t, requestCreate, confirm, bump } = useApp();
  const { label } = useWorkspace();
  const [items, loading] = useList(expensesAPI);
  const [search, setSearch] = useState('');
  const selection = useSelection();
  const q = search.trim().toLowerCase();
  const visible = items.filter((x) => !q || [x.title, x.supplier, x.category, x.product_name].some((v) => v && v.toLowerCase().includes(q)));
  const month = new Date().toISOString().slice(0, 7);
  const menu = (e, x) => openContextMenu(e, [
    { header: x.title },
    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('expense', { item: x }) },
    'sep', { label: t('delete'), icon: Trash2, danger: true, onClick: async () => { if (await confirm({ title: t('deleteExpense'), message: x.title })) { await expensesAPI.delete(x.id); bump(); } } },
  ]);
  const click = (x, e) => { if (selection.mode || e.ctrlKey || e.metaKey) return selection.mode ? selection.toggle(x.id) : selection.begin(x.id); requestCreate('expense', { item: x }); };
  return (
    <Page>
      <PageHeader eyebrow={t('spending')} title={label('expenses')} subtitle={t('expensesSub')} actions={<><SelectBtn selection={selection} t={t} /><button onClick={() => requestCreate('expense')} className="btn btn-primary h-11"><Plus size={18} />{t('newExpense')}</button></>} />
      <div className="grid sm:grid-cols-2 gap-5 mb-8">
        <Stat icon={Wallet} tone="warn" label={t('thisMonth')} value={<CountUp value={items.filter((x) => String(x.date || '').startsWith(month)).reduce((s, x) => s + x.amount, 0)} format={(v) => money(Math.round(v))} />} />
        <Stat icon={ShoppingCart} tone="info" label={t('allTime')} value={<CountUp value={items.reduce((s, x) => s + x.amount, 0)} format={(v) => money(Math.round(v))} />} sub={t('nTotal', { n: items.length })} />
      </div>
      <SearchInput value={search} onChange={setSearch} placeholder={t('searchExpenses')} className="max-w-md mb-5" />
      <Marquee onSelect={applyMarquee(selection)} className="min-h-[40vh]">
        {loading ? <div className="space-y-2"><Skeletons count={5} className="h-14 rounded-2xl" /></div> : items.length === 0 ? (
          <Empty icon={ShoppingCart} title={t('noExpensesYet')} text={t('noExpensesText')} action={<button onClick={() => requestCreate('expense')} className="btn btn-primary"><Plus size={16} />{t('newExpense')}</button>} />
        ) : (
          <div className="flex flex-col gap-2">
            {visible.map((x) => (
              <div key={x.id} data-select-id={x.id} onClick={(e) => click(x, e)} onContextMenu={(e) => menu(e, x)}
                className={cn('grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_110px_120px] items-center gap-4 px-4 py-3 rounded-2xl bg-card cursor-pointer hover:shadow-lift transition-all', selection.has(x.id) && 'ring-2 ring-brand')}>
                <span className="min-w-0"><span className="block text-sm font-semibold text-ink truncate">{x.title}</span>{x.product_name && <span className="block text-[11px] text-ok">+{x.qty} · {x.product_name}</span>}</span>
                <span className="hidden md:block text-[13px] text-ink-2 truncate">{x.supplier || '—'}</span>
                <span className="hidden md:block text-[13px] text-ink-3 truncate">{x.category || '—'}</span>
                <span className="hidden md:block text-xs text-ink-3">{fmtDate(x.date)}</span>
                <span className="font-display font-extrabold text-ink text-end">{money(x.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Marquee>
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((x) => x.id)} onDelete={useBulkDelete(expensesAPI, selection)} />
    </Page>
  );
}
