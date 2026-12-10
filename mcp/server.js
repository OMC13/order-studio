#!/usr/bin/env node
// Order Studio MCP server — lets Claude (or any MCP client) read and edit your Order Studio data.
// It talks to the running Order Studio app over its local API (127.0.0.1), so the app's own
// rules (automatic statuses, invoice numbers…) always apply and open windows refresh live.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');

const TYPES = require('./project-types.json').map((t) => t.value);
const DATA_DIR = process.env.ORDER_STUDIO_DATA || path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'Order Studio', 'data');

/* ── Connection to the app ─────────────────────────────── */
const candidatePorts = () => {
  const ports = [];
  try { ports.push(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'runtime.json'), 'utf8')).port); } catch { /* not running yet */ }
  if (process.env.ORDER_STUDIO_PORT) ports.push(Number(process.env.ORDER_STUDIO_PORT));
  ports.push(47815, 3000);
  return [...new Set(ports.filter(Boolean))];
};
let base = null;
const ping = async (port) => {
  try { const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1200) }); return r.ok; } catch { return false; }
};
async function connect() {
  if (base && (await ping(new URL(base).port))) return base;
  for (const p of candidatePorts()) if (await ping(p)) return (base = `http://127.0.0.1:${p}`);
  // not running → start the desktop app if we know where it is, then wait for it
  const exe = process.env.ORDER_STUDIO_EXE;
  if (exe && fs.existsSync(exe)) {
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    spawn(exe, [], { detached: true, stdio: 'ignore', env }).unref();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      for (const p of candidatePorts()) if (await ping(p)) return (base = `http://127.0.0.1:${p}`);
    }
  }
  throw new Error('Order Studio is not running. Open the Order Studio app and try again.');
}
async function api(method, url, body) {
  const b = await connect();
  const r = await fetch(b + '/api' + url, {
    method, headers: { 'content-type': 'application/json', 'x-order-studio-source': 'mcp' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) throw new Error((data && data.error) || `${r.status} ${r.statusText}`);
  return data;
}
const GET = (u) => api('GET', u);
const POST = (u, b) => api('POST', u, b ?? {});
const PUT = (u, b) => api('PUT', u, b ?? {});
const DEL = (u) => api('DELETE', u);
const uploadLocal = async (file, kind) => (await POST('/upload/from-path', { path: file, kind })).url;

/* ── Helpers ───────────────────────────────────────────── */
const ok = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) }] });
const fail = (e) => ({ content: [{ type: 'text', text: `Error: ${e.message || e}` }], isError: true });
const tool = (name, description, schema, fn, annotations = {}) =>
  server.registerTool(name, { description, inputSchema: schema, annotations }, async (args) => { try { return ok(await fn(args || {})); } catch (e) { return fail(e); } });
const RO = { readOnlyHint: true };
const DESTRUCTIVE = { destructiveHint: true };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const slimProject = (p) => ({ id: p.id, title: p.title, client_id: p.client_id, client: p.client_name, type: p.type, status: p.status, priority: p.priority, price: p.price, start_date: p.start_date, deadline: p.deadline, progress: p.progress, tasks: (p.total_tasks ?? p.totalTasks) == null ? undefined : `${p.completed_tasks ?? p.completedTasks ?? 0}/${p.total_tasks ?? p.totalTasks}` });
const slimClient = (c) => ({ id: c.id, name: c.full_name, company: c.company_name, status: c.status, email: c.email, phone: c.phone, projects: c.project_count, folder: c.folder_path });

const server = new McpServer({ name: 'order-studio', version: '1.0.0' }, {
  instructions: `Order Studio is the user's local manager. It has workspaces (list_workspaces / switch_workspace), each with its own data: freelance (clients → projects → tasks, payments, notes, Kanban boards, invoices), content creation (content pipeline per platform) and small business (products, orders, expenses).
Statuses are automatic: a project is Inactive with no tasks, Active with open tasks, Completed when all tasks are done; only Postponed / Canceled are set by hand. Client status follows their projects.
Prefer reading before writing, and confirm with the user before bulk or destructive changes. Money amounts are plain numbers in the user's currency.
Project types: ${TYPES.join(', ')}.`,
});

