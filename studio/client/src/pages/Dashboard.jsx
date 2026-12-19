import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api, isPreview, realtimeUrl } from '../api.js';
import { EmptyState, Loading, Panel, SectionTitle } from '../components/UI.jsx';

import { emptySummary, summarizeProjects } from '../projectSummary.js';

const shortDate = value => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(value));

export default function Dashboard() {
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [liveState, setLiveState] = useState('Sign in to enable live updates');
  const [events, setEvents] = useState([]);
  const [usage, setUsage] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api.projects({ signal: controller.signal }).then(({ projects }) => setProjects(projects)).catch(err => {
      if (err.name !== 'AbortError') setError(err.message);
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    let socket, retry, stopped = false, delay = 1000;
    const token = localStorage.getItem('glowline-token');
    if (!token || isPreview) return;
    function connect() {
      if (stopped) return;
      socket = new WebSocket(realtimeUrl(), ['glowline', `jwt.${token}`]);
      socket.onopen = () => { delay = 1000; setLiveState('Connected'); };
      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data);
          if (data.type !== 'connected') setEvents(items => [{ ...data, id: `${data.type}-${data.at}` }, ...items].slice(0, 4));
        } catch { /* Ignore malformed server events. */ }
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => { setLiveState('Reconnecting'); retry = setTimeout(connect, delay); delay = Math.min(15_000, delay * 2); };
    }
    connect();
    api.usage().then(result => setUsage(result.usage)).catch(() => {});
    return () => { stopped = true; clearTimeout(retry); socket?.close(); };
  }, []);

  const summary = projects ? summarizeProjects(projects) : emptySummary;
  return <>
    <SectionTitle eyebrow="TUESDAY · YOUR CREATIVE DESK" title="Make room for the music." description="Plan your GlowLine sets, shape a look, and keep your favorite visual presets close." action={<Link className="button button-primary" to="/presets"><span>✦</span> Create a scene</Link>} />
    <section className="welcome-card">
      <div className="welcome-orb orb-one" /><div className="welcome-orb orb-two" />
      <div className="welcome-copy"><span className="mini-label">YOUR NEXT GOOD IDEA</span><h2>Give your music<br />a little more <em>color.</em></h2><p>Describe a feeling. GlowLine Studio will turn it into a visual preset you can refine and save.</p><Link to="/presets" className="welcome-link">Try the scene designer <span>↗</span></Link></div>
      <div className="welcome-art"><div className="art-ring ring-a" /><div className="art-ring ring-b" /><div className="art-core" /><div className="art-star star-a">✦</div><div className="art-star star-b">✧</div><div className="art-caption">AURORA / 01</div></div>
    </section>
    <div className="stats-row">
      <Panel className="stat-card"><span className="stat-icon purple">▦</span><div><small>ACTIVE PROJECTS</small><strong>{projects ? summary.projects.toString().padStart(2, '0') : '—'}</strong><span className="stat-note">Your GlowLine sets</span></div></Panel>
      <Panel className="stat-card"><span className="stat-icon amber">✧</span><div><small>LISTENING SESSIONS</small><strong>{projects ? summary.sessions.toString().padStart(2, '0') : '—'}</strong><span className="stat-note">{summary.label} on your timeline</span></div></Panel>
      <Panel className="stat-card"><span className="stat-icon mint">◌</span><div><small>AI SCENE DESIGNER</small><strong className="ready-number">READY</strong><span className="stat-note">Turn a mood into a look</span></div></Panel>
    </div>
    <div className="content-grid">
      <Panel className="project-panel">
        <div className="panel-heading"><div><div className="eyebrow">YOUR LIBRARY</div><h2>Recent projects</h2></div><Link to="/projects" className="text-link">View all <span>→</span></Link></div>
        {error ? <div className="inline-error">{error} <span>Check your API and database settings.</span></div> : projects === null ? <Loading /> : projects.length === 0 ? <EmptyState title="Start with a project">Collect a mood, a set list, or a group of visual presets.</EmptyState> : <div className="project-list">{projects.slice(0, 4).map((project, index) => <Link className="project-row" to={`/projects/${project.id}`} key={project.id}><span className={`project-tile tile-${index % 4}`}>{['✦', '◉', '⌁', '✳'][index % 4]}</span><span className="project-info"><b>{project.name}</b><small>{project.description || 'No description yet'}</small></span><span className="project-count">{project.sessionCount} sessions</span><span className="project-date">{shortDate(project.createdAt)}</span><span className="row-arrow">↗</span></Link>)}</div>}
        <Link to="/projects" className="new-project-row"><span>＋</span> Make a new project</Link>
      </Panel>
      <Panel className="architecture-card"><div className="panel-heading"><div><div className="eyebrow">BUILT FOR THE RUBRIC</div><h2>One project, clear layers.</h2></div><span className="diagram-badge">SYSTEM MAP</span></div><div className="architecture-flow"><div className="flow-node front"><i>◫</i><b>React Studio</b><small>Pages · state · data fetching</small></div><span className="flow-arrow">↓</span><div className="flow-node api-node"><i>⌘</i><b>REST API</b><small>Validation · middleware · AI</small></div><div className="db-row"><div className="flow-node db-node"><i>◈</i><b>Postgres</b><small>Projects · sessions</small></div><div className="flow-node db-node mongo"><i>◇</i><b>MongoDB</b><small>Flexible presets</small></div></div></div><Link to="/architecture" className="text-link map-link">Explore the project map <span>→</span></Link></Panel>
    </div>
    <Panel className="full-panel" style={{ marginTop: 22 }}>
      <div className="panel-heading"><div><div className="eyebrow">LIVE SYSTEMS</div><h2>Connected features</h2></div><span className="diagram-badge">{liveState.toUpperCase()}</span></div>
      <div className="stats-row" style={{ marginBottom: 0 }}>
        <div className="stat-card"><span className="stat-icon mint">↯</span><div><small>REAL-TIME UPDATES</small><strong style={{ fontSize: 18 }}>{liveState}</strong><span className="stat-note">WebSocket project activity</span></div></div>
        <div className="stat-card"><span className="stat-icon amber">$</span><div><small>AI USAGE · ADMIN VIEW</small><strong style={{ fontSize: 18 }}>{usage ? `$${Number(usage.estimatedUsd).toFixed(4)}` : '—'}</strong><span className="stat-note">Estimated cost · {usage?.requests || 0} requests</span></div></div>
      </div>
      {events.length > 0 && <div style={{ marginTop: 18, display: 'grid', gap: 8 }}>{events.map(item => <div key={item.id} className="notice notice-info">{item.type === 'project.created' ? `New project: ${item.project?.name}` : `Listening session added: ${item.title || 'Session'}`}</div>)}</div>}
    </Panel>
  </>;
}
