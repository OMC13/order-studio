// Trello-style boards → lists → cards
const express = require('express');
const router = express.Router();
const { run, get, all, transaction, raw } = require('../database/db');
const tasksRoutes = require('./tasks');

const DONE_RE = /^(done|terminé|termine|fini|منجز|مكتمل|delivered|livré|completed)$/i;

// Keep a board that is linked to a project in sync with that project's tasks:
// one card per task, cards of completed tasks live in the board's "done" list.
async function syncBoard(boardId) {
  const board = await get('SELECT * FROM boards WHERE id = ?', [boardId]);
  if (!board || !board.project_id) return;
  let lists = await all('SELECT * FROM board_lists WHERE board_id = ? ORDER BY position, id', [boardId]);
  if (!lists.length) {
    ['To do', 'Doing', 'Done'].forEach((t, i) => raw().prepare('INSERT INTO board_lists (board_id, title, position, is_done) VALUES (?, ?, ?, ?)').run(boardId, t, i, i === 2 ? 1 : 0));
    lists = await all('SELECT * FROM board_lists WHERE board_id = ? ORDER BY position, id', [boardId]);
  }
  let done = lists.find((l) => l.is_done) || lists.find((l) => DONE_RE.test(l.title.trim())) || (lists.length > 1 ? lists[lists.length - 1] : null);
  if (done && !done.is_done) { await run('UPDATE board_lists SET is_done = 1 WHERE id = ?', [done.id]); done.is_done = 1; }
  const open = lists.find((l) => !l.is_done) || lists[0];
  const listIds = lists.map((l) => l.id);
  const tasks = await all('SELECT * FROM tasks WHERE project_id = ?', [board.project_id]);
  const T = new Map(tasks.map((t) => [t.id, t]));
  const cards = await all(`SELECT * FROM board_cards WHERE list_id IN (${listIds.map(() => '?').join(',')})`, listIds);
  const linked = new Map(cards.filter((c) => c.task_id).map((c) => [c.task_id, c]));
  transaction(() => {
    const d = raw();
    const maxPos = (lid) => d.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM board_cards WHERE list_id = ?').get(lid).p;
    for (const c of cards) if (c.task_id && !T.has(c.task_id)) d.prepare('DELETE FROM board_cards WHERE id = ?').run(c.id);
    for (const t of tasks) {
      const target = t.completed && done ? done.id : open.id;
      const c = linked.get(t.id);
      if (!c) {
        d.prepare('INSERT INTO board_cards (list_id, title, description, due_date, done, task_id, position) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(target, t.title, t.description || '', t.due_date || null, t.completed ? 1 : 0, t.id, maxPos(target));
        continue;
      }
      const inDone = done && c.list_id === done.id;
      let listId = c.list_id; let pos = c.position;
      if (t.completed && done && !inDone) { listId = done.id; pos = maxPos(done.id); }
      if (!t.completed && inDone) { listId = open.id; pos = -1 - Date.now() % 100000; }
      d.prepare('UPDATE board_cards SET title = ?, description = ?, due_date = ?, done = ?, list_id = ?, position = ? WHERE id = ?')
        .run(t.title, t.description || '', t.due_date || null, t.completed ? 1 : 0, listId, pos, c.id);
    }
  });
}

// Apply a card's done-state to its task; returns an error message instead of throwing
async function pushTaskState(card, completed) {
  if (!card?.task_id) return null;
  try { await tasksRoutes.setTaskCompleted(card.task_id, completed); return null; } catch (e) { return e.message; }
}

const parse = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };
const cardOut = (c) => ({ ...c, labels: parse(c.labels), checklist: parse(c.checklist), done: !!c.done });

