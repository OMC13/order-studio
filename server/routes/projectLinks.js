const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Get all links for a project
router.get('/project/:projectId', async (req, res) => {
  try {
    const links = await all(
      'SELECT * FROM project_links WHERE project_id = ? ORDER BY created_at DESC',
      [req.params.projectId]
    );
    res.json(links);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new link
router.post('/', async (req, res) => {
  try {
    const { project_id, name, url } = req.body;
    
    const result = await run(
      'INSERT INTO project_links (project_id, name, url) VALUES (?, ?, ?)',
      [project_id, name, url]
    );
    
    const link = await get('SELECT * FROM project_links WHERE id = ?', [result.id]);
    res.status(201).json(link);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update link
router.put('/:id', async (req, res) => {
  try {
    const { name, url } = req.body;
    
    await run(
      'UPDATE project_links SET name = ?, url = ? WHERE id = ?',
      [name, url, req.params.id]
    );
    
    const link = await get('SELECT * FROM project_links WHERE id = ?', [req.params.id]);
    res.json(link);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete link
router.delete('/:id', async (req, res) => {
  try {
    await run('DELETE FROM project_links WHERE id = ?', [req.params.id]);
    res.json({ message: 'Link deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
