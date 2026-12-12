/* Glowline control center: live preview, now playing, and every setting. */
(async () => {
  const C = window.Core, $ = s => document.querySelector(s);
  let S = null, np = { none: true }, lyrics = null, displays = [];
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => (v > 0 ? '+' : '') + Number(v).toFixed(2) + 's';

  /* ---------- live preview ---------- */
  const vis = new GlowVisual.Visual($('#preview'), 'preview', { onMedia: cmd => window.glow.media(cmd) });
  const all = await GlowVisual.connect(vis);
  S = all.settings; np = all.np; lyrics = all.lyrics; displays = all.displays;

  /* ---------- control builders ---------- */
  const controls = [];
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function chips(path, options, extra = {}) {
    const box = h('div', 'chips');
    const btns = options.map(([v, label, font]) => {
      const b = h('button', 'chip' + (font ? ' font' : ''), label); b.type = 'button';
      if (font) b.style.fontFamily = font + ',' + C.FONT_FALLBACK;
      b.addEventListener('click', () => window.glow.set(path, v)); box.appendChild(b); return [v, b];
    });
    controls.push(() => btns.forEach(([v, b]) => { b.classList.toggle('on', C.getPath(S, path) === v); b.setAttribute('aria-pressed', C.getPath(S, path) === v); }));
    return box;
  }
  function seg(path, options) {
    const box = h('div', 'seg'); box.setAttribute('role', 'group');
    const btns = options.map(([v, label]) => { const b = h('button', '', label); b.type = 'button'; b.addEventListener('click', () => window.glow.set(path, v)); box.appendChild(b); return [v, b]; });
    controls.push(() => btns.forEach(([v, b]) => { b.classList.toggle('on', C.getPath(S, path) === v); b.setAttribute('aria-pressed', C.getPath(S, path) === v); }));
    return box;
  }
  let uid = 0;
  function range(path, label, min, max, step, fmt) {
    const row = h('div', 'row'); const id = 'r' + (++uid);
    const l = h('label', '', label); l.htmlFor = id;
    const inp = h('input'); inp.type = 'range'; inp.id = id; inp.min = min; inp.max = max; inp.step = step;
    const out = h('output');
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); window.glow.set(path, +inp.value); });
    row.append(l, inp, out);
    controls.push(() => { const v = C.getPath(S, path); if (document.activeElement !== inp) inp.value = v; out.textContent = fmt(+v); });
    return row;
  }
  function toggle(path, title, sub) {
    const l = h('label', 'toggle'); const inp = h('input'); inp.type = 'checkbox';
    const span = h('span'); span.append(h('b', '', title)); if (sub) span.append(h('small', '', sub));
    inp.addEventListener('change', () => window.glow.set(path, inp.checked));
    l.append(inp, span); controls.push(() => { inp.checked = !!C.getPath(S, path); }); return l;
  }
  function colors(paths, labels) {
    const box = h('div', 'colors');
    paths.forEach((p, i) => { const c = h('input'); c.type = 'color'; c.setAttribute('aria-label', labels[i]);
      c.addEventListener('input', () => window.glow.set(p, c.value)); box.appendChild(c); controls.push(() => { c.value = C.getPath(S, p); }); });
    return box;
  }
  function displaySelect(path, withAll) {
    const sel = h('select');
    const fill = () => { sel.innerHTML = ''; const opts = [['primary', 'Main display'], ...(withAll ? [['all', 'All displays']] : []), ...displays.map(d => [d.id, d.label])];
      opts.forEach(([v, l]) => { const o = h('option', '', l); o.value = v; sel.appendChild(o); }); sel.value = C.getPath(S, path); };
    fill(); sel.addEventListener('change', () => window.glow.set(path, sel.value));
    controls.push(() => { if (sel.options.length !== displays.length + (withAll ? 2 : 1)) fill(); sel.value = C.getPath(S, path); });
    return sel;
  }
  function group(label, items, when) {
    const g = h('div', 'group'); if (label) g.appendChild(h('div', 'label', label)); items.forEach(i => g.appendChild(i));
    if (when) controls.push(() => g.classList.toggle('hide', !when(S))); return g;
  }
  function hint(t) { return h('p', 'hint', t); }

  /* ---------- custom controls ---------- */
  function hotkeyControl() {
    const box = h('div', 'inline'); const shown = h('div', 'hotkey'); const rec = h('button', 'btn', 'Change'); rec.type = 'button';
    const clear = h('button', 'btn', 'Turn off'); clear.type = 'button';
    let recording = false;
    const pretty = k => k ? k.replace(/Control/g, 'Ctrl').replace(/\+/g, ' + ') : 'Off';
    rec.addEventListener('click', () => { recording = true; shown.classList.add('rec'); shown.textContent = 'Press keys…'; });
    clear.addEventListener('click', () => window.glow.set('behavior.hotkey', ''));
    document.addEventListener('keydown', e => {
      if (!recording) return; e.preventDefault();
      if (e.key === 'Escape') { recording = false; shown.classList.remove('rec'); shown.textContent = pretty(S.behavior.hotkey); return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
      if (!mods.length) { shown.textContent = 'Add Ctrl, Alt or Shift'; return; }
      let key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : /^F\d+$/.test(e.key) ? e.key : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      recording = false; shown.classList.remove('rec'); window.glow.set('behavior.hotkey', [...mods, key].join('+'));
    }, true);
    box.append(shown, rec, clear);
    controls.push(() => { if (!recording) shown.textContent = pretty(S.behavior.hotkey); });
    return box;
  }
  function folderControl() {
    const box = h('div', 'inline'); const shown = h('div', 'hotkey'); const pick = h('button', 'btn', 'Choose folder'); const clear = h('button', 'btn', 'Clear');
    pick.type = clear.type = 'button';
    pick.addEventListener('click', () => window.glow.pickFolder());
    clear.addEventListener('click', () => window.glow.set('behavior.lyricsFolder', ''));
    box.append(shown, pick, clear);
    controls.push(() => { shown.textContent = S.behavior.lyricsFolder || 'No folder chosen'; clear.classList.toggle('hide', !S.behavior.lyricsFolder); });
    return box;
  }
  const LOOK = s => ({ scene: { ...s.scene }, lyrics: { ...s.lyrics }, glow: (({ whileWorking, onlyWhenPlaying, displays, ...g }) => g)(s.glow), stage: (({ display, ...st }) => st)(s.stage) });
  function presetsControl() {
    const wrap = h('div', 'group');
    const save = h('div', 'inline'); const name = h('input'); name.type = 'text'; name.placeholder = 'Name this look'; name.id = 'presetName'; name.maxLength = 40;
    const saveBtn = h('button', 'btn', 'Save current look'); saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      const n = name.value.trim() || 'My look ' + (S.presets.length + 1);
      window.glow.set('presets', [...S.presets, { name: n, patch: LOOK(S) }]); name.value = '';
    });
    save.append(name, saveBtn);
    const list = h('div', 'presets');
    wrap.append(save, list);
    const describe = p => { const l = p.patch.lyrics || {}, g = p.patch.glow || {}; const nm = (arr, v) => (arr.find(x => x[0] === v) || [, v])[1];
      const sc = p.patch.scene && p.patch.scene.style !== 'none' ? nm(window.GlowScenes.list, p.patch.scene.style) + ' animation' : '';
      return [sc || (l.layout && nm(C.LAYOUTS, l.layout)), l.anim && nm(C.ANIMS, l.anim), g.style && nm(C.GLOWS, g.style) + ' glow'].filter(Boolean).join(' · '); };
    const ALBUM = 'linear-gradient(90deg,#ff5fa2,#ffb547,#2ed3c6,#7b6cff)';
    controls.push(() => {
      list.innerHTML = '';
      [...C.PRESETS, ...S.presets].forEach((p, idx) => {
        const P = p.patch, l = P.lyrics || {}, g = P.glow || {};
        const card = h('div', 'preset' + (S.activeLook === p.name ? ' on' : ''));
        // a small picture of the look: its colours as a glowing frame, and a word in its font
        const sw = h('div', 'pswatch');
        const grad = g.motion === 'off' ? 'linear-gradient(90deg,#2b2738,#2b2738)' : (g.colorSource === 'custom' ? `linear-gradient(90deg,${g.c1},${g.c2})` : ALBUM);
        sw.style.setProperty('--frame', grad);
        const f = C.FONTS.find(x => x[0] === l.font) || C.FONTS[0];
        const sample = h('span', 'psample', l.textCase === 'lower' ? 'glow' : l.textCase === 'asis' ? 'Glow' : 'GLOW');
        sample.style.fontFamily = f[2] + ',' + C.FONT_FALLBACK;
        if (l.color === 'custom' && l.customColor) sample.style.color = l.customColor;
        sw.appendChild(sample);
        if (g.colorSource !== 'custom' && g.motion !== 'off') sw.appendChild(h('em', 'ptag', 'album colours'));
        card.append(sw, h('b', '', p.name), h('small', '', p.tag || describe(p)));
        const row = h('div', 'inline'); const use = h('button', 'btn', S.activeLook === p.name ? 'In use' : 'Use'); use.type = 'button';
        use.addEventListener('click', () => window.glow.patch({ ...p.patch, activeLook: p.name })); row.appendChild(use);
        if (!p.builtIn) { const del = h('button', 'btn danger', 'Delete'); del.type = 'button'; const i = idx - C.PRESETS.length;
          del.addEventListener('click', () => window.glow.set('presets', S.presets.filter((_, k) => k !== i))); row.appendChild(del); }
        card.appendChild(row); list.appendChild(card);
      });
    });
    return wrap;
  }
  function resetControl() {
    const box = h('div', 'inline'); const btn = h('button', 'btn danger', 'Reset all settings'); btn.type = 'button';
    const confirm = h('span', 'inline hide'); const yes = h('button', 'btn danger', 'Yes, reset'); const no = h('button', 'btn', 'Keep my settings');
    yes.type = no.type = 'button';
    confirm.append(h('span', 'hint', 'Your saved looks and song timings are kept.'), yes, no);
    btn.addEventListener('click', () => { btn.classList.add('hide'); confirm.classList.remove('hide'); });
    no.addEventListener('click', () => { btn.classList.remove('hide'); confirm.classList.add('hide'); });
    yes.addEventListener('click', () => { window.glow.reset(); btn.classList.remove('hide'); confirm.classList.add('hide'); });
    box.append(btn, confirm); return box;
  }

  /* ---------- sections ---------- */
  const SECTIONS = [
    { id: 'lyrics', name: 'Lyrics', lead: 'How the words look and move on the stage.', build: () => [
      group('Layout', [chips('lyrics.layout', C.LAYOUTS)]),
      group('Word animation', [chips('lyrics.anim', C.ANIMS)]),
      group('Font', [chips('lyrics.font', C.FONTS.map(f => [f[0], f[1], f[2]]))]),
      (() => { const g = h('div', 'grid2');
        g.append(
          group('Letters', [seg('lyrics.textCase', [['upper', 'ABC'], ['asis', 'Abc'], ['lower', 'abc']])]),
          group('Position', [seg('lyrics.position', [['upper', 'Top'], ['center', 'Middle'], ['lower', 'Bottom']])]),
          group('Text colour', [seg('lyrics.color', [['white', 'White'], ['album', 'From album'], ['custom', 'Custom']]),
            group('', [colors(['lyrics.customColor'], ['Lyrics colour'])], s => s.lyrics.color === 'custom')]),
          group('Size and glow', [range('lyrics.scale', 'Text size', 0.5, 1.6, 0.05, pct), range('lyrics.textGlow', 'Text glow', 0, 1, 0.05, pct)]),
          group('Extras', [toggle('lyrics.highlight', 'Light up the sung word in the album colour', 'Works in every layout and animation. Uses your glow colour when a song has no cover.'), toggle('lyrics.ghost', 'Show what comes next', 'Upcoming words in Single word, nearby lines in the line layouts')]),
          group('Timing for all songs', [range('lyrics.offset', 'Shift lyrics', -2, 2, 0.05, secs), hint('Bluetooth headphones add delay. Try +0.20s if words feel early.')])
        ); return g; })()
    ] },
    { id: 'animations', name: 'Animations', lead: 'Full-screen lyric animations. Pick one to replace the Lyrics layout, or None to use the layout.', build: () => [
      group('Animation', [chips('scene.style', [['none', 'None'], ...window.GlowScenes.list])]),
      (() => { const g = h('div', 'grid2');
        g.append(
          group('Colours', [seg('scene.color', [['warm', 'Starlight'], ['glow', 'Match the glow'], ['white', 'White']])]),
          group('Size and space', [range('scene.size', 'Word size', 0.5, 1.6, 0.05, pct), range('scene.spread', 'Spread', 0.5, 1.5, 0.05, pct)]),
          group('Memory', [range('scene.trail', 'Lines kept on screen', 1, 4, 1, v => v + (v > 1 ? ' lines' : ' line')), hint('Older lines fade as new ones arrive.')]),
          group('Extras', [toggle('scene.upcoming', 'Hint at words still to come', 'Faint stars or letters for the rest of the line')])
        ); return g; })(),
      hint('Font, letter case and text glow come from the Lyrics section.')
    ], when: null },
    { id: 'glow', name: 'Edge glow', lead: 'The light around your screen, on the stage and while you work.', build: () => [
      group('Style', [chips('glow.style', C.GLOWS)]),
      (() => { const g = h('div', 'grid2');
        g.append(
          group('Motion', [seg('glow.motion', [['beat', 'Follow the beat'], ['steady', 'Steady'], ['off', 'Off']])]),
          group('Colours', [seg('glow.colorSource', [['album', 'From album cover'], ['custom', 'My colours']]),
            group('', [colors(['glow.c1', 'glow.c2'], ['First glow colour', 'Second glow colour']), hint('Also used when a song has no cover.')])]),
          group('Shape', [range('glow.thickness', 'Size', 2, 60, 1, v => v + 'px'), range('glow.spread', 'Softness', 0, 120, 1, v => v + 'px'), hint('One glow, brightest at the edge and fading inward.')]),
          group('Energy', [range('glow.brightness', 'Brightness', 0.3, 2, 0.05, pct), range('glow.speed', 'Speed', 0.2, 3, 0.1, v => v.toFixed(1) + '×'), range('glow.sens', 'Beat sensitivity', 0, 1, 0.05, pct)]),
          group('While you work', [toggle('glow.whileWorking', 'Glow around my screen while I work', 'Clicks pass through it; it never gets in the way'),
            hint('Glow and visual effects are active only while Spotify, Apple Music, Amazon Music or the YouTube Music app is playing.'),
            displaySelect('glow.displays', true)])
        ); return g; })()
    ] },
    { id: 'stage', name: 'Stage', lead: 'The fullscreen view. Settings live here; on the stage you only get previous, play/pause and next.', build: () => [
      (() => { const g = h('div', 'grid2');
        g.append(
          group('Background', [seg('stage.background', [['black', 'Black'], ['gradient', 'Album glow'], ['aurora', 'Aurora'], ['art', 'Blurred cover']])]),
          group('Album cover', [seg('stage.art', [['none', 'Hidden'], ['corner', 'Small corner'], ['left', 'Large left']])]),
          group('Details', [toggle('stage.info', 'Show song name', 'Bottom-left corner'), toggle('stage.clock', 'Show the time', 'Top-right corner')]),
          group('Controls', [range('stage.hideDelay', 'Hide controls after', 1, 8, 0.5, v => v + 's'), hint('Move the mouse to bring them back. Space, ← and → work too.')]),
          group('Show the stage on', [displaySelect('stage.display', false)])
        ); return g; })()
    ] },
    { id: 'behavior', name: 'Behaviour', lead: 'When Glowline acts by itself.', build: () => [
      (() => { const g = h('div', 'grid2');
        g.append(
          group('Music apps', [hint('Glowline only reacts to these. Other sounds, videos and notifications are ignored.'),
            toggle('behavior.sources.spotify', 'Spotify'), toggle('behavior.sources.apple', 'Apple Music'), toggle('behavior.sources.amazon', 'Amazon Music'),
            toggle('behavior.sources.ytm', 'YouTube Music app', 'Installed from music.youtube.com')]),
          group('Auto stage', [toggle('behavior.autoStage', 'Open the stage when I step away', 'Only while music is playing, like a screensaver'),
            range('behavior.idleMinutes', 'After I’m away for', 1, 30, 1, v => v + ' min'),
            toggle('behavior.lockOnExit', 'Lock Windows when I leave an auto stage', 'Keeps your PC private when you come back')]),
          group('Screen', [toggle('behavior.keepAwake', 'Keep the screen on while music plays', 'Lets the auto stage appear before the display sleeps')]),
          group('Shortcut', [hotkeyControl(), hint('Opens and closes the stage from anywhere.')]),
          group('Lyrics while working', [toggle('behavior.floatingLyrics', 'Show a small lyrics line above the taskbar'),
            group('', [range('behavior.floatingSize', 'Line size', 0.6, 1.8, 0.05, pct)], s => s.behavior.floatingLyrics)]),
          group('Variety', [toggle('behavior.shuffle', 'New animation and glow style for every song')]),
          group('Your own lyrics', [folderControl(), hint('Files named "Artist - Title.lrc" or "Title.lrc" are used before searching online.')]),
          group('Windows', [toggle('behavior.startup', 'Start with Windows', 'Starts quietly in the tray')]),
          group('Reset', [resetControl()])
        ); return g; })()
    ] },
    { id: 'presets', name: 'Looks', lead: 'Ready-made combinations, plus the ones you save.', build: () => [presetsControl()] },
    { id: 'about', name: 'About', lead: 'How Glowline works.', build: () => {
      const a = h('div', 'group about');
      const p = (html) => { const e = h('p'); e.innerHTML = html; return e; };
      const lrclib = h('button', 'link', 'lrclib.net'); lrclib.type = 'button'; lrclib.addEventListener('click', () => window.glow.openExternal('https://lrclib.net'));
      const credit = p('<b>Lyrics</b> come from the free community database '); credit.appendChild(lrclib); credit.append('. Songs it doesn’t have can use your own .lrc files.');
      a.append(
        p('<b>Effects</b> activate only when Spotify, Apple Music, Amazon Music or the YouTube Music app is playing. Browser audio and other apps cannot trigger them.'),
        p('<b>The beat</b> comes from listening to your PC’s sound output. Nothing is recorded or sent anywhere.'),
        credit,
        p('<b>Word timing</b>: most lyrics are timed per line, so Glowline spreads each line’s words across it. Files with word timings are followed exactly.'),
        p('<b>Fonts</b> are included under the SIL Open Font License.'),
        p('Version ' + all.version + '.')
      );
      return [a];
    } }
  ];

  /* ---------- navigation ---------- */
  let current = 'lyrics';
  const nav = $('#nav'), panel = $('#panel');
  SECTIONS.forEach(sec => { const b = h('button', '', sec.name); b.type = 'button'; b.dataset.id = sec.id; b.addEventListener('click', () => show(sec.id)); nav.appendChild(b); });
  function show(id) {
    current = id; controls.length = 0; panel.innerHTML = '';
    const sec = SECTIONS.find(s => s.id === id);
    panel.append(h('h2', '', sec.name), h('p', 'lead', sec.lead), ...sec.build());
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    refresh();
  }
  function refresh() { controls.forEach(fn => fn()); }

  /* ---------- now playing card ---------- */
  function renderNp() {
    const none = np.none;
    $('#npTitle').textContent = none ? 'Nothing playing' : (np.title || 'Unknown song');
    $('#npArtist').textContent = none ? 'Play music in a supported app' : (np.artist || '');
    $('#npApp').textContent = none ? '' : appName(np.app) + ' · ' + (np.status || '');
    $('#previewNote').textContent = none ? 'Live preview · showing a demo until music plays' : 'Live preview of your settings';
    const off = !none && S.songOffsets ? (S.songOffsets[np.key] || 0) : 0;
    const so = $('#songOffset'); if (document.activeElement !== so) so.value = off; $('#songOffsetO').textContent = secs(off);
    so.disabled = none; $('#reload').disabled = none; $('#pick').disabled = none;
    renderLyricsState();
  }
  function appName(id) {
    id = String(id || '');
    if (/spotify/i.test(id)) return 'Spotify'; if (/applemusic|itunes/i.test(id)) return 'Apple Music'; if (/amazon/i.test(id)) return 'Amazon Music';
    if (/chrome/i.test(id)) return 'Chrome'; if (/msedge/i.test(id)) return 'Edge'; if (/firefox/i.test(id)) return 'Firefox';
    return id.replace(/\.exe$/i, '').split(/[!_\\]/)[0] || 'Music app';
  }
  function renderLyricsState() {
    const box = $('#npLyrics'); box.innerHTML = '';
    if (np.none) return;
    const st = lyrics && lyrics.key === np.key ? lyrics.status : 'loading';
    const map = { loading: ['warn', 'Finding lyrics…'], found: ['ok', 'Synced lyrics · ' + (lyrics && lyrics.source || '')], plain: ['warn', 'Only unsynced lyrics found'],
      missing: ['', 'No lyrics found. Try your own .lrc file.'], instrumental: ['ok', 'Instrumental'], error: ['', (lyrics && lyrics.message) || 'Lyrics could not load'] };
    const [cls, text] = map[st] || ['', ''];
    box.append(h('span', 'dot ' + cls), h('span', '', text));
  }
  window.glow.onArt(a => { const im = $('#npArt'); if (a && a.data) im.src = a.data; else im.removeAttribute('src'); });
  if (all.art && all.art.data && all.art.key === np.key) $('#npArt').src = all.art.data;

  $('#songOffset').addEventListener('input', e => { const v = +e.target.value; $('#songOffsetO').textContent = secs(v); if (!np.none) window.glow.patch({ songOffsets: { [np.key]: v } }); });
  $('#reload').addEventListener('click', () => window.glow.reloadLyrics());
  $('#pick').addEventListener('click', async () => { const r = await window.glow.pickLyrics(); if (r && r.message) { const box = $('#npLyrics'); box.innerHTML = ''; box.append(h('span', 'dot'), h('span', '', r.message)); } });
  $('#enter').addEventListener('click', () => window.glow.openStage());

  /* ---------- health ---------- */
  function renderHealth(snap) {
    const box = $('#health'); box.innerHTML = '';
    const line = (ok, text) => { const d = h('div'); d.append(h('span', 'dot ' + (ok ? 'ok' : 'warn')), h('span', '', text)); box.appendChild(d); };
    line(snap.helperStatus.ok, snap.helperStatus.ok ? 'Reading your music apps' : snap.helperStatus.message);
    line(snap.audioStatus.ok, snap.audioStatus.ok ? 'Hearing the beat' : 'Beat is estimated');
    const hk = S.behavior.hotkey ? S.behavior.hotkey.replace(/Control/g, 'Ctrl') : '';
    $('#enterHint').textContent = 'Fullscreen · mouse shows controls · Esc to leave' + (hk ? ' · ' + hk : '');
  }
  renderHealth(all);
  window.glow.onStatus(snap => { displays = snap.displays; renderHealth(snap); refresh(); });

  window.glow.onSettings(s => { S = s; refresh(); renderNp(); });
  window.glow.onNowPlaying(n => { const changed = n.key !== np.key || n.none !== np.none || n.status !== np.status; np = n; if (changed) renderNp(); });
  window.glow.onLyrics(l => { lyrics = l; renderLyricsState(); });

  show(current);
  renderNp();
})();
