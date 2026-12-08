const express = require('express');
const router = express.Router();
const { run, get, all } = require('../database/db');

// Get all payments with project and client info
router.get('/', async (req, res) => {
  try {
    const payments = await all(`
      SELECT pay.*, 
             p.title as project_title, p.price as project_price,
             c.full_name as client_name, c.company_name
      FROM payments pay
      LEFT JOIN projects p ON pay.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      ORDER BY pay.created_at DESC
    `);
    res.json(payments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get payment statistics
router.get('/stats', async (req, res) => {
  try {
    const payments = await all('SELECT * FROM payments');
    
    const totalIncome = payments
      .filter(p => p.status === 'Received')
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingPayments = payments
      .filter(p => p.status === 'Pending')
      .reduce((sum, p) => sum + p.amount, 0);

    const overduePayments = payments
      .filter(p => p.status === 'Overdue')
      .reduce((sum, p) => sum + p.amount, 0);

    // Monthly income (last 12 months)
    const monthlyIncome = await all(`
      SELECT 
        strftime('%Y-%m', payment_date) as month,
        SUM(amount) as total
      FROM payments
      WHERE status = 'Received' AND payment_date >= date('now', '-12 months')
      GROUP BY month
      ORDER BY month
    `);

    // Revenue by client
    const revenueByClient = await all(`
      SELECT 
        c.id,
        c.full_name,
        c.company_name,
        SUM(pay.amount) as total_revenue,
        COUNT(pay.id) as payment_count
      FROM payments pay
      JOIN projects p ON pay.project_id = p.id
      JOIN clients c ON p.client_id = c.id
      WHERE pay.status = 'Received'
      GROUP BY c.id
      ORDER BY total_revenue DESC
      LIMIT 10
    `);

    res.json({
      totalIncome,
      pendingPayments,
      overduePayments,
      monthlyIncome,
      revenueByClient,
      totalPayments: payments.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get payments by project
router.get('/project/:projectId', async (req, res) => {
  try {
    const payments = await all(
      'SELECT * FROM payments WHERE project_id = ? ORDER BY created_at DESC',
      [req.params.projectId]
    );
    res.json(payments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new payment
router.post('/', async (req, res) => {
  try {
    const { project_id, amount, status, payment_date, notes } = req.body;

    const result = await run(
      `INSERT INTO payments (project_id, amount, status, payment_date, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [project_id, amount, status || 'Pending', payment_date, notes]
    );

    const payment = await get('SELECT * FROM payments WHERE id = ?', [result.id]);
    res.status(201).json(payment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update payment
router.put('/:id', async (req, res) => {
  try {
    const { amount, status, payment_date, notes } = req.body;

    await run(
      `UPDATE payments SET
        amount = ?, status = ?, payment_date = ?, notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [amount, status, payment_date, notes, req.params.id]
    );

    const payment = await get('SELECT * FROM payments WHERE id = ?', [req.params.id]);
    res.json(payment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete payment
router.delete('/:id', async (req, res) => {
  try {
    await run('DELETE FROM payments WHERE id = ?', [req.params.id]);
    res.json({ message: 'Payment deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get payments by status
router.get('/status/:status', async (req, res) => {
  try {
    const payments = await all(`
      SELECT pay.*, 
             p.title as project_title,
             c.full_name as client_name
      FROM payments pay
      LEFT JOIN projects p ON pay.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE pay.status = ?
      ORDER BY pay.payment_date DESC
    `, [req.params.status]);
    res.json(payments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