/* ── Boards ─────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const boards = await all(`
      SELECT b.*, p.title AS project_title, p.image_url AS project_cover,
        (SELECT COUNT(*) FROM board_lists l WHERE l.board_id = b.id) AS list_count,
        (SELECT COUNT(*) FROM board_cards c JOIN board_lists l ON l.id = c.list_id WHERE l.board_id = b.id) AS card_count,
        (SELECT COUNT(*) FROM board_cards c JOIN board_lists l ON l.id = c.list_id WHERE l.board_id = b.id AND c.done = 1) AS done_count
      FROM boards b LEFT JOIN projects p ON p.id = b.project_id
      ORDER BY b.starred DESC, b.position, b.updated_at DESC`);
    res.json(boards.map((b) => ({ ...b, starred: !!b.starred })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { title, description = '', color = 'indigo', project_id = null, lists, use_cover = true } = req.body;
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Title is required' });
    const id = transaction(() => {
      const d = raw();
      const r = d.prepare('INSERT INTO boards (title, description, color, project_id, use_cover) VALUES (?, ?, ?, ?, ?)').run(String(title).trim(), description, color, project_id || null, use_cover === false ? 0 : 1);
      const boardId = Number(r.lastInsertRowid);
      (Array.isArray(lists) ? lists : []).forEach((t, i) => d.prepare('INSERT INTO board_lists (board_id, title, position) VALUES (?, ?, ?)').run(boardId, String(t), i));
      return boardId;
    });
    res.status(201).json(await get('SELECT * FROM boards WHERE id = ?', [id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    await syncBoard(req.params.id);
    const board = await get('SELECT b.*, p.title AS project_title, p.status AS project_status, p.image_url AS project_cover FROM boards b LEFT JOIN projects p ON p.id = b.project_id WHERE b.id = ?', [req.params.id]);
    if (!board) return res.status(404).json({ error: 'Board not found' });
    const lists = await all('SELECT * FROM board_lists WHERE board_id = ? ORDER BY position, id', [req.params.id]);
    const cards = await all(`SELECT c.*, cl.full_name AS client_name, cl.photo_url AS client_photo_url, cl.avatar_icon AS client_avatar_icon, t.priority AS task_priority FROM board_cards c
      JOIN board_lists l ON l.id = c.list_id LEFT JOIN clients cl ON cl.id = c.client_id LEFT JOIN tasks t ON t.id = c.task_id
      WHERE l.board_id = ? ORDER BY c.position, c.id`, [req.params.id]);
    res.json({ ...board, starred: !!board.starred, lists: lists.map((l) => ({ ...l, is_done: !!l.is_done, cards: cards.filter((c) => c.list_id === l.id).map(cardOut) })) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM boards WHERE id = ?', [req.params.id]);
    if (!cur) return res.status(404).json({ error: 'Board not found' });
    const b = { ...cur, ...req.body };
    await run('UPDATE boards SET title = ?, description = ?, color = ?, project_id = ?, starred = ?, use_cover = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [b.title, b.description, b.color, b.project_id || null, b.starred ? 1 : 0, b.use_cover === false || b.use_cover === 0 ? 0 : 1, req.params.id]);
    res.json(await get('SELECT * FROM boards WHERE id = ?', [req.params.id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try { await run('DELETE FROM boards WHERE id = ?', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// Save the whole arrangement after a drag: [{ id: listId, cards: [cardId, ...] }, ...]
router.put('/:id/layout', async (req, res) => {
  try {
    const lists = Array.isArray(req.body.lists) ? req.body.lists : [];
    const before = new Map((await all('SELECT c.id, c.task_id, c.list_id FROM board_cards c JOIN board_lists l ON l.id = c.list_id WHERE l.board_id = ?', [req.params.id])).map((c) => [c.id, c]));
    const doneIds = new Set((await all('SELECT id FROM board_lists WHERE board_id = ? AND is_done = 1', [req.params.id])).map((l) => l.id));
    transaction(() => {
      const d = raw();
      const own = new Set(d.prepare('SELECT id FROM board_lists WHERE board_id = ?').all(req.params.id).map((l) => l.id));
      const setList = d.prepare('UPDATE board_lists SET position = ? WHERE id = ?');
      const setCard = d.prepare('UPDATE board_cards SET list_id = ?, position = ? WHERE id = ?');
      lists.forEach((l, i) => {
        if (!own.has(Number(l.id))) return;
        setList.run(i, Number(l.id));
        (l.cards || []).forEach((cid, j) => setCard.run(Number(l.id), j, Number(cid)));
      });
      d.prepare('UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.id);
    });
    // cards moved in/out of the done list complete / reopen their task
    const errors = [];
    for (const l of lists) for (const cid of l.cards || []) {
      const c = before.get(Number(cid));
      if (!c || !c.task_id || c.list_id === Number(l.id)) continue;
      const wasDone = doneIds.has(c.list_id); const isDone = doneIds.has(Number(l.id));
      if (wasDone !== isDone) { const err = await pushTaskState(c, isDone); if (err) errors.push(err); else await run('UPDATE board_cards SET done = ? WHERE id = ?', [isDone ? 1 : 0, c.id]); }
    }
    if (errors.length) await syncBoard(req.params.id);
    res.json({ ok: !errors.length, errors });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ── Lists ──────────────────────────────── */
