import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Button, EmptyState, Loading, Notice, Panel, SectionTitle } from '../components/UI.jsx';

const blankConfig = { style: 'aurora', motion: 'beat', color: '#9277FF', intensity: 0.7, rationale: '' };

export default function Presets() {
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(searchParams.get('projectId') || '');
  const [presets, setPresets] = useState(null);
  const [prompt, setPrompt] = useState('A soft violet aurora with a gentle pulse for a quiet reading playlist.');
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadProjects() {
    try {
      const result = await api.projects(); setProjects(result.projects);
      if (!selected && result.projects[0]) setSelected(result.projects[0].id);
    } catch (err) { setError(err.message); }
  }
  async function loadPresets(projectId = selected) {
    if (!projectId) { setPresets([]); return; }
    setPresets((await api.presets(projectId)).presets);
  }
  useEffect(() => { loadProjects(); }, []);
  useEffect(() => {
    let active = true;
    if (selected) api.presets(selected).then(result => { if (active) { setPresets(result.presets); setError(''); } }).catch(err => { if (active) setError(err.message); });
    else setPresets([]);
    return () => { active = false; };
  }, [selected]);

  async function generate(event) {
    event.preventDefault(); setLoadingAi(true); setError(''); setSuccess('');
    try {
      const result = await api.generatePreset({ projectId: selected, prompt });
      setDraft(result.suggestion); setEditing('');
    } catch (err) { setError(err.message); }
    finally { setLoadingAi(false); }
  }

  async function saveDraft() {
    if (!draft || !selected) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      const input = { ...draft, projectId: selected };
      if (editing) await api.updatePreset(editing, { name: draft.name, prompt: draft.prompt, config: draft.config });
      else await api.createPreset(input);
      setDraft(null); setEditing(''); await loadPresets(selected); setSuccess('Preset saved to your library.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  function editPreset(preset) {
    setDraft({ name: preset.name, prompt: preset.prompt, config: { ...preset.config } }); setEditing(preset.id); setSuccess('');
  }

  async function deletePreset(id) {
    setError(''); setSuccess('');
    try { await api.deletePreset(id); await loadPresets(selected); setSuccess('Preset removed.'); }
    catch (err) { setError(err.message); }
  }

  return <>
    <SectionTitle eyebrow="SCENE DESIGNER" title="A mood, made visible." description="Start with a feeling. Refine the visual settings, then save the preset to a project." />
    {error && <Notice tone="error">{error}</Notice>}{success && <Notice tone="success">{success}</Notice>}
    {!projects.length && <Notice tone="info">Create a project first so your preset has a home. <Link to="/projects">Go to projects →</Link></Notice>}
    <div className="designer-grid">
      <Panel className="prompt-panel"><div className="ai-mark">✦</div><div className="eyebrow">AI SCENE DESIGNER</div><h2>What should the music feel like?</h2><p>Describe a color, a mood, or the kind of room you want the sound to make.</p>
        <label className="field-label" htmlFor="projectSelect">SAVE TO PROJECT</label><select id="projectSelect" value={selected} onChange={event => setSelected(event.target.value)} disabled={!projects.length}>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
        <form onSubmit={generate}><label className="field-label" htmlFor="scenePrompt">YOUR CREATIVE BRIEF</label><textarea id="scenePrompt" maxLength="500" minLength="8" required value={prompt} onChange={event => setPrompt(event.target.value)} /><div className="prompt-footer"><small>{prompt.length}/500 · Keep it visual and specific</small><Button disabled={!selected || loadingAi}>{loadingAi ? <><span className="button-spinner" /> Dreaming…</> : '✦ Generate scene'}</Button></div></form>
        <div className="prompt-footnote"><span>⌑</span> The API keeps its AI key server-side and validates every response.</div>
      </Panel>
      <Panel className="canvas-panel"><div className="canvas-head"><div><div className="eyebrow">LIVE CANVAS</div><h2>{draft ? draft.name : 'Your next look'}</h2></div><span className="canvas-state"><i /> {draft ? 'READY TO REFINE' : 'WAITING FOR A BRIEF'}</span></div>
        <div className={`canvas-preview ${draft ? 'has-draft' : ''}`} style={{ '--scene-color': draft?.config.color || '#9277FF', '--scene-intensity': draft?.config.intensity || 0.45 }}><div className="canvas-glow glow-left" /><div className="canvas-glow glow-right" /><div className="canvas-equalizer">{Array.from({ length: 32 }, (_, index) => <i key={index} style={{ '--bar': `${15 + ((index * 17 + 9) % 76)}%`, '--delay': `${index * -0.09}s` }} />)}</div><span className="canvas-word">{draft ? draft.config.style.toUpperCase() : 'GLOWLINE'}</span><span className="canvas-caption">{draft ? draft.config.motion.toUpperCase() + ' · ' + draft.config.color.toUpperCase() : 'YOUR SOUND, IN COLOR'}</span></div>
        {draft ? <div className="draft-details"><div className="draft-summary"><span className="color-dot" style={{ backgroundColor: draft.config.color }} /><span><b>{draft.config.style} glow · {draft.config.motion} motion</b><small>{draft.config.rationale}</small></span></div><div className="draft-controls"><label>Name<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} maxLength="60" /></label><label>Intensity <b>{Math.round(draft.config.intensity * 100)}%</b><input type="range" min="0.2" max="1" step="0.05" value={draft.config.intensity} onChange={event => setDraft({ ...draft, config: { ...draft.config, intensity: Number(event.target.value) } })} /></label></div><div className="draft-actions"><Button variant="secondary" onClick={() => { setDraft(null); setEditing(''); }}>Discard</Button><Button disabled={saving} onClick={saveDraft}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save preset'}</Button></div></div> : <div className="canvas-placeholder"><span>✧</span><p>Your generated scene will appear here.<br /><small>You can adjust the name and intensity before saving.</small></p></div>}
      </Panel>
    </div>
    <Panel className="full-panel presets-library"><div className="panel-heading"><div><div className="eyebrow">YOUR COLLECTION</div><h2>Saved scenes</h2></div><span className="muted">MongoDB · flexible visual config</span></div>{presets === null ? <Loading /> : presets.length ? <div className="preset-grid">{presets.map(preset => <article className="preset-card" key={preset.id}><div className="preset-swatch" style={{ '--scene-color': preset.config.color }}><span>{preset.config.style}</span><i>✦</i></div><div className="preset-body"><div className="preset-title"><div><h3>{preset.name}</h3><p>{preset.config.rationale}</p></div><span className="tiny-color" style={{ backgroundColor: preset.config.color }} /></div><div className="preset-meta"><span>{preset.config.motion} motion</span><span>{Math.round(preset.config.intensity * 100)}% intensity</span></div><div className="preset-actions"><button onClick={() => editPreset(preset)}>Edit</button><button className="danger-text" onClick={() => deletePreset(preset.id)}>Delete</button></div></div></article>)}</div> : <EmptyState title="No saved scenes yet">Generate a scene and save it to start your collection.</EmptyState>}</Panel>
  </>;
}
