import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { StudioGuide } from '../../api/ssr-page.js';

// Reuse the server's component and initial state to avoid hydration mismatches.
hydrateRoot(document.getElementById('guide-root'), React.createElement(StudioGuide));
