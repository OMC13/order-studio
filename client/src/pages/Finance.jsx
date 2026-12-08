import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Banknote, HandCoins, Hourglass, Pencil, Plus, ReceiptText, Trash2, TrendingUp, Wallet } from 'lucide-react';
import { Page, PageHeader, Stat, CountUp, Avatar, StatusBadge, SearchInput, Empty, Skeletons, Progress, Segmented, iconOf, listContainer, listItem } from '../components/ui';
import { openContextMenu } from '../components/ContextMenu';
import { usePersistentState } from '../lib/hooks';
import { FilterChips } from '../components/collection';
import { financeAPI, projectsAPI, clientsAPI, errorMessage } from '../lib/api';
import { PAYMENT_STATUSES } from '../lib/constants';
import { cn, fmtDate, money, compactMoney, parseDate } from '../lib/utils';
import { useProgressive } from '../lib/hooks';
import { useApp } from '../context/AppContext';

const rgb = (name) => `rgb(${getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().replace(/ /g, ',')})`;

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-xl shadow-pop ring-1 ring-line/60 px-3.5 py-2.5">
      <p className="text-[11px] text-ink-3 font-semibold">{label || payload[0].name}</p>
      <p className="font-display font-extrabold text-ink">{money(payload[0].value)}</p>
    </div>
  );
}

