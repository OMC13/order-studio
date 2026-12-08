import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clapperboard, Columns3, Eye, ExternalLink, FolderOpen, Heart, MessageCircle, MousePointerClick, Pencil, Plus, Rows3, Trash2, Copy } from 'lucide-react';
import { Page, PageHeader, SearchInput, Segmented, Empty, Skeletons, Avatar, iconOf, Tag } from '../components/ui';
import { SelectionBar } from '../components/collection';
import { SocialIcon } from '../components/SocialIcon';
import Marquee, { applyMarquee } from '../components/Marquee';
import { openContextMenu } from '../components/ContextMenu';
import { useWorkspace } from '../components/Workspaces';
import { contentAPI, systemAPI, errorMessage } from '../lib/api';
import { CONTENT_STAGES, PLATFORMS } from '../lib/workspaces';
import { assetUrl, cn, fmtShort, daysUntil, compactMoney } from '../lib/utils';
import { usePersistentState, useSelection } from '../lib/hooks';
import { useApp } from '../context/AppContext';

const STAGE_DOT = { Idea: 'bg-ink-3', Script: 'bg-violet', Production: 'bg-warn', Editing: 'bg-cyan', Scheduled: 'bg-info', Published: 'bg-ok' };
const num = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n || 0));

function ContentCard({ c, t, selected, onOpen, onMenu, onDragStart, onFolder }) {
  const d = c.publish_date ? daysUntil(c.publish_date) : null;
  return (
    <div data-select-id={c.id} draggable onDragStart={(e) => onDragStart(e, c)} onClick={(e) => onOpen(c, e)} onContextMenu={(e) => onMenu(e, c)}
      className={cn('group rounded-2xl bg-card overflow-hidden cursor-pointer ring-1 ring-line/60 transition-all hover:shadow-lift hover:-translate-y-0.5', selected && 'ring-2 ring-brand')}>
      {c.cover_url && <img src={assetUrl(c.cover_url)} alt="" loading="lazy" className="w-full h-28 object-cover" />}
      <div className="p-3">
        <div className="flex items-center gap-1.5 mb-1.5 text-ink-3">
          {(c.platforms || []).map((p) => <SocialIcon key={p} kind={p} size={13} />)}
          {c.format && <span className="text-[10px] font-bold uppercase tracking-wider ms-auto">{t(`fmt_${c.format.replace(/\s/g, '')}`)}</span>}
        </div>
        <p dir="auto" className="text-sm font-semibold text-ink leading-snug">{c.title}</p>
        <div className="flex items-center flex-wrap gap-2 mt-2.5 text-[11px] text-ink-3">
          {c.publish_date && <span className={cn('inline-flex items-center gap-1 font-semibold', c.stage !== 'Published' && d !== null && d < 0 && 'text-bad', c.stage !== 'Published' && d !== null && d >= 0 && d <= 2 && 'text-warn')}><CalendarDays size={11} />{fmtShort(c.publish_date)}</span>}
          {c.stage === 'Published' && c.views > 0 && <span className="inline-flex items-center gap-1"><Eye size={11} />{num(c.views)}</span>}
          {c.client_id && <span className="inline-flex items-center gap-1 ms-auto"><Avatar src={c.client_photo_url} icon={iconOf(c.client_avatar_icon)} name={c.client_name} size={18} />{c.deal_amount ? compactMoney(c.deal_amount) : ''}</span>}
          {c.folder_path && <button data-no-marquee onClick={(e) => { e.stopPropagation(); onFolder(c); }} title={c.folder_path} className={cn('w-6 h-6 rounded-md grid place-items-center hover:bg-brand-soft hover:text-brand-ink', !c.client_id && 'ms-auto')}><FolderOpen size={13} /></button>}
        </div>
      </div>
    </div>
  );
}

