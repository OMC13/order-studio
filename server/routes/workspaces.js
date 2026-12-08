const express = require('express');
const router = express.Router();
const db = require('../database/db');
const ws = require('../workspaces');

const err = (res, e) => res.status(e.status || 500).json({ error: e.message });

router.get('/', (req, res) => res.json(ws.read()));
router.post('/', (req, res) => { try { res.status(201).json(ws.create(req.body || {})); } catch (e) { err(res, e); } });
router.put('/order', (req, res) => { try { res.json(ws.reorder(req.body.ids || [])); } catch (e) { err(res, e); } });
router.put('/:id', (req, res) => { try { res.json(ws.update(req.params.id, req.body || {})); } catch (e) { err(res, e); } });

// switch: close the current database and open the workspace's one
router.post('/:id/activate', async (req, res) => {
  try {
    const r = ws.setActive(req.params.id);
    db.close();
    db.setPath(ws.dbPathOf(r.active));
    await db.initialize();
    res.json(r);
  } catch (e) { err(res, e); }
});
router.delete('/:id', async (req, res) => {
  try {
    const wasActive = ws.read().active === req.params.id;
    if (wasActive) db.close();
    const r = ws.remove(req.params.id);
    if (wasActive) { db.setPath(ws.dbPathOf(r.active)); await db.initialize(); }
    res.json(r);
  } catch (e) { err(res, e); }
});

module.exports = router;
