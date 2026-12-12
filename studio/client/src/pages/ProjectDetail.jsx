import { Link, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Button, EmptyState, Loading, Notice, Panel, SectionTitle, SourceBadge } from '../components/UI.jsx';

const dateTime = value => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

export default function ProjectDetail() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', artist: '', musicSource: 'spotify' });
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try { setProject((await api.project(projectId)).project); setError(''); }
    catch (err) { setError(err.message); setProject(false); }
  }
  useEffect(() => { refresh(); }, [projectId]);

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await api.createSession(projectId, form);
      setForm({ title: '', artist: '', musicSource: 'spotify' }); setShowForm(false); await refresh();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  if (project === null) return <Loading />;
  if (project === false) return <><Notice tone="error">{error || 'Project not found.'}</Notice><Link to="/projects" className="text-link">← Back to projects</Link></>;

  return <>
    <div className="back-link"><Link to="/projects">← Projects</Link><span>/</span><span>{project.name}</span></div>
    <SectionTitle eyebrow="PROJECT DETAILS" title={project.name} description={project.description || 'A listening project and its saved visual direction.'} action={<Button onClick={() => setShowForm(open => !open)}>{showForm ? 'Close' : '＋ Add session'}</Button>} />
    {error && <Notice tone="error">{error}</Notice>}
    <div className="detail-stats"><Panel className="detail-stat"><small>LISTENING SESSIONS</small><strong>{project.sessionCount}</strong></Panel><Panel className="detail-stat"><small>VISUAL PRESETS</small><strong><Link to={`/presets?projectId=${project.id}`}>Explore presets ↗</Link></strong></Panel><Panel className="detail-stat"><small>PROJECT CREATED</small><strong>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(project.createdAt))}</strong></Panel></div>
    {showForm && <Panel className="form-panel"><div className="eyebrow">ADD TO YOUR TIMELINE</div><form className="session-form" onSubmit={submit}><label>Track title<input required maxLength="160" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Song name" /></label><label>Artist<input maxLength="160" value={form.artist} onChange={e => setForm({ ...form, artist: e.target.value })} placeholder="Artist name" /></label><label>Music app<select value={form.musicSource} onChange={e => setForm({ ...form, musicSource: e.target.value })}><option value="spotify">Spotify</option><option value="apple">Apple Music</option><option value="amazon">Amazon Music</option><option value="youtube-music">YouTube Music</option></select></label><Button disabled={saving}>{saving ? 'Saving…' : 'Save session'}</Button></form></Panel>}
    <Panel className="full-panel"><div className="panel-heading"><div><div className="eyebrow">PLAY HISTORY</div><h2>Listening sessions</h2></div><span className="muted">PostgreSQL · joined timeline</span></div>{project.sessions.length ? <div className="session-list">{project.sessions.map(session => <div className="session-row" key={session.id}><span className="session-disc">♫</span><span className="session-title"><b>{session.title}</b><small>{session.artist || 'Unknown artist'}</small></span><SourceBadge source={session.musicSource} /><time>{dateTime(session.playedAt)}</time></div>)}</div> : <EmptyState title="No listening sessions yet">Add a track to start this project's history.</EmptyState>}</Panel>
  </>;
}
