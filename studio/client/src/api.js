const query = new URLSearchParams(window.location.search);
export const isPreview = import.meta.env.VITE_PREVIEW_MODE === 'true' || query.get('preview') === '1';
export const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
export function realtimeUrl() {
  const url = new URL(apiBase, window.location.href);
  url.pathname = `${url.pathname.replace(/\/$/, '')}/live`;
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

const demoProjectId = 'a31b10b9-f6cb-49e0-b64f-59a486d24193';
const demoProjects = [{
  id: demoProjectId, name: 'Midnight Sessions', description: 'A calm set of looks for late-night listening.', sessionCount: 12,
  createdAt: '2026-12-08T18:20:00.000Z'
}];
const demoPresets = [{
  id: '6930bd8824a16910a71c4101', projectId: demoProjectId, name: 'Blue hour',
  prompt: 'Cool blue, steady and quiet for reading after dark.',
  config: { style: 'aurora', motion: 'steady', color: '#7896FF', intensity: 0.58, rationale: 'A slow blue aurora keeps the room calm without pulling focus.' },
  updatedAt: '2026-12-09T12:00:00.000Z'
}, {
  id: '6930bd8824a16910a71c4102', projectId: demoProjectId, name: 'Afterglow',
  prompt: 'Warm amber and gentle beat motion for a relaxed drive.',
  config: { style: 'breathe', motion: 'beat', color: '#F2A65A', intensity: 0.74, rationale: 'A warm breathing glow follows the beat without becoming harsh.' },
  updatedAt: '2026-12-09T10:30:00.000Z'
}];
const demoSessions = [
  { id: 's-1', title: 'Golden', artist: 'Jill Scott', musicSource: 'spotify', playedAt: '2026-12-09T20:12:00.000Z' },
  { id: 's-2', title: 'Weightless', artist: 'Arlo Parks', musicSource: 'apple', playedAt: '2026-12-08T21:45:00.000Z' }
];
const demoKnowledge = [];
const demoCollections = [];

// The returned methods close over one request function. Preview mode keeps this UI usable without a database.
export function createApiClient(baseUrl = '/api') {
  async function request(path, options = {}) {
    if (isPreview) return previewRequest(path, options);
    const token = localStorage.getItem('glowline-token');
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
    });
    const payload = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && token && !path.startsWith('/auth/login') && localStorage.getItem('glowline-token') === token) {
        localStorage.removeItem('glowline-token');
        window.location.replace('/login');
      }
      const error = new Error(payload?.error?.message || `Request failed (${response.status}).`);
      error.status = response.status;
      error.code = payload?.error?.code;
      throw error;
    }
    if ((path === '/auth/login' || path === '/auth/register') && payload?.token) localStorage.setItem('glowline-token', payload.token);
    return payload;
  }

  return {
    health: () => request('/health'),
    login: input => request('/auth/login', { method: 'POST', body: input }),
    register: input => request('/auth/register', { method: 'POST', body: input }),
    logout: () => localStorage.removeItem('glowline-token'),
    me: () => request('/auth/me'),
    usage: () => request('/admin/usage'),
    collections: () => request('/collections'),
    createCollection: name => request('/collections', { method: 'POST', body: { name } }),
    collectionPresets: id => request('/collections/' + encodeURIComponent(id) + '/presets'),
    presetStats: id => request('/presets/stats' + (id ? '?projectId=' + encodeURIComponent(id) : '')),
    checkout: () => request('/billing/checkout', { method: 'POST' }),
    billingStatus: () => request('/billing/status'),
    projects: options => request('/projects', options),
    project: id => request(`/projects/${encodeURIComponent(id)}`),
    createProject: input => request('/projects', { method: 'POST', body: input }),
    createSession: (id, input) => request(`/projects/${encodeURIComponent(id)}/sessions`, { method: 'POST', body: input }),
    presets: projectId => request(`/presets${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
    createPreset: input => request('/presets', { method: 'POST', body: input }),
    updatePreset: (id, patch) => request(`/presets/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),
    deletePreset: id => request(`/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    generatePreset: input => request('/ai/presets/generate', { method: 'POST', body: input }),
    addKnowledge: input => request('/knowledge', { method: 'POST', body: input }),
    searchKnowledge: (query, limit = 5) => request(`/knowledge/search?query=${encodeURIComponent(query)}&limit=${limit}`),
    streamPreset: (input, onDelta = () => {}) => streamRequest('/ai/presets/stream', input, onDelta),
    uploadImage: file => uploadRequest(file)
  };
}

export const api = createApiClient(apiBase);

async function streamRequest(path, body, onDelta) {
  if (isPreview) return previewRequest('/ai/presets/generate', { method: 'POST', body });
  const response = await fetch(`${apiBase}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(localStorage.getItem('glowline-token') ? { Authorization: `Bearer ${localStorage.getItem('glowline-token')}` } : {}) },
    body: JSON.stringify(body)
  });
  if (!response.ok) { const payload = await response.json().catch(() => null); throw new Error(payload?.error?.message || `Request failed (${response.status}).`); }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '', suggestion = null;
  while (true) {
    const { done, value } = await reader.read(); buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const blocks = buffer.split('\n\n'); buffer = blocks.pop() || '';
    for (const block of blocks) {
      const event = block.match(/^event:\s*(.+)$/m)?.[1];
      const dataText = block.match(/^data:\s*(.+)$/m)?.[1];
      if (!dataText) continue;
      const data = JSON.parse(dataText);
      if (event === 'delta') onDelta(data.delta || '');
      if (event === 'complete') suggestion = data.suggestion;
      if (event === 'error') throw new Error(data.error || 'Streaming generation failed.');
    }
    if (done) break;
  }
  if (!suggestion) throw new Error('The streamed response ended before it returned a preset.');
  return { suggestion };
}

