// Invoice helpers: totals, number formatting, amount in words (French / English), Code 128 barcode.

export const lineTotal = (it) => (Number(it.qty) || 0) * (Number(it.price) || 0);
export function invoiceTotals(items = [], decimals = 3) {
  let ht = 0; let base = 0; let tva = 0;
  items.forEach((it) => { const l = lineTotal(it); ht += l; const r = Number(it.tva) || 0; if (r) { base += l; tva += (l * r) / 100; } });
  const round = (n) => Math.round(n * 10 ** decimals) / 10 ** decimals;
  return { ht: round(ht), base: round(base), tva: round(tva), total: round(ht + tva) };
}

// 750 → "750,000" (French style: space thousands, comma decimals)
export function fmtAmount(n, decimals = 3, lang = 'fr') {
  const v = Number(n) || 0;
  const [i, d] = Math.abs(v).toFixed(decimals).split('.');
  const sep = lang === 'fr' ? ' ' : ',';
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${v < 0 ? '-' : ''}${int}${decimals ? (lang === 'fr' ? ',' : '.') + d : ''}`;
}

export const fmtInvoiceDate = (d) => {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${day}-${m}-${y}`;
};

/* ── Amount in words ─────────────────────────────────── */
const FR_UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const FR_TENS = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };

function frBelow100(n) {
  if (n <= 16) return FR_UNITS[n];
  if (n < 20) return `dix-${FR_UNITS[n - 10]}`;
  const t = Math.floor(n / 10); const u = n % 10;
  if (t === 7 || t === 9) {
    const base = t === 7 ? 'soixante' : 'quatre-vingt';
    const rest = 10 + u;
    if (t === 7 && u === 1) return 'soixante et onze';
    return `${base}-${frBelow100(rest)}`;
  }
  if (t === 8) return u === 0 ? 'quatre-vingts' : `quatre-vingt-${FR_UNITS[u]}`;
  if (u === 0) return FR_TENS[t];
  if (u === 1) return `${FR_TENS[t]} et un`;
  return `${FR_TENS[t]}-${FR_UNITS[u]}`;
}
function frBelow1000(n, final) {
  const h = Math.floor(n / 100); const r = n % 100;
  let s = '';
  if (h) s = h === 1 ? 'cent' : `${FR_UNITS[h]} cent${r === 0 && final ? 's' : ''}`;
  if (r) {
    let w = frBelow100(r);
    if (!final && r === 80) w = 'quatre-vingt';
    s += (s ? ' ' : '') + w;
  }
  return s;
}
export function frenchWords(num) {
  let n = Math.floor(Math.abs(num));
  if (n === 0) return 'zéro';
  const parts = [];
  const scales = [[1e9, 'milliard'], [1e6, 'million'], [1e3, 'mille']];
  for (const [v, name] of scales) {
    const q = Math.floor(n / v);
    if (!q) continue;
    n %= v;
    if (name === 'mille') parts.push(q === 1 ? 'mille' : `${frBelow1000(q, false)} mille`);
    else parts.push(`${frBelow1000(q, true)} ${name}${q > 1 ? 's' : ''}`);
  }
  if (n) parts.push(frBelow1000(n, true));
  return parts.join(' ');
}

const EN_UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function enBelow1000(n) {
  const h = Math.floor(n / 100); const r = n % 100; const out = [];
  if (h) out.push(`${EN_UNITS[h]} hundred`);
  if (r) out.push(r < 20 ? EN_UNITS[r] : `${EN_TENS[Math.floor(r / 10)]}${r % 10 ? `-${EN_UNITS[r % 10]}` : ''}`);
  return out.join(' and ');
}
export function englishWords(num) {
  let n = Math.floor(Math.abs(num));
  if (n === 0) return 'zero';
  const parts = [];
  for (const [v, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) {
    const q = Math.floor(n / v); if (!q) continue; n %= v; parts.push(`${enBelow1000(q)} ${name}`);
  }
  if (n) parts.push(enBelow1000(n));
  return parts.join(' ');
}

const CURRENCY_WORDS = {
  fr: { DT: ['dinar', 'dinars', 'millime', 'millimes', 1000], TND: ['dinar', 'dinars', 'millime', 'millimes', 1000], EUR: ['euro', 'euros', 'centime', 'centimes', 100], '€': ['euro', 'euros', 'centime', 'centimes', 100], USD: ['dollar', 'dollars', 'cent', 'cents', 100], $: ['dollar', 'dollars', 'cent', 'cents', 100], SAR: ['riyal', 'riyals', 'halala', 'halalas', 100], QAR: ['riyal', 'riyals', 'dirham', 'dirhams', 100], AED: ['dirham', 'dirhams', 'fils', 'fils', 100] },
  en: { DT: ['dinar', 'dinars', 'millime', 'millimes', 1000], TND: ['dinar', 'dinars', 'millime', 'millimes', 1000], EUR: ['euro', 'euros', 'cent', 'cents', 100], '€': ['euro', 'euros', 'cent', 'cents', 100], USD: ['dollar', 'dollars', 'cent', 'cents', 100], $: ['dollar', 'dollars', 'cent', 'cents', 100], SAR: ['riyal', 'riyals', 'halala', 'halalas', 100], QAR: ['riyal', 'riyals', 'dirham', 'dirhams', 100], AED: ['dirham', 'dirhams', 'fils', 'fils', 100] },
};
export function amountInWords(amount, currency = 'DT', lang = 'fr') {
  const words = lang === 'en' ? englishWords : frenchWords;
  const cw = CURRENCY_WORDS[lang]?.[String(currency).toUpperCase()] || CURRENCY_WORDS[lang]?.[currency];
  const a = Math.abs(Number(amount) || 0);
  const units = cw ? cw[4] : 100;
  let whole = Math.floor(a);
  let sub = Math.round((a - whole) * units);
  if (sub >= units) { whole += 1; sub = 0; }
  const main = cw ? `${words(whole)} ${whole > 1 ? cw[1] : cw[0]}` : `${words(whole)} ${currency}`;
  if (!sub) return main;
  const and = lang === 'en' ? 'and' : 'et';
  return `${main} ${and} ${words(sub)} ${cw ? (sub > 1 ? cw[3] : cw[2]) : ''}`.trim();
}

/* ── Code 128 (set B) as SVG bars ──────────────────────── */
const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
export function code128Bars(text) {
  const codes = [104];
  for (const ch of String(text)) { const c = ch.charCodeAt(0) - 32; codes.push(c >= 0 && c < 95 ? c : 0); }
  let sum = 104; codes.slice(1).forEach((c, i) => { sum += c * (i + 1); });
  codes.push(sum % 103, 106);
  const bars = []; let x = 10; // quiet zone
  codes.forEach((c) => {
    const p = C128[c];
    for (let i = 0; i < p.length; i++) { const w = Number(p[i]); if (i % 2 === 0) bars.push([x, w]); x += w; }
  });
  return { bars, width: x + 10 };
}