export default function Finance() {
  const { t, isDark, lang, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const [stats, setStats] = useState(null);
  const [payments, setPayments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, p, pr, c] = await Promise.all([financeAPI.getStats(), financeAPI.getAll(), projectsAPI.getAll(), clientsAPI.getAll()]);
      setStats(s.data); setPayments(p.data); setProjects(pr.data); setClients(c.data);
    } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const readColors = () => ({ brand: rgb('brand'), brand2: rgb('brand-2'), soft: rgb('brand-soft'), ink3: rgb('ink-3'), line: rgb('line'), ok: rgb('ok'), warn: rgb('warn'), bad: rgb('bad'), violet: rgb('violet'), cyan: rgb('cyan') });
  const [colors, setColors] = useState(readColors);
  useEffect(() => { const r = requestAnimationFrame(() => setColors(readColors())); return () => cancelAnimationFrame(r); }, [isDark]);

  // last 12 months, including empty months
  const monthly = useMemo(() => {
    const map = Object.fromEntries((stats?.monthlyIncome || []).map((m) => [m.month, m.total]));
    const out = [];
    const d = new Date(); d.setDate(1);
    for (let i = 11; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const key = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
      out.push({ key, label: x.toLocaleDateString(lang === 'ar' ? 'ar-TN' : lang === 'fr' ? 'fr-FR' : 'en-US', { month: 'short' }), total: map[key] || 0 });
    }
    return out;
  }, [stats, lang]);
  // income per day (last 30 days) / per week (last 12 weeks) from received payments
  const [period, setPeriod] = usePersistentState('os-finance-period', 'month');
  const locale = lang === 'ar' ? 'ar-TN' : lang === 'fr' ? 'fr-FR' : 'en-US';
  const series = useMemo(() => {
    if (period === 'month') return monthly;
    const received = payments.filter((p) => p.status === 'Received' && p.payment_date);
    const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (period === 'day') {
      const sums = {};
      received.forEach((p) => { const d = parseDate(p.payment_date); if (d) sums[dayKey(d)] = (sums[dayKey(d)] || 0) + p.amount; });
      return Array.from({ length: 30 }, (_, i) => {
        const d = new Date(today); d.setDate(d.getDate() - (29 - i));
        return { key: dayKey(d), label: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }), total: sums[dayKey(d)] || 0 };
      });
    }
    // weeks start on Monday
    const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weeks = Array.from({ length: 12 }, (_, i) => { const s = new Date(monday); s.setDate(s.getDate() - (11 - i) * 7); return s; });
    const out = weeks.map((s) => ({ key: dayKey(s), start: s, label: s.toLocaleDateString(locale, { day: 'numeric', month: 'short' }), total: 0 }));
    received.forEach((p) => {
      const d = parseDate(p.payment_date); if (!d) return;
      for (let i = out.length - 1; i >= 0; i--) { if (d >= out[i].start) { if (i < out.length - 1 || d < new Date(out[i].start.getTime() + 7 * 864e5)) out[i].total += p.amount; break; } }
    });
    return out;
  }, [period, monthly, payments, locale]);
  const last = series.length - 1;
  const current = series[last]?.total || 0;
  const periodTotal = series.reduce((a, b) => a + b.total, 0);
  const thisMonth = monthly[11]?.total || 0;
  const lastMonth = monthly[10]?.total || 0;
  const growth = lastMonth ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;

  const byType = useMemo(() => {
    const typeOf = Object.fromEntries(projects.map((p) => [p.id, p.type || t('other')]));
    const sums = {};
    payments.filter((p) => p.status === 'Received').forEach((p) => { const k = typeOf[p.project_id] || t('other'); sums[k] = (sums[k] || 0) + p.amount; });
    const total = Object.values(sums).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(sums).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ k, v, pct: Math.round((v / total) * 100) }));
  }, [payments, projects, t]);

  const distribution = [
    { name: t('Received'), value: stats?.totalIncome || 0, color: colors.ok },
    { name: t('Pending'), value: stats?.pendingPayments || 0, color: colors.warn },
    { name: t('Overdue'), value: stats?.overduePayments || 0, color: colors.bad },
  ].filter((x) => x.value > 0);

  const photoOf = Object.fromEntries(clients.map((c) => [c.id, c.photo_url]));
  const iconOfClient = Object.fromEntries(clients.map((c) => [c.id, iconOf(c.avatar_icon)]));
  const clientIdOfProject = Object.fromEntries(projects.map((p) => [p.id, p.client_id]));
  const visible = payments.filter((p) => (!status || p.status === status) && (!search || [p.client_name, p.project_title, p.notes, p.company_name].some((v) => v && v.toLowerCase().includes(search.toLowerCase()))));
  const [rows, MoreRows] = useProgressive(visible, 60, `${search}|${status}`);
  const counts = Object.fromEntries(PAYMENT_STATUSES.map((s) => [s, payments.filter((p) => p.status === s).length]));
  const portfolio = projects.reduce((s, p) => s + (p.price || 0), 0);

  const del = async (p) => {
    if (!(await confirm({ title: t('deletePayment'), message: `${money(p.amount)} · ${p.project_title}` }))) return;
    try { await financeAPI.delete(p.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  return (
    <Page>
      <PageHeader eyebrow={t('financialPerformance')} title={t('financeOverview')} subtitle={t('financeSub')}
        actions={<button onClick={() => requestCreate('payment')} className="btn btn-primary h-11"><Plus size={18} />{t('recordPayment')}</button>} />

      <motion.div variants={listContainer} initial="hidden" animate="show" className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {loading ? <Skeletons count={4} className="h-[168px] rounded-3xl" /> : <>
          <Stat icon={Wallet} tone="ok" label={t('totalIncome')} value={<CountUp value={stats?.totalIncome} format={(v) => money(Math.round(v))} />} sub={growth === null ? t('thisMonthV', { v: money(thisMonth) }) : t('vsLastMonth', { n: `${growth > 0 ? '+' : ''}${growth}` })} />
          <Stat icon={Hourglass} tone="warn" label={t('pendingPayments')} value={<CountUp value={stats?.pendingPayments} format={(v) => money(Math.round(v))} />} sub={t('nPayments', { n: counts.Pending || 0 })} />
          <Stat hero icon={TrendingUp} label={t('portfolioValue')} value={<CountUp value={portfolio} format={(v) => money(Math.round(v))} />} sub={t('collectedPct', { n: portfolio ? Math.round(((stats?.totalIncome || 0) / portfolio) * 100) : 0 })} />
          <Stat icon={AlertTriangle} tone="bad" label={t('overduePayments')} value={<CountUp value={stats?.overduePayments} format={(v) => money(Math.round(v))} />} sub={t('nPayments', { n: counts.Overdue || 0 })} />
        </>}
      </motion.div>

      <div className="grid xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-6 mt-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-[32px] bg-soft/80 dark:bg-card p-7">
          <div className="flex items-center justify-between mb-6">
            <div><h3 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('revenueTrends')}</h3><p className="text-xs text-ink-3 mt-0.5">{t(period === 'day' ? 'last30Days' : period === 'week' ? 'last12Weeks' : 'last12Months')} · {money(periodTotal)}</p></div>
            <div className="flex items-center gap-4">
              <Segmented value={period} onChange={setPeriod} layoutId="fin-period" options={[{ value: 'day', label: t('byDay') }, { value: 'week', label: t('byWeek') }, { value: 'month', label: t('byMonth') }]} />
              <div className="text-end hidden sm:block"><p className="kicker">{t(period === 'day' ? 'today' : period === 'week' ? 'thisWeek' : 'thisMonth')}</p><p className="font-display font-extrabold text-ink text-lg">{money(current)}</p></div>
            </div>
          </div>
          <div className="h-[280px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart key={period} data={series} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.brand2} /><stop offset="100%" stopColor={colors.brand} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={colors.line} strokeDasharray="3 6" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: colors.ink3, fontSize: 11, fontWeight: 600 }} interval={period === 'day' ? 4 : 0} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: colors.ink3, fontSize: 11 }} tickFormatter={(v) => compactMoney(v)} width={64} />
                <Tooltip content={<ChartTip />} cursor={{ fill: colors.soft, radius: 12 }} />
                <Bar dataKey="total" radius={period === 'day' ? [6, 6, 2, 2] : [10, 10, 4, 4]} maxBarSize={44} animationDuration={700}>
                  {series.map((m, i) => <Cell key={i} fill={i === last ? 'url(#barG)' : colors.brand} fillOpacity={i === last ? 1 : 0.55 + (i / last) * 0.35} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="surface p-7 flex flex-col">
          <h3 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('byServiceType')}</h3>
          <div className="space-y-4 mt-6 flex-1">
            {byType.length === 0 && <p className="text-sm text-ink-3">{t('noIncomeYet')}</p>}
            {byType.map((x, i) => (
              <div key={x.k}>
                <div className="flex justify-between text-sm mb-1.5"><span className="text-ink font-medium truncate">{x.k}</span><span className="text-ink-2 font-semibold">{x.pct}%</span></div>
                <Progress value={x.pct} height="h-2" barClass={['bg-brand', 'bg-brand-2', 'bg-violet', 'bg-cyan', 'bg-ink-3'][i]} />
              </div>
            ))}
          </div>
          {distribution.length > 0 && (
            <div className="flex items-center gap-5 mt-6 pt-6 border-t border-line/60">
              <div className="w-[110px] h-[110px] shrink-0" dir="ltr">
                <ResponsiveContainer><PieChart><Pie data={distribution} dataKey="value" innerRadius={36} outerRadius={52} paddingAngle={4} stroke="none" animationDuration={900}>{distribution.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip content={<ChartTip />} /></PieChart></ResponsiveContainer>
              </div>
              <div className="space-y-2 flex-1 min-w-0">
                {distribution.map((d) => <div key={d.name} className="flex items-center gap-2 text-[13px]"><span className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} /><span className="text-ink-2 flex-1">{d.name}</span><span className="font-bold text-ink">{compactMoney(d.value)}</span></div>)}
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Top clients */}
      {stats?.revenueByClient?.length > 0 && (
        <div className="mt-8 surface p-7">
          <h3 className="font-display text-xl font-extrabold tracking-tight text-ink mb-5">{t('topClients')}</h3>
          <motion.div variants={listContainer} initial="hidden" animate="show" className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {stats.revenueByClient.slice(0, 5).map((c, i) => (
              <motion.div key={c.id} variants={listItem} className="p-4 rounded-2xl bg-soft relative overflow-hidden">
                <span className="absolute top-3 end-4 font-display text-3xl font-extrabold text-ink/5">#{i + 1}</span>
                <Avatar src={photoOf[c.id]} icon={iconOfClient[c.id]} name={c.full_name} size={40} rounded="rounded-xl" />
                <p className="font-semibold text-sm text-ink mt-3 truncate">{c.full_name}</p>
                <p className="font-display text-lg font-extrabold text-brand-ink">{money(c.total_revenue)}</p>
                <Progress value={(c.total_revenue / stats.revenueByClient[0].total_revenue) * 100} height="h-1" className="mt-2" />
              </motion.div>
            ))}
          </motion.div>
        </div>
      )}

      {/* Payments table */}
      <div className="mt-8 surface p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div><h3 className="font-display text-xl font-extrabold tracking-tight text-ink">{t('paymentHistory')}</h3><p className="text-xs text-ink-3 mt-0.5">{t('paymentHistorySub')}</p></div>
          <div className="flex flex-wrap items-center gap-3">
            <FilterChips allLabel={t('all')} total={payments.length} value={status} onChange={setStatus} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: t(s), count: counts[s] }))} />
            <SearchInput value={search} onChange={setSearch} placeholder={t('searchPayments')} className="w-full sm:w-64" />
          </div>
        </div>
        {loading ? <div className="space-y-2"><Skeletons count={4} className="h-14" /></div> : visible.length === 0 ? (
          <Empty icon={ReceiptText} title={payments.length ? t('noMatches') : t('noPaymentsYet')} text={payments.length ? null : t('noPaymentsText')} className="bg-transparent"
            action={!payments.length && <button onClick={() => requestCreate('payment')} className="btn btn-primary"><HandCoins size={16} />{t('recordPayment')}</button>} />
        ) : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="text-start">{[t('client'), t('date'), t('amount'), t('status'), ''].map((h, i) => <th key={i} className={cn('kicker font-semibold pb-3 px-2 text-start', i === 4 && 'w-20')}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} onContextMenu={(e) => openContextMenu(e, [
                    { header: `${money(p.amount)} · ${p.project_title}` },
                    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('payment', { item: p }) },
                    'sep', { label: t('delete'), icon: Trash2, danger: true, onClick: () => del(p) },
                  ])} className="group border-t border-line/50 hover:bg-soft/70 transition-colors">
                    <td className="px-2 py-3.5"><div className="flex items-center gap-3"><Avatar src={photoOf[clientIdOfProject[p.project_id]]} icon={iconOfClient[clientIdOfProject[p.project_id]]} name={p.client_name} size={38} rounded="rounded-xl" /><div className="min-w-0"><p className="font-semibold text-ink truncate">{p.client_name}</p><p className="text-xs text-ink-3 truncate">{p.project_title}{p.notes && ` · ${p.notes}`}</p></div></div></td>
                    <td className="px-2 text-ink-2">{fmtDate(p.payment_date)}</td>
                    <td className="px-2 font-display font-extrabold text-ink">{money(p.amount)}</td>
                    <td className="px-2"><StatusBadge value={p.status} label={t(p.status)} /></td>
                    <td className="px-2"><div className="flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => requestCreate('payment', { item: p })} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-brand-ink hover:bg-brand-soft"><Pencil size={14} /></button>
                      <button onClick={() => del(p)} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:text-bad hover:bg-bad/10"><Trash2 size={14} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {MoreRows}
          </div>
        )}
      </div>
    </Page>
  );
}
