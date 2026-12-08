import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import Layout from './components/Layout';
import { WorkspaceProvider } from './components/Workspaces';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Clients = lazy(() => import('./pages/Clients'));
const ClientDetail = lazy(() => import('./pages/ClientDetail'));
const Tasks = lazy(() => import('./pages/Tasks'));
const TaskDetail = lazy(() => import('./pages/TaskDetail'));
const Finance = lazy(() => import('./pages/Finance'));
const Notes = lazy(() => import('./pages/Notes'));
const Boards = lazy(() => import('./pages/Boards'));
const BoardView = lazy(() => import('./pages/BoardView'));
const WorkMap = lazy(() => import('./pages/WorkMap'));
const Invoices = lazy(() => import('./pages/Invoices'));
const InvoiceEditor = lazy(() => import('./pages/InvoiceEditor'));
const InvoicePrint = lazy(() => import('./pages/InvoicePrint'));
const Content = lazy(() => import('./pages/Content'));
const Orders = lazy(() => import('./pages/Business').then((m) => ({ default: m.Orders })));
const Products = lazy(() => import('./pages/Business').then((m) => ({ default: m.Products })));
const Expenses = lazy(() => import('./pages/Business').then((m) => ({ default: m.Expenses })));

// warm the other screens in the background once the first one is shown


function Preloader() {
  useEffect(() => {
    const id = setTimeout(() => {
      import('./pages/Projects'); import('./pages/Tasks'); import('./pages/Clients'); import('./pages/Notes');
      import('./pages/Boards'); import('./pages/BoardView'); import('./pages/Finance'); import('./pages/ProjectDetail');
      import('./pages/WorkMap'); import('./pages/Invoices'); import('./pages/InvoiceEditor');
    }, 1200);
    return () => clearTimeout(id);
  }, []);
  return null;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { document.getElementById('main-scroll')?.scrollTo({ top: 0 }); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/print/invoice/:id" element={<Suspense fallback={null}><InvoicePrint /></Suspense>} />
            <Route path="*" element={<Shell />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}

function Shell() {
  return (
    <WorkspaceProvider>
          <ScrollTop />
          <Preloader />
          <Layout>
            <Suspense fallback={<div className="h-[60vh]" />}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/clients/:id" element={<ClientDetail />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/tasks/:id" element={<TaskDetail />} />
              <Route path="/finance" element={<Finance />} />
              <Route path="/notes" element={<Notes />} />
              <Route path="/boards" element={<Boards />} />
              <Route path="/boards/:id" element={<BoardView />} />
              <Route path="/map" element={<WorkMap />} />
              <Route path="/invoices" element={<Invoices />} />
              <Route path="/invoices/new" element={<InvoiceEditor />} />
              <Route path="/invoices/:id" element={<InvoiceEditor key="edit" />} />
              <Route path="/content" element={<Content />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/products" element={<Products />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </Layout>
    </WorkspaceProvider>
  );
}
