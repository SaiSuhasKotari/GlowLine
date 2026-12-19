import React, { useState } from 'react';
const h = React.createElement;

// Function declarations are hoisted. This helper is intentionally called before
// its declaration so the guide can demonstrate the rule with real page data.
export function StudioGuide() {
  const [expanded, setExpanded] = useState(false);
  const sections = guideSections();
  return h('main', { className: 'guide-layout' },
    h('header', null, h('p', { className: 'guide-label' }, 'GLOWLINE STUDIO'),
      h('h1', null, 'How the studio works'),
      h('p', null, 'Explore the architecture behind your listening workspace.')),
    h('div', { className: 'guide-grid' }, ...sections.map(section =>
      h('article', { key: section.title, className: 'guide-card' },
        h('h2', null, section.title), h('p', null, section.description)))),
    h('button', { type: 'button', 'aria-expanded': expanded, 'aria-controls': 'guide-details',
      onClick: () => setExpanded(value => !value) }, expanded ? 'Hide technical details' : 'Show technical details'),
    h('section', { id: 'guide-details', hidden: !expanded },
      h('h2', null, 'Data relationships'),
      h('p', null, 'A preset embeds its visual settings and references a reusable MongoDB collection when assigned.')),
    h('a', { href: '/' }, 'Return to Studio'));
}

function guideSections() {
  return [
    { title: 'Projects', description: 'PostgreSQL stores projects and listening sessions with primary and foreign keys.' },
    { title: 'Scenes', description: 'MongoDB embeds scene settings and can reference reusable collections.' },
    { title: 'Performance', description: 'Redis caches owner-scoped project lists and invalidates them after writes.' }
  ];
}
