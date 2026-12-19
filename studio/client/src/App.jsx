import { isPreview } from './api.js';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Presets from './pages/Presets.jsx';
import Architecture from './pages/Architecture.jsx';
import Auth from './pages/Auth.jsx';

export default function App() {
  return <Routes><Route path="/login" element={<Auth />} /><Route element={isPreview || localStorage.getItem('glowline-token') ? <Layout /> : <Navigate to="/login" replace />}>
    <Route index element={<Dashboard />} />
    <Route path="projects" element={<Projects />} />
    <Route path="projects/:projectId" element={<ProjectDetail />} />
    <Route path="presets" element={<Presets />} />
    <Route path="architecture" element={<Architecture />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Route></Routes>;
}
