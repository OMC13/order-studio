const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');
const clientsRoutes = require('./clients');
const updateClientStatus = clientsRoutes.updateClientStatus;

// Get all tasks with project and client info
router.get('/', async (req, res) => {
  try {
    const tasks = await all(`
      SELECT t.*, 
             p.title as project_title, p.status as project_status,
             c.full_name as client_name, c.company_name
      FROM tasks t
      LEFT JOIN projects p ON t.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      ORDER BY t.due_date, t.completed
    `);
    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get tasks by project
router.get('/project/:projectId', async (req, res) => {
  try {
    const tasks = await all(
      'SELECT * FROM tasks WHERE project_id = ? ORDER BY due_date',
      [req.params.projectId]
    );
    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single task
router.get('/:id', async (req, res) => {
  try {
    const task = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new task
router.post('/', async (req, res) => {
  try {
    const { project_id, title, description, due_date, priority } = req.body;

    // Check if project exists
    const project = await get('SELECT status, client_id FROM projects WHERE id = ?', [project_id]);

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (['Canceled', 'Postponed'].includes(project.status)) {
      return res.status(400).json({
        error: `Cannot add tasks to a ${project.status.toLowerCase()} project`
      });
    }

    const result = await run(
      `INSERT INTO tasks (project_id, title, description, due_date, priority)
       VALUES (?, ?, ?, ?, ?)`,
      [project_id, title, description, due_date, priority || 'Medium']
    );

    const task = await get('SELECT * FROM tasks WHERE id = ?', [result.id]);

    // If project is Inactive or Completed, automatically change it to Active since we're adding a new task
    if (['Inactive', 'Completed'].includes(project.status)) {
      await run(
        "UPDATE projects SET status = 'Active', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [project_id]
      );
      // Update client status since project became active
      await updateClientStatus(project.client_id);
    } else if (project.status === 'Active') {
      // If already active, just update client status
      await updateClientStatus(project.client_id);
    }

    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update task
router.put('/:id', async (req, res) => {
  try {
    const cur = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!cur) return res.status(404).json({ error: 'Task not found' });
    const pick = (k) => (req.body[k] === undefined ? cur[k] : req.body[k]);
    await run(
      `UPDATE tasks SET title = ?, description = ?, due_date = ?, priority = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [pick('title'), pick('description'), pick('due_date') || null, pick('priority') || 'Medium', req.params.id]
    );
    let task = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (req.body.completed !== undefined && !!req.body.completed !== !!cur.completed) task = await setTaskCompleted(req.params.id, !!req.body.completed);
    res.json(task);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

// Set a task done / not done and keep the project + client statuses right.
// Used by the toggle endpoint, task edits and Kanban boards.
async function setTaskCompleted(taskId, completed) {
  const task = await get('SELECT * FROM tasks WHERE id = ?', [taskId]);
  if (!task) { const e = new Error('Task not found'); e.status = 404; throw e; }
  const project = await get('SELECT status, client_id FROM projects WHERE id = ?', [task.project_id]);
  if (['Canceled', 'Postponed'].includes(project?.status)) {
    const e = new Error(`Cannot modify tasks in a ${project.status.toLowerCase()} project`); e.status = 400; throw e;
  }
  const value = completed ? 1 : 0;
  if (task.completed !== value) await run('UPDATE tasks SET completed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [value, taskId]);
  if (project) {
    let changed = false;
    if (value && project.status === 'Active') {
      const remaining = await get('SELECT COUNT(*) as cnt FROM tasks WHERE project_id = ? AND completed = 0', [task.project_id]);
      if (remaining && remaining.cnt === 0) { await run("UPDATE projects SET status = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [task.project_id]); changed = true; }
    } else if (!value && ['Completed', 'Inactive'].includes(project.status)) {
      await run("UPDATE projects SET status = 'Active', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [task.project_id]); changed = true;
    }
    if (changed) await updateClientStatus(project.client_id);
  }
  return get('SELECT * FROM tasks WHERE id = ?', [taskId]);
}

router.patch('/:id/toggle', async (req, res) => {
  try {
    const task = await get('SELECT completed FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json(await setTaskCompleted(req.params.id, !task.completed));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

// Delete task
router.delete('/:id', async (req, res) => {
  try {
    // First get the task to check its project status
    const task = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Check if project is in a state that allows task deletion
    const project = await get('SELECT status, client_id FROM projects WHERE id = ?', [task.project_id]);
    if (['Canceled', 'Postponed'].includes(project?.status)) {
      return res.status(400).json({
        error: `Cannot delete tasks from a ${project.status.toLowerCase()} project`
      });
    }

    // Proceed with deletion if project is active or completed
    await run('DELETE FROM tasks WHERE id = ?', [req.params.id]);

    // Check if project needs status update after task deletion
    if (project && project.status === 'Active') {
      // Check for any remaining tasks (both complete and incomplete)
      const allRemainingTasks = await get(
        'SELECT COUNT(*) as cnt FROM tasks WHERE project_id = ?',
        [task.project_id]
      );
      
      // Check for remaining incomplete tasks
      const remainingIncompleteTasks = await get(
        'SELECT COUNT(*) as cnt FROM tasks WHERE project_id = ? AND completed = 0',
        [task.project_id]
      );

      // If no tasks remain at all, change to Inactive (can't be Active without tasks)
      if (allRemainingTasks && allRemainingTasks.cnt === 0) {
        await run(
          "UPDATE projects SET status = 'Inactive', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [task.project_id]
        );
        // Update client status since project status changed
        await updateClientStatus(project.client_id);
      }
      // If no incomplete tasks remain but there are completed tasks, mark as Completed
      else if (remainingIncompleteTasks && remainingIncompleteTasks.cnt === 0) {
        await run(
          "UPDATE projects SET status = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [task.project_id]
        );
        // Update client status since project status changed
        await updateClientStatus(project.client_id);
      }
    }

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get overdue tasks
router.get('/filter/overdue', async (req, res) => {
  try {
    const tasks = await all(`
      SELECT t.*, 
             p.title as project_title,
             c.full_name as client_name
      FROM tasks t
      LEFT JOIN projects p ON t.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE t.completed = 0 AND t.due_date < date('now')
      ORDER BY t.due_date
    `);
    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
module.exports.setTaskCompleted = setTaskCompleted;

// Recompute a project's automatic status from its tasks (after a task is removed elsewhere)
async function recomputeProject(projectId) {
  const project = await get('SELECT status, client_id FROM projects WHERE id = ?', [projectId]);
  if (!project || ['Postponed', 'Canceled'].includes(project.status)) return;
  const c = await get('SELECT COUNT(*) AS total, SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END) AS open FROM tasks WHERE project_id = ?', [projectId]);
  const status = !c.total ? 'Inactive' : c.open > 0 ? 'Active' : 'Completed';
  if (status !== project.status) {
    await run('UPDATE projects SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, projectId]);
    await updateClientStatus(project.client_id);
  }
}
module.exports.recomputeProject = recomputeProject;
