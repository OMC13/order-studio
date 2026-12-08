export const cn = (...c) => c.filter(Boolean).join(' ');

export const assetUrl = (url) => {
  if (!url) return null;
  if (/^(https?:|blob:|data:)/.test(url)) return url;
  return url.startsWith('/') ? url : `/${url}`;
};

export const getSettings = () => {
  try { return JSON.parse(localStorage.getItem('os-settings') || '{}'); } catch { return {}; }
};

export const money = (n, opts = {}) => {
  const { currency = '$', position = 'before' } = { ...getSettings(), ...opts };
  const v = Number(n || 0);
  const s = v.toLocaleString(undefined, { maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 });
  return position === 'after' ? `${s} ${currency}` : `${currency}${s}`;
};

export const compactMoney = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e6) return money((v / 1e6).toFixed(1)) + 'M';
  if (Math.abs(v) >= 1e4) return money((v / 1e3).toFixed(1)) + 'k';
  return money(v);
};

const localeFor = () => {
  const l = localStorage.getItem('os-lang') || 'en';
  return l === 'ar' ? 'ar-TN' : l === 'fr' ? 'fr-FR' : 'en-US';
};

// Dates from SQLite come as 'YYYY-MM-DD' — parse them as local dates
export const parseDate = (d) => {
  if (!d) return null;
  if (d instanceof Date) return d;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d));
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const dt = new Date(String(d).replace(' ', 'T') + (String(d).length === 19 ? 'Z' : ''));
  return isNaN(dt) ? null : dt;
};

export const fmtDate = (d, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  const dt = parseDate(d);
  return dt ? dt.toLocaleDateString(localeFor(), opts) : '—';
};
export const fmtShort = (d) => fmtDate(d, { month: 'short', day: 'numeric' });
export const monthDay = (d) => {
  const dt = parseDate(d);
  if (!dt) return { m: '—', d: '--' };
  return { m: dt.toLocaleDateString(localeFor(), { month: 'short' }).toUpperCase(), d: String(dt.getDate()).padStart(2, '0') };
};

export const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const daysUntil = (d) => {
  const dt = parseDate(d);
  if (!dt) return null;
  const a = new Date(dt); a.setHours(0, 0, 0, 0);
  return Math.round((a - startOfToday()) / 86400000);
};

export const toInputDate = (d) => (d ? String(d).split('T')[0].split(' ')[0] : '');

export const initials = (name) =>
  String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

export const fileKind = (name) => {
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return 'image';
  if (['mp4', 'webm', 'ogg', 'mov', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'm4a', 'flac', 'aac'].includes(ext)) return 'audio';
  if (['txt', 'md', 'log', 'csv', 'json', 'xml', 'html', 'css', 'js', 'srt', 'yml', 'yaml'].includes(ext)) return 'text';
  if (ext === 'pdf') return 'pdf';
  return 'other';
};

export const fileSize = (bytes = 0) => {
  if (!bytes) return '0 B';
  const k = 1024, u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), 3);
  return `${(bytes / k ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

export const greetingKey = () => {
  const h = new Date().getHours();
  return h < 12 ? 'goodMorning' : h < 18 ? 'goodAfternoon' : 'goodEvening';
};

// Apply a saved id order, appending any items not in the order
export const applyOrder = (items, order = []) => {
  const map = new Map(items.map((i) => [i.id, i]));
  const out = [];
  order.forEach((id) => { if (map.has(id)) { out.push(map.get(id)); map.delete(id); } });
  return [...out, ...map.values()];
};

export const parseOrder = (raw) => {
  if (Array.isArray(raw)) return raw;
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; }
};

// Re-insert a reordered subset back into the slots it occupied in the full list
export const mergeOrder = (fullIds, subsetNew) => {
  const set = new Set(subsetNew);
  const slots = [];
  fullIds.forEach((id, i) => { if (set.has(id)) slots.push(i); });
  const out = [...fullIds];
  slots.forEach((slot, k) => { out[slot] = subsetNew[k]; });
  return out;
};
