/* Glowline shared core: used by the main process (Node) and every window (browser). */
(function (root) {
  const DEFAULTS = {
    lyrics: {
      layout: 'single', anim: 'pop', font: 'bricolage', textCase: 'asis', scale: 1,
      position: 'center', color: 'white', customColor: '#ffffff', textGlow: 0.6,
      ghost: true, offset: 0, highlight: true
    },
    glow: {
      style: 'orbit', motion: 'beat', colorSource: 'custom', c1: '#9b50ff', c2: '#673dff',
      thickness: 9, spread: 33, brightness: .83, speed: 1, sens: 0.6,
      whileWorking: true, onlyWhenPlaying: true, displays: 'primary'
    },
    stage: {
      background: 'black', art: 'none', info: false, clock: false, hideDelay: 2.5, display: 'primary'
    },
    behavior: {
      autoStage: true, idleMinutes: 3, keepAwake: true, lockOnExit: false, startup: true,
      hotkey: 'Control+Alt+L', shuffle: false, floatingLyrics: false, floatingSize: 1, lyricsFolder: '',
      sources: { spotify: true, apple: true, amazon: true, ytm: true }
    },
    scene: { style: 'constellation', color: 'glow', size: 1.08, spread: 1, trail: 1, upcoming: false, previous: true, sky: false },
    presets: [],
    songOffsets: {}
  };

  const LAYOUTS = [['single', 'Single word'], ['line', 'Full line'], ['build', 'Build up'], ['karaoke', 'Karaoke fill'], ['scroll', 'Scrolling list']];
  const ANIMS = [['pop', 'Pop'], ['rise', 'Rise'], ['zoom', 'Zoom'], ['focus', 'Focus'], ['slide', 'Slide'], ['swing', 'Flip'],
    ['bounce', 'Bounce'], ['wave', 'Wave'], ['type', 'Typewriter'], ['scatter', 'Scatter'], ['flicker', 'Neon'], ['glitch', 'Glitch'], ['none', 'None']];
  const LETTER_ANIMS = ['wave', 'type', 'scatter'];
  const GLOWS = [['orbit', 'Orbit'], ['comet', 'Comet'], ['breathe', 'Breathe'], ['split', 'Split'], ['aurora', 'Aurora'], ['lightning', 'Lightning Arc'], ['plasma', 'Plasma Rail'], ['storm', 'Storm Corners'], ['cinematic', 'Cinematic'], ['neon', 'Neon'], ['reactive', 'Reactive']];
  const FONTS = [
    ['shoulders', 'Poster', '"Big Shoulders Display"'],
    ['bricolage', 'Modern', '"Bricolage Grotesque"'],
    ['anton', 'Bold', '"Anton"'],
    ['playfair', 'Elegant', '"Playfair Display"'],
    ['mono', 'Code', '"Space Mono"'],
    ['caveat', 'Handwritten', '"Caveat"']
  ];
  const FONT_FALLBACK = '"Nirmala UI","Segoe UI",system-ui,sans-serif';

  /* Ready-made Looks. Each one sets every visible choice, so switching Looks changes the whole feel.
     A Look with colorSource 'album' follows the song's cover; the others bring their own palette. */
  const look = (name, tag, o) => ({
    name, tag, builtIn: true,
    patch: {
      scene: Object.assign({ style: 'none', color: 'glow', size: 1, spread: 1, trail: 2, upcoming: true }, o.scene),
      lyrics: Object.assign({ layout: 'single', anim: 'pop', font: 'shoulders', textCase: 'upper', scale: 1, position: 'center', color: 'white', customColor: '#ffffff', textGlow: 0.6, ghost: true, highlight: true }, o.lyrics),
      glow: Object.assign({ style: 'orbit', motion: 'beat', colorSource: 'album', c1: '#ffb547', c2: '#2ed3c6', thickness: 14, spread: 40, brightness: 1.2, speed: 1, sens: 0.6 }, o.glow),
      stage: Object.assign({ background: 'gradient', art: 'corner', info: true, clock: false }, o.stage)
    }
  });
  const PRESETS = [
    look('Deep Space', '18 lyric constellations · violet orbit', {
      scene: { ...DEFAULTS.scene }, lyrics: { font: 'bricolage', textCase: 'asis' },
      glow: { style: 'orbit', colorSource: 'custom', c1: '#9b50ff', c2: '#673dff', thickness: 9, spread: 33, brightness: .83 },
      stage: { background: 'black', art: 'none', info: false } }),
    look('Blue Nebula', 'Galaxy · blue aurora', {
      scene: { style: 'galaxy' }, lyrics: { font: 'bricolage', textCase: 'asis' },
      glow: { style: 'aurora', colorSource: 'custom', c1: '#268aff', c2: '#42dfed' },
      stage: { background: 'aurora', art: 'none', info: false } }),
    look('Golden Hour', 'Fireflies · cinematic amber', {
      scene: { style: 'fireflies', color:'warm' }, lyrics: { font: 'bricolage', textCase: 'asis' },
      glow: { style: 'cinematic', colorSource: 'custom', c1: '#ff9f39', c2: '#ff4d3a' },
      stage: { background: 'black', art: 'none', info: false } }),
    look('Pink Vinyl', 'Vinyl Record · rose neon', {
      scene: { style: 'vinyl' }, lyrics: { font: 'bricolage', textCase: 'asis' },
      glow: { style: 'neon', colorSource: 'custom', c1: '#ff4a9a', c2: '#c033ff' },
      stage: { background: 'gradient', art: 'none', info: false } }),
    look('Midnight', 'Drop In · cool white', {
      scene: { style: 'drop' }, lyrics: { font: 'bricolage', textCase: 'asis' },
      glow: { style: 'split', colorSource: 'custom', c1: '#e1e3ff', c2: '#8dacff' },
      stage: { background: 'black', art: 'none', info: false } }),
    look('Starlight', 'Constellation · warm gold · night sky', {
      scene: { style: 'constellation', color: 'warm', spread: 1.05 }, lyrics: { font: 'bricolage', textCase: 'asis', textGlow: 0.7 },
      glow: { style: 'breathe', colorSource: 'custom', c1: '#f6e7c8', c2: '#d9b878', thickness: 10, spread: 46, brightness: 1 },
      stage: { background: 'black', art: 'none', info: false } }),
    look('Neon Club', 'One word · glitch · magenta and cyan', {
      lyrics: { layout: 'single', anim: 'glitch', font: 'anton', textCase: 'upper', scale: 1.15, textGlow: 1, ghost: false },
      glow: { style: 'comet', colorSource: 'custom', c1: '#ff2bd6', c2: '#19e6ff', thickness: 18, spread: 50, brightness: 1.5, speed: 1.6, sens: 0.8 },
      stage: { background: 'aurora', art: 'none', info: false } }),
    look('Sunset Drive', 'Karaoke fill · orange to pink', {
      lyrics: { layout: 'karaoke', anim: 'none', font: 'bricolage', textCase: 'asis', color: 'custom', customColor: '#fff1e6', textGlow: 0.5 },
      glow: { style: 'split', colorSource: 'custom', c1: '#ff7a3d', c2: '#ff3d77', thickness: 16, spread: 60, brightness: 1.3 },
      stage: { background: 'gradient', art: 'left' } }),
    look('Midnight Rain', 'Drop in · typewriter font · cool blue', {
      scene: { style: 'drop', color: 'glow' }, lyrics: { font: 'mono', textCase: 'lower', textGlow: 0.6 },
      glow: { style: 'orbit', motion: 'steady', colorSource: 'custom', c1: '#4f7cff', c2: '#1b2a6b', thickness: 8, spread: 36, brightness: 1, speed: 0.5 },
      stage: { background: 'black', art: 'none', clock: true } }),
    look('Firefly Garden', 'Fireflies · handwritten · lime and honey', {
      scene: { style: 'fireflies', color: 'glow' }, lyrics: { font: 'caveat', textCase: 'asis', textGlow: 0.8 },
      glow: { style: 'breathe', colorSource: 'custom', c1: '#b6ff6b', c2: '#ffd36b', thickness: 12, spread: 70, brightness: 1.1, speed: 0.7 },
      stage: { background: 'art', art: 'none', info: true } }),
    look('Cosmos', 'Galaxy · elegant serif · album colours', {
      scene: { style: 'galaxy', color: 'glow', spread: 1.1 }, lyrics: { font: 'playfair', textCase: 'asis', textGlow: 0.7 },
      glow: { style: 'aurora', colorSource: 'album', thickness: 20, spread: 70, brightness: 1.2, speed: 0.8 },
      stage: { background: 'aurora', art: 'none', info: false } }),
    look('Big Stage', 'Huge single words · cover on the left', {
      lyrics: { layout: 'single', anim: 'bounce', font: 'shoulders', textCase: 'upper', scale: 1.25, color: 'album', textGlow: 0.9 },
      glow: { style: 'orbit', colorSource: 'album', thickness: 22, spread: 56, brightness: 1.6, speed: 1.3, sens: 0.75 },
      stage: { background: 'art', art: 'left' } }),
    look('Quiet Reading', 'Scrolling lyrics · no glow · calm', {
      lyrics: { layout: 'scroll', anim: 'focus', font: 'playfair', textCase: 'asis', scale: 0.85, textGlow: 0.2 },
      glow: { motion: 'off', colorSource: 'album' },
      stage: { background: 'black', art: 'corner', clock: true } }),
    look('Retro Terminal', 'Build up · green code · scanline feel', {
      lyrics: { layout: 'build', anim: 'type', font: 'mono', textCase: 'lower', color: 'custom', customColor: '#b9ffcf', textGlow: 0.9, position: 'lower' },
      glow: { style: 'breathe', colorSource: 'custom', c1: '#3dff8b', c2: '#0e7f43', thickness: 10, spread: 30, brightness: 1.1 },
      stage: { background: 'black', art: 'none', info: false, clock: true } })
  ];

  /* Only these four player sessions can activate Glowline's desktop effects. */
  const SOURCES = [
    ['spotify', 'Spotify', /spotify/i],
    ['apple', 'Apple Music', /applemusic|itunes|AppleInc\./i],
    ['amazon', 'Amazon Music', /amazon/i],
    ['ytm', 'YouTube Music app', /cinhimbnkkaeohfgghhklpknlkffjgod|youtube.?music/i]
  ];
  function musicSource(appId) { const id = String(appId || ''); const hit = SOURCES.find(s => s[2].test(id)); return hit ? hit[0] : null; }
  function isAllowed(appId, sources) { const s = musicSource(appId); return !!(s && sources && sources[s]); }
  function sourceFilter(sources) {
    const parts = SOURCES.filter(s => sources && sources[s[0]]).map(s => s[2].source);
    return parts.length ? parts.join('|') : '(?!)';
  }

  PRESETS.forEach(p => { if (!p.patch.scene) p.patch.scene = { style: 'none' }; });

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(base, patch) {
    const out = Array.isArray(base) ? base.slice() : { ...base };
    for (const k of Object.keys(patch || {})) {
      out[k] = isObj(base[k]) && isObj(patch[k]) ? merge(base[k], patch[k]) : patch[k];
    }
    return out;
  }
  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
  function setPath(obj, path, value) {
    const keys = path.split('.'); const out = { ...obj }; let cur = out;
    for (let i = 0; i < keys.length - 1; i++) { cur[keys[i]] = { ...(cur[keys[i]] || {}) }; cur = cur[keys[i]]; }
    cur[keys[keys.length - 1]] = value; return out;
  }

  /* LRC parser. Supports [mm:ss.xx] line tags, several tags per line, and <mm:ss.xx> word tags.
     Lines without word tags get word times spread by word length. */
  function parseLRC(text) {
    const meta = {}, lines = [];
    let globalOffset = 0;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const mm = raw.match(/^\s*\[(ti|ar|al|offset):(.*)\]\s*$/i);
      if (mm) { if (mm[1].toLowerCase() === 'offset') globalOffset = (parseInt(mm[2], 10) || 0) / 1000; else meta[mm[1].toLowerCase()] = mm[2].trim(); continue; }
      const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      if (!stamps.length) continue;
      const body = raw.replace(/\[[^\]]*\]/g, '').trim();
      for (const s of stamps) lines.push({ t: +s[1] * 60 + parseFloat(s[2].replace(':', '.')) - globalOffset, text: body });
    }
    lines.sort((a, b) => a.t - b.t);
    lines.forEach((ln, i) => {
      ln.end = lines[i + 1] ? lines[i + 1].t : ln.t + 6;
      ln.words = [];
      if (/<\d+:\d/.test(ln.text)) {
        const segs = [...ln.text.matchAll(/<(\d+):(\d+(?:\.\d+)?)>\s*([^<]*)/g)]
          .map(m => ({ t: +m[1] * 60 + parseFloat(m[2]) - globalOffset, ws: m[3].trim().split(/\s+/).filter(Boolean) }));
        segs.forEach((sg, j) => {
          const nt = segs[j + 1] ? segs[j + 1].t : Math.min(ln.end, sg.t + 1);
          sg.ws.forEach((w, k) => ln.words.push({ w, t: sg.t + (nt - sg.t) * k / sg.ws.length }));
        });
        ln.text = ln.words.map(x => x.w).join(' ');
        ln.timed = true;
      } else {
        const ws = ln.text.split(/\s+/).filter(Boolean);
        if (ws.length) {
          const span = Math.min(ln.end - ln.t, ws.length * 0.5 + 0.7) * 0.9;
          const weights = ws.map(w => w.length + 2), total = weights.reduce((a, b) => a + b, 0);
          let acc = 0;
          ws.forEach((w, k) => { ln.words.push({ w, t: ln.t + span * acc / total }); acc += weights[k]; });
        }
      }
      ln.words.forEach((w, k) => { w.end = ln.words[k + 1] ? ln.words[k + 1].t : Math.min(ln.end, w.t + 0.9); });
    });
    return { meta, lines };
  }

  /* Tidy a title or artist before searching for lyrics: drop "(feat. ...)", "- Remastered", video tags, "- Topic". */
  function cleanForSearch(title, artist) {
    let t = String(title || '');
    let a = String(artist || '').replace(/\s*-\s*Topic$/i, '');
    t = t.replace(/\s*[\(\[](official|lyric|lyrics|audio|video|music video|visualizer|hd|4k|explicit)[^\)\]]*[\)\]]/ig, '');
    t = t.replace(/\s*[\(\[]\s*(feat|ft|with)\.?\s[^\)\]]*[\)\]]/ig, '');
    t = t.replace(/\s+-\s+(\d{4}\s+)?remaster(ed)?.*$/i, '').replace(/\s+-\s+(radio edit|single version|mono|stereo).*$/i, '');
    if (!a && / - /.test(t)) { const parts = t.split(' - '); a = parts.shift(); t = parts.join(' - '); }
    a = a.split(/\s*[,;]\s*|\s+(?:&|feat\.?|ft\.?|x|with)\s+/i)[0];
    return { title: t.trim(), artist: a.trim() };
  }

  /* Settings saved by older versions may name styles that no longer exist. */
  function tidy(s) {
    if (s && s.glow && !GLOWS.some(g => g[0] === s.glow.style)) s.glow.style = 'orbit';
    if (s && s.glow) delete s.glow.edges;
    if (s && s.scene && !['none', 'constellation', 'galaxy', 'fireflies', 'drop', 'vinyl'].includes(s.scene.style)) s.scene.style = 'none';
    return s;
  }

  const api = { tidy, SOURCES, musicSource, isAllowed, sourceFilter, DEFAULTS, LAYOUTS, ANIMS, LETTER_ANIMS, GLOWS, FONTS, FONT_FALLBACK, PRESETS, merge, getPath, setPath, parseLRC, cleanForSearch };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
