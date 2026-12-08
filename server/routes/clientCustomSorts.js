const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Get all client custom sorts
router.get('/', async (req, res) => {
  try {
    const sorts = await all('SELECT * FROM client_custom_sorts ORDER BY created_at DESC');
    res.json({ data: sorts });
  } catch (error) {
    console.error('Error fetching client custom sorts:', error);
    res.status(500).json({ error: 'Failed to fetch client custom sorts' });
  }
});

// Get a single client custom sort
router.get('/:id', async (req, res) => {
  try {
    const sort = await get('SELECT * FROM client_custom_sorts WHERE id = ?', [req.params.id]);
    if (!sort) {
      return res.status(404).json({ error: 'Client custom sort not found' });
    }
    res.json({ data: sort });
  } catch (error) {
    console.error('Error fetching client custom sort:', error);
    res.status(500).json({ error: 'Failed to fetch client custom sort' });
  }
});

// Create a new client custom sort
router.post('/', async (req, res) => {
  try {
    const { name, client_order } = req.body;
    
    if (!name || !client_order) {
      return res.status(400).json({ error: 'Name and client_order are required' });
    }

    const clientOrderString = JSON.stringify(client_order);
    
    const result = await run(
      'INSERT INTO client_custom_sorts (name, client_order) VALUES (?, ?)',
      [name, clientOrderString]
    );

    const newSort = await get('SELECT * FROM client_custom_sorts WHERE id = ?', [result.id]);
    res.status(201).json({ data: newSort });
  } catch (error) {
    console.error('Error creating client custom sort:', error);
    res.status(500).json({ error: 'Failed to create client custom sort' });
  }
});

// Update a client custom sort
router.put('/:id', async (req, res) => {
  try {
    const { name, client_order } = req.body;
    
    const clientOrderString = JSON.stringify(client_order);
    
    await run(
      `UPDATE client_custom_sorts SET 
        name = ?, 
        client_order = ?, 
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, clientOrderString, req.params.id]
    );

    const updatedSort = await get('SELECT * FROM client_custom_sorts WHERE id = ?', [req.params.id]);
    res.json({ data: updatedSort });
  } catch (error) {
    console.error('Error updating client custom sort:', error);
    res.status(500).json({ error: 'Failed to update client custom sort' });
  }
});

// Delete a client custom sort
router.delete('/:id', async (req, res) => {
  try {
    await run('DELETE FROM client_custom_sorts WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting client custom sort:', error);
    res.status(500).json({ error: 'Failed to delete client custom sort' });
  }
});

module.exports = router;