export default function Content() {
  const { t, dataVersion, toast, confirm, bump, requestCreate } = useApp();
  const { label } = useWorkspace();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = usePersistentState('os-content-view', 'board');
  const [platform, setPlatform] = useState(null);
  const [search, setSearch] = useState('');
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const selection = useSelection();

  const load = useCallback(async () => {
    try { setItems((await contentAPI.getAll()).data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => items.filter((c) => (!platform || (c.platforms || []).includes(platform)) && (!q || [c.title, c.description, c.client_name].some((v) => v && v.toLowerCase().includes(q)))), [items, platform, q]);
  const published = items.filter((c) => c.stage === 'Published');
  const totals = { views: published.reduce((s, c) => s + (c.views || 0), 0), deals: items.reduce((s, c) => s + (c.deal_amount || 0), 0), upcoming: items.filter((c) => c.stage !== 'Published' && c.publish_date && daysUntil(c.publish_date) >= 0 && daysUntil(c.publish_date) <= 7).length };

  const open = (c, e) => {
    if (selection.mode || e?.ctrlKey || e?.metaKey) return selection.mode ? selection.toggle(c.id) : selection.begin(c.id);
    requestCreate('content', { item: c });
  };
  const folder = (c) => systemAPI.openFolder(c.folder_path).catch((e) => toast(errorMessage(e), 'error'));
  const remove = async (c) => { if (!(await confirm({ title: t('deleteContent'), message: c.title }))) return; await contentAPI.delete(c.id); bump(); };
  const moveTo = async (c, stage) => {
    setItems((xs) => xs.map((x) => (x.id === c.id ? { ...x, stage } : x)));
    try { await contentAPI.update(c.id, { stage }); bump(); } catch (e) { toast(errorMessage(e), 'error'); load(); }
  };
  const menu = (e, c) => openContextMenu(e, [
    { header: c.title },
    { label: t('edit'), icon: Pencil, onClick: () => requestCreate('content', { item: c }) },
    c.folder_path && { label: t('openFolder'), icon: FolderOpen, onClick: () => folder(c) },
    c.url && { label: t('openPost'), icon: ExternalLink, onClick: () => window.open(c.url, '_blank') },
    { label: t('duplicate'), icon: Copy, onClick: async () => { const { id, created_at, updated_at, client_name, client_photo_url, client_avatar_icon, ...rest } = c; await contentAPI.create({ ...rest, title: `${c.title} (2)`, stage: 'Idea', views: 0, likes: 0, comments: 0 }); bump(); } },
    'sep', { header: t('moveTo') },
    ...CONTENT_STAGES.filter((s) => s !== c.stage).map((s) => ({ label: t(`stage_${s}`), icon: () => <span className={cn('w-2.5 h-2.5 rounded-full', STAGE_DOT[s])} />, onClick: () => moveTo(c, s) })),
    'sep', { label: t('delete'), icon: Trash2, danger: true, onClick: () => remove(c) },
  ]);
  const removeSelected = async () => {
    if (!(await confirm({ title: t('deleteNItems', { n: selection.ids.length }), message: t('cannotUndo') }))) return;
    await Promise.allSettled(selection.ids.map((id) => contentAPI.delete(id))); selection.exit(); bump();
  };

  return (
    <Page>
      <PageHeader eyebrow={t('creatorStudio')} title={label('content')} subtitle={t('contentPageSub')}
        actions={<>
          <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>
          <button onClick={() => requestCreate('content')} className="btn btn-primary h-11"><Plus size={18} />{t('newContent')}</button>
        </>} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
        {[[t('inProgress'), items.filter((c) => !['Idea', 'Published'].includes(c.stage)).length], [t('thisWeek'), totals.upcoming], [t('published'), published.length], [t('totalViews'), num(totals.views)]].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-4 ring-1 ring-line/50"><p className="kicker">{l}</p><p className="font-display text-2xl font-extrabold text-ink mt-1">{v}</p></div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchContent')} className="flex-1 min-w-[220px] max-w-md" />
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-raised/60">
          <button onClick={() => setPlatform(null)} className={cn('h-8 px-3 rounded-xl text-xs font-semibold', !platform ? 'bg-card text-brand-ink shadow-soft' : 'text-ink-2')}>{t('all')}</button>
          {PLATFORMS.filter((p) => items.some((c) => (c.platforms || []).includes(p))).map((p) => (
            <button key={p} onClick={() => setPlatform(p)} title={t(p)} className={cn('h-8 w-9 rounded-xl grid place-items-center', platform === p ? 'bg-card text-brand-ink shadow-soft' : 'text-ink-2 hover:text-ink')}><SocialIcon kind={p} size={15} /></button>
          ))}
        </div>
        <Segmented value={view} onChange={setView} options={[{ value: 'board', icon: Columns3, label: t('pipeline') }, { value: 'list', icon: Rows3, label: t('list') }]} />
      </div>

      <Marquee onSelect={applyMarquee(selection)} className="min-h-[50vh]">
        {loading ? <div className="grid md:grid-cols-3 gap-4"><Skeletons count={6} className="h-40 rounded-2xl" /></div> : items.length === 0 ? (
          <Empty icon={Clapperboard} title={t('noContentYet')} text={t('noContentText')} action={<button onClick={() => requestCreate('content')} className="btn btn-primary"><Plus size={16} />{t('newContent')}</button>} />
        ) : view === 'board' ? (
          <div className="flex gap-4 overflow-x-auto pb-4 -mx-1 px-1">
            {CONTENT_STAGES.map((s) => {
              const list = visible.filter((c) => c.stage === s);
              return (
                <div key={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
                  onDrop={() => { setOver(null); if (drag && drag.stage !== s) moveTo(drag, s); setDrag(null); }}
                  className={cn('shrink-0 w-[250px] rounded-[22px] bg-soft/80 dark:bg-[#11161d] ring-1 ring-line/50 p-2.5 transition-all', over === s && 'ring-2 ring-brand/50 bg-brand-soft/40')}>
                  <div className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
                    <span className={cn('w-2 h-2 rounded-full', STAGE_DOT[s])} />
                    <h3 className="font-display font-bold text-[14px] text-ink flex-1">{t(`stage_${s}`)}</h3>
                    <span className="text-[11px] font-bold text-ink-3 bg-raised rounded-md px-1.5 py-0.5">{list.length}</span>
                    <button onClick={() => requestCreate('content', { stage: s })} className="w-6 h-6 rounded-md grid place-items-center text-ink-3 hover:bg-card hover:text-ink"><Plus size={14} /></button>
                  </div>
                  <div className="space-y-2.5 min-h-[60px]">
                    {list.map((c) => <ContentCard key={c.id} c={c} t={t} selected={selection.has(c.id)} onOpen={open} onMenu={menu} onFolder={folder} onDragStart={(e, x) => { setDrag(x); e.dataTransfer.effectAllowed = 'move'; }} />)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {visible.map((c) => (
              <div key={c.id} data-select-id={c.id} onClick={(e) => open(c, e)} onContextMenu={(e) => menu(e, c)}
                className={cn('group grid grid-cols-[48px_minmax(0,1fr)_auto] md:grid-cols-[48px_minmax(0,2fr)_120px_110px_100px_auto] items-center gap-4 p-2.5 pe-4 rounded-2xl bg-card cursor-pointer hover:shadow-lift transition-all', selection.has(c.id) && 'ring-2 ring-brand')}>
                <div className="w-12 h-12 rounded-xl bg-soft overflow-hidden grid place-items-center text-ink-3">{c.cover_url ? <img src={assetUrl(c.cover_url)} alt="" className="w-full h-full object-cover" /> : <Clapperboard size={18} />}</div>
                <div className="min-w-0"><p className="font-semibold text-ink truncate">{c.title}</p><p className="text-xs text-ink-3 flex items-center gap-1.5">{(c.platforms || []).map((p) => <SocialIcon key={p} kind={p} size={12} />)}{c.client_name && ` · ${c.client_name}`}</p></div>
                <span className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-ink-2"><span className={cn('w-2 h-2 rounded-full', STAGE_DOT[c.stage])} />{t(`stage_${c.stage}`)}</span>
                <span className="hidden md:block text-xs text-ink-2">{c.publish_date ? fmtShort(c.publish_date) : '—'}</span>
                <span className="hidden md:flex items-center gap-2.5 text-[11px] text-ink-3"><span className="flex items-center gap-0.5"><Eye size={11} />{num(c.views)}</span><span className="flex items-center gap-0.5"><Heart size={11} />{num(c.likes)}</span><span className="flex items-center gap-0.5"><MessageCircle size={11} />{num(c.comments)}</span></span>
                <div className="flex gap-1">{c.folder_path && <button data-no-marquee onClick={(e) => { e.stopPropagation(); folder(c); }} className="w-8 h-8 rounded-lg grid place-items-center text-ink-3 hover:bg-brand-soft hover:text-brand-ink" title={c.folder_path}><FolderOpen size={15} /></button>}</div>
              </div>
            ))}
          </div>
        )}
      </Marquee>
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((c) => c.id)} onDelete={removeSelected} />
    </Page>
  );
}
