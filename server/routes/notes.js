const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

const parse = (s, fb = []) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : fb; } catch { return fb; } };

// Attach names / photos to each tag so the UI can show them directly
async function resolveTags(notes) {
  const [clients, projects, tasks] = await Promise.all([
    all('SELECT id, full_name, company_name, photo_url, avatar_icon FROM clients'),
    all('SELECT p.id, p.title, p.client_id, c.full_name as client_name, c.photo_url as client_photo_url, c.avatar_icon as client_avatar_icon FROM projects p LEFT JOIN clients c ON c.id = p.client_id'),
    all('SELECT t.id, t.title, t.completed, t.project_id, p.title as project_title FROM tasks t LEFT JOIN projects p ON p.id = t.project_id'),
  ]);
  const C = new Map(clients.map((x) => [x.id, x]));
  const P = new Map(projects.map((x) => [x.id, x]));
  const T = new Map(tasks.map((x) => [x.id, x]));
  return notes.map((n) => {
    const tags = parse(n.tags).map((tag) => {
      if (tag.kind === 'client' && C.has(tag.id)) { const c = C.get(tag.id); return { ...tag, label: c.full_name, sub: c.company_name, photo: c.photo_url, icon: c.avatar_icon }; }
      if (tag.kind === 'project' && P.has(tag.id)) { const p = P.get(tag.id); return { ...tag, label: p.title, sub: p.client_name, photo: p.client_photo_url, icon: p.client_avatar_icon, client_id: p.client_id }; }
      if (tag.kind === 'task' && T.has(tag.id)) { const t = T.get(tag.id); return { ...tag, label: t.title, sub: t.project_title, done: !!t.completed }; }
      return null; // the tagged item was deleted
    }).filter(Boolean);
    return { ...n, important: !!n.important, pinned: !!n.pinned, tags };
  });
}

router.get('/', async (req, res) => {
  try {
    const notes = await all('SELECT * FROM notes ORDER BY pinned DESC, important DESC, updated_at DESC, id DESC');
    res.json(await resolveTags(notes));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { content = '', color = 'default', important = false, pinned = false, tags = [] } = req.body;
    const r = await run('INSERT INTO notes (content, color, important, pinned, tags) VALUES (?, ?, ?, ?, ?)',
      [String(content), color, important ? 1 : 0, pinned ? 1 : 0, JSON.stringify(tags.map((t) => ({ kind: t.kind, id: Number(t.id) })))]);
    const [note] = await resolveTags([await get('SELECT * FROM notes WHERE id = ?', [r.id])]);
    res.status(201).json(note);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM notes WHERE id = ?', [req.params.id]);
    if (!cur) return res.status(404).json({ error: 'Note not found' });
    const b = req.body;
    const next = {
      content: b.content ?? cur.content,
      color: b.color ?? cur.color,
      important: b.important === undefined ? cur.important : (b.important ? 1 : 0),
      pinned: b.pinned === undefined ? cur.pinned : (b.pinned ? 1 : 0),
      tags: b.tags === undefined ? cur.tags : JSON.stringify(b.tags.map((t) => ({ kind: t.kind, id: Number(t.id) }))),
    };
    await run('UPDATE notes SET content = ?, color = ?, important = ?, pinned = ?, tags = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [next.content, next.color, next.important, next.pinned, next.tags, req.params.id]);
    const [note] = await resolveTags([await get('SELECT * FROM notes WHERE id = ?', [req.params.id])]);
    res.json(note);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try { await run('DELETE FROM notes WHERE id = ?', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
