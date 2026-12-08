import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, CheckCircle2, ExternalLink, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { Modal, Progress } from './ui';
import { useApp } from '../context/AppContext';
import { cn } from '../lib/utils';

const bridge = () => window.orderStudio;

// Header button (only when an update exists) + the update window.
export function useUpdates() {
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => bridge()?.onUpdateAvailable?.((i) => setInfo(i)), []);
  useEffect(() => bridge()?.onUpdateOpen?.(() => setOpen(true)), []);
  return { info, setInfo, open, setOpen };
}

export function UpdateBadge({ info, onClick }) {
  const { t } = useApp();
  if (!info?.available) return null;
  return (
    <button onClick={onClick} className="h-9 px-3 rounded-xl bg-brand text-brand-on text-xs font-bold flex items-center gap-1.5 shadow-glow hover:brightness-110 transition fade-in" title={t('updateAvailable')}>
      <ArrowDownToLine size={14} />{t('updateTo', { v: info.version })}
    </button>
  );
}

// Slides in at the top right when a new version is found (once per version)
export function UpdateToast({ info, onOpen }) {
  const { t } = useApp();
  const [gone, setGone] = useState(() => localStorage.getItem('os-update-dismissed'));
  if (!info?.available || gone === info.version) return null;
  const dismiss = () => { localStorage.setItem('os-update-dismissed', info.version); setGone(info.version); };
  return (
    <div className="fixed top-14 end-5 z-[88] w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl bg-card shadow-pop ring-1 ring-brand/30 p-4 update-toast">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-brand text-brand-on grid place-items-center shrink-0 animate-[bounce_1s_ease_2]"><Sparkles size={18} /></span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-ink text-sm">{t('updateAvailable')}</p>
          <p className="text-[12px] text-ink-3 mt-0.5">Order Studio {info.version}</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => { dismiss(); onOpen(); }} className="btn btn-primary btn-sm"><ArrowDownToLine size={13} />{t('updateNow')}</button>
            <button onClick={dismiss} className="btn btn-ghost btn-sm">{t('later')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UpdateModal({ open, onClose, info, setInfo }) {
  const { t, toast } = useApp();
  const [state, setState] = useState('idle'); // idle | checking | downloading | ready | error
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState('');
  const b = bridge();

  const check = async () => {
    setState('checking'); setError('');
    const r = await b.checkUpdate();
    setCurrent(r.current || '');
    if (r.error) { setError(r.error); setState('error'); return; }
    setInfo(r); setState('idle');
  };
  useEffect(() => { if (open && b?.checkUpdate) { b.version?.().then(setCurrent); if (!info) check(); } }, [open]);
  useEffect(() => b?.onUpdateProgress?.((p) => setProgress(p.pct)), []);

  const download = async () => {
    setState('downloading'); setProgress(0);
    const r = await b.downloadUpdate();
    if (r.error) { setError(r.error); setState('error'); return; }
    setState('ready');
  };
  const install = async () => {
    const r = await b.installUpdate();
    if (r?.error) toast(r.error, 'error');
  };

  if (!b?.checkUpdate) return null;
  const available = info?.available;
  return (
    <Modal open={open} onClose={state === 'downloading' ? undefined : onClose} size="sm" icon={Sparkles} title={t('updates')} subtitle={`Order Studio ${current}`}>
      <div className="pt-2 space-y-4">
        {state === 'checking' && <p className="flex items-center gap-2 text-sm text-ink-2"><Loader2 size={16} className="animate-spin" />{t('checkingUpdates')}</p>}
        {state === 'error' && <p className="text-sm text-bad">{error}</p>}
        {state !== 'checking' && info && !available && <p className="flex items-center gap-2 text-sm text-ok font-semibold"><CheckCircle2 size={17} />{t('upToDate')}</p>}
        {available && (
          <div className="rounded-2xl bg-brand-soft/60 p-4">
            <p className="font-display font-extrabold text-ink text-lg">{t('updateTo', { v: info.version })}</p>
            {info.notes && <p className="text-[13px] text-ink-2 mt-2 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">{info.notes}</p>}
            <button onClick={() => b.openReleasePage()} className="mt-2 text-xs font-semibold text-brand-ink inline-flex items-center gap-1 hover:underline"><ExternalLink size={12} />GitHub</button>
          </div>
        )}
        {state === 'downloading' && <div><Progress value={progress} height="h-2" /><p className="text-xs text-ink-3 mt-1.5">{t('downloading')} {progress}%</p></div>}
        <div className="flex flex-wrap gap-2 justify-end pt-1">
          <button onClick={check} disabled={state === 'checking' || state === 'downloading'} className="btn btn-soft"><RefreshCw size={15} className={cn(state === 'checking' && 'animate-spin')} />{t('checkUpdates')}</button>
          {available && state !== 'ready' && <button onClick={download} disabled={state === 'downloading'} className="btn btn-primary">{state === 'downloading' ? <Loader2 size={15} className="animate-spin" /> : <ArrowDownToLine size={15} />}{t('downloadUpdate')}</button>}
          {state === 'ready' && <button onClick={install} className="btn btn-primary"><RefreshCw size={15} />{t('installRestart')}</button>}
        </div>
        <p className="text-[11px] text-ink-3">{t('updateDataSafe')}</p>
      </div>
    </Modal>
  );
}
