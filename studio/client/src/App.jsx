import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Presets from './pages/Presets.jsx';
import Architecture from './pages/Architecture.jsx';

export default function App() {
  return <Routes><Route element={<Layout />}>
    <Route index element={<Dashboard />} />
    <Route path="projects" element={<Projects />} />
    <Route path="projects/:projectId" element={<ProjectDetail />} />
    <Route path="presets" element={<Presets />} />
    <Route path="architecture" element={<Architecture />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Route></Routes>;
}