/* ── Read ──────────────────────────────────────────────── */
tool('get_overview', 'Workspace overview: counts, income, active projects with deadlines.', {}, async () => {
  const [o, f] = await Promise.all([GET('/dashboard/overview'), GET('/finance/stats')]);
  return { stats: o.stats, financial: o.financial, finance: { totalIncome: f.totalIncome, pending: f.pendingPayments, overdue: f.overduePayments }, activeProjects: (o.activeProjects || []).map(slimProject) };
}, RO);

tool('list_clients', 'List clients (optionally filter by status or search text).', {
  status: z.enum(['Active', 'Inactive', 'Potential', 'Archived']).optional(), search: z.string().optional(),
}, async ({ status, search }) => (await GET('/clients'))
  .filter((c) => (!status || c.status === status) && (!search || [c.full_name, c.company_name, c.email].some((v) => v && v.toLowerCase().includes(search.toLowerCase()))))
  .map(slimClient), RO);

tool('get_client', 'Full details of one client with their projects and stats.', { id: z.number().int() }, async ({ id }) => {
  const [c, s] = await Promise.all([GET(`/clients/${id}`), GET(`/clients/${id}/stats`)]);
  return { ...c, projects: (c.projects || []).map(slimProject), stats: s };
}, RO);

tool('list_projects', 'List projects, optionally by client, status, type or search text.', {
  client_id: z.number().int().optional(), status: z.enum(['Active', 'Inactive', 'Completed', 'Postponed', 'Canceled']).optional(), type: z.string().optional(), search: z.string().optional(),
}, async (a) => (await GET('/projects'))
  .filter((p) => (!a.client_id || p.client_id === a.client_id) && (!a.status || p.status === a.status) && (!a.type || p.type === a.type)
    && (!a.search || [p.title, p.description, p.client_name].some((v) => v && v.toLowerCase().includes(a.search.toLowerCase()))))
  .map(slimProject), RO);

tool('get_project', 'One project with its tasks, payments, links and files.', { id: z.number().int() }, async ({ id }) => {
  const [p, links, files] = await Promise.all([GET(`/projects/${id}`), GET(`/project-links/project/${id}`), GET(`/project-files/project/${id}`)]);
  return { ...p, links, files: files.map((f) => ({ id: f.id, name: f.name, size: f.file_size })) };
}, RO);

tool('list_tasks', 'List tasks (optionally for one project, or only open ones).', {
  project_id: z.number().int().optional(), open_only: z.boolean().optional(),
}, async ({ project_id, open_only }) => (project_id ? await GET(`/tasks/project/${project_id}`) : await GET('/tasks'))
  .filter((t) => !open_only || !t.completed)
  .map((t) => ({ id: t.id, title: t.title, project_id: t.project_id, project: t.project_title, due_date: t.due_date, priority: t.priority, completed: !!t.completed })), RO);

tool('list_notes', 'List quick notes (optionally only important ones, or those tagged with a client).', {
  client_id: z.number().int().optional(), important_only: z.boolean().optional(),
}, async ({ client_id, important_only }) => (await GET('/notes'))
  .filter((n) => (!important_only || n.important) && (!client_id || n.tags.some((t) => (t.kind === 'client' && t.id === client_id) || t.client_id === client_id)))
  .map((n) => ({ id: n.id, content: n.content, important: n.important, pinned: n.pinned, tags: n.tags.map((t) => `${t.kind}:${t.id} ${t.label}`), updated_at: n.updated_at })), RO);

tool('list_payments', 'List all payments.', {}, async () => (await GET('/finance'))
  .map((p) => ({ id: p.id, project_id: p.project_id, project: p.project_title, client: p.client_name, amount: p.amount, status: p.status, date: p.payment_date, notes: p.notes })), RO);

