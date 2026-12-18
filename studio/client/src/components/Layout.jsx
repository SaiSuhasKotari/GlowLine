import { Link, NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api, isPreview } from '../api.js';

const links = [
  { to: '/', label: 'Overview', icon: '◫', end: true },
  { to: '/projects', label: 'Projects', icon: '▦' },
  { to: '/presets', label: 'Scene presets', icon: '✧' },
  { to: '/architecture', label: 'Project map', icon: '⌘' }
];

export default function Layout() {
  const [health, setHealth] = useState('checking');
  const [authRequired, setAuthRequired] = useState(false);
  const [signedIn, setSignedIn] = useState(Boolean(localStorage.getItem('glowline-token')));
  useEffect(() => {
    let active = true;
    api.health().then(result => { if (active) { setHealth(result.status); setAuthRequired(Boolean(result.authRequired)); } })
      .catch(() => { if (active) setHealth('offline'); });
    return () => { active = false; };
  }, []);

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">G</span><span>GlowLine<small>STUDIO</small></span></div>
      <div className="workspace-pill"><span className="workspace-dot" /> Personal workspace <span className="chevron">⌄</span></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="nav-links">{links.map(link => <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><span className="nav-icon">{link.icon}</span>{link.label}</NavLink>)}{!isPreview && <a className="nav-link" href="/about-studio"><span className="nav-icon">◈</span>Server-rendered guide</a>}</nav>
      <div className="sidebar-bottom">
        <div className={`connection-card connection-${health}`}><span className="connection-dot" /><div><b>{health === 'ok' ? 'Systems connected' : health === 'offline' ? 'API unavailable' : 'Checking services'}</b><small>{isPreview ? 'Interactive preview mode' : 'PostgreSQL · MongoDB'}</small></div></div>
        {authRequired && <div className="profile"><span className="avatar">G</span><span><b>{signedIn ? 'Signed in' : 'Guest workspace'}</b><small>{signedIn ? 'Account protected' : 'Sign in to continue'}</small></span>{signedIn ? <button className="more" onClick={() => { api.logout(); setSignedIn(false); window.location.reload(); }}>Sign out</button> : <Link className="more" to="/login">Sign in</Link>}</div>}
        {!authRequired && <div className="profile"><span className="avatar">H</span><span><b>GlowLine maker</b><small>Local workspace</small></span><span className="more">•••</span></div>}
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><i>/</i><b>GlowLine Studio</b></div><div className="top-actions"><span className="status-chip"><span className="live-dot" /> {isPreview ? 'Preview' : health === 'ok' ? 'Live' : 'Local'}</span><button className="icon-button" aria-label="Help">?</button><span className="top-avatar">H</span></div></header>
      {isPreview && <div className="preview-ribbon"><span>✦</span> Interactive preview · changes stay in this browser session</div>}
      <div className="page-content"><Outlet /></div>
    </main>
  </div>;
}
