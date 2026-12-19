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
  const [stats, setStats] = useState([]);
  const [collections, setCollections] = useState([]);
  const [collectionId, setCollectionId] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [prompt, setPrompt] = useState('A soft violet aurora with a gentle pulse for a quiet reading playlist.');
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [streamText, setStreamText] = useState('');
  const [usePaletteTool, setUsePaletteTool] = useState(false);
  const [knowledgeName, setKnowledgeName] = useState('My visual notes');
  const [knowledgeText, setKnowledgeText] = useState('');
  const [knowledgeQuery, setKnowledgeQuery] = useState('');
  const [knowledgeResults, setKnowledgeResults] = useState([]);
  const [knowledgeBusy, setKnowledgeBusy] = useState(false);
  const [uploadInfo, setUploadInfo] = useState(null);
  const [uploadPreview, setUploadPreview] = useState('');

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
  useEffect(() => {
    loadProjects();
    api.collections().then(r => setCollections(r.collections)).catch(err => setError(err.message));
  }, []);
  useEffect(() => {
    let active = true;
    if (!selected) { setStats([]); return; }
    api.presetStats(selected).then(r => { if (active) setStats(r.stats); }).catch(() => { if (active) setStats([]); });
    return () => { active = false; };
  }, [selected, presets]);
  useEffect(() => {
    let active = true;
    if (selected) api.presets(selected).then(result => { if (active) { setPresets(result.presets); setError(''); } }).catch(err => { if (active) setError(err.message); });
    else setPresets([]);
    return () => { active = false; };
  }, [selected]);

  async function generate(event) {
    event.preventDefault(); setLoadingAi(true); setError(''); setSuccess('');
    setStreamText('');
    try {
      const input = { projectId: selected, prompt };
      const result = usePaletteTool
        ? await api.generatePreset(input)
        : await api.streamPreset(input, delta => setStreamText(text => text + delta));
      setDraft(result.suggestion); setEditing(''); setCollectionId('');
    } catch (err) { setError(err.message); }
    finally { setLoadingAi(false); }
  }

  async function saveKnowledge(event) {
    event.preventDefault(); setKnowledgeBusy(true); setError('');
    try { await api.addKnowledge({ sourceName: knowledgeName, content: knowledgeText }); setKnowledgeText(''); setSuccess('Reference notes saved and embedded.'); }
    catch (err) { setError(err.message); }
    finally { setKnowledgeBusy(false); }
  }

  async function searchKnowledge(event) {
    event.preventDefault(); setKnowledgeBusy(true); setError('');
    try { setKnowledgeResults((await api.searchKnowledge(knowledgeQuery)).results); }
    catch (err) { setError(err.message); }
    finally { setKnowledgeBusy(false); }
  }

  async function uploadArtwork(event) {
    const file = event.target.files?.[0]; if (!file) return;
    if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    setUploadPreview(URL.createObjectURL(file)); setUploadInfo(null); setError('');
    try { const result = await api.uploadImage(file); setUploadInfo(result.file); setSuccess('Image uploaded and checked.'); }
    catch (err) { setError(err.message); }
  }

  async function saveDraft() {
    if (!draft || !selected) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      const input = { ...draft, projectId: selected, collectionId: collectionId || undefined, coverImageId: uploadInfo?.id || draft.coverImageId || undefined };
      if (editing) await api.updatePreset(editing, { name: draft.name, prompt: draft.prompt, config: draft.config, collectionId: collectionId || null, coverImageId: input.coverImageId || null });
      else await api.createPreset(input);
      setDraft(null); setEditing(''); await loadPresets(selected); setSuccess('Preset saved to your library.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  function editPreset(preset) {
    setDraft({ name: preset.name, prompt: preset.prompt, config: { ...preset.config }, coverImageId: preset.coverImageId || undefined }); setUploadInfo(null); setCollectionId(preset.collectionId || ''); setEditing(preset.id); setSuccess('');
  }

  async function createCollection(event) {
    event.preventDefault(); setError('');
    try {
      const { collection } = await api.createCollection(collectionName);
      setCollections(items => [...items, collection]); setCollectionId(collection.id); setCollectionName('');
      setSuccess('Collection created. Select it when saving a preset.');
    } catch (err) { setError(err.message); }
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
        <form onSubmit={generate}><label className="field-label" htmlFor="scenePrompt">YOUR CREATIVE BRIEF</label><textarea id="scenePrompt" maxLength="500" minLength="8" required value={prompt} onChange={event => setPrompt(event.target.value)} /><label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, color: '#aaa5b5', fontSize: 12 }}><input type="checkbox" checked={usePaletteTool} onChange={event => setUsePaletteTool(event.target.checked)} /> Use the palette-selection function tool</label><div className="prompt-footer"><small>{prompt.length}/500 · {usePaletteTool ? 'Function tool mode' : 'Streaming mode'}</small><Button disabled={!selected || loadingAi}>{loadingAi ? <><span className="button-spinner" /> Dreaming…</> : '✦ Generate scene'}</Button></div></form>
        <div className="prompt-footnote"><span>⌑</span> The API keeps its AI key server-side, streams its response, and validates the completed preset.</div>
        <label className="field-label" htmlFor="coverUpload" style={{ marginTop: 18 }}>OPTIONAL COVER ART · PNG, JPEG OR WEBP · MAX 2 MB</label>
        <input id="coverUpload" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadArtwork} />
        {uploadPreview && <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}><img src={uploadPreview} alt="Selected cover art preview" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 12 }} /><small>{uploadInfo ? `${uploadInfo.originalName} · ${Math.ceil(uploadInfo.byteSize / 1024)} KB saved` : 'Checking image…'}</small></div>}
      </Panel>
      <Panel className="canvas-panel"><div className="canvas-head"><div><div className="eyebrow">LIVE CANVAS</div><h2>{draft ? draft.name : 'Your next look'}</h2></div><span className="canvas-state"><i /> {draft ? 'READY TO REFINE' : 'WAITING FOR A BRIEF'}</span></div>
        <div className={`canvas-preview ${draft ? 'has-draft' : ''}`} style={{ '--scene-color': draft?.config.color || '#9277FF', '--scene-intensity': draft?.config.intensity || 0.45 }}><div className="canvas-glow glow-left" /><div className="canvas-glow glow-right" /><div className="canvas-equalizer">{Array.from({ length: 32 }, (_, index) => <i key={index} style={{ '--bar': `${15 + ((index * 17 + 9) % 76)}%`, '--delay': `${index * -0.09}s` }} />)}</div><span className="canvas-word">{draft ? draft.config.style.toUpperCase() : 'GLOWLINE'}</span><span className="canvas-caption">{draft ? draft.config.motion.toUpperCase() + ' · ' + draft.config.color.toUpperCase() : 'YOUR SOUND, IN COLOR'}</span></div>
        {draft ? <div className="draft-details"><div className="draft-summary"><span className="color-dot" style={{ backgroundColor: draft.config.color }} /><span><b>{draft.config.style} glow · {draft.config.motion} motion</b><small>{draft.config.rationale}</small></span></div><div className="draft-controls"><label>Name<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} maxLength="60" /></label><label>Intensity <b>{Math.round(draft.config.intensity * 100)}%</b><input type="range" min="0.2" max="1" step="0.05" value={draft.config.intensity} onChange={event => setDraft({ ...draft, config: { ...draft.config, intensity: Number(event.target.value) } })} /></label></div><div className="draft-actions"><Button variant="secondary" onClick={() => { setDraft(null); setEditing(''); }}>Discard</Button><Button disabled={saving} onClick={saveDraft}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save preset'}</Button></div></div> : <div className="canvas-placeholder"><span>✧</span><p>{streamText ? 'AI is shaping your preset…' : 'Your generated scene will appear here.'}<br /><small>{streamText ? streamText.slice(-120) : 'You can adjust the name and intensity before saving.'}</small></p></div>}
      </Panel>
    </div>
    <Panel className="full-panel" style={{ marginTop: 22 }}><div className="panel-heading"><div><div className="eyebrow">RAG · PRIVATE PROJECT NOTES</div><h2>Search your design references</h2></div><span className="muted">Embeddings · ranked retrieval</span></div>
      <div className="draft-controls"><form onSubmit={saveKnowledge} style={{ flex: 1, display: 'grid', gap: 10 }}><label>Reference name<input value={knowledgeName} onChange={event => setKnowledgeName(event.target.value)} maxLength="180" /></label><label>Notes<textarea value={knowledgeText} onChange={event => setKnowledgeText(event.target.value)} minLength="20" maxLength="12000" placeholder="Add at least 20 characters of scene ideas or project notes." /></label><Button disabled={knowledgeBusy || knowledgeText.trim().length < 20}>{knowledgeBusy ? 'Working…' : 'Save and embed notes'}</Button></form>
      <form onSubmit={searchKnowledge} style={{ flex: 1, display: 'grid', alignContent: 'start', gap: 10 }}><label>Search query<input value={knowledgeQuery} onChange={event => setKnowledgeQuery(event.target.value)} minLength="3" maxLength="1000" placeholder="e.g. calm blue scenes for late night" /></label><Button variant="secondary" disabled={knowledgeBusy || knowledgeQuery.trim().length < 3}>Search references</Button>{knowledgeResults.map(result => <div key={result.id} className="notice notice-info"><b>{result.sourceName}</b> · match {Math.round(result.score * 100)}%<br />{result.content}</div>)}</form></div>
    </Panel>
    <Panel className="full-panel collection-panel">
      <div className="eyebrow">MONGODB REFERENCES</div><h2>Preset collections</h2>
      <p>Scene settings are embedded in each preset. A collection is a separate document that presets can reference.</p>
      <form onSubmit={createCollection} className="collection-form">
        <label>New collection name<input required minLength={2} maxLength={60} value={collectionName} onChange={e => setCollectionName(e.target.value)} /></label>
        <Button>Create collection</Button>
      </form>
      <label>Collection for the next saved preset
        <select value={collectionId} onChange={e => setCollectionId(e.target.value)}>
          <option value="">No collection</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
    </Panel>
    <Panel className="full-panel"><div className="eyebrow">MONGODB AGGREGATION</div><h2>Scene statistics</h2>
      {stats.length ? stats.map(s => <p key={s.style}>{s.style} · {formatPresetCount(s.count)} · {Math.round(s.averageIntensity * 100)}% average intensity</p>) : <p>No scene statistics for this project yet.</p>}
    </Panel>
    <Panel className="full-panel presets-library"><div className="panel-heading"><div><div className="eyebrow">YOUR COLLECTION</div><h2>Saved scenes</h2></div><span className="muted">MongoDB · flexible visual config</span></div>{presets === null ? <Loading /> : presets.length ? <div className="preset-grid">{presets.map(preset => <article className="preset-card" key={preset.id}><div className="preset-swatch" style={{ '--scene-color': preset.config.color }}><span>{preset.config.style}</span><i>✦</i></div><div className="preset-body"><div className="preset-title"><div><h3>{preset.name}</h3><p>{preset.config.rationale}</p></div><span className="tiny-color" style={{ backgroundColor: preset.config.color }} /></div><div className="preset-meta"><span>{preset.config.motion} motion</span>{preset.collectionName && <span>{preset.collectionName}</span>}<span>{Math.round(preset.config.intensity * 100)}% intensity</span></div><div className="preset-actions"><button onClick={() => editPreset(preset)}>Edit</button><button className="danger-text" onClick={() => deletePreset(preset.id)}>Delete</button></div></div></article>)}</div> : <EmptyState title="No saved scenes yet">Generate a scene and save it to start your collection.</EmptyState>}</Panel>
  </>;
}

// Function declaration hoisting lets the component call this helper above.
function formatPresetCount(count) {
  return count === 1 ? '1 preset' : count + ' presets';
}
