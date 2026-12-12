export function Button({ children, variant = 'primary', className = '', ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}

export function Panel({ children, className = '' }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function SectionTitle({ eyebrow, title, description, action }) {
  return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

export function Notice({ children, tone = 'info' }) { return <div className={`notice notice-${tone}`}>{children}</div>; }

export function Loading({ label = 'Loading your GlowLine data…' }) { return <div className="loading"><span className="spinner" />{label}</div>; }

export function EmptyState({ title, children }) { return <div className="empty-state"><span className="empty-icon">✦</span><h3>{title}</h3><p>{children}</p></div>; }

export function SourceBadge({ source }) {
  const labels = { spotify: 'Spotify', apple: 'Apple Music', amazon: 'Amazon Music', 'youtube-music': 'YouTube Music' };
  return <span className="source-badge">{labels[source] || source}</span>;
}
