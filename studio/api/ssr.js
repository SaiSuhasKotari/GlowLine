import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudioGuide } from './ssr-page.js';

export function renderAbout({ production = false } = {}) {
  const markup = renderToString(React.createElement(StudioGuide));
  const entry = production ? '/assets/ssr-entry.js' : '/src/ssr-entry.js';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>About GlowLine Studio</title><link rel="stylesheet" href="/ssr-guide.css"></head>' +
    '<body><div id="guide-root">' + markup + '</div>' +
    '<script type="module" src="' + entry + '"></script></body></html>';
}
