import { useState } from 'react';
import { api, isPreview } from '../api.js';
import { Panel, SectionTitle } from '../components/UI.jsx';

const coverage = [
  { title: 'React + JavaScript', tone: 'violet', text: 'React Router pages, shared components, hook-based state, effect cleanup, and API calls use async/await. The request logger and API factory demonstrate closures; the concept guide explains hoisting, the event loop, and callbacks vs promises.' },
  { title: 'Express REST API', tone: 'amber', text: 'Projects and presets use resource-shaped endpoints. Validation, request IDs, security headers, CORS, not-found handling, and one centralized error middleware protect the request path.' },
  { title: 'PostgreSQL + Sequelize', tone: 'blue', text: 'Users, projects, sessions, audit events, uploads, and AI usage have relational keys and indexes. Sequelize transactions group writes; parameterized SQL covers joins, filtering, and aggregation.' },
  { title: 'MongoDB', tone: 'mint', text: 'Preset documents store evolving scene settings. A strict Mongoose schema validates nested config, timestamps records, and enforces a project/name uniqueness rule.' },
  { title: 'OpenAI + AI patterns', tone: 'rose', text: 'The scene designer supports structured output, palette function calling, streaming, RAG note retrieval, and token tracking with estimated costs. Output is validated before saving.' },
  { title: 'Auth + application safety', tone: 'violet', text: 'Optional JWT authentication, scrypt password hashing, owner/viewer/admin checks, API rate limiting, request validation, and private image upload checks run on the server.' },
  { title: 'Cache + real time', tone: 'mint', text: 'Redis caches project lists and shares rate-limit windows. Authenticated WebSocket clients receive project and listening-session events.' },
  { title: 'Secrets + Git + delivery', tone: 'gray', text: 'Environment examples document local settings and .env files stay out of Git. Docker, Render, and Vercel templates plus unit/API integration test files support delivery.' }
];

const requestFlow = [
  ['01', 'React page', 'User creates a project or describes a scene.'],
  ['02', 'REST endpoint', 'Express middleware adds an ID, validates input, and routes the request.'],
  ['03', 'Service + database', 'Postgres, MongoDB, Redis, and AI services handle their defined roles.'],
  ['04', 'Validated response', 'The API returns the right HTTP status and a stable JSON shape or stream.'],
  ['05', 'React state', 'The page updates its state and rerenders the affected components.']
];

export default function Architecture() {
  const [billingMessage, setBillingMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function checkout() {
    setBusy(true); setBillingMessage('');
    try {
      const { url } = await api.checkout();
      window.location.assign(url);
    } catch (error) { setBillingMessage(error.message); }
    finally { setBusy(false); }
  }
  async function paymentStatus() {
    setBusy(true); setBillingMessage('');
    try {
      const { checkouts } = await api.billingStatus();
      setBillingMessage(checkouts.length ? checkouts.map(c => c.status + ' · ' + new Date(c.created_at).toLocaleDateString()).join(' | ') : 'No checkouts yet.');
    } catch (error) { setBillingMessage(error.message); }
    finally { setBusy(false); }
  }
  return <>
    <SectionTitle eyebrow="PROJECT MAP / RUBRIC GUIDE" title="A clear path through the stack." description="GlowLine Studio connects one real feature across the frontend, API, databases, and AI service." />
    <Panel className="flow-panel"><div className="panel-heading"><div><div className="eyebrow">SYSTEM DESIGN</div><h2>From a creative brief to a saved scene.</h2></div><span className="diagram-badge">5 STEPS</span></div><div className="request-flow">{requestFlow.map(([number, title, detail], index) => <div className="flow-step" key={number}><span className="flow-number">{number}</span><div><h3>{title}</h3><p>{detail}</p></div>{index < requestFlow.length - 1 && <span className="flow-chevron">→</span>}</div>)}</div></Panel>
    <div className="architecture-title"><div className="eyebrow">RUBRIC COVERAGE</div><h2>Concepts with a home in the project.</h2><p>The detailed evidence list is also in <code>docs/RUBRIC_MAP.md</code>.</p></div>
    <div className="coverage-grid">{coverage.map((item, index) => <Panel className="coverage-card" key={item.title}><div className={`coverage-icon ${item.tone}`}>{['◫', '⌘', '▤', '◇', '✦', '♙', '↯', '⌑'][index]}</div><span className="coverage-number">0{index + 1}</span><h3>{item.title}</h3><p>{item.text}</p></Panel>)}</div>
    {!isPreview && <Panel className="full-panel"><div className="eyebrow">OPTIONAL STRIPE INTEGRATION</div><h2>Support GlowLine</h2>
      <p>Signed-in owners can open the configured Stripe Checkout page. Use test-mode keys for coursework.</p>
      <button disabled={busy} onClick={checkout}>Open checkout</button> <button disabled={busy} onClick={paymentStatus}>View payment status</button>
      {billingMessage && <p role="status">{billingMessage}</p>}
    </Panel>}
    <Panel className="design-principle"><span className="principle-icon">✧</span><div><div className="eyebrow">DESIGN DECISION</div><h2>Each technology has a job.</h2><p>SQL models things that relate to each other. MongoDB holds flexible preset settings. The language model proposes a scene, while deterministic validation and the user decide what gets saved.</p></div></Panel>
  </>;
}
