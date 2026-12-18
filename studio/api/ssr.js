// Public, server-rendered architecture introduction. React escapes text by default.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const h = React.createElement;
export function renderAbout() {
  return '<!doctype html>' + renderToStaticMarkup(h('html', { lang: 'en' },
    h('head', null, h('meta', { charSet: 'utf-8' }), h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }), h('title', null, 'About GlowLine Studio')),
    h('body', null, h('main', null, h('h1', null, 'About GlowLine Studio'),
      h('p', null, 'GlowLine connects a Windows music visualizer with a workspace for projects and scene presets.'),
      h('h2', null, 'How data moves'), h('ul', null,
        h('li', null, 'React sends requests to the Express API.'),
        h('li', null, 'PostgreSQL stores accounts, projects and listening sessions.'),
        h('li', null, 'MongoDB stores embedded scene settings and Redis caches short-lived results.'),
        h('li', null, 'The API can request structured scene suggestions from OpenAI.')),
      h('a', { href: '/' }, 'Return to Studio')))));
}
