const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Get all custom sorts
router.get('/', async (req, res) => {
  try {
    const sorts = await all('SELECT * FROM custom_sorts ORDER BY created_at DESC');
    res.json({ data: sorts });
  } catch (error) {
    console.error('Error fetching custom sorts:', error);
    res.status(500).json({ error: 'Failed to fetch custom sorts' });
  }
});

// Get a single custom sort
router.get('/:id', async (req, res) => {
  try {
    const sort = await get('SELECT * FROM custom_sorts WHERE id = ?', [req.params.id]);
    if (!sort) {
      return res.status(404).json({ error: 'Custom sort not found' });
    }
    res.json({ data: sort });
  } catch (error) {
    console.error('Error fetching custom sort:', error);
    res.status(500).json({ error: 'Failed to fetch custom sort' });
  }
});

// Create a new custom sort
router.post('/', async (req, res) => {
  try {
    const { name, project_order } = req.body;
    
    if (!name || !project_order) {
      return res.status(400).json({ error: 'Name and project_order are required' });
    }

    const projectOrderString = JSON.stringify(project_order);
    
    const result = await run(
      'INSERT INTO custom_sorts (name, project_order) VALUES (?, ?)',
      [name, projectOrderString]
    );

    const newSort = await get('SELECT * FROM custom_sorts WHERE id = ?', [result.id]);
    res.status(201).json({ data: newSort });
  } catch (error) {
    console.error('Error creating custom sort:', error);
    res.status(500).json({ error: 'Failed to create custom sort' });
  }
});

// Update a custom sort
router.put('/:id', async (req, res) => {
  try {
    const { name, project_order } = req.body;
    
    const projectOrderString = JSON.stringify(project_order);
    
    await run(
      `UPDATE custom_sorts SET 
        name = ?, 
        project_order = ?, 
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, projectOrderString, req.params.id]
    );

    const updatedSort = await get('SELECT * FROM custom_sorts WHERE id = ?', [req.params.id]);
    res.json({ data: updatedSort });
  } catch (error) {
    console.error('Error updating custom sort:', error);
    res.status(500).json({ error: 'Failed to update custom sort' });
  }
});

// Delete a custom sort
router.delete('/:id', async (req, res) => {
  try {
    await run('DELETE FROM custom_sorts WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting custom sort:', error);
    res.status(500).json({ error: 'Failed to delete custom sort' });
  }
});

module.exports = router;

