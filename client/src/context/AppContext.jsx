import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { translations } from '../i18n/translations';
import ConfirmDialog from '../components/ui/ConfirmDialog';

const AppContext = createContext(null);
// Translations live in their own context so components that only need `t`
// (cards, badges…) don't re-render on every data refresh or modal open.
const I18nContext = createContext({ t: (k) => k, lang: 'en' });
export const useApp = () => useContext(AppContext);
export const useT = () => useContext(I18nContext).t;
export const useLang = () => useContext(I18nContext).lang;
// The open editor lives in its own context: opening / closing a window re-renders only the editors, not every screen.
const CreateContext = createContext({ createRequest: null, clearCreate: () => {} });
export const useCreateRequest = () => useContext(CreateContext);

const readJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };

export function AppProvider({ children }) {
  // Theme
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('os-theme', isDark ? 'dark' : 'light');
  }, [isDark]);
  const toggleTheme = useCallback(() => {
    // smooth cross-fade between themes
    document.documentElement.classList.add('theme-anim');
    setIsDark((d) => !d);
    setTimeout(() => document.documentElement.classList.remove('theme-anim'), 350);
  }, []);

  // Language
  const [lang, setLang] = useState(() => localStorage.getItem('os-lang') || localStorage.getItem('language') || 'en');
  useEffect(() => {
    localStorage.setItem('os-lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const t = useCallback(
    (key, vars) => {
      let s = translations[lang]?.[key] ?? translations.en[key] ?? key;
      if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replaceAll(`{${k}}`, v); });
      return s;
    },
    [lang]
  );

  // Settings (name, currency)
  const [settings, setSettingsState] = useState(() => ({ name: '', currency: '$', position: 'before', ...readJSON('os-settings', {}) }));
  const setSettings = useCallback((patch) => {
    setSettingsState((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem('os-settings', JSON.stringify(next));
      return next;
    });
  }, []);

  // Toasts
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((ts) => [...ts, { id, message, type }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 3600);
  }, []);

  // Promise-based confirm dialog
  const [confirmState, setConfirmState] = useState(null);
  const resolver = useRef(null);
  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setConfirmState(opts);
  }), []);
  const closeConfirm = (val) => { resolver.current?.(val); setConfirmState(null); };

  // Global data-change signal so lists refresh after edits made elsewhere
  const [dataVersion, setDataVersion] = useState(0);
  const bump = useCallback(() => setDataVersion((v) => v + 1), []);
  // Changes made outside this window (Claude via MCP, another window) refresh the screens live
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/events');
    let timer;
    es.onmessage = (e) => {
      try { const m = JSON.parse(e.data); if (m.type === 'changed' && m.source !== 'app') { clearTimeout(timer); timer = setTimeout(bump, 150); } } catch { /* ignore */ }
    };
    return () => { clearTimeout(timer); es.close(); };
  }, [bump]);

  // Global "create" requests (sidebar button / command palette)
  const [createRequest, setCreateRequest] = useState(null);
  const requestCreate = useCallback((kind, extra = {}) => setCreateRequest({ kind, ...extra, at: Date.now() }), []);

  const value = useMemo(() => ({
    isDark, toggleTheme, lang, setLang, t, settings, setSettings, toast, confirm,
    dataVersion, bump, requestCreate,
  }), [isDark, toggleTheme, lang, t, settings, setSettings, toast, confirm, dataVersion, bump, requestCreate]);
  const clearCreate = useCallback(() => setCreateRequest(null), []);
  const create = useMemo(() => ({ createRequest, clearCreate }), [createRequest, clearCreate]);

  const i18n = useMemo(() => ({ t, lang }), [t, lang]);

  return (
    <I18nContext.Provider value={i18n}>
    <AppContext.Provider value={value}>
    <CreateContext.Provider value={create}>
      {children}
      <ConfirmDialog state={confirmState} onClose={closeConfirm} t={t} />
      <div className="fixed bottom-5 inset-x-0 z-[90] flex flex-col items-center gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map((x) => {
            const Icon = x.type === 'error' ? AlertTriangle : x.type === 'info' ? Info : CheckCircle2;
            return (
              <motion.div
                key={x.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="pointer-events-auto glass shadow-pop rounded-2xl ps-3 pe-2 py-2 flex items-center gap-3 text-sm font-medium ring-1 ring-line/60 max-w-[90vw]"
              >
                <span className={x.type === 'error' ? 'text-bad' : x.type === 'info' ? 'text-info' : 'text-ok'}><Icon size={18} /></span>
                <span className="text-ink">{x.message}</span>
                <button onClick={() => setToasts((ts) => ts.filter((y) => y.id !== x.id))} className="btn-ghost btn btn-icon h-7 w-7"><X size={14} /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </CreateContext.Provider>
    </AppContext.Provider>
    </I18nContext.Provider>
  );
}
