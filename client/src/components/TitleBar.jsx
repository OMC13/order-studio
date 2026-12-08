import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { cn } from '../lib/utils';

// Custom window title bar for the desktop app (the native one is hidden).
const PAGE_KEYS = [
  ['/notes', 'quickNotes'], ['/projects', 'projects'], ['/boards', 'boards'], ['/tasks', 'tasks'], ['/clients', 'clients'],
  ['/finance', 'finance'], ['/invoices', 'invoices'], ['/map', 'workMap'],
];

const Glyph = ({ d, size = 10 }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" shapeRendering="crispEdges" aria-hidden>{d}</svg>
);

export default function TitleBar() {
  const { t } = useApp();
  const bridge = window.orderStudio;
  const [max, setMax] = useState(false);
  const [focused, setFocused] = useState(true);
  const { pathname } = useLocation();
  useEffect(() => {
    document.documentElement.style.setProperty('--titlebar', '36px');
    bridge.isMaximized?.().then(setMax);
    const a = bridge.onWindowState?.((s) => setMax(s.maximized));
    const b = bridge.onFocus?.(setFocused);
    return () => { a?.(); b?.(); };
  }, []);
  const page = pathname === '/' ? t('dashboard') : t(PAGE_KEYS.find(([p]) => pathname.startsWith(p))?.[1] || 'dashboard');

  const btn = 'h-full w-[46px] grid place-items-center text-ink-2 transition-colors duration-100 [-webkit-app-region:no-drag]';
  return (
    <div dir="ltr" onDoubleClick={() => bridge.toggleMaximize()}
      className={cn('shrink-0 h-9 flex items-stretch bg-side select-none [-webkit-app-region:drag] relative z-[80] transition-opacity', !focused && 'opacity-80')}>
      <div className="flex items-center gap-2.5 ps-3.5 min-w-0">
        <span className="relative w-[18px] h-[18px] rounded-[6px] shrink-0" style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--brand-2)), rgb(var(--brand)))' }}>
          <span className="absolute w-[7px] h-[7px] rounded-[2px] bg-white/55 top-[4px] left-[4px]" />
          <span className="absolute w-[7px] h-[7px] rounded-[2px] bg-white top-[7px] left-[7px]" />
        </span>
        <span className="font-display text-[12.5px] font-extrabold tracking-[-0.02em] text-ink">Order Studio</span>
        <span className="text-[12px] text-ink-3 truncate">· {page}</span>
      </div>
      <div className="flex-1" />
      <div className="flex items-stretch">
        <button className={cn(btn, 'hover:bg-raised hover:text-ink')} onClick={() => bridge.minimize()} title={t('minimize')}>
          <Glyph d={<path d="M0 5.5h10" />} />
        </button>
        <button className={cn(btn, 'hover:bg-raised hover:text-ink')} onClick={() => bridge.toggleMaximize()} title={max ? t('restore') : t('maximize')}>
          {max
            ? <Glyph d={<><path d="M2.5 2.5V0.5h7v7h-2" /><rect x="0.5" y="2.5" width="7" height="7" /></>} />
            : <Glyph d={<rect x="0.5" y="0.5" width="9" height="9" />} />}
        </button>
        <button className={cn(btn, 'hover:bg-[#e81123] hover:text-white')} onClick={() => bridge.close()} title={t('closeWindow')}>
          <Glyph d={<path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />} />
        </button>
      </div>
    </div>
  );
}
