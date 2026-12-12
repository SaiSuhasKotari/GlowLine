import { Panel, SectionTitle } from '../components/UI.jsx';

const coverage = [
  { title: 'React + JavaScript', tone: 'violet', text: 'React Router pages, shared components, hook-based state, effect cleanup, and API calls use async/await. The request logger and API factory demonstrate closures; the concept guide explains hoisting, the event loop, and callbacks vs promises.' },
  { title: 'Express REST API', tone: 'amber', text: 'Projects and presets use resource-shaped endpoints. Validation, request IDs, security headers, CORS, not-found handling, and one centralized error middleware protect the request path.' },
  { title: 'PostgreSQL', tone: 'blue', text: 'Users, projects, and listening sessions use UUID primary keys and foreign keys. Project history uses a parameterized LEFT JOIN with aggregation.' },
  { title: 'MongoDB', tone: 'mint', text: 'Preset documents store evolving scene settings. A strict Mongoose schema validates nested config, timestamps records, and enforces a project/name uniqueness rule.' },
  { title: 'OpenAI Responses API', tone: 'rose', text: 'A prompt-engineered scene designer requests a JSON-schema-constrained preset. Output is parsed and validated again before the client can save it.' },
  { title: 'Secrets + Git', tone: 'gray', text: 'API keys and database URLs stay in a local .env file, excluded from Git. .env.example documents required names; the Git workflow guide covers branches, commits, review, and merges.' }
];

const requestFlow = [
  ['01', 'React page', 'User creates a project or describes a scene.'],
  ['02', 'REST endpoint', 'Express middleware adds an ID, validates input, and routes the request.'],
  ['03', 'Service + database', 'Postgres stores related project data; Mongo stores flexible presets.'],
  ['04', 'Validated response', 'The API returns the right HTTP status and a stable JSON shape.'],
  ['05', 'React state', 'The page updates its state and rerenders the affected components.']
];

export default function Architecture() {
  return <>
    <SectionTitle eyebrow="PROJECT MAP / RUBRIC GUIDE" title="A clear path through the stack." description="GlowLine Studio connects one real feature across the frontend, API, databases, and AI service." />
    <Panel className="flow-panel"><div className="panel-heading"><div><div className="eyebrow">SYSTEM DESIGN</div><h2>From a creative brief to a saved scene.</h2></div><span className="diagram-badge">5 STEPS</span></div><div className="request-flow">{requestFlow.map(([number, title, detail], index) => <div className="flow-step" key={number}><span className="flow-number">{number}</span><div><h3>{title}</h3><p>{detail}</p></div>{index < requestFlow.length - 1 && <span className="flow-chevron">→</span>}</div>)}</div></Panel>
    <div className="architecture-title"><div className="eyebrow">RUBRIC COVERAGE</div><h2>Concepts with a home in the project.</h2><p>The detailed evidence list is also in <code>docs/RUBRIC_MAP.md</code>.</p></div>
    <div className="coverage-grid">{coverage.map((item, index) => <Panel className="coverage-card" key={item.title}><div className={`coverage-icon ${item.tone}`}>{['◫', '⌘', '▤', '◇', '✦', '⌑'][index]}</div><span className="coverage-number">0{index + 1}</span><h3>{item.title}</h3><p>{item.text}</p></Panel>)}</div>
    <Panel className="design-principle"><span className="principle-icon">✧</span><div><div className="eyebrow">DESIGN DECISION</div><h2>Each technology has a job.</h2><p>SQL models things that relate to each other. MongoDB holds flexible preset settings. The language model proposes a scene, while deterministic validation and the user decide what gets saved.</p></div></Panel>
  </>;
}