tool('list_invoices', 'List invoices with totals and status.', {}, async () => (await GET('/invoices'))
  .map((i) => ({ id: i.id, number: i.number, client: i.client_name, project: i.project_title, date: i.date, status: i.status, total: i.total, currency: i.currency })), RO);

tool('list_boards', 'List Kanban boards.', {}, async () => GET('/boards'), RO);
tool('get_board', 'One Kanban board with its lists and cards.', { id: z.number().int() }, async ({ id }) => GET(`/boards/${id}`), RO);

tool('list_folder', 'List the files and sub-folders of a folder on this computer (read-only). Useful to import clients/projects from the user\'s own folders.', {
  path: z.string(), depth: z.number().int().min(1).max(4).optional(),
}, async ({ path: dir, depth = 1 }) => {
  if (!fs.existsSync(dir)) throw new Error('Folder not found: ' + dir);
  const walk = (d, level) => fs.readdirSync(d, { withFileTypes: true }).slice(0, 400).map((e) => {
    const full = path.join(d, e.name);
    if (e.isDirectory()) return { name: e.name, type: 'folder', path: full, ...(level < depth ? { children: walk(full, level + 1) } : {}) };
    let size; try { size = fs.statSync(full).size; } catch { /* ignore */ }
    return { name: e.name, type: 'file', size };
  });
  return walk(dir, 1);
}, RO);

/* ── Clients ───────────────────────────────────────────── */
const clientFields = {
  full_name: z.string().optional(), company_name: z.string().optional(), email: z.string().optional(), phone: z.string().optional(),
  address: z.string().optional(), tax_id: z.string().optional().describe('Tax / M.F number'), folder_path: z.string().optional().describe('Local folder for this client'),
  website: z.string().optional(), instagram: z.string().optional(), facebook: z.string().optional(), linkedin: z.string().optional(),
  twitter: z.string().optional(), tiktok: z.string().optional(), youtube: z.string().optional(), notes: z.string().optional(),
  avatar_icon: z.enum(['user', 'briefcase', 'building', 'store', 'palette', 'camera', 'clapperboard', 'rocket', 'star', 'heart', 'crown', 'globe', 'initials']).optional(),
  photo_path: z.string().optional().describe('Absolute path of an image on this computer to use as the client photo'),
};
tool('create_client', 'Create a client. New clients start as "Potential" until they have projects.', { ...clientFields, full_name: z.string() }, async (a) => {
  const { photo_path, ...rest } = a;
  if (photo_path) rest.photo_url = await uploadLocal(photo_path, 'client');
  return POST('/clients', clean(rest));
});
tool('update_client', 'Update a client. Only the fields you pass change. photo_path replaces the photo with a local image.', { id: z.number().int(), ...clientFields, remove_photo: z.boolean().optional() }, async (a) => {
  const { id, photo_path, remove_photo, ...rest } = a;
  if (photo_path) rest.photo_url = await uploadLocal(photo_path, 'client');
  if (remove_photo) rest.photo_url = null;
  return PUT(`/clients/${id}`, clean(rest));
});
tool('delete_client', 'Delete a client AND all of their projects, tasks and payments. Ask the user first.', { id: z.number().int() }, async ({ id }) => DEL(`/clients/${id}`), DESTRUCTIVE);

