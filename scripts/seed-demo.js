// Fills an EMPTY database with demo data so you can explore Order Studio.
// It refuses to run if you already have clients.
const db = require('../server/database/db');

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().split('T')[0];
};

(async () => {
  await db.initialize();
  const existing = await db.get('SELECT COUNT(*) as c FROM clients');
  if (existing.c > 0) {
    console.log('Database already has data — demo seed skipped.');
    process.exit(0);
  }

  const clients = [
    ['Lina Haddad', 'Lumina Creative Lab', 'lina@lumina.studio', '+971 50 111 2233', 'Dubai, UAE', 'https://lumina.studio', 'https://instagram.com/lumina'],
    ['Karim Ben Salah', 'Kinetic Co.', 'karim@kinetic.co', '+216 20 456 789', 'Tunis, Tunisia', 'https://kinetic.co', null],
    ['Sofia Marchetti', 'Stellar Fintech', 'sofia@stellar.io', '+33 6 12 34 56 78', 'Paris, France', 'https://stellar.io', null],
    ['Yousef Al-Qahtani', 'The Coffee Club', 'yousef@coffeeclub.sa', '+966 55 987 6543', 'Riyadh, KSA', null, 'https://instagram.com/coffeeclub'],
    ['Maya Trabelsi', null, 'maya@mail.com', null, 'Sousse, Tunisia', null, null],
  ];
  for (const c of clients) {
    await db.run(
      `INSERT INTO clients (full_name, company_name, email, phone, address, website, instagram, status) VALUES (?,?,?,?,?,?,?, 'Potential')`,
      c
    );
  }

  const projects = [
    [1, 'Lumina Brand Identity', 'Complete visual overhaul for a wellness startup: logo, palette, guidelines.', 'Graphic Design', 2400, day(-20), day(3), 'High'],
    [1, 'Lumina Launch Reel', '30s motion reel for the product launch on Instagram & TikTok.', 'Motion Design', 1200, day(-5), day(9), 'Medium'],
    [2, 'Kinetic Explainer Video', '60s 2D explainer about the platform onboarding.', 'Motion Design', 1800, day(-30), day(-2), 'High'],
    [3, 'Stellar App Prototype', 'Fintech onboarding flow and dashboard screens.', 'UI/UX Design', 3200, day(-12), day(15), 'Medium'],
    [4, 'Coffee Club Spec Ad', 'AI-generated 15s commercial, photoreal.', 'AI Video Generation', 900, day(-40), day(-10), 'Low'],
    [2, 'Kinetic Social Pack', 'Monthly social media templates.', 'Social Media Management', 600, null, null, 'Low'],
  ];
  for (const p of projects) {
    await db.run(
      `INSERT INTO projects (client_id, title, description, type, price, start_date, deadline, priority, status) VALUES (?,?,?,?,?,?,?,?, 'Inactive')`,
      p
    );
  }

  const tasks = [
    [1, 'Moodboard & references', day(-15), 'Medium', 1],
    [1, 'Logo exploration — 3 routes', day(-6), 'High', 1],
    [1, 'Final logo refinement', day(1), 'High', 0],
    [1, 'Brand guidelines PDF', day(3), 'Medium', 0],
    [2, 'Storyboard', day(2), 'High', 0],
    [2, 'Animate scenes 1–4', day(6), 'Medium', 0],
    [3, 'Voice-over recording', day(-8), 'Medium', 1],
    [3, 'Final render & delivery', day(-3), 'High', 1],
    [4, 'Onboarding wireframes', day(-4), 'Medium', 1],
    [4, 'High-fidelity screens', day(0), 'High', 0],
    [4, 'Clickable prototype', day(12), 'Low', 0],
    [5, 'Generate shots', day(-14), 'Medium', 1],
  ];
  for (const t of tasks) {
    await db.run(`INSERT INTO tasks (project_id, title, due_date, priority, completed) VALUES (?,?,?,?,?)`, t);
  }
  // Derive project + client statuses from tasks (same rules as the app)
  await db.run(`UPDATE projects SET status = 'Active' WHERE id IN (SELECT project_id FROM tasks WHERE completed = 0)`);
  await db.run(`UPDATE projects SET status = 'Completed' WHERE id NOT IN (SELECT project_id FROM tasks WHERE completed = 0) AND id IN (SELECT project_id FROM tasks)`);
  const { updateClientStatus } = require('../server/routes/clients');
  for (let i = 1; i <= clients.length; i++) await updateClientStatus(i);

  const payments = [
    [1, 1200, 'Received', day(-18), '50% deposit'],
    [3, 1800, 'Received', day(-1), 'Full payment'],
    [4, 1600, 'Received', day(-10), 'Milestone 1'],
    [4, 1600, 'Pending', day(15), 'Milestone 2'],
    [5, 900, 'Received', day(-40), 'Paid upfront'],
    [2, 600, 'Overdue', day(-3), 'Deposit'],
    [1, 1200, 'Pending', day(3), 'Final 50%'],
    [3, 700, 'Received', day(-70), 'Storyboard phase'],
    [5, 400, 'Received', day(-100), 'Previous spec ad'],
  ];
  for (const p of payments) {
    await db.run(`INSERT INTO payments (project_id, amount, status, payment_date, notes) VALUES (?,?,?,?,?)`, p);
  }
  console.log('✓ Demo data added');
  process.exit(0);
})();
