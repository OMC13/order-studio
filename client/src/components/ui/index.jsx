import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, animate, useMotionValue, useTransform } from 'framer-motion';
import { Check, ChevronDown, Search, X, User, Briefcase, Building2, Store, Palette, Camera, Clapperboard, Rocket, Star, Heart, Crown, Globe } from 'lucide-react';
import { cn, assetUrl, initials } from '../../lib/utils';
import { toneOf, TONE } from '../../lib/constants';
import { useT } from '../../context/AppContext';

export const spring = { type: 'spring', stiffness: 380, damping: 32 };
export const ease = [0.22, 1, 0.36, 1];

/* ── Motion presets ─────────────────────────────────────────── */
export const listContainer = { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.04 } } };
export const listItem = {
  hidden: { opacity: 0, y: 14, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease } },
};

/* ── Page wrapper with enter animation ──────────────────────── */
export function Page({ children, className }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.38, ease }}
      className={cn('max-w-[1400px] mx-auto px-5 sm:px-8 lg:px-10 pt-6 pb-24', className)}
    >
      {children}
    </motion.div>
  );
}

export function PageHeader({ eyebrow, title, accent, subtitle, actions, children }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="font-display text-[2.6rem] sm:text-5xl font-extrabold tracking-[-0.045em] leading-[1.02] text-ink text-balance">
          {title}
          {accent && <span className="text-brand/35 dark:text-brand/50"> {accent}</span>}
        </h1>
        {subtitle && <p className="mt-3 text-[15px] text-ink-2 max-w-xl leading-relaxed">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>}
    </div>
  );
}

/* ── Badges ─────────────────────────────────────────────────── */
export function StatusBadge({ value, label, className, dot = true, size = 'sm' }) {
  const tone = toneOf(value);
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full font-bold uppercase tracking-[0.08em] whitespace-nowrap',
      size === 'sm' ? 'h-6 px-2.5 text-[10px]' : 'h-7 px-3 text-[11px]', tone.pill, className)}>
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full', tone.dot)} />}
      {label ?? value}
    </span>
  );
}

export function Tag({ children, tone = 'mute', className }) {
  return (
    <span className={cn('inline-flex items-center gap-1 h-6 px-2.5 rounded-md text-[10px] font-bold uppercase tracking-[0.1em]', TONE[tone].pill, className)}>
      {children}
    </span>
  );
}

/* ── Avatar ─────────────────────────────────────────────────── */
const AVATAR_TINTS = ['from-indigo-500 to-violet-500', 'from-sky-500 to-indigo-500', 'from-fuchsia-500 to-purple-600', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500', 'from-rose-500 to-pink-500'];
// Icons a client can show instead of initials when they have no photo
export const AVATAR_ICONS = { user: User, briefcase: Briefcase, building: Building2, store: Store, palette: Palette, camera: Camera, clapperboard: Clapperboard, rocket: Rocket, star: Star, heart: Heart, crown: Crown, globe: Globe };
// client.avatar_icon → icon name ('initials' / unknown keeps the letters, empty = default person icon)
export const iconOf = (v) => (v === 'initials' ? undefined : AVATAR_ICONS[v] ? v : 'user');
export function Avatar({ src, name, size = 40, rounded = 'rounded-full', className, ring, icon }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const tint = AVATAR_TINTS[(name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TINTS.length];
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.36) };
  if (src && !broken) {
    return <img src={assetUrl(src)} alt={name} onError={() => setBroken(true)} style={style} loading="lazy" decoding="async"
      className={cn('object-cover shrink-0 bg-raised', rounded, ring && 'ring-2 ring-card', className)} />;
  }
  const Icon = icon && AVATAR_ICONS[icon];
  return (
    <div style={style} title={name} className={cn('shrink-0 grid place-items-center font-display font-bold text-white bg-gradient-to-br', tint, rounded, ring && 'ring-2 ring-card', className)}>
      {Icon ? <Icon size={Math.round(size * 0.5)} strokeWidth={2.1} /> : initials(name)}
    </div>
  );
}

/* ── Progress bar (animates on mount / change) ──────────────── */
export function Progress({ value = 0, className, barClass, height = 'h-1.5' }) {
  return (
    <div className={cn('w-full rounded-full bg-raised overflow-hidden', height, className)}>
      <motion.div
        className={cn('h-full rounded-full', barClass || 'bg-gradient-to-r from-brand-2 to-brand')}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.9, ease }}
      />
    </div>
  );
}