router.post('/:id/lists', async (req, res) => {
  try {
    const pos = (await get('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM board_lists WHERE board_id = ?', [req.params.id])).p;
    const r = await run('INSERT INTO board_lists (board_id, title, position) VALUES (?, ?, ?)', [req.params.id, String(req.body.title || 'List'), pos]);
    res.status(201).json({ ...(await get('SELECT * FROM board_lists WHERE id = ?', [r.id])), cards: [] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.put('/lists/:listId', async (req, res) => {
  try {
    const l = await get('SELECT * FROM board_lists WHERE id = ?', [req.params.listId]);
    if (!l) return res.status(404).json({ error: 'List not found' });
    if (req.body.title !== undefined) await run('UPDATE board_lists SET title = ? WHERE id = ?', [String(req.body.title || ''), l.id]);
    if (req.body.is_done !== undefined) {
      if (req.body.is_done) await run('UPDATE board_lists SET is_done = 0 WHERE board_id = ?', [l.board_id]);
      await run('UPDATE board_lists SET is_done = ? WHERE id = ?', [req.body.is_done ? 1 : 0, l.id]);
      // re-apply task states for linked cards
      const board = await get('SELECT project_id FROM boards WHERE id = ?', [l.board_id]);
      if (board?.project_id) {
        const cards = await all('SELECT c.* FROM board_cards c JOIN board_lists bl ON bl.id = c.list_id WHERE bl.board_id = ? AND c.task_id IS NOT NULL', [l.board_id]);
        const doneList = await get('SELECT id FROM board_lists WHERE board_id = ? AND is_done = 1', [l.board_id]);
        for (const c of cards) await pushTaskState(c, !!doneList && c.list_id === doneList.id);
      }
    }
    res.json({ ok: true });
  }
  catch (e) { res.status(500).json({ error: e.message }); }
});
router.delete('/lists/:listId', async (req, res) => {
  try { await run('DELETE FROM board_lists WHERE id = ?', [req.params.listId]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

/* ── Cards ──────────────────────────────── */
router.post('/lists/:listId/cards', async (req, res) => {
  try {
    const top = req.body.top === true;
    const pos = top ? ((await get('SELECT COALESCE(MIN(position), 1) - 1 AS p FROM board_cards WHERE list_id = ?', [req.params.listId])).p)
      : ((await get('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM board_cards WHERE list_id = ?', [req.params.listId])).p);
    const title = String(req.body.title || '').trim() || 'Card';
    const list = await get('SELECT l.*, b.project_id, p.status AS project_status FROM board_lists l JOIN boards b ON b.id = l.board_id LEFT JOIN projects p ON p.id = b.project_id WHERE l.id = ?', [req.params.listId]);
    let taskId = null;
    if (list?.project_id) {
      if (['Postponed', 'Canceled'].includes(list.project_status)) return res.status(400).json({ error: `Cannot add tasks to a ${list.project_status.toLowerCase()} project` });
      const t = await run("INSERT INTO tasks (project_id, title, priority, completed) VALUES (?, ?, 'Medium', ?)", [list.project_id, title, list.is_done ? 1 : 0]);
      taskId = t.id;
      await tasksRoutes.recomputeProject(list.project_id);
    }
    const r = await run('INSERT INTO board_cards (list_id, title, position, task_id, done) VALUES (?, ?, ?, ?, ?)', [req.params.listId, title, pos, taskId, list?.is_done && taskId ? 1 : 0]);
    res.status(201).json(cardOut(await get('SELECT c.*, t.priority AS task_priority FROM board_cards c LEFT JOIN tasks t ON t.id = c.task_id WHERE c.id = ?', [r.id])));
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.put('/cards/:cardId', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM board_cards WHERE id = ?', [req.params.cardId]);
    if (!cur) return res.status(404).json({ error: 'Card not found' });
    const b = req.body;
    const v = {
      title: b.title ?? cur.title, description: b.description ?? cur.description,
      labels: b.labels ? JSON.stringify(b.labels) : cur.labels, checklist: b.checklist ? JSON.stringify(b.checklist) : cur.checklist,
      due_date: b.due_date === undefined ? cur.due_date : (b.due_date || null), cover: b.cover === undefined ? cur.cover : (b.cover || null),
      client_id: b.client_id === undefined ? cur.client_id : (b.client_id || null), done: b.done === undefined ? cur.done : (b.done ? 1 : 0),
    };
    await run(`UPDATE board_cards SET title = ?, description = ?, labels = ?, checklist = ?, due_date = ?, cover = ?, client_id = ?, done = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [v.title, v.description, v.labels, v.checklist, v.due_date, v.cover, v.client_id, v.done, req.params.cardId]);
    if (cur.task_id) {
      await run('UPDATE tasks SET title = ?, description = ?, due_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [v.title, v.description || '', v.due_date, cur.task_id]);
      if (b.done !== undefined && !!b.done !== !!cur.done) {
        const err = await pushTaskState(cur, !!b.done);
        if (err) { await run('UPDATE board_cards SET done = ? WHERE id = ?', [cur.done, cur.id]); return res.status(400).json({ error: err }); }
        // move the card to/from the done list
        const l = await get('SELECT board_id FROM board_lists WHERE id = ?', [cur.list_id]);
        await syncBoard(l.board_id);
      }
    }
    const c = await get('SELECT c.*, cl.full_name AS client_name, cl.photo_url AS client_photo_url, cl.avatar_icon AS client_avatar_icon, t.priority AS task_priority FROM board_cards c LEFT JOIN clients cl ON cl.id = c.client_id LEFT JOIN tasks t ON t.id = c.task_id WHERE c.id = ?', [req.params.cardId]);
    res.json(cardOut(c));
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.delete('/cards/:cardId', async (req, res) => {
  try {
    const c = await get('SELECT * FROM board_cards WHERE id = ?', [req.params.cardId]);
    await run('DELETE FROM board_cards WHERE id = ?', [req.params.cardId]);
    if (c?.task_id) {
      const t = await get('SELECT project_id FROM tasks WHERE id = ?', [c.task_id]);
      await run('DELETE FROM tasks WHERE id = ?', [c.task_id]);
      if (t) await tasksRoutes.recomputeProject(t.project_id);
    }
    res.json({ ok: true });
  }
  catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
module.exports.syncBoard = syncBoard;