async function uploadRequest(file) {
  if (isPreview) return { file: { id: `preview-${Date.now()}`, originalName: file.name, mimeType: file.type, byteSize: file.size } };
  const token = localStorage.getItem('glowline-token');
  const response = await fetch(`${apiBase}/uploads?name=${encodeURIComponent(file.name)}`, {
    method: 'POST', headers: { 'Content-Type': file.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: file
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Upload failed (${response.status}).`);
  return payload;
}

async function previewRequest(path, options) {
  await new Promise(resolve => setTimeout(resolve, 180));
  const method = options.method || 'GET';
  const body = options.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : {};
  if (path === '/health') return { status: 'ok', services: { postgres: true, mongo: true, ai: true } };
  if (path === '/projects' && method === 'GET') return { projects: [...demoProjects] };
  if (path === '/projects' && method === 'POST') {
    const project = { id: crypto.randomUUID(), ...body, sessionCount: 0, createdAt: new Date().toISOString() };
    demoProjects.unshift(project); return { project };
  }
  if (path === `/projects/${demoProjectId}` && method === 'GET') {
    return { project: { ...demoProjects[0], sessions: [...demoSessions] } };
  }
  const sessionRoute = path.match(/^\/projects\/([^/]+)\/sessions$/);
  if (sessionRoute && method === 'POST') {
    const session = { id: crypto.randomUUID(), ...body, playedAt: new Date().toISOString() };
    demoSessions.unshift(session); demoProjects[0].sessionCount += 1; return { session };
  }
  if (path === '/collections' && method === 'GET') return { collections: [...demoCollections] };
  if (path === '/collections' && method === 'POST') {
    const collection = { id: crypto.randomUUID().replaceAll('-', '').slice(0, 24), name: body.name };
    demoCollections.push(collection); return { collection };
  }
  if (path.startsWith('/presets/stats') && method === 'GET') {
    const projectId = new URLSearchParams(path.split('?')[1] || '').get('projectId');
    const groups = new Map();
    for (const p of demoPresets.filter(p => !projectId || p.projectId === projectId)) {
      const g = groups.get(p.config.style) || { style: p.config.style, count: 0, total: 0 };
      g.count++; g.total += p.config.intensity; groups.set(g.style, g);
    }
    return { stats: [...groups.values()].map(g => ({ style: g.style, count: g.count, averageIntensity: g.total / g.count })) };
  }
  if (path.startsWith('/billing/')) throw previewError(503, 'Checkout is unavailable in preview mode.');
  if (path.startsWith('/presets') && method === 'GET') {
    const projectId = new URLSearchParams(path.split('?')[1] || '').get('projectId');
    return { presets: demoPresets.filter(item => !projectId || item.projectId === projectId).map(item => ({ ...item })) };
  }
  if (path === '/presets' && method === 'POST') {
    const preset = { id: `preview-${crypto.randomUUID()}`, ...body, updatedAt: new Date().toISOString() };
    demoPresets.unshift(preset); return { preset };
  }
  const presetRoute = path.match(/^\/presets\/([^/]+)$/);
  if (presetRoute && method === 'PATCH') {
    const item = demoPresets.find(preset => preset.id === presetRoute[1]);
    if (!item) throw previewError(404, 'Preset not found.');
    Object.assign(item, body, { updatedAt: new Date().toISOString() }); return { preset: { ...item } };
  }
  if (presetRoute && method === 'DELETE') {
    const index = demoPresets.findIndex(preset => preset.id === presetRoute[1]);
    if (index < 0) throw previewError(404, 'Preset not found.');
    demoPresets.splice(index, 1); return null;
  }
  if (path === '/ai/presets/generate' && method === 'POST') {
    const prompt = body.prompt.toLowerCase();
    const color = /blue|cool|night/.test(prompt) ? '#7896FF' : /green|garden|fresh/.test(prompt) ? '#91C98A' : '#F2A65A';
    const style = /lightning|electric/.test(prompt) ? 'lightning' : /plasma/.test(prompt) ? 'plasma' : /storm/.test(prompt) ? 'storm' : /orbit|space|star/.test(prompt) ? 'orbit' : /comet|fast|energy/.test(prompt) ? 'comet' : /breathe|calm|quiet/.test(prompt) ? 'breathe' : 'aurora';
    return { suggestion: { name: 'New light', prompt: body.prompt, config: {
      style, motion: /steady|calm|quiet/.test(prompt) ? 'steady' : 'beat', color, intensity: 0.7,
      rationale: 'Preview suggestion based on the color and mood in your brief.'
    } } };
  }
  if (path === '/knowledge' && method === 'POST') {
    const document = { id: `preview-${crypto.randomUUID()}`, ...body, createdAt: new Date().toISOString() };
    demoKnowledge.unshift(document); return { document };
  }
  if (path.startsWith('/knowledge/search') && method === 'GET') {
    const params = new URLSearchParams(path.split('?')[1] || '');
    const terms = (params.get('query') || '').toLowerCase().split(/\W+/).filter(Boolean);
    const results = demoKnowledge.map(item => ({ ...item, score: terms.filter(term => item.content.toLowerCase().includes(term)).length / Math.max(1, terms.length) }))
      .filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, Number(params.get('limit') || 5));
    return { results };
  }
  throw previewError(404, 'Preview endpoint not found.');
}

function previewError(status, message) { const error = new Error(message); error.status = status; return error; }
