/* Glowline Lab bridge: stands in for the Windows app so the real settings window, preview and animations
   run in a browser. Songs come from a built-in demo or files you load; the beat comes from the song itself. */
(() => {
  const C = window.Core;
  const cbs = {};
  const on = ch => cb => { (cbs[ch] = cbs[ch] || []).push(cb); return () => {}; };
  const fire = (ch, d) => (cbs[ch] || []).forEach(f => { try { f(d); } catch (e) { console.error(e); } });

  /* ---------- settings (kept in this browser only) ---------- */
  let settings = C.merge(C.DEFAULTS, {});
  try { const saved = JSON.parse(localStorage.getItem('glowline-lab') || 'null'); if (saved) settings = C.tidy(C.merge(C.DEFAULTS, saved)); } catch (e) {}
  let saveT = null;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('glowline-lab', JSON.stringify(settings)); } catch (e) {} }, 300); };
  const changed = () => { save(); fire('settings', settings); };

  /* ---------- your songs, remembered in this browser only (nothing is uploaded) ---------- */
  const store = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('glowline-lab', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    }));
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
      const tx = db.transaction('songs', mode); const st = tx.objectStore('songs'); const out = fn(st);
      tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error);
    }));
    return {
      all: () => run('readonly', st => st.getAll()).catch(() => []),
      put: rec => run('readwrite', st => st.put(rec)).catch(e => console.warn('could not save song', e)),
      del: id => run('readwrite', st => st.delete(id)).catch(() => {})
    };
  })();
  const saveTrack = t => { if (t.blob) store.put({ id: t.key, title: t.title, artist: t.artist, blob: t.blob, lrc: t.lrc || '', art: t.art || null, added: t.added || Date.now() }); };
  const setLast = key => { try { localStorage.setItem('glowline-lab-last', key); } catch (e) {} };
  const getLast = () => { try { return localStorage.getItem('glowline-lab-last'); } catch (e) { return null; } };

  /* ---------- songs ---------- */
  const audio = new Audio(); audio.preload = 'auto';
  const tracks = []; let cur = -1;
  const DEMO_LRC = `[00:04.80]City lights are humming low tonight
[00:09.60]Every window glowing like a slow heartbeat
[00:14.40]Turn the volume up and let the room go bright
[00:19.20]We are dancing on the edges of the screen
[00:24.00]Hold the rhythm, hold the colour, hold it near
[00:28.80]Every word arrives the moment that you hear
[00:33.60]Let the music paint the walls in gold and blue
[00:38.40]Stay a little longer, this one is for you
[00:43.20]`;

  const npOf = () => {
    const t = tracks[cur];
    if (!t) return { none: true };
    return { none: false, key: t.key, title: t.title, artist: t.artist, album: '', app: 'Glowline Lab', status: audio.paused ? 'Paused' : 'Playing',
      pos: Math.round(audio.currentTime * 1000), dur: Math.round((audio.duration || 0) * 1000), updated: Date.now(), receivedAt: Date.now() };
  };
  const lyricsOf = t => t.lrc && C.parseLRC(t.lrc).lines.length
    ? { key: t.key, status: 'found', lrc: t.lrc, source: t.lrcSource || 'Your file' }
    : { key: t.key, status: 'missing' };
  function emitAll() {
    const t = tracks[cur]; fire('np', npOf());
    if (t) { fire('lyrics', lyricsOf(t)); fire('art', { key: t.key, data: t.art || null }); }
    window.dispatchEvent(new CustomEvent('lab-tracks'));
  }
  function load(i, autoplay) {
    if (!tracks.length) return;
    cur = (i + tracks.length) % tracks.length;
    audio.src = tracks[cur].src; audio.currentTime = 0; setLast(tracks[cur].key);
    emitAll();
    if (autoplay) play();
  }
  audio.addEventListener('ended', () => load(cur + 1, true));
  ['play', 'pause', 'seeked', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, () => fire('np', npOf())));
  setInterval(() => { if (tracks[cur] && !audio.paused) fire('np', npOf()); }, 1000);

  /* ---------- beat (same method as the Windows app's engine) ---------- */
  let actx = null, analyser = null, freq = null;
  const BANDS = 48, smooth = new Float32Array(BANDS), edges = [];
  for (let i = 0; i <= BANDS; i++) edges.push(40 * Math.pow(14000 / 40, i / BANDS));
  let avg = 0, prevE = 0, lastHit = 0, pulse = 0, lastTick = performance.now();
  function ensureAudio() {
    if (actx) return;
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const src = actx.createMediaElementSource(audio);
    analyser = actx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.55;
    src.connect(analyser); analyser.connect(actx.destination); freq = new Uint8Array(analyser.frequencyBinCount);
  }
  function play() { if (!tracks[cur]) return; ensureAudio(); actx.resume(); audio.play().catch(() => {}); }
  setInterval(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - lastTick) / 1000); lastTick = now;
    const bands = new Array(BANDS).fill(0); let level = 0;
    if (analyser && !audio.paused) {
      analyser.getByteFrequencyData(freq);
      const hz = actx.sampleRate / analyser.fftSize; let e = 0, n = 0;
      for (let k = Math.max(1, Math.floor(40 / hz)); k <= Math.ceil(150 / hz); k++) { e += freq[k]; n++; }
      e = e / (n * 255);
      for (let i = 0; i < BANDS; i++) {
        const lo = Math.floor(edges[i] / hz), hi = Math.max(lo + 1, Math.floor(edges[i + 1] / hz)); let s = 0;
        for (let k = lo; k < hi; k++) s += freq[k] || 0;
        smooth[i] = Math.max(s / ((hi - lo) * 255), smooth[i] * 0.85); bands[i] = Math.round(smooth[i] * 255);
      }
      avg = avg * 0.965 + e * 0.035;
      const need = 1 + (1 - settings.glow.sens) * 0.55;
      if (e > avg * need && e - prevE > 0.012 && now - lastHit > 170 && e > 0.08) { pulse = 1; lastHit = now; }
      prevE = e; level = e;
    } else for (let i = 0; i < BANDS; i++) { smooth[i] *= 0.85; bands[i] = Math.round(smooth[i] * 255); }
    pulse *= Math.pow(0.0008, dt);
    fire('audio', { bands, level: +level.toFixed(3), pulse: +pulse.toFixed(3), live: true });
  }, 16);

  /* ---------- demo song: made in the browser, original music and lyrics ---------- */
  /* An original cover for the demo, so the album-colour highlight can be seen without your own cover. */
  function demoCover() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 300, 300); g.addColorStop(0, '#2a0b3d'); g.addColorStop(1, '#0b1630');
      x.fillStyle = g; x.fillRect(0, 0, 300, 300);
      const sun = x.createRadialGradient(150, 170, 10, 150, 170, 120); sun.addColorStop(0, '#ff5fa2'); sun.addColorStop(0.55, '#d2357e'); sun.addColorStop(1, 'rgba(210,53,126,0)');
      x.fillStyle = sun; x.beginPath(); x.arc(150, 170, 120, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ff9bc6'; for (let i = 0; i < 40; i++) { x.globalAlpha = 0.3 + (i % 5) / 8; x.fillRect((i * 73) % 300, (i * 131) % 140, 2, 2); }
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }
  async function makeDemo() {
    const sr = 32000, beat = 0.6, beats = 76, dur = beats * beat;
    const ctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const master = ctx.createGain(); master.gain.value = 0.7; master.gain.setValueAtTime(0.7, dur - 2.5); master.gain.linearRampToValueAtTime(0, dur - 0.1); master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, sr * 0.5, sr); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const env = (g, t, a, peak, rel) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel); };
    const kick = t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); env(g, t, 0.003, 1, 0.38); o.connect(g).connect(master); o.start(t); o.stop(t + 0.45); };
    const nz = (t, type, f, peak, rel) => { const s = ctx.createBufferSource(); s.buffer = noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ctx.createGain(); env(g, t, 0.002, peak, rel); s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + rel + 0.05); };
    const tone = (t, f, type, peak, a, rel, cut) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = ctx.createGain(); env(g, t, a, peak, rel); let n = o; if (cut) { const lp = ctx.createBiquadFilter(); lp.frequency.value = cut; o.connect(lp); n = lp; } n.connect(g).connect(master); o.start(t); o.stop(t + a + rel + 0.05); };
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]], roots = [110, 87.31, 130.81, 98];
    for (let b = 0; b < beats; b++) {
      const t = b * beat, ci = Math.floor(b / 4) % 4, intro = b < 8;
      if (b % 4 === 0) chords[ci].forEach(f => { tone(t, f, 'sawtooth', 0.035, 0.4, 2.2, 900); tone(t, f * 1.004, 'sawtooth', 0.03, 0.4, 2.2, 900); });
      if (!intro || b >= 4) kick(t);
      if (!intro && b % 2 === 1) { nz(t, 'bandpass', 1800, 0.35, 0.16); tone(t, 190, 'triangle', 0.15, 0.002, 0.1); }
      nz(t + beat / 2, 'highpass', 7000, 0.12, 0.05);
      if (!intro && b % 2 === 0) tone(t, roots[ci] / 2, 'triangle', 0.32, 0.01, 0.5);
      if (!intro) [0, 1, 2, 1].forEach((k, i) => tone(t + i * beat / 4, chords[ci][k] * 2, 'triangle', 0.035, 0.005, 0.18));
    }
    const buf = await ctx.startRendering();
    const ch = buf.numberOfChannels, len = buf.length, size = len * ch * 2, ab = new ArrayBuffer(44 + size), v = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + size, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, size, true);
    const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return URL.createObjectURL(new Blob([ab], { type: 'audio/wav' }));
  }
  const ready = makeDemo().then(url => {
    tracks.push({ key: 'lab|demo', title: 'Edges of the Screen', artist: 'Glowline demo', src: url, lrc: DEMO_LRC, lrcSource: 'Demo lyrics', art: demoCover() });
  }).catch(e => console.error('demo failed', e)).then(() => store.all()).then(saved => {
    (saved || []).sort((a, b) => a.added - b.added).forEach(r => tracks.push({ key: r.id, title: r.title, artist: r.artist, blob: r.blob, src: URL.createObjectURL(r.blob),
      lrc: r.lrc || '', lrcSource: 'Your file', art: r.art, added: r.added, saved: true }));
    const last = getLast(); const i = tracks.findIndex(t => t.key === last);
    load(i >= 0 ? i : (tracks.length > 1 ? tracks.length - 1 : 0), false);
  });

  /* ---------- adding your own songs ---------- */
  const base = n => n.replace(/\.[^.]+$/, '').toLowerCase();
  const readUrl = f => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(null); fr.readAsDataURL(f); });
  async function addFiles(files) {
    files = [...files];
    const audios = files.filter(f => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f.name));
    const lrcs = files.filter(f => /\.(lrc|txt)$/i.test(f.name));
    const imgs = files.filter(f => f.type.startsWith('image/'));
    const start = tracks.length;
    for (const f of audios) {
      const key = 'lab|' + f.name + '|' + f.size; const old = tracks.findIndex(t => t.key === key);
      if (old >= 0) tracks.splice(old, 1);
      tracks.push({ key, title: f.name.replace(/\.[^.]+$/, ''), artist: 'Your file', src: URL.createObjectURL(f), base: base(f.name), blob: f, added: Date.now(), saved: true });
    }
    const added = tracks.slice(start);
    const target = f => added.find(t => t.base === base(f.name)) || (added.length === 1 ? added[0] : (!added.length ? tracks[cur] : null));
    let msg = [];
    for (const f of lrcs) {
      const t = target(f); if (!t) { msg.push(`${f.name}: no song with the same name`); continue; }
      const raw = await f.text(); const p = C.parseLRC(raw);
      if (!p.lines.length) { msg.push(`${f.name} has no timed lines like [01:23.45]`); continue; }
      t.lrc = raw; t.lrcSource = 'Your file';
      if (p.meta.ti) t.title = p.meta.ti; if (p.meta.ar) t.artist = p.meta.ar;
    }
    for (const f of imgs) { const t = target(f); if (t) t.art = await readUrl(f); }
    added.forEach(saveTrack);
    if (!added.length) { const t = tracks[cur]; if (t && t.blob && (lrcs.length || imgs.length)) saveTrack(t); }
    if (added.length) load(tracks.indexOf(added[0]), true); else emitAll();
    if (!audios.length && !lrcs.length && !imgs.length) msg.push('Those files are not songs, .lrc lyrics or pictures.');
    return msg.join(' · ');
  }

  /* ---------- the bridge the app's windows talk to ---------- */
  const lrcInput = document.createElement('input'); lrcInput.type = 'file'; lrcInput.accept = '.lrc,.txt'; lrcInput.hidden = true;
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(lrcInput));
  let lrcResolve = null;
  lrcInput.addEventListener('change', async () => {
    const f = lrcInput.files[0]; lrcInput.value = ''; const done = lrcResolve; lrcResolve = null;
    if (!f || !tracks[cur]) return done && done({ ok: false });
    const raw = await f.text();
    if (!C.parseLRC(raw).lines.length) return done && done({ ok: false, message: 'That file has no timed lines like [01:23.45].' });
    tracks[cur].lrc = raw; tracks[cur].lrcSource = 'Your file'; saveTrack(tracks[cur]); emitAll(); done && done({ ok: true });
  });

  window.glow = {
    getAll: async () => {
      const t = tracks[cur];
      return { settings, np: npOf(), art: t ? { key: t.key, data: t.art || null } : { key: '', data: null }, lyrics: t ? lyricsOf(t) : { status: 'none' },
        audioStatus: { ok: true, message: 'Beat from the song' }, helperStatus: { ok: true, message: 'Lab mode' }, displays: [], version: '1.1 lab', stageOpen: false };
    },
    set: (p, v) => { settings = C.setPath(settings, p, v); changed(); },
    patch: pt => { settings = C.merge(settings, pt); changed(); },
    reset: () => { settings = C.merge(C.DEFAULTS, { presets: settings.presets, songOffsets: settings.songOffsets }); changed(); },
    media: cmd => {
      if (cmd === 'toggle') audio.paused ? play() : audio.pause();
      else if (cmd === 'next') load(cur + 1, true);
      else if (cmd === 'prev') { if (audio.currentTime > 3) audio.currentTime = 0; else load(cur - 1, true); }
    },
    openStage: () => window.LabStage && window.LabStage.open(),
    closeStage: () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); },
    sendAudio: () => {}, audioStatus: () => {},
    reloadLyrics: () => emitAll(),
    pickLyrics: () => new Promise(res => { lrcResolve = res; lrcInput.click(); }),
    pickFolder: async () => null,
    openExternal: url => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); },
    onSettings: on('settings'), onNowPlaying: on('np'), onArt: on('art'), onLyrics: on('lyrics'), onAudio: on('audio'), onStatus: on('status')
  };
  function remove(i) {
    const t = tracks[i]; if (!t || !t.saved) return;
    store.del(t.key); URL.revokeObjectURL(t.src);
    const wasCur = i === cur; tracks.splice(i, 1);
    if (i < cur) cur--;
    if (wasCur) { audio.pause(); load(Math.min(i, tracks.length - 1), false); } else emitAll();
  }
  window.Lab = { addFiles, remove, tracks: () => tracks.map((t, i) => ({ i, title: t.title, artist: t.artist, lyrics: !!t.lrc, on: i === cur, saved: !!t.saved })), load: i => load(i, true), ready, audio };
})();
