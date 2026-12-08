import { 
  Palette, 
  Video, 
  Wand2, 
  Code, 
  TrendingUp, 
  Box, 
  Layout, 
  Gamepad2,
  Sparkles,
  FileText,
  PenTool,
  Share2,
  BarChart3,
  Headphones,
  Music,
  Mic,
  Bot,
  Globe,
  Smartphone,
  Database,
  Search,
  Mail,
  Users,
  MessageSquare,
  BookOpen,
  FileEdit,
  DollarSign,
  ClipboardList,
  Settings,
  Layers,
  Blocks,
  Target,
  Megaphone,
  Camera,
  Radio
} from 'lucide-react';

export const PROJECT_TYPES = [
  // Creative & Design
  { value: 'Graphic Design', label: 'Graphic Design', icon: Palette, category: 'Creative & Design' },
  { value: 'Motion Design', label: 'Motion Design / Animation', icon: Wand2, category: 'Creative & Design' },
  { value: 'Video Editing', label: 'Video Editing', icon: Video, category: 'Creative & Design' },
  { value: 'UI/UX Design', label: 'UI/UX Design', icon: Layout, category: 'Creative & Design' },
  { value: 'Illustration', label: 'Illustration & Concept Art', icon: PenTool, category: 'Creative & Design' },
  
  // Tech & Development
  { value: 'Web Development', label: 'Web Development', icon: Code, category: 'Tech & Development' },
  { value: 'Mobile App Development', label: 'Mobile App Development', icon: Smartphone, category: 'Tech & Development' },
  { value: 'No-Code Development', label: 'No-Code Development', icon: Blocks, category: 'Tech & Development' },
  { value: 'AI/Automation', label: 'AI / Automation Projects', icon: Bot, category: 'Tech & Development' },
  { value: 'Game Development', label: 'Game Development', icon: Gamepad2, category: 'Tech & Development' },
  
  // Writing & Content
  { value: 'Copywriting', label: 'Copywriting', icon: FileEdit, category: 'Writing & Content' },
  { value: 'Content Writing', label: 'Content Writing / Blogging', icon: FileText, category: 'Writing & Content' },
  { value: 'Scriptwriting', label: 'Scriptwriting', icon: BookOpen, category: 'Writing & Content' },
  { value: 'Technical Writing', label: 'Technical Writing', icon: FileText, category: 'Writing & Content' },
  { value: 'Ghostwriting', label: 'Ghostwriting', icon: PenTool, category: 'Writing & Content' },
  
  // Marketing & Social Media
  { value: 'Social Media Management', label: 'Social Media Management', icon: Share2, category: 'Marketing & Social Media' },
  { value: 'Digital Marketing', label: 'Digital Marketing', icon: Megaphone, category: 'Marketing & Social Media' },
  { value: 'SEO/SEM', label: 'SEO / SEM Specialist', icon: Search, category: 'Marketing & Social Media' },
  { value: 'Email Marketing', label: 'Email Marketing', icon: Mail, category: 'Marketing & Social Media' },
  { value: 'Brand Strategy', label: 'Brand Strategy & Growth', icon: Target, category: 'Marketing & Social Media' },
  
  // Business, Data & Finance
  { value: 'Virtual Assistant', label: 'Virtual Assistant (VA)', icon: Users, category: 'Business, Data & Finance' },
  { value: 'Data Analysis', label: 'Data Analysis / Data Entry', icon: BarChart3, category: 'Business, Data & Finance' },
  { value: 'Finance Consulting', label: 'Finance Consulting / Bookkeeping', icon: DollarSign, category: 'Business, Data & Finance' },
  { value: 'Project Management', label: 'Project Management', icon: ClipboardList, category: 'Business, Data & Finance' },
  { value: 'Customer Support', label: 'Customer Support / Chat Support', icon: MessageSquare, category: 'Business, Data & Finance' },
  
  // Audio, Music & Voice
  { value: 'Voice Acting', label: 'Voice Acting / Voice-Over', icon: Mic, category: 'Audio, Music & Voice' },
  { value: 'Music Production', label: 'Music Production / Composition', icon: Music, category: 'Audio, Music & Voice' },
  { value: 'Sound Design', label: 'Sound Design', icon: Headphones, category: 'Audio, Music & Voice' },
  { value: 'Podcast Editing', label: 'Podcast Editing', icon: Radio, category: 'Audio, Music & Voice' },
  { value: 'Audiobook Production', label: 'Audiobook Production', icon: BookOpen, category: 'Audio, Music & Voice' },
  
  // AI & Emerging Tech
  { value: 'Prompt Engineering', label: 'Prompt Engineering', icon: Sparkles, category: 'AI & Emerging Tech' },
  { value: 'AI Video Generation', label: 'AI Video & Image Generation', icon: Camera, category: 'AI & Emerging Tech' },
  { value: 'Chatbot Development', label: 'Chatbot Developer', icon: Bot, category: 'AI & Emerging Tech' },
  { value: 'AR/VR Design', label: 'AR/VR Designer', icon: Box, category: 'AI & Emerging Tech' },
  { value: 'Data Labeling', label: 'Data Labeling / AI Training', icon: Database, category: 'AI & Emerging Tech' },
  
  // 3D & Specialized
  { value: '3D Modeling', label: '3D Modeling & Rendering', icon: Box, category: 'Creative & Design' }
];

export const getProjectTypeIcon = (type) => {
  const projectType = PROJECT_TYPES.find(t => t.value === type);
  return projectType ? projectType.icon : null;
};

export const getProjectTypeConfig = (type) => {
  return PROJECT_TYPES.find(t => t.value === type);
};
