const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

const DEFAULTS = {
  invoice: {
    name: '', address: '', city: '', tax_code: '', email: '', phone: '', bank: '', iban: '',
    prefix: 'FAC-{YYYY}-', next_number: 1, pad: 6, currency: 'DT', decimals: 3, tva: 0, language: 'fr',
    signature_url: '', stamp_url: '', logo_url: '', footer_note: '', accent: '#111111',
  },
};

const read = async (key) => {
  const row = await get('SELECT value FROM settings WHERE key = ?', [key]);
  let v = {};
  try { v = row ? JSON.parse(row.value) : {}; } catch { v = {}; }
  return { ...(DEFAULTS[key] || {}), ...v };
};

router.get('/', async (req, res) => {
  try {
    const rows = await all('SELECT key FROM settings');
    const keys = [...new Set([...Object.keys(DEFAULTS), ...rows.map((r) => r.key)])];
    const out = {};
    for (const k of keys) out[k] = await read(k);
    res.json(out);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.get('/:key', async (req, res) => {
  try { res.json(await read(req.params.key)); } catch (e) { res.status(500).json({ error: e.message }); }
});
router.put('/:key', async (req, res) => {
  try {
    const next = { ...(await read(req.params.key)), ...req.body };
    await run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [req.params.key, JSON.stringify(next)]);
    res.json(next);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
module.exports.readSetting = read;
