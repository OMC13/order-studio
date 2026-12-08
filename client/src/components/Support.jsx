import React, { useState } from 'react';
import { ExternalLink, Heart, Star } from 'lucide-react';
import { Modal } from './ui';
import { useApp } from '../context/AppContext';

export const SUPPORT_URL = 'https://ba9chich.com/en/omarcherifx33';
export const REPO_URL = 'https://github.com/OMC13/order-studio';

// "Support" in the top bar → a small window with the Ba9chich tip link (opens in the default browser)
export default function SupportButton() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="group h-10 px-3 rounded-xl flex items-center gap-1.5 text-[13px] font-bold text-[#e8557a] hover:bg-[#e8557a]/10 transition-colors" title={t('support')}>
        <Heart size={17} className="transition-transform group-hover:scale-110" fill="currentColor" /><span className="hidden lg:inline">{t('support')}</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} size="sm">
        <div className="pt-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-3xl text-[#e8557a] grid place-items-center mb-5 bg-[#e8557a]/10"><Heart size={28} fill="currentColor" /></div>
          <h3 className="font-display text-2xl font-extrabold tracking-tight text-ink">{t('supportTitle')}</h3>
          <p className="text-sm text-ink-2 mt-3 leading-relaxed">{t('supportText')}</p>
          <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="btn w-full h-12 mt-6 text-white bg-[#e8557a] hover:brightness-110 shadow-[0_12px_28px_-12px_#e8557a]">
            <Heart size={17} fill="currentColor" />{t('supportOnBa9chich')}<ExternalLink size={14} className="opacity-70" />
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn btn-soft w-full h-11 mt-2"><Star size={16} />{t('starOnGithub')}</a>
          <p className="text-[11px] text-ink-3 mt-4">{t('supportThanks')}</p>
        </div>
      </Modal>
    </>
  );
}