/* ── Animated number ────────────────────────────────────────── */
export function CountUp({ value = 0, format = (v) => Math.round(v).toLocaleString() }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    const c = animate(mv, Number(value) || 0, { duration: 1.1, ease });
    return c.stop;
  }, [value]);
  return <motion.span>{text}</motion.span>;
}

/* ── Segmented control with sliding pill ────────────────────── */
export function Segmented({ options, value, onChange, size = 'md', className }) {
  // sliding pill measured from the active button (CSS transition, no shared layout animations)
  const wrap = useRef(null);
  const [pill, setPill] = useState(null);
  const idx = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const el = wrap.current?.children[idx + 1];
    if (!el) return setPill(null);
    const measure = () => setPill({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure); ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [idx, options.length]);
  const first = useRef(true);
  useEffect(() => { if (pill) first.current = false; }, [pill]);
  return (
    <div ref={wrap} className={cn('relative inline-flex p-1 rounded-2xl bg-raised/60 gap-0.5', className)}>
      <span aria-hidden className={cn('absolute rounded-xl bg-card shadow-soft pointer-events-none', !first.current && 'transition-[left,width] duration-300 ease-[cubic-bezier(.22,1,.36,1)]', !pill && 'opacity-0')}
        style={pill || undefined} />
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button key={o.value} type="button" title={o.title || o.label} onClick={() => onChange(o.value)}
            className={cn('relative inline-flex items-center justify-center gap-1.5 font-semibold rounded-xl transition-colors duration-200',
              size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-[13px]',
              active ? 'text-brand-ink' : 'text-ink-2 hover:text-ink')}>
            <span className="relative flex items-center gap-1.5">
              {Icon && <Icon size={size === 'sm' ? 15 : 16} />}
              {o.label && <span className={o.icon ? 'hidden sm:inline' : ''}>{o.label}</span>}
              {o.count !== undefined && <span className="text-[10px] opacity-60">{o.count}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Modal ──────────────────────────────────────────────────── */
// Mount → show → hide → unmount with a guaranteed timeout, so a closed overlay can never stay
// on screen (invisible) and block clicks. Pure CSS transitions: cheap and flicker-free.
export function usePresence(open, ms = 200) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      let r2;
      const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setShown(true)); });
      return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
    }
    setShown(false);
    const id = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(id);
  }, [open, ms]);
  return [mounted, shown && open];
}