/* ── Projects ──────────────────────────────────────────── */
const projectFields = {
  title: z.string().optional(), description: z.string().optional(), type: z.string().optional().describe('One of the project types listed in the instructions'),
  price: z.number().optional(), start_date: z.string().optional().describe('YYYY-MM-DD'), deadline: z.string().optional().describe('YYYY-MM-DD'),
  priority: z.enum(['High', 'Medium', 'Low']).optional(), notes: z.string().optional(),
  cover_path: z.string().optional().describe('Absolute path of an image on this computer to use as the cover'),
};
tool('create_project', 'Create a project for a client.', { client_id: z.number().int(), ...projectFields, title: z.string() }, async (a) => {
  const { cover_path, ...rest } = a;
  if (cover_path) rest.image_url = await uploadLocal(cover_path, 'project');
  return POST('/projects', clean({ priority: 'Medium', price: 0, type: 'Other', ...rest, status: 'Inactive' }));
});
tool('update_project', 'Update a project (only passed fields change). status may be set to Postponed or Canceled, or back from them.', {
  id: z.number().int(), client_id: z.number().int().optional(), ...projectFields, status: z.enum(['Active', 'Inactive', 'Completed', 'Postponed', 'Canceled']).optional(),
}, async (a) => {
  const { id, cover_path, ...rest } = a;
  if (cover_path) rest.image_url = await uploadLocal(cover_path, 'project');
  return slimProject({ ...(await PUT(`/projects/${id}`, clean(rest))), progress: undefined });
});
tool('update_projects_bulk', 'Change many projects at once — e.g. raise prices by 10% for a client. Select by ids and/or filters, then apply price change and/or field values. Returns before/after.', {
  ids: z.array(z.number().int()).optional(), client_id: z.number().int().optional(), status: z.string().optional(), type: z.string().optional(),
  price: z.object({ mode: z.enum(['set', 'add', 'percent']), value: z.number() }).optional().describe('set = new price, add = +amount, percent = +value%'),
  priority: z.enum(['High', 'Medium', 'Low']).optional(), deadline: z.string().optional(), new_type: z.string().optional(),
}, async (a) => {
  let list = await GET('/projects');
  list = list.filter((p) => (!a.ids || a.ids.includes(p.id)) && (!a.client_id || p.client_id === a.client_id) && (!a.status || p.status === a.status) && (!a.type || p.type === a.type));
  if (!a.ids && !a.client_id && !a.status && !a.type) throw new Error('Select projects with ids or a filter (client_id, status, type)');
  const out = [];
  for (const p of list) {
    const body = {};
    if (a.price) body.price = Math.round((a.price.mode === 'set' ? a.price.value : a.price.mode === 'add' ? p.price + a.price.value : p.price * (1 + a.price.value / 100)) * 1000) / 1000;
    if (a.priority) body.priority = a.priority;
    if (a.deadline) body.deadline = a.deadline;
    if (a.new_type) body.type = a.new_type;
    const r = await PUT(`/projects/${p.id}`, body);
    out.push({ id: p.id, title: p.title, before: { price: p.price, priority: p.priority }, after: { price: r.price, priority: r.priority } });
  }
  return { updated: out.length, projects: out };
});
tool('delete_project', 'Delete a project with its tasks, payments, links and files. Ask the user first.', { id: z.number().int() }, async ({ id }) => DEL(`/projects/${id}`), DESTRUCTIVE);

/* ── Tasks ─────────────────────────────────────────────── */
tool('create_task', 'Add a task to a project (the project becomes Active automatically).', {
  project_id: z.number().int(), title: z.string(), description: z.string().optional(), due_date: z.string().optional(), priority: z.enum(['High', 'Medium', 'Low']).optional(),
}, async (a) => POST('/tasks', clean({ priority: 'Medium', ...a })));
tool('update_task', 'Update a task. completed=true/false marks it done or reopens it.', {
  id: z.number().int(), title: z.string().optional(), description: z.string().optional(), due_date: z.string().optional(), priority: z.enum(['High', 'Medium', 'Low']).optional(), completed: z.boolean().optional(),
}, async ({ id, ...rest }) => PUT(`/tasks/${id}`, clean(rest)));
tool('delete_task', 'Delete a task.', { id: z.number().int() }, async ({ id }) => DEL(`/tasks/${id}`), DESTRUCTIVE);

