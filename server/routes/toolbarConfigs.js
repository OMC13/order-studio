const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Get all toolbar configurations
router.get('/', async (req, res) => {
  try {
    const configs = await all('SELECT * FROM toolbar_configs ORDER BY created_at DESC');
    
    // Parse the config JSON
    const parsedConfigs = configs.map(row => ({
      ...row,
      config: JSON.parse(row.config)
    }));
    
    res.json(parsedConfigs);
  } catch (error) {
    console.error('Error fetching toolbar configs:', error);
    res.status(500).json({ error: 'Failed to fetch toolbar configs' });
  }
});

// Get a specific toolbar configuration
router.get('/:id', async (req, res) => {
  try {
    const config = await get('SELECT * FROM toolbar_configs WHERE id = ?', [req.params.id]);
    
    if (!config) {
      return res.status(404).json({ error: 'Toolbar config not found' });
    }
    
    res.json({
      ...config,
      config: JSON.parse(config.config)
    });
  } catch (error) {
    console.error('Error fetching toolbar config:', error);
    res.status(500).json({ error: 'Failed to fetch toolbar config' });
  }
});

// Create a new toolbar configuration
router.post('/', async (req, res) => {
  try {
    const { name, config } = req.body;
    
    if (!name || !config) {
      return res.status(400).json({ error: 'Name and config are required' });
    }
    
    const result = await run(
      'INSERT INTO toolbar_configs (name, config) VALUES (?, ?)',
      [name, JSON.stringify(config)]
    );
    
    const newConfig = await get('SELECT * FROM toolbar_configs WHERE id = ?', [result.id]);
    
    res.status(201).json({
      ...newConfig,
      config: JSON.parse(newConfig.config)
    });
  } catch (error) {
    console.error('Error creating toolbar config:', error);
    res.status(500).json({ error: 'Failed to create toolbar config' });
  }
});

// Update a toolbar configuration
router.put('/:id', async (req, res) => {
  try {
    const { name, config } = req.body;
    
    if (!name || !config) {
      return res.status(400).json({ error: 'Name and config are required' });
    }
    
    await run(
      `UPDATE toolbar_configs 
       SET name = ?, config = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, JSON.stringify(config), req.params.id]
    );
    
    const updatedConfig = await get('SELECT * FROM toolbar_configs WHERE id = ?', [req.params.id]);
    
    if (!updatedConfig) {
      return res.status(404).json({ error: 'Toolbar config not found' });
    }
    
    res.json({
      ...updatedConfig,
      config: JSON.parse(updatedConfig.config)
    });
  } catch (error) {
    console.error('Error updating toolbar config:', error);
    res.status(500).json({ error: 'Failed to update toolbar config' });
  }
});

// Delete a toolbar configuration
router.delete('/:id', async (req, res) => {
  try {
    await run('DELETE FROM toolbar_configs WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting toolbar config:', error);
    res.status(500).json({ error: 'Failed to delete toolbar config' });
  }
});

module.exports = router;

