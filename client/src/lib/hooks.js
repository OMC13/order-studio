import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { parseOrder } from './utils';

export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch { return initial; }
  });
  useEffect(() => {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch { /* ignore */ }
  }, [key, value]);
  return [value, setValue];
}

/** Long-press (hold 500ms without moving) → callback. Returns pointer handlers + a guard for the click that follows. */
export function useLongPress(onLongPress, ms = 500) {
  const timer = useRef(null);
  const start = useRef(null);
  const fired = useRef(false);
  const clear = () => { clearTimeout(timer.current); timer.current = null; };
  const bind = (arg) => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = setTimeout(() => { fired.current = true; onLongPress(arg); }, ms);
    },
    onPointerMove: (e) => {
      if (!start.current || !timer.current) return;
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
  });
  const consumed = () => { if (fired.current) { fired.current = false; return true; } return false; };
  return { bind, consumed };
}

export function useSelection() {
  const [mode, setMode] = useState(false);
  const [ids, setIds] = useState([]);
  const toggle = useCallback((id) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])), []);
  const begin = useCallback((id) => { setMode(true); if (id !== undefined) setIds((s) => (s.includes(id) ? s : [...s, id])); }, []);
  const exit = useCallback(() => { setMode(false); setIds([]); }, []);
  useEffect(() => {
    if (!mode) return;
    const onKey = (e) => e.key === 'Escape' && exit();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, exit]);
  return { mode, ids, setIds, toggle, begin, exit, has: (id) => ids.includes(id) };
}

/** Saved custom orders (projects or clients) + the live manual order being arranged. */
export function useCustomSorts(sortsApi, storageKey) {
  const [sorts, setSorts] = useState([]);
  const [activeId, setActiveId] = usePersistentState(storageKey, null);
  const [order, setOrder] = useState([]);   // ids in the current manual order
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await sortsApi.getAll();
      const list = (res.data?.data || res.data || []).map((s) => ({ ...s, order: parseOrder(s[sortsApi.key]) }));
      setSorts(list);
      return list;
    } catch { setSorts([]); return []; }
  }, [sortsApi]);

  useEffect(() => { load().then((list) => {
    const s = list.find((x) => x.id === activeId);
    if (s) setOrder(s.order);
  }); }, []); // eslint-disable-line

  const apply = (sort) => { setActiveId(sort.id); setOrder(sort.order); setDirty(false); };
  const arrange = (ids) => { setOrder(ids); setDirty(true); };
  const reset = () => {
    const s = sorts.find((x) => x.id === activeId);
    setOrder(s ? s.order : []);
    setDirty(false);
  };
  const saveNew = async (name) => {
    const res = await sortsApi.create(name, order);
    const created = res.data?.data || res.data;
    const list = await load();
    const s = list.find((x) => x.id === created?.id);
    if (s) apply(s);
    setDirty(false);
  };
  const saveInto = async (id, name) => {
    await sortsApi.update(id, name, order);
    const list = await load();
    const s = list.find((x) => x.id === id);
    if (s) apply(s);
    setDirty(false);
  };
  const remove = async (ids) => {
    await Promise.all(ids.map((id) => sortsApi.delete(id)));
    if (ids.includes(activeId)) { setActiveId(null); setOrder([]); }
    await load();
  };
  return { sorts, activeId, active: sorts.find((s) => s.id === activeId) || null, order, dirty, apply, arrange, reset, saveNew, saveInto, remove, clearActive: () => setActiveId(null) };
}

export function useHotkey(combo, handler) {
  useEffect(() => {
    const onKey = (e) => {
      const k = combo.toLowerCase();
      const wantMod = k.includes('mod+');
      const key = k.split('+').pop();
      if (wantMod && !(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === key) { e.preventDefault(); handler(e); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [combo, handler]);
}

/** Stable function identity that always calls the latest version (lets memoized children skip re-renders). */
export function useEvent(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args) => ref.current(...args), []);
}

/**
 * Render long lists in chunks: shows `step` items, then more each time the sentinel
 * (placed after the list) scrolls into view. Keeps big workspaces snappy.
 */
export function useProgressive(items, step = 48, resetKey) {
  const [count, setCount] = useState(step);
  const sentinel = useRef(null);
  useEffect(() => { setCount(step); }, [resetKey, step]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || count >= items.length) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setCount((c) => Math.min(items.length, c + step));
    }, { root: document.getElementById('main-scroll'), rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [count, items.length, step]);
  const shown = items.length > count ? items.slice(0, count) : items;
  const Sentinel = count < items.length ? createElement('div', { ref: sentinel, className: 'h-10', 'aria-hidden': true }) : null;
  return [shown, Sentinel];
}
