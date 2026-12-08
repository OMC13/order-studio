// Modules for other kinds of workspaces: content (creators), products, orders and expenses (small business).
const express = require('express');
const router = express.Router();
const { run, get, all, transaction, raw } = require('../database/db');

const parse = (s, fb = []) => { try { const v = JSON.parse(s); return v ?? fb; } catch { return fb; } };
const fail = (res, e) => res.status(e.status || 500).json({ error: e.message });
const today = () => new Date().toISOString().slice(0, 10);

// Small CRUD helper: fields = allowed columns, out = row formatter
function crud(base, table, fields, { out = (r) => r, select, order = 'id DESC', required = [], hooks = {} } = {}) {
  const SELECT = select || `SELECT * FROM ${table}`;
  const one = async (id) => out(await get(`${SELECT} WHERE ${table}.id = ?`, [id]));
  const clean = (b) => {
    const v = {};
    for (const f of fields) if (b[f] !== undefined) v[f] = Array.isArray(b[f]) || (b[f] && typeof b[f] === 'object') ? JSON.stringify(b[f]) : b[f];
    return v;
  };
  router.get(base, async (req, res) => {
    try { res.json((await all(`${SELECT} ORDER BY ${order}`)).map(out)); } catch (e) { fail(res, e); }
  });
  router.get(`${base}/:id`, async (req, res) => {
    try { const r = await one(req.params.id); if (!r) return res.status(404).json({ error: 'Not found' }); res.json(r); } catch (e) { fail(res, e); }
  });
  router.post(base, async (req, res) => {
    try {
      for (const f of required) if (!String(req.body[f] ?? '').trim()) return res.status(400).json({ error: `${f} is required` });
      const v = clean(hooks.beforeCreate ? await hooks.beforeCreate(req.body) : req.body);
      const keys = Object.keys(v);
      const r = await run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, keys.map((k) => v[k]));
      if (hooks.afterCreate) await hooks.afterCreate(r.id, req.body);
      res.status(201).json(await one(r.id));
    } catch (e) { fail(res, e); }
  });
  router.put(`${base}/:id`, async (req, res) => {
    try {
      const cur = await get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]);
      if (!cur) return res.status(404).json({ error: 'Not found' });
      if (hooks.beforeUpdate) await hooks.beforeUpdate(cur, req.body);
      const v = clean(req.body);
      const keys = Object.keys(v);
      if (keys.length) await run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [...keys.map((k) => v[k]), req.params.id]);
      res.json(await one(req.params.id));
    } catch (e) { fail(res, e); }
  });
  router.delete(`${base}/:id`, async (req, res) => {
    try {
      const cur = await get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id]);
      if (cur && hooks.beforeDelete) await hooks.beforeDelete(cur);
      await run(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });
}

/* ── Content (creators) ─────────────────────────── */
const CONTENT_STAGES = ['Idea', 'Script', 'Production', 'Editing', 'Scheduled', 'Published'];
crud('/content', 'content_items',
  ['title', 'description', 'platforms', 'format', 'stage', 'publish_date', 'url', 'folder_path', 'cover_url', 'client_id', 'deal_amount', 'views', 'likes', 'comments', 'notes', 'position'],
  {
    select: 'SELECT content_items.*, c.full_name AS client_name, c.photo_url AS client_photo_url, c.avatar_icon AS client_avatar_icon FROM content_items LEFT JOIN clients c ON c.id = content_items.client_id',
    order: 'content_items.position, content_items.publish_date IS NULL, content_items.publish_date, content_items.id DESC',
    out: (r) => r && ({ ...r, platforms: parse(r.platforms) }),
    required: ['title'],
  });
