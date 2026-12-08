const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Helper function to update client status based on active projects
const updateClientStatus = async (clientId) => {
  try {
    // Check if client has any active projects
    const activeProjects = await all(
      'SELECT COUNT(*) as count FROM projects WHERE client_id = ? AND status = ?',
      [clientId, 'Active']
    );
    
    // Check total number of projects
    const allProjects = await all(
      'SELECT COUNT(*) as count FROM projects WHERE client_id = ?',
      [clientId]
    );
    
    // Check if client has only Inactive projects
    const inactiveProjects = await all(
      'SELECT COUNT(*) as count FROM projects WHERE client_id = ? AND status = ?',
      [clientId, 'Inactive']
    );
    
    const hasActiveProjects = activeProjects[0].count > 0;
    const totalProjects = allProjects[0].count;
    const inactiveProjectsCount = inactiveProjects[0].count;
    const currentStatus = (await get('SELECT status FROM clients WHERE id = ?', [clientId]))?.status;
    
    let newStatus = currentStatus;
    
    // If client has active projects, set to Active
    if (hasActiveProjects) {
      newStatus = 'Active';
    }
    // If client has NO projects at all, set to Potential
    else if (totalProjects === 0) {
      newStatus = 'Potential';
    }
    // If client has ONLY Inactive projects, set to Inactive
    else if (inactiveProjectsCount === totalProjects) {
      newStatus = 'Inactive';
    }
    // If client has projects with other statuses (Completed, Postponed, Canceled) but no Active, set to Archived
    else {
      newStatus = 'Archived';
    }
    
    // Update status if it changed
    if (newStatus !== currentStatus) {
      await run(
        'UPDATE clients SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [newStatus, clientId]
      );
    }
    
    return newStatus;
  } catch (error) {
    console.error('Error updating client status:', error);
    throw error;
  }
};

// Export the function for use in other modules
module.exports = {
  router,
  updateClientStatus
};

// Get all clients
router.get('/', async (req, res) => {
  try {
    const clients = await all(`
      SELECT c.*, COUNT(p.id) as project_count
      FROM clients c
      LEFT JOIN projects p ON c.id = p.client_id
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `);
    res.json(clients);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single client with projects
router.get('/:id', async (req, res) => {
  try {
    const client = await get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const projects = await all('SELECT * FROM projects WHERE client_id = ?', [req.params.id]);
    
    // Calculate stats
    const totalRevenue = projects.reduce((sum, p) => sum + (p.price || 0), 0);
    const activeProjects = projects.filter(p => p.status === 'Active').length;

    res.json({
      ...client,
      projects,
      stats: {
        totalRevenue,
        totalProjects: projects.length,
        activeProjects
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new client
router.post('/', async (req, res) => {
  try {
    const {
      full_name, company_name, phone, email, address, photo_url,
      status, folder_path, facebook, instagram, linkedin, twitter, tiktok, youtube, website, notes, tax_id
    } = req.body;
    const avatar_icon = req.body.avatar_icon === undefined ? 'user' : req.body.avatar_icon;
    if (!full_name || !String(full_name).trim()) return res.status(400).json({ error: 'full_name is required' });

    // Validate status - only allow Potential for new clients
    const allowedStatuses = ['Potential'];
    const clientStatus = status || 'Potential';

    if (!allowedStatuses.includes(clientStatus)) {
      return res.status(400).json({
        error: 'New clients can only be created with Potential status'
      });
    }

    const result = await run(
      `INSERT INTO clients (
        full_name, company_name, phone, email, address, photo_url,
        status, folder_path, facebook, instagram, linkedin, twitter, tiktok, youtube, website, notes, tax_id, avatar_icon
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [full_name, company_name, phone, email, address, photo_url,
       clientStatus, folder_path, facebook, instagram, linkedin, twitter, tiktok, youtube, website, notes, tax_id, avatar_icon]
    );

    const client = await get('SELECT * FROM clients WHERE id = ?', [result.id]);
    res.status(201).json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update client
router.put('/:id', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
    if (!cur) return res.status(404).json({ error: 'Client not found' });
    // partial update: fields that are not sent keep their current value
    const pick = (k) => (req.body[k] === undefined ? cur[k] : req.body[k]);
    const [full_name, company_name, phone, email, address, photo_url, folder_path, facebook, instagram, linkedin, twitter, tiktok, youtube, website, notes, tax_id, avatar_icon] =
      ['full_name', 'company_name', 'phone', 'email', 'address', 'photo_url', 'folder_path', 'facebook', 'instagram', 'linkedin', 'twitter', 'tiktok', 'youtube', 'website', 'notes', 'tax_id', 'avatar_icon'].map(pick);

    // Note: Status is not included in the update - it's fully automatic based on projects

    await run(
      `UPDATE clients SET
        full_name = ?, company_name = ?, phone = ?, email = ?, address = ?,
        photo_url = ?, folder_path = ?, facebook = ?, instagram = ?,
        linkedin = ?, twitter = ?, tiktok = ?, youtube = ?, website = ?, notes = ?, tax_id = ?, avatar_icon = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [full_name, company_name, phone, email, address, photo_url,
       folder_path, facebook, instagram, linkedin, twitter, tiktok, youtube, website, notes, tax_id, avatar_icon, req.params.id]
    );

    // Update client status automatically based on their projects
    await updateClientStatus(req.params.id);

    const client = await get('SELECT * FROM clients WHERE id = ?', [req.params.id]);

    res.json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete client and all related projects and tasks
router.delete('/:id', async (req, res) => {
  try {
    // Get all projects for this client
    const projects = await all('SELECT id FROM projects WHERE client_id = ?', [req.params.id]);
    
    // Delete all tasks for each project
    for (const project of projects) {
      await run('DELETE FROM tasks WHERE project_id = ?', [project.id]);
    }
    
    // Delete all projects for this client
    await run('DELETE FROM projects WHERE client_id = ?', [req.params.id]);
    
    // Finally, delete the client
    await run('DELETE FROM clients WHERE id = ?', [req.params.id]);
    
    res.json({ 
      message: 'Client and all related projects and tasks deleted successfully',
      deletedProjects: projects.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get client statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const projects = await all('SELECT * FROM projects WHERE client_id = ?', [req.params.id]);
    const payments = await all(
      `SELECT p.* FROM payments p
       JOIN projects pr ON p.project_id = pr.id
       WHERE pr.client_id = ?`,
      [req.params.id]
    );

    const totalRevenue = payments
      .filter(p => p.status === 'Received')
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingPayments = payments
      .filter(p => p.status === 'Pending')
      .reduce((sum, p) => sum + p.amount, 0);

    res.json({
      totalProjects: projects.length,
      activeProjects: projects.filter(p => p.status === 'Active').length,
      completedProjects: projects.filter(p => p.status === 'Completed').length,
      totalRevenue,
      pendingPayments
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