/* ── Notes ─────────────────────────────────────────────── */
const tagsOf = (a) => [
  ...(a.client_ids || []).map((id) => ({ kind: 'client', id })), ...(a.project_ids || []).map((id) => ({ kind: 'project', id })), ...(a.task_ids || []).map((id) => ({ kind: 'task', id })),
];
const noteFields = {
  content: z.string().optional(), important: z.boolean().optional(), pinned: z.boolean().optional(), color: z.enum(['default', 'yellow', 'rose', 'sky', 'mint', 'violet']).optional(),
  client_ids: z.array(z.number().int()).optional(), project_ids: z.array(z.number().int()).optional(), task_ids: z.array(z.number().int()).optional(),
};
tool('create_note', 'Create a quick note, optionally tagged with clients / projects / tasks. Important notes show on the dashboard.', { ...noteFields, content: z.string() },
  async (a) => POST('/notes', clean({ content: a.content, important: a.important, pinned: a.pinned, color: a.color, tags: tagsOf(a) })));
tool('update_note', 'Update a note. Passing any *_ids replaces all of its tags.', { id: z.number().int(), ...noteFields }, async (a) => {
  const body = clean({ content: a.content, important: a.important, pinned: a.pinned, color: a.color });
  if (a.client_ids || a.project_ids || a.task_ids) body.tags = tagsOf(a);
  return PUT(`/notes/${a.id}`, body);
});
tool('delete_note', 'Delete a note.', { id: z.number().int() }, async ({ id }) => DEL(`/notes/${id}`), DESTRUCTIVE);

/* ── Money ─────────────────────────────────────────────── */
tool('record_payment', 'Record a payment for a project.', {
  project_id: z.number().int(), amount: z.number(), status: z.enum(['Received', 'Pending', 'Overdue']).optional(), date: z.string().optional(), notes: z.string().optional(),
}, async (a) => POST('/finance', clean({ project_id: a.project_id, amount: a.amount, status: a.status || 'Received', payment_date: a.date || new Date().toISOString().slice(0, 10), notes: a.notes })));

tool('create_invoice', 'Create an invoice (number is generated automatically). Prices are excluding tax; tva is a % per line.', {
  client_id: z.number().int(), project_id: z.number().int().optional(), date: z.string().optional(), status: z.enum(['Draft', 'Sent', 'Paid']).optional(), notes: z.string().optional(),
  items: z.array(z.object({ description: z.string(), details: z.string().optional(), ref: z.string().optional(), qty: z.number().default(1), unit: z.string().optional(), price: z.number(), tva: z.number().optional() })),
}, async (a) => {
  const inv = await POST('/invoices', clean({ ...a, items: a.items.map((it) => ({ unit: 'pcs', tva: 0, ...it })) }));
  return { id: inv.id, number: inv.number, total: inv.total, currency: inv.currency };
});

/* ── Boards ────────────────────────────────────────────── */
tool('create_board', 'Create a Kanban board; when linked to a project, its tasks appear as cards (moving a card to the done list completes the task).', {
  title: z.string(), project_id: z.number().int().optional(), lists: z.array(z.string()).optional(),
}, async (a) => POST('/boards', { title: a.title, project_id: a.project_id || null, lists: a.lists || ['To do', 'Doing', 'Done'] }));
tool('add_board_card', 'Add a card to a board list (in a project board this also creates a task).', { list_id: z.number().int(), title: z.string() },
  async ({ list_id, title }) => POST(`/boards/lists/${list_id}/cards`, { title }));

/* ── Workspaces (each has its own data) ───────────────── */
tool('list_workspaces', 'List workspaces (Freelance, Content creator, Small business…) and which one is active. All other tools work on the active one.', {}, async () => GET('/workspaces'), RO);
tool('switch_workspace', 'Make another workspace active (by id or name).', { workspace: z.string() }, async ({ workspace }) => {
  const r = await GET('/workspaces');
  const w = r.list.find((x) => x.id === workspace || x.name.toLowerCase() === workspace.toLowerCase());
  if (!w) throw new Error('Workspace not found: ' + workspace);
  return POST(`/workspaces/${w.id}/activate`);
});