export function Modal({ open, onClose, title, subtitle, icon: Icon, children, footer, size = 'md', className }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const [mounted, shown] = usePresence(open, 200);
  // keep the last content visible while it fades out
  const last = useRef({ title, subtitle, Icon, children, footer });
  if (open) last.current = { title, subtitle, Icon, children, footer };
  const c = open ? { title, subtitle, Icon, children, footer } : last.current;
  if (!mounted) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' };
  return createPortal(
    <div className={cn('fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-6', !open && 'pointer-events-none')}>
      <div className={cn('absolute inset-0 bg-[#0b0a1f]/55 transition-opacity duration-200', shown ? 'opacity-100' : 'opacity-0')} onClick={onClose} />
      <div role="dialog" aria-modal="true"
        className={cn('relative w-full bg-card shadow-pop rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[92vh] ring-1 ring-line/50 transition-[opacity,transform] duration-200 ease-[cubic-bezier(.22,1,.36,1)]',
          shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-4 scale-[.98]', widths[size], className)}>
        {c.title && (
          <div className="flex items-start gap-4 px-6 sm:px-8 pt-6 pb-4">
            {c.Icon && <div className="w-11 h-11 rounded-2xl bg-brand-soft text-brand-ink grid place-items-center shrink-0"><c.Icon size={20} /></div>}
            <div className="flex-1 min-w-0">
              <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{c.title}</h2>
              {c.subtitle && <p className="text-sm text-ink-2 mt-0.5">{c.subtitle}</p>}
            </div>
            <button onClick={onClose} className="btn btn-ghost btn-icon -me-2"><X size={18} /></button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 pb-6">{c.children}</div>
        {c.footer && <div className="px-6 sm:px-8 py-4 bg-soft/60 rounded-b-3xl flex items-center justify-end gap-3">{c.footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ── Drawer (side sheet) ────────────────────────────────────── */
export function Drawer({ open, onClose, children, width = 'max-w-xl' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const [mounted, shown] = usePresence(open, 260);
  const last = useRef(children);
  if (open) last.current = children;
  if (!mounted) return null;
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  return createPortal(
    <div className={cn('fixed inset-0 z-[60]', !open && 'pointer-events-none')}>
      <div className={cn('absolute inset-0 bg-[#0b0a1f]/45 transition-opacity duration-200', shown ? 'opacity-100' : 'opacity-0')} onClick={onClose} />
      <aside className={cn('absolute top-0 bottom-0 end-0 w-full bg-canvas shadow-pop flex flex-col transition-transform duration-[260ms] ease-[cubic-bezier(.22,1,.36,1)]', width)}
        style={{ transform: shown ? 'translateX(0)' : `translateX(${rtl ? '-100%' : '100%'})` }}>
        {open ? children : last.current}
      </aside>
    </div>,
    document.body
  );
}

/* ── Popover anchored to a trigger ──────────────────────────── */
export function Popover({ trigger, children, align = 'start', width = 260, className, open: controlled, onOpenChange, wrapClass }) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = (v) => { onOpenChange ? onOpenChange(v) : setInner(v); };
  const ref = useRef(null);
  const panel = useRef(null);
  const [pos, setPos] = useState(null);
  const [mounted, shown] = usePresence(open, 150);

  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const place = () => {
      const r = ref.current.getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl';
      const a = rtl ? (align === 'start' ? 'end' : 'start') : align;
      let left = a === 'end' ? r.right - width : r.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const ph = panel.current?.offsetHeight || 300;
      const below = r.bottom + 8;
      const top = below + ph > window.innerHeight - 8 && r.top - ph - 8 > 8 ? r.top - ph - 8 : below;
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, align, width, mounted]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || panel.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <>
      <span ref={ref} className={cn('inline-flex', wrapClass)} onClick={() => setOpen(!open)}>{typeof trigger === 'function' ? trigger(open) : trigger}</span>
      {createPortal(
        mounted ? (
          <div
            ref={panel}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width, position: 'fixed' }}
            className={cn('z-[80] glass rounded-2xl shadow-pop ring-1 ring-line/60 p-1.5 max-h-[70vh] overflow-y-auto transition-[opacity,transform] duration-150 ease-out',
              shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-1 scale-[.98] pointer-events-none', className)}
          >
            {typeof children === 'function' ? children(() => setOpen(false)) : children}
          </div>
        ) : null,
        document.body
      )}
    </>
  );
}

export function MenuItem({ icon: Icon, children, onClick, active, danger, right, className }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('w-full flex items-center gap-2.5 px-2.5 h-9 rounded-xl text-[13px] font-medium text-start transition-colors',
        danger ? 'text-bad hover:bg-bad/10' : active ? 'bg-brand-soft text-brand-ink' : 'text-ink-2 hover:bg-raised/70 hover:text-ink', className)}>
      {Icon && <Icon size={16} className="shrink-0" />}
      <span className="flex-1 truncate">{children}</span>
      {right}
      {active && !right && <Check size={15} />}
    </button>
  );
}
export const MenuLabel = ({ children }) => <p className="kicker px-2.5 pt-2 pb-1.5">{children}</p>;
export const MenuSep = () => <div className="h-px bg-line/70 my-1.5 mx-1" />;

/* ── Searchable select (listbox) ────────────────────────────── */
export function SearchSelect({ value, onChange, options, placeholder, renderOption, renderValue, searchPlaceholder, groupBy, width }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const [w, setW] = useState(width || 320);
  useLayoutEffect(() => { if (!width && wrapRef.current) setW(wrapRef.current.offsetWidth); }, [open, width]);
  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) => !q || (o.search || o.label).toLowerCase().includes(q.toLowerCase()));
  const groups = groupBy ? filtered.reduce((acc, o) => { (acc[o[groupBy]] ||= []).push(o); return acc; }, {}) : { _: filtered };
  return (
    <div ref={wrapRef} className="w-full">
      <Popover open={open} wrapClass="flex w-full" onOpenChange={(v) => { setOpen(v); if (!v) setQ(''); }} width={w}
        trigger={
          <button type="button" className="field flex items-center gap-2 text-start w-full" style={{ width: '100%' }}>
            <span className={cn('flex-1 truncate flex items-center gap-2', !selected && 'text-ink-3')}>
              {selected ? (renderValue ? renderValue(selected) : selected.label) : placeholder}
            </span>
            <ChevronDown size={16} className={cn('text-ink-3 transition-transform', open && 'rotate-180')} />
          </button>
        }>
        {(close) => (
          <div>
            <div className="relative mb-1.5">
              <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder || t('search')}
                className="w-full h-9 ps-9 pe-3 rounded-xl bg-soft text-sm outline-none text-ink placeholder:text-ink-3" />
            </div>
            {filtered.length === 0 && <p className="text-sm text-ink-3 px-3 py-4 text-center">{t('noResults')}</p>}
            {Object.entries(groups).map(([g, items]) => (
              <div key={g}>
                {groupBy && <MenuLabel>{g}</MenuLabel>}
                {items.map((o) => (
                  <MenuItem key={o.value} active={o.value === value} onClick={() => { onChange(o.value); close(); setQ(''); }}>
                    {renderOption ? renderOption(o) : o.label}
                  </MenuItem>
                ))}
              </div>
            ))}
          </div>
        )}
      </Popover>
    </div>
  );
}

/* ── Field wrapper ──────────────────────────────────────────── */
export function Field({ label, hint, children, className }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="block text-xs text-ink-3 mt-1.5 leading-relaxed">{hint}</span>}
    </label>
  );
}

