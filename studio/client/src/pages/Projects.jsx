import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Button, EmptyState, Loading, Notice, Panel, SectionTitle } from '../components/UI.jsx';

export default function Projects() {
  const [projects, setProjects] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  async function refresh() {
    try { setProjects((await api.projects()).projects); setError(''); }
    catch (err) { setError(err.message); setProjects([]); }
  }
  useEffect(() => { refresh(); }, []);

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await api.createProject({ name, description });
      setName(''); setDescription(''); setShowForm(false); await refresh();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  return <>
    <SectionTitle eyebrow="WORKSPACE / PROJECTS" title="Every set starts somewhere." description="Keep listening sessions and visual directions organized by project." action={<Button onClick={() => setShowForm(value => !value)}>{showForm ? 'Close' : '＋ New project'}</Button>} />
    {error && <Notice tone="error">{error}</Notice>}
    {showForm && <Panel className="form-panel"><form onSubmit={submit} className="project-form"><label>Project name<input value={name} onChange={event => setName(event.target.value)} required minLength="2" maxLength="80" placeholder="e.g. Sunday morning" /></label><label>What is this set for?<textarea value={description} onChange={event => setDescription(event.target.value)} maxLength="500" placeholder="A little context helps you find it later." /></label><Button disabled={saving}>{saving ? 'Saving…' : 'Create project'}</Button></form></Panel>}
    <Panel className="full-panel"><div className="panel-heading"><div><div className="eyebrow">PROJECT LIBRARY</div><h2>{projects?.length ?? '—'} projects</h2></div><span className="muted">Sorted by latest</span></div>{projects === null ? <Loading /> : projects.length ? <div className="projects-grid">{projects.map((project, i) => <Link key={project.id} to={`/projects/${project.id}`} className="project-card"><div className={`card-art card-art-${i % 4}`}><span>{['✦', '◉', '⌁', '✳'][i % 4]}</span><small>GLOWLINE / SET {String(i + 1).padStart(2, '0')}</small></div><div className="project-card-body"><div><h3>{project.name}</h3><p>{project.description || 'No description yet.'}</p></div><div className="card-meta"><span>{project.sessionCount} listening sessions</span><span>↗</span></div></div></Link>)}</div> : <EmptyState title="Your first project is waiting">Create a project to group a listening timeline and its visual presets.</EmptyState>}</Panel>
  </>;
}