/* ── Content creators ───────────────────────────────── */
const contentFields = {
  title: z.string().optional(), description: z.string().optional(), platforms: z.array(z.enum(['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'twitter', 'website'])).optional(),
  format: z.string().optional(), stage: z.enum(['Idea', 'Script', 'Production', 'Editing', 'Scheduled', 'Published']).optional(), publish_date: z.string().optional(),
  url: z.string().optional(), folder_path: z.string().optional().describe('Local folder with this content'), client_id: z.number().int().optional().describe('Sponsor / brand client'),
  deal_amount: z.number().optional(), views: z.number().int().optional(), likes: z.number().int().optional(), comments: z.number().int().optional(), notes: z.string().optional(),
};
tool('list_content', 'List videos / posts of the content pipeline.', { stage: z.string().optional() }, async ({ stage }) => (await GET('/content')).filter((c) => !stage || c.stage === stage), RO);
tool('create_content', 'Add a video or post to the content pipeline.', { ...contentFields, title: z.string() }, async (a) => POST('/content', clean(a)));
tool('update_content', 'Update a content item (e.g. move it to another stage, add views).', { id: z.number().int(), ...contentFields }, async ({ id, ...a }) => PUT(`/content/${id}`, clean(a)));

/* ── Small business ─────────────────────────────────── */
const productFields = { name: z.string().optional(), sku: z.string().optional(), category: z.string().optional(), price: z.number().optional(), cost: z.number().optional(), stock: z.number().int().optional(), folder_path: z.string().optional(), description: z.string().optional() };
tool('list_products', 'List products with price, cost and stock.', {}, async () => GET('/products'), RO);
tool('create_product', 'Add a product.', { ...productFields, name: z.string(), image_path: z.string().optional() }, async ({ image_path, ...a }) => {
  if (image_path) a.image_url = await uploadLocal(image_path, 'asset');
  return POST('/products', clean(a));
});
tool('update_product', 'Update a product (price, stock…). image_path replaces the photo with a local image.', { id: z.number().int(), ...productFields, image_path: z.string().optional() }, async ({ id, image_path, ...a }) => {
  if (image_path) a.image_url = await uploadLocal(image_path, 'asset');
  return PUT(`/products/${id}`, clean(a));
});
tool('list_orders', 'List orders (sales) with totals and status.', { status: z.string().optional() }, async ({ status }) => (await GET('/orders')).filter((o) => !status || o.status === status), RO);
tool('create_order', 'Record a sale. Stock of the products goes down automatically.', {
  customer_name: z.string().optional(), phone: z.string().optional(), address: z.string().optional(), client_id: z.number().int().optional(),
  channel: z.string().optional(), status: z.string().optional(), date: z.string().optional(), shipping: z.number().optional(), discount: z.number().optional(), notes: z.string().optional(),
  items: z.array(z.object({ product_id: z.number().int().optional(), name: z.string(), qty: z.number(), price: z.number() })),
}, async (a) => POST('/orders', clean(a)));
tool('update_order', 'Change an order (e.g. status → Shipped, Delivered, Paid, Canceled).', { id: z.number().int(), status: z.string().optional(), notes: z.string().optional() }, async ({ id, ...a }) => PUT(`/orders/${id}`, clean(a)));
tool('record_expense', 'Record a purchase / expense. With product_id + qty it restocks that product.', {
  title: z.string(), amount: z.number(), supplier: z.string().optional(), category: z.string().optional(), date: z.string().optional(), product_id: z.number().int().optional(), qty: z.number().int().optional(),
}, async (a) => POST('/expenses', clean(a)));
tool('business_stats', 'Sales, expenses, profit and low-stock products.', {}, async () => GET('/business/stats'), RO);

(async () => {
  await server.connect(new StdioServerTransport());
})();
