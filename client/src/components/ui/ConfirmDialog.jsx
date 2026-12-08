import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Modal } from './index';

export default function ConfirmDialog({ state, onClose, t }) {
  const danger = state?.danger !== false;
  return (
    <Modal open={!!state} onClose={() => onClose(false)} size="sm">
      {state && (
        <div className="pt-8 text-center">
          <div className={`mx-auto w-14 h-14 rounded-2xl grid place-items-center mb-5 ${danger ? 'bg-bad/10 text-bad' : 'bg-brand-soft text-brand-ink'}`}>
            {danger ? <Trash2 size={24} /> : <AlertTriangle size={24} />}
          </div>
          <h3 className="font-display text-xl font-extrabold tracking-tight text-ink">{state.title}</h3>
          {state.message && <p className="text-sm text-ink-2 mt-2 leading-relaxed">{state.message}</p>}
          <div className="flex gap-3 mt-7">
            <button className="btn btn-soft flex-1" onClick={() => onClose(false)}>{t('cancel')}</button>
            <button autoFocus className={`btn flex-1 ${danger ? 'bg-bad text-white hover:brightness-110 shadow-[0_10px_24px_-10px_rgb(var(--bad)/.8)]' : 'btn-primary'}`} onClick={() => onClose(true)}>
              {state.confirmLabel || (danger ? t('delete') : t('confirm'))}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
