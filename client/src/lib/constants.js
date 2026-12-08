// Status / priority metadata shared by every screen.
// `tone` maps to a colour token: ok, info, warn, bad, violet, cyan, mute

export const PROJECT_STATUSES = ['Active', 'Inactive', 'Completed', 'Postponed', 'Canceled'];
export const CLIENT_STATUSES = ['Active', 'Inactive', 'Potential', 'Archived'];
export const PAYMENT_STATUSES = ['Received', 'Pending', 'Overdue'];
export const PRIORITIES = ['High', 'Medium', 'Low'];

export const STATUS_TONE = {
  Active: 'ok',
  Inactive: 'mute',
  Completed: 'info',
  Postponed: 'warn',
  Canceled: 'bad',
  Potential: 'violet',
  Archived: 'cyan',
  Lost: 'bad',
  Received: 'ok',
  Pending: 'warn',
  Overdue: 'bad',
};

export const PRIORITY_TONE = { High: 'bad', Medium: 'warn', Low: 'info' };

// Tailwind classes for each tone (kept literal so Tailwind can see them)
export const TONE = {
  ok: { dot: 'bg-ok', pill: 'bg-ok/10 text-ok', bar: 'bg-ok', ring: 'ring-ok/40' },
  info: { dot: 'bg-info', pill: 'bg-info/10 text-info', bar: 'bg-info', ring: 'ring-info/40' },
  warn: { dot: 'bg-warn', pill: 'bg-warn/15 text-warn', bar: 'bg-warn', ring: 'ring-warn/40' },
  bad: { dot: 'bg-bad', pill: 'bg-bad/10 text-bad', bar: 'bg-bad', ring: 'ring-bad/40' },
  violet: { dot: 'bg-violet', pill: 'bg-violet/10 text-violet', bar: 'bg-violet', ring: 'ring-violet/40' },
  cyan: { dot: 'bg-cyan', pill: 'bg-cyan/10 text-cyan', bar: 'bg-cyan', ring: 'ring-cyan/40' },
  mute: { dot: 'bg-ink-3', pill: 'bg-ink-3/15 text-ink-2', bar: 'bg-ink-3', ring: 'ring-ink-3/40' },
  brand: { dot: 'bg-brand', pill: 'bg-brand/10 text-brand-ink', bar: 'bg-brand', ring: 'ring-brand/40' },
};

export const toneOf = (value) => TONE[STATUS_TONE[value] || PRIORITY_TONE[value] || 'mute'];

export const SOCIALS = ['website', 'facebook', 'instagram', 'linkedin', 'twitter', 'tiktok', 'youtube'];