router.put('/content-stages', async (req, res) => {
  // board moves: [{id, stage, position}]
  try {
    const moves = Array.isArray(req.body.moves) ? req.body.moves : [];
    transaction(() => { for (const m of moves) raw().prepare('UPDATE content_items SET stage = ?, position = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(CONTENT_STAGES.includes(m.stage) ? m.stage : 'Idea', m.position ?? 0, m.id); });
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

/* ── Products ─────────────────────────────────── */
crud('/products', 'products', ['name', 'sku', 'category', 'price', 'cost', 'stock', 'low_stock', 'image_url', 'folder_path', 'description', 'active'], {
  order: 'active DESC, name COLLATE NOCASE',
  out: (r) => r && ({ ...r, active: !!r.active }),
  required: ['name'],
});

/* ── Orders: stock follows the order (removed when created, returned when canceled/returned/deleted) ── */
const ORDER_OFF = ['Canceled', 'Returned'];
const orderTotal = (items, shipping = 0, discount = 0) => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0) + (Number(shipping) || 0) - (Number(discount) || 0);
const moveStock = (items, sign) => {
  const st = raw().prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
  for (const it of items) if (it.product_id) st.run(sign * (Number(it.qty) || 0), it.product_id);
};
const nextOrderNumber = async () => {
  const r = await get("SELECT COUNT(*) AS c FROM orders");
  return `CMD-${String((r?.c || 0) + 1).padStart(4, '0')}`;
};
crud('/orders', 'orders', ['number', 'client_id', 'customer_name', 'phone', 'address', 'channel', 'items', 'shipping', 'discount', 'status', 'date', 'notes'], {
  select: 'SELECT orders.*, c.full_name AS client_name, c.photo_url AS client_photo_url, c.avatar_icon AS client_avatar_icon FROM orders LEFT JOIN clients c ON c.id = orders.client_id',
  order: 'orders.date DESC, orders.id DESC',
  out: (r) => { if (!r) return r; const items = parse(r.items); return { ...r, items, total: Math.round(orderTotal(items, r.shipping, r.discount) * 1000) / 1000 }; },
  hooks: {
    beforeCreate: async (b) => ({ ...b, number: b.number || (await nextOrderNumber()), date: b.date || today(), status: b.status || 'New' }),
    afterCreate: async (id, b) => { if (!ORDER_OFF.includes(b.status || 'New')) moveStock(b.items || [], -1); },
    beforeUpdate: async (cur, b) => {
      const was = !ORDER_OFF.includes(cur.status); const oldItems = parse(cur.items);
      const status = b.status ?? cur.status; const now = !ORDER_OFF.includes(status); const newItems = b.items ?? oldItems;
      if (was) moveStock(oldItems, +1);
      if (now) moveStock(newItems, -1);
    },
    beforeDelete: async (cur) => { if (!ORDER_OFF.includes(cur.status)) moveStock(parse(cur.items), +1); },
  },
});

/* ── Purchases / expenses (a purchase linked to a product restocks it) ── */
crud('/expenses', 'expenses', ['title', 'supplier', 'category', 'amount', 'date', 'product_id', 'qty', 'notes'], {
  select: 'SELECT expenses.*, p.name AS product_name FROM expenses LEFT JOIN products p ON p.id = expenses.product_id',
  order: 'expenses.date DESC, expenses.id DESC',
  required: ['title'],
  hooks: {
    beforeCreate: async (b) => ({ ...b, date: b.date || today() }),
    afterCreate: async (id, b) => { if (b.product_id && b.qty) moveStock([{ product_id: b.product_id, qty: b.qty }], +1); },
    beforeUpdate: async (cur, b) => {
      if (cur.product_id && cur.qty) moveStock([{ product_id: cur.product_id, qty: cur.qty }], -1);
      const pid = b.product_id !== undefined ? b.product_id : cur.product_id; const q = b.qty !== undefined ? b.qty : cur.qty;
      if (pid && q) moveStock([{ product_id: pid, qty: q }], +1);
    },
    beforeDelete: async (cur) => { if (cur.product_id && cur.qty) moveStock([{ product_id: cur.product_id, qty: cur.qty }], -1); },
  },
});

/* ── Business summary for the dashboard ── */
router.get('/business/stats', async (req, res) => {
  try {
    const orders = (await all('SELECT * FROM orders')).map((o) => ({ ...o, items: parse(o.items) }));
    const live = orders.filter((o) => !ORDER_OFF.includes(o.status));
    const products = await all('SELECT * FROM products');
    const cost = Object.fromEntries(products.map((p) => [p.id, p.cost || 0]));
    const sales = live.reduce((s, o) => s + orderTotal(o.items, o.shipping, o.discount), 0);
    const cogs = live.reduce((s, o) => s + o.items.reduce((a, it) => a + (cost[it.product_id] || 0) * (Number(it.qty) || 0), 0), 0);
    const expenses = (await get('SELECT COALESCE(SUM(amount), 0) AS s FROM expenses')).s;
    const month = today().slice(0, 7);
    res.json({
      orders: orders.length, open: orders.filter((o) => ['New', 'Confirmed', 'Shipped'].includes(o.status)).length,
      sales, expenses, profit: sales - expenses, gross: sales - cogs,
      monthSales: live.filter((o) => String(o.date || '').startsWith(month)).reduce((s, o) => s + orderTotal(o.items, o.shipping, o.discount), 0),
      lowStock: products.filter((p) => p.active && p.stock <= (p.low_stock ?? 3)).map((p) => ({ id: p.id, name: p.name, stock: p.stock, image_url: p.image_url })),
    });
  } catch (e) { fail(res, e); }
});

module.exports = router;
