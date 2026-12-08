const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');
const clientsRoutes = require('./clients');
const updateClientStatus = clientsRoutes.updateClientStatus;

// Get all projects (2 queries total, progress computed in JS)
router.get('/', async (req, res) => {
  try {
    const projects = await all(`
      SELECT p.*, c.full_name as client_name, c.company_name, c.photo_url as client_photo_url, c.avatar_icon as client_avatar_icon
      FROM projects p LEFT JOIN clients c ON p.client_id = c.id
      ORDER BY p.created_at DESC`);
    const tasks = await all('SELECT * FROM tasks ORDER BY due_date');
    const byProject = new Map();
    for (const t of tasks) { if (!byProject.has(t.project_id)) byProject.set(t.project_id, []); byProject.get(t.project_id).push(t); }
    res.json(projects.map((project) => {
      const list = byProject.get(project.id) || [];
      const completedTasks = list.filter((t) => t.completed).length;
      return { ...project, tasks: list, progress: list.length ? Math.round((completedTasks / list.length) * 100) : 0, completedTasks, totalTasks: list.length };
    }));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single project with tasks
router.get('/:id', async (req, res) => {
  try {
    const project = await get(`
      SELECT p.*, c.full_name as client_name, c.company_name, c.photo_url as client_photo_url, c.avatar_icon as client_avatar_icon
      FROM projects p
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE p.id = ?
    `, [req.params.id]);

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const tasks = await all('SELECT * FROM tasks WHERE project_id = ? ORDER BY due_date', [req.params.id]);
    const payments = await all('SELECT * FROM payments WHERE project_id = ?', [req.params.id]);

    // Calculate progress
    const completedTasks = tasks.filter(t => t.completed).length;
    const progress = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

    res.json({
      ...project,
      tasks,
      payments,
      progress,
      completedTasks,
      totalTasks: tasks.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new project
router.post('/', async (req, res) => {
  try {
    const {
      client_id, title, description, type, price,
      start_date, deadline, status, image_url, notes, priority, folder_path
    } = req.body;

    // Check if client exists
    const client = await get('SELECT id FROM clients WHERE id = ?', [client_id]);
    
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const result = await run(
      `INSERT INTO projects (
        client_id, title, description, type, price,
        start_date, deadline, status, image_url, notes, priority, folder_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [client_id, title, description, type, price || 0,
       start_date, deadline, status || 'Inactive', image_url, notes, priority || 'Medium', folder_path || null]
    );

    const project = await get('SELECT * FROM projects WHERE id = ?', [result.id]);
    
    // Always update client status after creating a project
    // This ensures client becomes Inactive if they get their first Inactive project
    await updateClientStatus(client_id);
    
    res.status(201).json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update project
router.put('/:id', async (req, res) => {
  try {
    // partial update: keep current values for fields that are not sent
    const existing = await get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Project not found' });
    for (const [k, v] of Object.entries(existing)) if (req.body[k] === undefined) req.body[k] = v;
    const { status } = req.body;

    // Validate status changes based on task state
    if (status === 'Inactive') {
      // Inactive can only be set on projects without tasks
      const allTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ?',
        [req.params.id]
      );
      
      if (allTasks && allTasks.count > 0) {
        return res.status(400).json({
          error: 'Cannot set status to Inactive for projects with tasks. Projects automatically become Inactive when all tasks are deleted.'
        });
      }
    } else if (status === 'Active') {
      // Active requires incomplete tasks
      const incompleteTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND completed = 0',
        [req.params.id]
      );

      if (!incompleteTasks || incompleteTasks.count === 0) {
        return res.status(400).json({
          error: 'Cannot mark project as Active without incomplete tasks. Please ensure the project has active tasks.'
        });
      }
    } else if (status === 'Completed') {
      // Completed requires all tasks to be completed
      const unfinishedTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND completed = 0',
        [req.params.id]
      );

      if (unfinishedTasks && unfinishedTasks.count > 0) {
        return res.status(400).json({
          error: 'Cannot mark project as Completed with unfinished tasks'
        });
      }
      
      // Also check that project has at least one task
      const allTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ?',
        [req.params.id]
      );
      
      if (!allTasks || allTasks.count === 0) {
        return res.status(400).json({
          error: 'Cannot mark project as Completed without any tasks'
        });
      }
    }
    // Postponed and Canceled can always be set (manual overrides)

    // Get current project status before update
    const currentProject = await get('SELECT status, client_id FROM projects WHERE id = ?', [req.params.id]);
    if (!currentProject) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const {
      client_id, title, description, type, price,
      start_date, deadline, image_url, notes, priority, folder_path
    } = req.body;

    await run(
      `UPDATE projects SET
        client_id = ?, title = ?, description = ?, type = ?, price = ?,
        start_date = ?, deadline = ?, status = ?, image_url = ?, notes = ?, priority = ?, folder_path = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [client_id, title, description, type, price,
       start_date, deadline, status, image_url, notes, priority || 'Medium', folder_path || null, req.params.id]
    );

    const project = await get('SELECT * FROM projects WHERE id = ?', [req.params.id]);

    // Update client status if project status changed OR client ownership changed
    const statusChanged = currentProject.status !== status;
    const clientChanged = currentProject.client_id !== client_id;
    
    if (statusChanged || clientChanged) {
      // If client ownership changed, update both old and new client status
      if (clientChanged) {
        await updateClientStatus(currentProject.client_id); // Update old client
        await updateClientStatus(client_id); // Update new client
      } else {
        // If only status changed, update current client
        await updateClientStatus(client_id);
      }
    }

    res.json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update project status only
router.patch('/:id/status', async (req, res) => {
  try {
    const projectId = req.params.id;
    const { status } = req.body;
    
    // Get current project to check client_id
    const currentProject = await get('SELECT client_id, status as current_status FROM projects WHERE id = ?', [projectId]);
    if (!currentProject) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Validate status changes based on task state
    if (status === 'Inactive') {
      // Inactive can only be set on projects without tasks
      const allTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ?',
        [projectId]
      );
      
      if (allTasks && allTasks.count > 0) {
        return res.status(400).json({
          error: 'Cannot set status to Inactive for projects with tasks. Projects automatically become Inactive when all tasks are deleted.'
        });
      }
    } else if (status === 'Active') {
      // Active requires incomplete tasks
      const incompleteTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND completed = 0',
        [projectId]
      );
      
      if (!incompleteTasks || incompleteTasks.count === 0) {
        return res.status(400).json({ 
          error: 'Cannot mark project as Active without incomplete tasks. Please ensure the project has active tasks.' 
        });
      }
    } else if (status === 'Completed') {
      // Completed requires all tasks to be completed
      const unfinishedTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND completed = 0',
        [projectId]
      );
      
      if (unfinishedTasks && unfinishedTasks.count > 0) {
        return res.status(400).json({ 
          error: 'Cannot mark project as Completed with unfinished tasks' 
        });
      }
      
      // Also check that project has at least one task
      const allTasks = await get(
        'SELECT COUNT(*) as count FROM tasks WHERE project_id = ?',
        [projectId]
      );
      
      if (!allTasks || allTasks.count === 0) {
        return res.status(400).json({
          error: 'Cannot mark project as Completed without any tasks'
        });
      }
    }
    // Postponed and Canceled can always be set (manual overrides)

    await run(
      'UPDATE projects SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, projectId]
    );
    
    const project = await get('SELECT * FROM projects WHERE id = ?', [projectId]);
    
    // Always update client status if project status changed
    // This ensures client status reflects current project states (e.g., all Inactive)
    if (currentProject.current_status !== status) {
      await updateClientStatus(currentProject.client_id);
    }
    
    res.json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete project and all its tasks
router.delete('/:id', async (req, res) => {
  try {
    // First get the project to check client_id
    const project = await get('SELECT client_id, status FROM projects WHERE id = ?', [req.params.id]);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    
    // First delete all tasks associated with this project
    await run('DELETE FROM tasks WHERE project_id = ?', [req.params.id]);
    
    // Then delete the project itself
    await run('DELETE FROM projects WHERE id = ?', [req.params.id]);
    
    // Always update the client's status after deleting a project
    // This ensures the client becomes Potential if all projects are deleted
    await updateClientStatus(project.client_id);
    
    res.json({ message: 'Project and all associated tasks deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get projects by status
router.get('/status/:status', async (req, res) => {
  try {
    const projects = await all(`
      SELECT p.*, c.full_name as client_name, c.company_name
      FROM projects p
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE p.status = ?
      ORDER BY p.deadline
    `, [req.params.status]);
    res.json(projects);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
