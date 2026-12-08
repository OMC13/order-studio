const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');
const { readSetting } = require('./settings');

const parse = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };
const round = (n, d = 3) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;

// totals: HT, TVA (per line rate), TTC
const totals = (items, d = 3) => {
  let ht = 0; let tva = 0; let base = 0;
  for (const it of items) {
    const line = (Number(it.qty) || 0) * (Number(it.price) || 0);
    ht += line;
    const rate = Number(it.tva) || 0;
    if (rate) { base += line; tva += line * rate / 100; }
  }
  return { total_ht: round(ht, d), base_tva: round(base, d), total_tva: round(tva, d), total: round(ht + tva, d) };
};

const out = (inv) => {
  if (!inv) return inv;
  const items = parse(inv.items);
  return { ...inv, items, stamp: !!inv.stamp, signature: !!inv.signature, ...totals(items, inv.decimals ?? 3) };
};

const SELECT = `SELECT i.*, c.full_name AS client_name, c.company_name AS client_company, c.address AS client_address,
  c.tax_id AS client_tax_id, c.phone AS client_phone, c.email AS client_email, c.photo_url AS client_photo_url, c.avatar_icon AS client_avatar_icon,
  p.title AS project_title
  FROM invoices i LEFT JOIN clients c ON c.id = i.client_id LEFT JOIN projects p ON p.id = i.project_id`;

const formatNumber = (s, n) => `${String(s.prefix || '').replace('{YYYY}', new Date().getFullYear()).replace('{YY}', String(new Date().getFullYear()).slice(2))}${String(n).padStart(Number(s.pad) || 0, '0')}`;

router.get('/', async (req, res) => {
  try { res.json((await all(`${SELECT} ORDER BY i.date DESC, i.id DESC`)).map(out)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/next-number', async (req, res) => {
  try { const s = await readSetting('invoice'); res.json({ number: formatNumber(s, s.next_number || 1) }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const inv = await get(`${SELECT} WHERE i.id = ?`, [req.params.id]);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json(out(inv));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const s = await readSetting('invoice');
    const b = req.body;
    const number = b.number && String(b.number).trim() ? String(b.number).trim() : formatNumber(s, s.next_number || 1);
    const r = await run(`INSERT INTO invoices (number, client_id, project_id, date, due_date, status, currency, decimals, items, notes, stamp, signature, language)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [number, b.client_id || null, b.project_id || null, b.date || new Date().toISOString().slice(0, 10), b.due_date || null, b.status || 'Draft',
        b.currency || s.currency, b.decimals ?? s.decimals, JSON.stringify(b.items || []), b.notes || '', b.stamp === false ? 0 : 1, b.signature === false ? 0 : 1, b.language || s.language]);
    // advance the counter when the default number was used
    if (number === formatNumber(s, s.next_number || 1)) {
      await run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ['invoice', JSON.stringify({ ...s, next_number: (s.next_number || 1) + 1 })]);
    }
    res.status(201).json(out(await get(`${SELECT} WHERE i.id = ?`, [r.id])));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM invoices WHERE id = ?', [req.params.id]);
    if (!cur) return res.status(404).json({ error: 'Invoice not found' });
    const b = { ...cur, ...Object.fromEntries(Object.entries(req.body).filter(([, v]) => v !== undefined)) };
    const items = Array.isArray(req.body.items) ? req.body.items : parse(cur.items);
    await run(`UPDATE invoices SET number = ?, client_id = ?, project_id = ?, date = ?, due_date = ?, status = ?, currency = ?, decimals = ?, items = ?,
      notes = ?, stamp = ?, signature = ?, language = ?, payment_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [b.number, b.client_id || null, b.project_id || null, b.date, b.due_date || null, b.status, b.currency, b.decimals, JSON.stringify(items),
        b.notes || '', b.stamp ? 1 : 0, b.signature ? 1 : 0, b.language, b.payment_id || null, req.params.id]);

    // When an invoice tied to a project is marked Paid, record the payment once
    let inv = out(await get(`${SELECT} WHERE i.id = ?`, [req.params.id]));
    if (req.body.status === 'Paid' && cur.status !== 'Paid' && inv.project_id && !inv.payment_id && req.body.record_payment !== false) {
      const p = await run("INSERT INTO payments (project_id, amount, status, payment_date, notes) VALUES (?, ?, 'Received', ?, ?)",
        [inv.project_id, inv.total, new Date().toISOString().slice(0, 10), `Invoice ${inv.number}`]);
      await run('UPDATE invoices SET payment_id = ? WHERE id = ?', [p.id, req.params.id]);
      inv = out(await get(`${SELECT} WHERE i.id = ?`, [req.params.id]));
    }
    res.json(inv);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try { await run('DELETE FROM invoices WHERE id = ?', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