/* ── Round checkbox used for tasks ──────────────────────────── */
export function TaskCheck({ checked, onChange, disabled, size = 22 }) {
  return (
    <motion.button type="button" disabled={disabled} whileTap={{ scale: 0.85 }}
      onClick={(e) => { e.stopPropagation(); onChange?.(); }}
      style={{ width: size, height: size }}
      className={cn('shrink-0 rounded-full grid place-items-center transition-all duration-300',
        checked ? 'bg-ok text-white shadow-[0_4px_14px_-4px_rgb(var(--ok)/.7)]' : 'ring-2 ring-inset ring-ink-3/40 hover:ring-brand hover:bg-brand-soft',
        disabled && 'opacity-40 cursor-not-allowed')}>
      <AnimatePresence>
        {checked && (
          <motion.svg initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* ── Selection tick shown on cards in selection mode ────────── */
export function SelectTick({ on }) {
  return (
    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring}
      className={cn('w-6 h-6 rounded-full grid place-items-center shadow-soft', on ? 'bg-brand text-brand-on' : 'bg-card/90 ring-2 ring-ink-3/40')}>
      {on && <Check size={14} strokeWidth={3} />}
    </motion.div>
  );
}

/* ── Empty state ────────────────────────────────────────────── */
export function Empty({ icon: Icon, title, text, action, className }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={cn('flex flex-col items-center justify-center text-center py-16 px-6 rounded-3xl bg-soft/60', className)}>
      {Icon && (
        <div className="relative mb-5">
          <div className="absolute inset-0 bg-brand/20 blur-2xl rounded-full" />
          <div className="relative w-16 h-16 rounded-2xl bg-card shadow-soft grid place-items-center text-brand-ink"><Icon size={26} /></div>
        </div>
      )}
      <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
      {text && <p className="text-sm text-ink-2 mt-1.5 max-w-sm">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function Skeletons({ count = 6, className = 'h-56' }) {
  return Array.from({ length: count }).map((_, i) => <div key={i} className={cn('skeleton', className)} />);
}

export function SearchInput({ value, onChange, placeholder, className, autoFocus }) {
  return (
    <div className={cn('relative group', className)}>
      <Search size={17} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-3 transition-colors group-focus-within:text-brand-ink" />
      <input autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="field ps-10 pe-9 bg-card shadow-soft dark:bg-soft dark:shadow-none" />
      <AnimatePresence>
        {value && (
          <motion.button initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}
            onClick={() => onChange('')} className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 grid place-items-center rounded-lg text-ink-3 hover:bg-raised hover:text-ink">
            <X size={14} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Stat tile ──────────────────────────────────────────────── */
export function Stat({ icon: Icon, label, value, sub, tone = 'brand', hero, onClick, className }) {
  return (
    <motion.div variants={listItem} onClick={onClick}
      className={cn('relative overflow-hidden rounded-3xl p-6 flex flex-col justify-between min-h-[168px] group',
        hero ? 'hero-gradient text-white shadow-glow' : 'surface', onClick && 'cursor-pointer surface-hover', className)}>
      {hero && <div className="absolute -top-16 -end-16 w-56 h-56 rounded-full bg-white/10 blur-2xl transition-transform duration-700 group-hover:scale-125" />}
      <div className="relative flex items-start justify-between gap-3">
        <div className={cn('w-11 h-11 rounded-2xl grid place-items-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3', hero ? 'bg-white/15' : TONE[tone].pill)}>
          {Icon && <Icon size={20} />}
        </div>
        <p className={cn('kicker text-end', hero && '!text-white/70')}>{label}</p>
      </div>
      <div className="relative mt-5">
        <p className={cn('font-display text-[2.1rem] font-extrabold tracking-tight leading-none', hero ? 'text-white' : 'text-ink')}>{value}</p>
        {sub && <p className={cn('text-[13px] font-medium mt-2', hero ? 'text-white/75' : 'text-ink-2')}>{sub}</p>}
      </div>
    </motion.div>
  );
}
