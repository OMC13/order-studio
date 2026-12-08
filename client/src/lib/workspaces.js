import {
  LayoutGrid, StickyNote, Briefcase, Kanban, ListTodo, Users, Waypoints, Wallet, ReceiptText, Clapperboard, Package, ShoppingBag, ShoppingCart,
  Palette, Store, Layers, Rocket, Camera, Heart, Star, Globe, Building2, Music, GraduationCap, Dumbbell, Home, Coffee, Gamepad2, Sparkles,
} from 'lucide-react';

// Every section the app knows. A workspace shows the ones it enables, in its own order.
export const MODULES = {
  dashboard: { path: '/', icon: LayoutGrid, label: 'dashboard', end: true },
  notes: { path: '/notes', icon: StickyNote, label: 'quickNotes' },
  projects: { path: '/projects', icon: Briefcase, label: 'projects' },
  content: { path: '/content', icon: Clapperboard, label: 'contentModule' },
  boards: { path: '/boards', icon: Kanban, label: 'boards' },
  tasks: { path: '/tasks', icon: ListTodo, label: 'tasks' },
  clients: { path: '/clients', icon: Users, label: 'clients' },
  orders: { path: '/orders', icon: ShoppingBag, label: 'ordersModule' },
  products: { path: '/products', icon: Package, label: 'productsModule' },
  expenses: { path: '/expenses', icon: ShoppingCart, label: 'expensesModule' },
  map: { path: '/map', icon: Waypoints, label: 'workMap' },
  finance: { path: '/finance', icon: Wallet, label: 'finance' },
  invoices: { path: '/invoices', icon: ReceiptText, label: 'invoices' },
};
export const MODULE_KEYS = Object.keys(MODULES);

export const TEMPLATES = {
  freelance: {
    icon: 'briefcase', color: 'indigo',
    modules: ['dashboard', 'notes', 'projects', 'boards', 'tasks', 'clients', 'map', 'finance', 'invoices'], labels: {},
  },
  creator: {
    icon: 'clapperboard', color: 'rose',
    modules: ['dashboard', 'content', 'notes', 'boards', 'projects', 'tasks', 'clients', 'finance', 'invoices'],
    labels: { clients: { en: 'Brands', fr: 'Marques', ar: 'العلامات' }, projects: { en: 'Brand deals', fr: 'Partenariats', ar: 'الشراكات' } },
  },
  business: {
    icon: 'store', color: 'emerald',
    modules: ['dashboard', 'orders', 'products', 'expenses', 'clients', 'notes', 'boards'],
    labels: { clients: { en: 'Customers', fr: 'Clients', ar: 'الزبائن' } },
  },
  custom: { icon: 'layers', color: 'violet', modules: ['dashboard', 'notes', 'boards'], labels: {} },
};

export const WS_ICONS = { briefcase: Briefcase, clapperboard: Clapperboard, store: Store, layers: Layers, palette: Palette, rocket: Rocket, camera: Camera, heart: Heart, star: Star, globe: Globe, building: Building2, music: Music, school: GraduationCap, gym: Dumbbell, home: Home, coffee: Coffee, game: Gamepad2, sparkles: Sparkles };
export const WS_COLORS = {
  indigo: 'from-[#6366f1] to-[#3525cd]', violet: 'from-[#a855f7] to-[#6d28d9]', rose: 'from-[#fb7185] to-[#be123c]', amber: 'from-[#fbbf24] to-[#ea580c]',
  emerald: 'from-[#34d399] to-[#0f766e]', sky: 'from-[#38bdf8] to-[#2563eb]', slate: 'from-[#64748b] to-[#1e293b]',
};

export const modulesOf = (ws) => (ws?.modules?.length ? ws.modules : TEMPLATES[ws?.template]?.modules || TEMPLATES.freelance.modules).filter((k) => MODULES[k]);
// A workspace can rename a section ("Clients" → "Customers"); labels are {key: text} or {key: {en, fr, ar}}
export const labelOf = (ws, key, t, lang) => {
  const l = ws?.labels?.[key] ?? TEMPLATES[ws?.template]?.labels?.[key];
  if (typeof l === 'string' && l.trim()) return l;
  if (l && typeof l === 'object') return l[lang] || l.en || t(MODULES[key].label);
  return t(MODULES[key].label);
};

export const CONTENT_STAGES = ['Idea', 'Script', 'Production', 'Editing', 'Scheduled', 'Published'];
export const PLATFORMS = ['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'twitter', 'website'];
export const CONTENT_FORMATS = ['Reel', 'Short', 'Long video', 'Post', 'Carousel', 'Story', 'Live', 'Podcast', 'Article'];
export const ORDER_STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Paid', 'Returned', 'Canceled'];
export const ORDER_CHANNELS = ['Facebook', 'Instagram', 'WhatsApp', 'TikTok', 'Website', 'Shop', 'Phone', 'Other'];
