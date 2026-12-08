const express = require('express');
const router = express.Router();
const { all } = require('../database/db');

router.get('/overview', async (req, res) => {
  try {
    const activeProjects = await all(`
      SELECT p.*, c.full_name as client_name, c.company_name, c.photo_url as client_photo_url, c.avatar_icon as client_avatar_icon,
             COUNT(DISTINCT t.id) as total_tasks,
             SUM(CASE WHEN t.completed = 1 THEN 1 ELSE 0 END) as completed_tasks
      FROM projects p
      LEFT JOIN clients c ON p.client_id = c.id
      LEFT JOIN tasks t ON p.id = t.project_id
      WHERE p.status = 'Active'
      GROUP BY p.id ORDER BY p.deadline
    `);

    const projectsWithProgress = activeProjects.map(project => ({
      ...project,
      progress: project.total_tasks > 0 ? Math.round((project.completed_tasks / project.total_tasks) * 100) : 0
    }));

    const activeClients = await all(`
      SELECT c.*, COUNT(DISTINCT p.id) as active_projects
      FROM clients c
      LEFT JOIN projects p ON c.id = p.client_id AND p.status = 'Active'
      WHERE c.status = 'Active' GROUP BY c.id ORDER BY active_projects DESC LIMIT 10
    `);

    const upcomingTasks = await all(`
      SELECT t.*, p.title as project_title, c.full_name as client_name
      FROM tasks t
      LEFT JOIN projects p ON t.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE t.completed = 0 AND t.due_date BETWEEN date('now') AND date('now', '+7 days')
      ORDER BY t.due_date LIMIT 10
    `);

    const stats = {
      totalClients: (await all('SELECT COUNT(*) as count FROM clients'))[0].count,
      activeClients: (await all("SELECT COUNT(*) as count FROM clients WHERE status = 'Active'"))[0].count,
      totalProjects: (await all('SELECT COUNT(*) as count FROM projects'))[0].count,
      activeProjects: (await all("SELECT COUNT(*) as count FROM projects WHERE status = 'Active'"))[0].count
    };

    const financialSummary = await all(`
      SELECT SUM(CASE WHEN status = 'Received' THEN amount ELSE 0 END) as total_income,
             SUM(CASE WHEN status = 'Pending' THEN amount ELSE 0 END) as pending_payments
      FROM payments
    `);

    res.json({
      activeProjects: projectsWithProgress,
      activeClients,
      upcomingTasks,
      stats,
      financial: financialSummary[0] || { total_income: 0, pending_payments: 0 }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
