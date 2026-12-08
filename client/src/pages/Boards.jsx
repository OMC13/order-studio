import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Kanban, Pencil, Plus, Star, Trash2, ExternalLink, MousePointerClick } from 'lucide-react';
import Marquee, { applyMarquee } from '../components/Marquee';
import { SelectionBar } from '../components/collection';
import { useSelection } from '../lib/hooks';
import { assetUrl } from '../lib/utils';
import { openContextMenu } from '../components/ContextMenu';
import { Page, PageHeader, SearchInput, Empty, Skeletons, Progress } from '../components/ui';
import { BOARD_COLORS } from '../components/BoardModal';
import { boardsAPI, errorMessage } from '../lib/api';
import { cn, fmtDate } from '../lib/utils';
import { useApp } from '../context/AppContext';

function BoardTile({ b, onOpen, onStar, onEdit, onDelete, onProject, i, t, selection }) {
  const pct = b.card_count ? Math.round((b.done_count / b.card_count) * 100) : 0;
  const menu = (e) => openContextMenu(e, [
    { header: b.title },
    { label: t('open'), icon: ExternalLink, onClick: onOpen },
    { label: b.starred ? t('unstar') : t('star'), icon: Star, onClick: onStar },
    { label: t('edit'), icon: Pencil, onClick: onEdit },
    b.project_id && { label: t('openProject'), icon: Briefcase, onClick: onProject },
    'sep',
    { label: t('delete'), icon: Trash2, danger: true, onClick: onDelete },
  ]);
  return (
    <div data-select-id={b.id} onClick={(e) => { if (selection.mode || e.ctrlKey || e.metaKey) return selection.mode ? selection.toggle(b.id) : selection.begin(b.id); onOpen(); }} onContextMenu={menu}
      className={cn('rise group relative rounded-3xl overflow-hidden cursor-pointer bg-card shadow-soft dark:ring-1 dark:ring-line/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift', selection.has(b.id) && 'ring-2 ring-brand')}
      style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
      <div className={cn('relative h-28 bg-gradient-to-br p-4 flex flex-col justify-between', BOARD_COLORS[b.color] || BOARD_COLORS.indigo)}>
        {b.project_cover && b.use_cover !== 0 && <><img src={assetUrl(b.project_cover)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" /></>}
        <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_80%_-20%,white,transparent_55%)]" />
        <div className="relative flex justify-end gap-1">
          <button onClick={(e) => { e.stopPropagation(); onEdit(); }} className="w-8 h-8 rounded-lg grid place-items-center text-white/80 hover:text-white hover:bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"><Pencil size={14} /></button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="w-8 h-8 rounded-lg grid place-items-center text-white/80 hover:text-white hover:bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={14} /></button>
          <button onClick={(e) => { e.stopPropagation(); onStar(); }} className={cn('w-8 h-8 rounded-lg grid place-items-center hover:bg-white/20 transition-all', b.starred ? 'text-amber-200' : 'text-white/70 opacity-0 group-hover:opacity-100')}><Star size={16} fill={b.starred ? 'currentColor' : 'none'} /></button>
        </div>
        <h3 className="relative font-display text-xl font-extrabold text-white tracking-tight truncate drop-shadow-sm">{b.title}</h3>
      </div>
      <div className="p-4">
        {b.project_title ? <p className="text-xs text-ink-2 flex items-center gap-1.5 truncate"><Briefcase size={13} className="text-brand-ink shrink-0" />{b.project_title}</p> : <p className="text-xs text-ink-3">{t('noProject')}</p>}
        <div className="flex items-center justify-between text-[11px] text-ink-3 mt-3 mb-1.5"><span>{t('nLists', { n: b.list_count })} · {t('nCards', { n: b.card_count })}</span><span className="font-bold text-ink-2">{pct}%</span></div>
        <Progress value={pct} height="h-1" />
        <p className="text-[11px] text-ink-3 mt-3">{t('updatedOn', { d: fmtDate(b.updated_at) })}</p>
      </div>
    </div>
  );
}

export default function Boards() {
  const { t, dataVersion, requestCreate, confirm, toast, bump } = useApp();
  const nav = useNavigate();
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const selection = useSelection();

  const load = useCallback(async () => {
    try { const r = await boardsAPI.getAll(); setBoards(r.data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  const star = async (b) => { setBoards((bs) => bs.map((x) => (x.id === b.id ? { ...x, starred: !x.starred } : x))); await boardsAPI.update(b.id, { starred: !b.starred }); load(); };
  const del = async (b) => {
    if (!(await confirm({ title: t('deleteBoard'), message: t('deleteBoardMsg', { name: b.title }) }))) return;
    try { await boardsAPI.delete(b.id); toast(t('deleted')); bump(); } catch (e) { toast(errorMessage(e), 'error'); }
  };

  const removeSelected = async () => {
    if (!(await confirm({ title: t('deleteNBoards', { n: selection.ids.length }), message: t('cannotUndo') }))) return;
    await Promise.allSettled(selection.ids.map((id) => boardsAPI.delete(id))); selection.exit(); toast(t('deleted')); bump();
  };
  const visible = boards.filter((b) => !search || [b.title, b.project_title, b.description].some((v) => v && v.toLowerCase().includes(search.toLowerCase())));
  const starred = visible.filter((b) => b.starred);
  const rest = visible.filter((b) => !b.starred);
  const grid = (list, withNew) => (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
      {list.map((b, i) => <BoardTile key={b.id} b={b} i={i} t={t} selection={selection} onOpen={() => nav(`/boards/${b.id}`)} onStar={() => star(b)} onEdit={() => requestCreate('board', { item: b })} onDelete={() => del(b)} onProject={() => nav(`/projects/${b.project_id}`)} />)}
      {withNew && (
        <button onClick={() => requestCreate('board')} className="rise min-h-[230px] rounded-3xl flex flex-col items-center justify-center gap-3 text-ink-3 hover:text-brand-ink hover:bg-brand-soft/40 transition-all" style={{ outline: '2px dashed rgb(var(--line))', outlineOffset: '-2px' }}>
          <span className="w-12 h-12 rounded-2xl bg-card shadow-soft grid place-items-center"><Plus size={22} /></span>
          <span className="font-semibold text-sm">{t('newBoard')}</span>
        </button>
      )}
    </div>
  );

  return (
    <Page>
      <PageHeader eyebrow={t('planning')} title={t('boards')} subtitle={t('boardsSub')}
        actions={<>
          <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-11', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={17} />{t('select')}</button>
          <button onClick={() => requestCreate('board')} className="btn btn-primary h-11"><Plus size={18} />{t('newBoard')}</button>
        </>} />
      {boards.length > 3 && <SearchInput value={search} onChange={setSearch} placeholder={t('searchBoards')} className="max-w-md mb-7" />}
      {loading ? <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5"><Skeletons count={4} className="h-[230px] rounded-3xl" /></div>
        : boards.length === 0 ? (
          <Empty icon={Kanban} title={t('noBoardsYet')} text={t('noBoardsText')} action={<button onClick={() => requestCreate('board')} className="btn btn-primary"><Plus size={16} />{t('newBoard')}</button>} />
        ) : (
          <Marquee onSelect={applyMarquee(selection)} className="min-h-[50vh]">
            {starred.length > 0 && (<><p className="kicker mb-3 flex items-center gap-2"><Star size={12} />{t('starred')}</p><div className="mb-9">{grid(starred)}</div><p className="kicker mb-3">{t('allBoards')}</p></>)}
            {grid(rest, true)}
          </Marquee>
        )}
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((b) => b.id)} onDelete={removeSelected} />
    </Page>
  );
}
