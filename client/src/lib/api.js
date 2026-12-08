import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

const form = (fields) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  return fd;
};

export const clientsAPI = {
  getAll: () => api.get('/clients'),
  getById: (id) => api.get(`/clients/${id}`),
  create: (data) => api.post('/clients', data),
  update: (id, data) => api.put(`/clients/${id}`, data),
  delete: (id) => api.delete(`/clients/${id}`),
  getStats: (id) => api.get(`/clients/${id}/stats`),
};

export const projectsAPI = {
  getAll: () => api.get('/projects'),
  getById: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects', data),
  update: (id, data) => api.put(`/projects/${id}`, data),
  updateStatus: (id, status) => api.patch(`/projects/${id}/status`, { status }),
  delete: (id) => api.delete(`/projects/${id}`),
};

export const tasksAPI = {
  getAll: () => api.get('/tasks'),
  getById: (id) => api.get(`/tasks/${id}`),
  getByProject: (projectId) => api.get(`/tasks/project/${projectId}`),
  create: (data) => api.post('/tasks', data),
  update: (id, data) => api.put(`/tasks/${id}`, data),
  toggle: (id) => api.patch(`/tasks/${id}/toggle`),
  delete: (id) => api.delete(`/tasks/${id}`),
};

export const financeAPI = {
  getAll: () => api.get('/finance'),
  getStats: () => api.get('/finance/stats'),
  getByProject: (projectId) => api.get(`/finance/project/${projectId}`),
  create: (data) => api.post('/finance', data),
  update: (id, data) => api.put(`/finance/${id}`, data),
  delete: (id) => api.delete(`/finance/${id}`),
};

export const dashboardAPI = { getOverview: () => api.get('/dashboard/overview') };

export const uploadAPI = {
  clientPhoto: (file) => api.post('/upload/client-photo', form({ photo: file })),
  deleteClientPhoto: (filename) => api.delete(`/upload/client-photo/${filename}`),
  projectCover: (file) => api.post('/upload/project-cover', form({ cover: file })),
  deleteProjectCover: (filename) => api.delete(`/upload/project-cover/${filename}`),
  asset: (file) => api.post('/upload/asset', form({ file })),
};

export const projectLinksAPI = {
  getByProject: (projectId) => api.get(`/project-links/project/${projectId}`),
  create: (data) => api.post('/project-links', data),
  update: (id, data) => api.put(`/project-links/${id}`, data),
  delete: (id) => api.delete(`/project-links/${id}`),
};

export const projectFilesAPI = {
  getByProject: (projectId) => api.get(`/project-files/project/${projectId}`),
  upload: (projectId, file) => api.post('/project-files', form({ file, project_id: projectId })),
  saveContent: (id, content) => api.put(`/project-files/${id}/content`, { content }),
  delete: (id) => api.delete(`/project-files/${id}`),
};

// Saved custom orders. Projects store `project_order`, clients `client_order`.
const sortsAPI = (base, key) => ({
  key,
  getAll: () => api.get(base),
  create: (name, order) => api.post(base, { name, [key]: order }),
  update: (id, name, order) => api.put(`${base}/${id}`, { name, [key]: order }),
  delete: (id) => api.delete(`${base}/${id}`),
});
export const projectSortsAPI = sortsAPI('/custom-sorts', 'project_order');
export const clientSortsAPI = sortsAPI('/client-custom-sorts', 'client_order');

export const toolbarConfigsAPI = {
  getAll: () => api.get('/toolbar-configs'),
  create: (data) => api.post('/toolbar-configs', data),
  update: (id, data) => api.put(`/toolbar-configs/${id}`, data),
  delete: (id) => api.delete(`/toolbar-configs/${id}`),
};

export const systemAPI = {
  openFolder: (path) => api.post('/system/open-folder', { path }),
  info: () => api.get('/system/info'),
  openDataFolder: () => api.post('/system/open-data-folder'),
  importOrdio: (path) => api.post('/system/import-ordio', { path }),
  mcpStatus: () => api.get('/system/mcp'),
  mcpInstall: () => api.post('/system/mcp/install'),
  mcpUninstall: () => api.post('/system/mcp/uninstall'),
};

export const settingsAPI = {
  get: (key) => api.get(`/settings/${key}`),
  save: (key, value) => api.put(`/settings/${key}`, value),
};

export const invoicesAPI = {
  getAll: () => api.get('/invoices'),
  get: (id) => api.get(`/invoices/${id}`),
  nextNumber: () => api.get('/invoices/next-number'),
  create: (data) => api.post('/invoices', data),
  update: (id, data) => api.put(`/invoices/${id}`, data),
  delete: (id) => api.delete(`/invoices/${id}`),
};

export const notesAPI = {
  getAll: () => api.get('/notes'),
  create: (data) => api.post('/notes', data),
  update: (id, data) => api.put(`/notes/${id}`, data),
  delete: (id) => api.delete(`/notes/${id}`),
};

export const boardsAPI = {
  getAll: () => api.get('/boards'),
  get: (id) => api.get(`/boards/${id}`),
  create: (data) => api.post('/boards', data),
  update: (id, data) => api.put(`/boards/${id}`, data),
  delete: (id) => api.delete(`/boards/${id}`),
  saveLayout: (id, lists) => api.put(`/boards/${id}/layout`, { lists }),
  addList: (id, title) => api.post(`/boards/${id}/lists`, { title }),
  renameList: (listId, title) => api.put(`/boards/lists/${listId}`, { title }),
  setDoneList: (listId, isDone) => api.put(`/boards/lists/${listId}`, { is_done: isDone }),
  deleteList: (listId) => api.delete(`/boards/lists/${listId}`),
  addCard: (listId, title, top) => api.post(`/boards/lists/${listId}/cards`, { title, top }),
  updateCard: (cardId, data) => api.put(`/boards/cards/${cardId}`, data),
  deleteCard: (cardId) => api.delete(`/boards/cards/${cardId}`),
};

export const workspacesAPI = {
  list: () => api.get('/workspaces'),
  create: (data) => api.post('/workspaces', data),
  update: (id, data) => api.put(`/workspaces/${id}`, data),
  remove: (id) => api.delete(`/workspaces/${id}`),
  activate: (id) => api.post(`/workspaces/${id}/activate`),
};

const crudAPI = (base) => ({
  getAll: () => api.get(base),
  get: (id) => api.get(`${base}/${id}`),
  create: (data) => api.post(base, data),
  update: (id, data) => api.put(`${base}/${id}`, data),
  delete: (id) => api.delete(`${base}/${id}`),
});
export const contentAPI = { ...crudAPI('/content'), moveStages: (moves) => api.put('/content-stages', { moves }) };
export const productsAPI = crudAPI('/products');
export const ordersAPI = crudAPI('/orders');
export const expensesAPI = crudAPI('/expenses');
export const businessAPI = { stats: () => api.get('/business/stats') };

export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.error || err?.message || fallback;

export default api;
