import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pin, StickyNote, Users, X } from 'lucide-react';
import { iconOf, Page, PageHeader, SearchInput, Popover, MenuItem, Avatar, Empty, Skeletons } from '../components/ui';
import { FilterChips, SelectionBar } from '../components/collection';
import Marquee, { applyMarquee } from '../components/Marquee';
import { Star, MousePointerClick } from 'lucide-react';
import { NoteComposer, NoteCard, useNoteActions, NOTE_GRID } from '../components/Notes';
import { notesAPI, errorMessage } from '../lib/api';
import { usePersistentState, useProgressive, useSelection } from '../lib/hooks';
import { cn } from '../lib/utils';
import { useApp } from '../context/AppContext';

const MASONRY = NOTE_GRID;

export default function Notes() {
  const { t, dataVersion, toast, confirm, bump } = useApp();
  const selection = useSelection();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = usePersistentState('os-notes-filter', null);
  const [clientId, setClientId] = useState(null);
  const actions = useNoteActions();

  const load = useCallback(async () => {
    try { const r = await notesAPI.getAll(); setNotes(r.data); } catch (e) { toast(errorMessage(e), 'error'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load, dataVersion]);

  // clients that appear in notes (directly or through a tagged project)
  const clientsInNotes = useMemo(() => {
    const m = new Map();
    notes.forEach((n) => n.tags.forEach((tag) => {
      if (tag.kind === 'client') m.set(tag.id, { id: tag.id, name: tag.label, photo: tag.photo, icon: tag.icon });
    }));
    return [...m.values()];
  }, [notes]);
  const noteHasClient = (n, id) => n.tags.some((tag) => (tag.kind === 'client' && tag.id === id) || (tag.kind === 'project' && tag.client_id === id));

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) =>
      (!filter || (filter === 'important' ? n.important : n.pinned)) &&
      (!clientId || noteHasClient(n, clientId)) &&
      (!q || n.content.toLowerCase().includes(q) || n.tags.some((tag) => tag.label.toLowerCase().includes(q))));
  }, [notes, search, filter, clientId]);

  const pinned = visible.filter((n) => n.pinned);
  const others = visible.filter((n) => !n.pinned);
  const [othersShown, MoreNotes] = useProgressive(filter ? visible : others, 36, `${search}|${filter}|${clientId}`);
  const focused = clientsInNotes.find((c) => c.id === clientId);

  const removeSelected = async () => {
    if (!(await confirm({ title: t('deleteNNotes', { n: selection.ids.length }), message: t('cannotUndo') }))) return;
    await Promise.allSettled(selection.ids.map((id) => notesAPI.delete(id))); selection.exit(); toast(t('deleted')); bump();
  };
  const patchSelected = async (data) => { await Promise.allSettled(selection.ids.map((id) => notesAPI.update(id, data))); bump(); };

  const grid = (list) => (
    <div className={MASONRY}>
      {list.map((n, i) => (
        <div key={n.id} data-select-id={n.id} className={cn('rise rounded-md', selection.has(n.id) && 'ring-2 ring-brand ring-offset-2 ring-offset-canvas')} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}
          onClickCapture={(e) => { if (selection.mode || e.ctrlKey || e.metaKey) { e.stopPropagation(); e.preventDefault(); selection.mode ? selection.toggle(n.id) : selection.begin(n.id); } }}>
          <NoteCard note={n} onEdit={actions.edit} onOpen={actions.open} onPatch={actions.patch} onDelete={actions.remove} />
        </div>
      ))}
    </div>
  );

  return (
    <Page>
      <PageHeader eyebrow={t('capture')} title={t('quickNotes')} subtitle={t('notesSub')} />

      <div className="max-w-3xl mb-10"><NoteComposer /></div>

      <div className="flex flex-wrap items-center gap-3 mb-7">
        <button onClick={() => (selection.mode ? selection.exit() : selection.begin())} className={cn('btn h-10', selection.mode ? 'btn-primary' : 'btn-soft')}><MousePointerClick size={16} />{t('select')}</button>
        <SearchInput value={search} onChange={setSearch} placeholder={t('searchNotes')} className="flex-1 min-w-[220px] max-w-md" />
        <FilterChips allLabel={t('all')} total={notes.length} value={filter} onChange={setFilter}
          options={[{ value: 'important', label: t('important'), count: notes.filter((n) => n.important).length, dot: 'bg-warn' }, { value: 'pinned', label: t('pinned'), count: notes.filter((n) => n.pinned).length, dot: 'bg-brand' }]} />
        {clientsInNotes.length > 0 && (
          <Popover width={260} align="end" trigger={
            <button className={cn('btn h-10', clientId ? 'btn-primary' : 'btn-soft')}>
              {focused ? <Avatar src={focused.photo} icon={iconOf(focused.icon)} name={focused.name} size={20} /> : <Users size={16} />}
              <span className="max-w-[140px] truncate">{focused ? focused.name : t('allClients')}</span>
              {focused && <span role="button" onClick={(e) => { e.stopPropagation(); setClientId(null); }} className="-me-1"><X size={14} /></span>}
            </button>
          }>
            {(close) => (
              <div>
                <MenuItem active={!clientId} onClick={() => { setClientId(null); close(); }}>{t('allClients')}</MenuItem>
                {clientsInNotes.map((c) => (
                  <MenuItem key={c.id} active={clientId === c.id} onClick={() => { setClientId(c.id); close(); }}
                    right={<span className="text-[11px] text-ink-3">{notes.filter((n) => noteHasClient(n, c.id)).length}</span>}>
                    <span className="flex items-center gap-2"><Avatar src={c.photo} icon={iconOf(c.icon)} name={c.name} size={20} />{c.name}</span>
                  </MenuItem>
                ))}
              </div>
            )}
          </Popover>
        )}
      </div>

      <Marquee onSelect={applyMarquee(selection)} className="min-h-[50vh]">
      {loading ? <div className={MASONRY}><Skeletons count={6} className="aspect-square rounded-md" /></div> : visible.length === 0 ? (
        <Empty icon={StickyNote} title={notes.length ? t('noMatches') : t('noNotesYet')} text={notes.length ? t('noMatchesText') : t('noNotesText')} />
      ) : (
        <>
          {pinned.length > 0 && !filter && (
            <>
              <p className="kicker mb-3 flex items-center gap-2"><Pin size={12} />{t('pinned')}</p>
              {grid(pinned)}
              {others.length > 0 && <p className="kicker mb-3 mt-8">{t('others')}</p>}
            </>
          )}
          {grid(othersShown)}
          {MoreNotes}
        </>
      )}
      </Marquee>
      <SelectionBar selection={selection} total={visible.length} allIds={visible.map((n) => n.id)} onDelete={removeSelected}
        extra={<button disabled={!selection.ids.length} onClick={() => patchSelected({ important: true })} className="btn btn-ghost btn-sm"><Star size={14} />{t('important')}</button>} />
    </Page>
  );
}
