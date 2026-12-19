/* Glowline visual engine. One class drives the fullscreen stage, the edge-glow overlay and the live preview. */
(function () {
  const C = window.Core;
  const ICONS = {
    prev: '<path d="M6 5h2v14H6zM20 5v14L9 12z"/>', play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', next: '<path d="M16 5h2v14h-2zM4 5v14l11-7z"/>'
  };
  /* ---------- colour helpers ---------- */
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; }
  function hsl2rgb(h, s, l) { if (!s) return [l * 255, l * 255, l * 255]; const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255]; }
  function vivid(hex) { const [h, s, l] = rgb2hsl(...hex2rgb(hex)); return rgb2hex(...hsl2rgb(h, Math.max(s, .62), Math.min(.66, Math.max(.52, l)))); }
  function mixHex(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }

  function colorsFromImage(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 40, 40);
          const d = x.getImageData(0, 0, 40, 40).data; const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
          for (let i = 0; i < d.length; i += 4) {
            const [h, s, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); if (s < .18 || l < .12 || l > .92) continue;
            const w = s * (1 - Math.abs(l - .5)); const bn = bins[Math.floor(h * 12) % 12]; bn.w += w; bn.r += d[i] * w; bn.g += d[i + 1] * w; bn.b += d[i + 2] * w;
          }
          const order = bins.map((b, i) => ({ ...b, i })).filter(b => b.w > 0).sort((a, b) => b.w - a.w);
          if (!order.length) return resolve(null);
          const hx = b => rgb2hex(b.r / b.w, b.g / b.w, b.b / b.w);
          const second = order.find(b => Math.min(Math.abs(b.i - order[0].i), 12 - Math.abs(b.i - order[0].i)) >= 2) || order[1];
          const c1 = vivid(hx(order[0]));
          const c2 = second ? vivid(hx(second)) : (() => { const [h, s, l] = rgb2hsl(...hex2rgb(c1)); return rgb2hex(...hsl2rgb((h + .45) % 1, s, l)); })();
          resolve([c1, c2]);
        } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function animate(el, text, anim) {
    for (const c of [...el.classList]) if (c.startsWith('a-')) el.classList.remove(c);
    el.textContent = '';
    if (C.LETTER_ANIMS.includes(anim)) {
      [...text].forEach((ch, i) => {
        const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; s.style.setProperty('--i', i);
        if (anim === 'scatter') { s.style.setProperty('--dx', (Math.random() * 16 - 8).toFixed(1)); s.style.setProperty('--dy', (Math.random() * 16 - 8).toFixed(1)); }
        el.appendChild(s);
      });
    } else el.textContent = text;
    if (anim && anim !== 'none') { void el.offsetWidth; el.classList.add('a-' + anim); }
  }

  class Visual {
    constructor(root, mode, opts = {}) {
      this.root = root; this.mode = mode; this.opts = opts;
      root.classList.add('gl', 'mode-' + mode);
      root.innerHTML = `
        <div class="gl-bg"><img alt=""><div class="gl-blob b1"></div><div class="gl-blob b2"></div><div class="gl-blob b3"></div></div>
        <div class="gl-shade"></div>
        <img class="gl-big" alt="">
        <div class="gl-lyrics"></div><canvas class="gl-scene"></canvas>
        <div class="gl-card"><img alt=""><div class="txt"><div class="t"></div><div class="a"></div></div></div>
        <div class="gl-clock"></div>
        <div class="gl-rim"></div><canvas class="gl-electric" aria-hidden="true"></canvas>
        <div class="gl-float"></div>
        <div class="gl-controls">
          <button data-c="prev" aria-label="Previous track"><svg viewBox="0 0 24 24">${ICONS.prev}</svg></button>
          <button class="play" data-c="toggle" aria-label="Play or pause"><svg viewBox="0 0 24 24">${ICONS.play}</svg></button>
          <button data-c="next" aria-label="Next track"><svg viewBox="0 0 24 24">${ICONS.next}</svg></button>
          <span class="hint">Esc to exit</span>
        </div>`;
      const q = s => root.querySelector(s);
      this.el = { electric: q('.gl-electric'), scene: q('.gl-scene'), bgImg: q('.gl-bg img'), big: q('.gl-big'), lyrics: q('.gl-lyrics'), cardImg: q('.gl-card img'), title: q('.gl-card .t'),
        artist: q('.gl-card .a'), clock: q('.gl-clock'), float: q('.gl-float'), controls: q('.gl-controls'), playSvg: q('.gl-controls .play svg') };
      if (mode === 'overlay') this.el.lyrics.hidden = true;
      this.el.controls.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.media(b.dataset.c); });
      this.sceneX = this.el.scene.getContext('2d'); this.scene = null; this.sceneId = 'none'; this.sceneOn = false;
      this.S = C.merge(C.DEFAULTS, {}); this.np = { none: true }; this.art = null; this.albumCols = null; this.cols = ['#ffb547', '#2ed3c6'];
      this.lyr = null; this.parsed = null; this.audio = { bands: new Array(48).fill(0), level: 0, pulse: 0, live: false }; this.audioAt = 0;
      this.localT = 0; this.lastKey = ''; this.angle = 0; this.phase = 0; this.fade = 1; this.grow = 1; this.lastFrame = performance.now();
      this.demoParsed = window.GlowScenes?.makeDemo();
      this.demoT = Number(opts.demoTime) || 0; this.demoPlaying = true; this.demoPulse = 0; this.demoBeat = 0;
      this.bottomInset = opts.bottomInset || 0;
      requestAnimationFrame(t => this.frame(t));
      setInterval(() => this.tickClock(), 1000); this.tickClock();
    }

    /* ---------- inputs ---------- */
    media(cmd) {
      if (this.isDemo()) {
        if (cmd === 'toggle') this.demoPlaying = !this.demoPlaying;
        else {
          const {lines} = this.demoParsed;
          const i = this.locate(this.demoT, lines).li;
          this.demoT = lines[(i + (cmd === 'prev' ? -1 : 1) + lines.length) % lines.length].t;
        }
        this.lastKey = ''; this.syncPlayIcon(); return;
      }
      if (this.opts.onMedia) this.opts.onMedia(cmd);
    }
    isDemo() { return (this.mode === 'preview' || this.opts.manualDemo === true) && this.np.none; }
    playing() { return this.isDemo() ? this.demoPlaying : (!this.np.none && this.np.status === 'Playing'); }

    setSettings(S) {
      S = C.tidy(S); this.S = S; const L = S.lyrics, G = S.glow, St = S.stage, r = this.root;
      r.dataset.gs = G.style; r.dataset.bg = St.background; r.dataset.art = St.art; r.dataset.info = St.info ? 'on' : 'off';
      r.dataset.clock = St.clock ? 'on' : 'off'; r.dataset.pos = L.position; r.dataset.case = L.textCase;
      const f = C.FONTS.find(x => x[0] === L.font) || C.FONTS[0];
      r.style.setProperty('--lfont', f[2] + ',' + C.FONT_FALLBACK);
      r.style.setProperty('--scale', L.scale); r.style.setProperty('--tglow', L.textGlow);
      r.style.setProperty('--fscale', S.behavior.floatingSize);
      this.el.float.style.bottom = (this.bottomInset + 26) + 'px';
      const sc = (S.scene && S.scene.style) || 'none';
      if (sc !== this.sceneId) { this.lastPath = null; this.sceneId = sc; this.scene = this.mode !== 'overlay' && window.GlowScenes ? window.GlowScenes.create(sc) : null; }
      this.lyricFont = f[2] + ',' + C.FONT_FALLBACK;
      this.lastKey = ''; this.scrollFor = null;
      this.updateColors();
    }
    setNowPlaying(np) {
      const prev = this.np; this.np = np || { none: true };
      if (this.np.none) { this.lastKey = ''; this.updateCard(); this.syncPlayIcon(); return; }
      this.opts.manualDemo = false;
      const cand = this.candidateTime();
      if (prev.key !== this.np.key) { this.localT = cand; this.drift = 0; this.lastKey = ''; this.scrollFor = null; if (!this.lyr || this.lyr.key !== this.np.key) { this.parsed = null; this.lyr = { key: this.np.key, status: 'loading' }; } }
      else if (this.np.status === 'Playing') { const d = cand - this.localT; if (Math.abs(d) > 1) { this.localT = cand; this.drift = 0; } else this.drift = d; }
      else this.localT = (this.np.pos || 0) / 1000;
      this.updateCard(); this.syncPlayIcon();
    }
    candidateTime() {
      const n = this.np, dur = (n.dur || 0) / 1000; let t = (n.pos || 0) / 1000;
      if (n.status === 'Playing') {
        let ref = n.updated > 0 ? n.updated : n.receivedAt;
        if (!ref || Date.now() - ref > Math.max(dur * 1000, 60000) || ref > Date.now() + 5000) ref = n.receivedAt;
        t += Math.max(0, Date.now() - ref) / 1000;
      }
      return dur ? Math.min(t, dur) : t;
    }
    setArt(a) {
      this.art = a && a.data ? a : null;
      const src = this.art ? this.art.data : '';
      for (const im of [this.el.bgImg, this.el.big, this.el.cardImg]) { if (src) im.src = src; else im.removeAttribute('src'); im.classList.toggle('has', !!src); }
      this.el.bgImg.classList.toggle('on', !!src); this.root.classList.toggle('has-art', !!src);
      this.albumCols = null; this.updateColors();
      if (src) colorsFromImage(src).then(c => { if (this.art && this.art.data === src) { this.albumCols = c; this.updateColors(); } });
    }
    setLyrics(l) {
      if (!l) return;
      this.lyr = l; this.parsed = l.status === 'found' && l.lrc ? C.parseLRC(l.lrc) : null;
      if (this.parsed && !this.parsed.lines.length) this.parsed = null;
      this.lastKey = ''; this.scrollFor = null;
    }
    setAudio(f) { this.audio = f; this.audioAt = performance.now(); }

    updateColors() {
      const G = this.S.glow, L = this.S.lyrics;
      this.cols = G.colorSource === 'album' && this.albumCols ? this.albumCols : [G.c1, G.c2];
      this.root.style.setProperty('--c1', this.cols[0]); this.root.style.setProperty('--c2', this.cols[1]);
      const txt = L.color === 'album' ? mixHex(this.cols[0], '#ffffff', .45) : L.color === 'custom' ? L.customColor : '#f4f1fa';
      this.root.style.setProperty('--txt', txt);
      this.accent = (this.albumCols && this.albumCols[0]) || this.cols[0];
      this.root.style.setProperty('--hl', L.highlight !== false ? this.accent : txt);
      const sc = this.S.scene || {};
      this.sceneCols = sc.color === 'warm' ? { ink: '#f7ecd6', star: '#f2dcae', line: '#d8c39f' }
        : sc.color === 'white' ? { ink: '#ffffff', star: '#ffffff', line: '#c9cbe0' }
        : { ink: txt, star: this.cols[0], line: this.cols[1] };
    }
    updateCard() {
      const n = this.isDemo() ? { title: 'Afterglow', artist: 'Glowline demo' } : this.np;
      this.el.title.textContent = n.none ? '' : (n.title || ''); this.el.artist.textContent = n.none ? '' : (n.artist || '');
    }
    syncPlayIcon() { this.el.playSvg.innerHTML = this.playing() ? ICONS.pause : ICONS.play; }
    tickClock() { const d = new Date(); this.el.clock.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

    /* ---------- lyrics ---------- */
    locate(t, lines) {
      let li = -1; for (let i = 0; i < lines.length; i++) { if (lines[i].t <= t) li = i; else break; }
      if (li < 0) return { li, wi: -1 };
      const ws = lines[li].words; let wi = -1; for (let k = 0; k < ws.length; k++) { if (ws[k].t <= t) wi = k; else break; }
      return { li, wi };
    }
    message() {
      const demo = this.isDemo(); const n = this.np; const s = this.lyr ? this.lyr.status : 'none';
      if (n.none && !demo) return { big: 'Glowline', small: 'Play a song in Spotify, Apple Music, Amazon Music or YouTube Music' };
      const small = { loading: 'Finding lyrics…', missing: 'No synced lyrics found for this song', plain: 'Only unsynced lyrics exist for this song',
        instrumental: 'Instrumental', error: (this.lyr && this.lyr.message) || 'Lyrics could not be loaded', none: '' }[s] || '';
      return { big: n.title || '', small };
    }
    render(t) {
      const parsed = this.isDemo() ? this.demoParsed : this.parsed;
      const L = this.S.lyrics, el = this.el.lyrics;
      if (this.mode === 'overlay') return this.renderFloat(t, parsed);
      this.sceneOn = !!(this.scene && parsed);
      if (this.sceneOn) { if (this.lastKey !== 'scene') { this.lastKey = 'scene'; this.scrollFor = null; el.innerHTML = ''; } return; }
      if (!parsed) {
        const m = this.message(); const key = 'msg|' + m.big + '|' + m.small;
        if (key === this.lastKey) return; this.lastKey = key;
        el.innerHTML = '<div class="gl-msg"><div class="big"></div><div class="small"></div></div>';
        el.querySelector('.big').textContent = m.big; el.querySelector('.small').textContent = m.small; return;
      }
      const lines = parsed.lines; const { li, wi } = this.locate(t, lines); const line = lines[li];
      const resting = li < 0 || !line.words.length || (wi === line.words.length - 1 && t > line.words[wi].t + 2.6);
      if (L.layout === 'scroll') return this.renderScroll(t, parsed, li, wi, resting);
      const key = L.layout + '|' + (resting ? 'rest' + li : li + ':' + wi);
      if (L.layout === 'karaoke' && this.nowW && this.nowEl) {
        const p = Math.max(0, Math.min(1, (t - this.nowW.t) / Math.max(0.05, this.nowW.end - this.nowW.t)));
        this.nowEl.style.setProperty('--p', (p * 100).toFixed(1) + '%');
      }
      if (key === this.lastKey) return; this.lastKey = key; this.nowEl = null; this.nowW = null;
      if (L.layout === 'single') {
        if (resting) { el.innerHTML = '<div class="gl-single"><div class="gl-rest">• • •</div></div>'; return; }
        const k0 = Math.max(wi, 0);
        el.innerHTML = '<div class="gl-single"><div class="gl-word"></div><div class="gl-ghost"></div></div>';
        animate(el.querySelector('.gl-word'), line.words[k0].w, L.anim);
        if (L.ghost) {
          const up = []; let a = li, b = k0 + 1;
          while (up.length < 3 && lines[a]) { if (b < lines[a].words.length) { up.push(lines[a].words[b].w); b++; } else { a++; b = 0; } }
          el.querySelector('.gl-ghost').textContent = up.join('   ');
        }
        return;
      }
      // line, build, karaoke
      if (li < 0 || !line.words.length) { el.innerHTML = '<div class="gl-single"><div class="gl-rest">• • •</div></div>'; return; }
      const box = document.createElement('div'); box.className = 'gl-lines';
      const side = txt => { const d = document.createElement('div'); d.className = 'gl-ln side'; d.textContent = txt || ''; return d; };
      if (L.ghost) box.appendChild(side(lines[li - 1] && lines[li - 1].text));
      const cur = document.createElement('div'); cur.className = 'gl-ln cur' + (L.layout === 'build' ? ' build' : '') + (L.layout === 'karaoke' ? ' karaoke' : '');
      line.words.forEach((x, k) => {
        const s = document.createElement('span'); const sung = k < wi || resting, now = k === wi && !resting;
        s.className = 'w' + (sung ? ' sung' : '') + (now ? ' now' : '');
        if (now && L.layout !== 'karaoke') animate(s, x.w, L.anim); else s.textContent = x.w;
        if (now) { this.nowEl = s; this.nowW = x; }
        cur.appendChild(s); cur.appendChild(document.createTextNode(' '));
      });
      box.appendChild(cur);
      if (L.ghost && L.layout !== 'build') box.appendChild(side(lines[li + 1] && lines[li + 1].text));
      el.innerHTML = ''; el.appendChild(box);
    }
    renderScroll(t, parsed, li, wi, resting) {
      const el = this.el.lyrics, L = this.S.lyrics;
      if (this.scrollFor !== parsed) {
        this.scrollFor = parsed; this.scrollLi = -2;
        el.innerHTML = '<div class="gl-scroll"><div class="gl-scroll-inner"></div></div>';
        const inner = el.querySelector('.gl-scroll-inner');
        this.scrollLines = parsed.lines.map(ln => {
          const d = document.createElement('div'); d.className = 'gl-ln';
          ln.words.forEach(x => { const s = document.createElement('span'); s.className = 'w'; s.textContent = x.w; d.appendChild(s); d.appendChild(document.createTextNode(' ')); });
          if (!ln.words.length) d.textContent = '• • •';
          inner.appendChild(d); return d;
        });
        this.scrollInner = inner; this.lastKey = '';
      }
      const key = 'scroll|' + li + ':' + wi + (resting ? 'r' : '');
      if (key === this.lastKey) return; this.lastKey = key;
      const lineEls = this.scrollLines;
      if (li !== this.scrollLi) {
        if (lineEls[this.scrollLi]) { lineEls[this.scrollLi].classList.remove('cur'); lineEls[this.scrollLi].querySelectorAll('.w').forEach(s => s.classList.add('sung')); }
        this.scrollLi = li;
        const target = lineEls[Math.max(li, 0)];
        if (li >= 0 && target) target.classList.add('cur');
        if (target) this.scrollInner.style.transform = `translateY(${-(target.offsetTop + target.offsetHeight / 2)}px)`;
      }
      if (li >= 0 && lineEls[li]) {
        lineEls[li].querySelectorAll('.w').forEach((s, k) => {
          const now = k === wi && !resting, was = s.classList.contains('now');
          s.classList.toggle('sung', k < wi || resting); s.classList.toggle('now', now);
          if (now && !was) animate(s, parsed.lines[li].words[k].w, L.anim);
        });
      }
    }
    renderFloat(t, parsed) {
      const f = this.el.float, show = this.S.behavior.floatingLyrics && this.playing() && parsed;
      if (!show) { f.classList.remove('on'); this.lastKey = ''; return; }
      const { li, wi } = this.locate(t, parsed.lines); const line = parsed.lines[li];
      const key = 'float|' + li + ':' + wi;
      if (key === this.lastKey) return; this.lastKey = key;
      if (!line || !line.words.length) { f.classList.remove('on'); return; }
      f.innerHTML = ''; f.classList.add('on');
      line.words.forEach((x, k) => { const s = document.createElement('span'); s.className = 'w' + (k < wi ? ' sung' : '') + (k === wi ? ' now' : ''); s.textContent = x.w; f.appendChild(s); f.appendChild(document.createTextNode(' ')); });
    }

    /* ---------- frame loop ---------- */
    frame(ts) {
      const dt = Math.min(0.1, (ts - this.lastFrame) / 1000); this.lastFrame = ts;
      const S = this.S, G = S.glow, demo = this.isDemo(), playing = this.playing(), effectsActive = demo || playing;
      if (demo) {
        if (this.demoPlaying) this.demoT = (this.demoT + dt) % this.demoParsed.duration;
        if (this.demoPlaying && ts - this.demoBeat > 600) { this.demoPulse = 1; this.demoBeat = ts; }
      } else if (playing) { this.localT += dt; if (this.drift) { const k = Math.min(1, dt * 3); this.localT += this.drift * k; this.drift -= this.drift * k; } }
      if (this.np.dur && !demo) this.localT = Math.min(this.localT, this.np.dur / 1000);

      // time and lyrics
      const songOff = !demo && this.np.key && S.songOffsets ? (S.songOffsets[this.np.key] || 0) : 0;
      const t = (demo ? this.demoT : this.localT) + S.lyrics.offset + songOff;
      this.render(t);

      // audio
      let { level, pulse } = this.audio; let bands = this.audio.bands;
      if (!effectsActive) { level = 0; pulse = 0; bands = new Array(48).fill(0); }
      if (demo || performance.now() - this.audioAt > 600) {
        this.demoPulse *= Math.pow(0.0008, dt); pulse = demo && playing ? this.demoPulse : 0; level = demo && playing ? 0.3 + this.demoPulse * 0.3 : 0;
        if (demo) bands = bands.map((_, i) => playing ? Math.round(255 * Math.max(0, (0.3 + 0.18 * Math.sin(ts / 480 + i * 0.5) + 0.35 * this.demoPulse * (1 - i / 48)) * (1 - i / 80))) : 0);
      }

      // glow
      const bright = G.brightness, speed = G.speed;
      let glow, spin;
      if (!effectsActive || G.motion === 'off') { glow = 0; spin = 0; }
      else if (G.motion === 'steady') { glow = bright; spin = 12 * speed; }
      else { glow = (0.68 + level * 0.3 + pulse * 0.45) * bright; spin = (20 + pulse * 90) * speed; }
      if (G.style === 'comet') spin = G.motion === 'off' ? 0 : (G.motion === 'steady' ? 70 : 60 + pulse * 320) * speed;
      if (G.style === 'aurora') spin *= 0.6;
      if (G.style === 'cinematic') { spin *= .38; glow *= .70; }
      if (G.style === 'neon') { spin *= .6; glow *= 1.18; }
      if (G.style === 'reactive' && G.motion === 'beat') {
        const bass = bands.slice(0, 6).reduce((sum, n) => sum + n, 0) / (6 * 255);
        const hit = Math.max(pulse, bass);
        spin *= .55 + hit * 2.4;
        glow *= .45 + hit * 1.22;
      }
      const wantFade = this.mode === 'overlay' && !effectsActive ? 0 : 1;
      this.fade += (wantFade - this.fade) * Math.min(1, dt * 2.5);
      this.angle = (this.angle + spin * dt) % 360;
      this.phase += dt * (G.motion === 'beat' ? 1.1 + pulse * 4 : 0.5) * speed;
      const scale = this.mode === 'preview' ? Math.max(0.2, this.root.clientWidth / (screen.width || 1920)) : 1;
      const r = this.root.style;
      r.setProperty('--glow', Math.min(1, glow * this.fade).toFixed(3));
      r.setProperty('--boost', Math.max(1, glow * this.fade).toFixed(3));
      this.grow += ((G.motion === 'beat' && playing ? 1 + pulse * 0.45 + level * 0.25 : 1) - this.grow) * Math.min(1, dt * 18);
      r.setProperty('--grow', this.grow.toFixed(3));
      r.setProperty('--pulse', (G.motion === 'off' ? 0 : pulse).toFixed(3));
      r.setProperty('--angle', this.angle.toFixed(1) + 'deg');
      r.setProperty('--mix', (50 + 50 * Math.sin(this.phase)).toFixed(1) + '%');
      r.setProperty('--thick', (G.thickness * scale).toFixed(2) + 'px');
      r.setProperty('--blur', (G.spread * scale).toFixed(2) + 'px');
      window.GlowElectric?.draw(this.el.electric, {
        style: effectsActive && G.motion !== 'off' ? G.style : null,
        width: this.root.clientWidth, height: this.root.clientHeight,
        time: this.phase, pulse: G.motion === 'beat' ? pulse : 0,
        colors: this.cols, scale, thickness: G.thickness, brightness: Math.min(1.5, glow * this.fade)
      });
      if (effectsActive) this.drawScene(t, dt, pulse, level, bands);
      else if (this.sceneDrawn) { this.sceneX.setTransform(1, 0, 0, 1, 0, 0); this.sceneX.clearRect(0, 0, this.el.scene.width, this.el.scene.height); this.sceneDrawn = false; }
      requestAnimationFrame(x => this.frame(x));
    }

    drawScene(t, dt, pulse, level, bands) {
      const c = this.el.scene, x = this.sceneX;
      if (!this.sceneOn) { if (this.sceneDrawn) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); this.sceneDrawn = false; } return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = this.root.clientWidth, h = this.root.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); this.sceneDrawn = true;
      const parsed = this.isDemo() ? this.demoParsed : this.parsed; const lines = parsed.lines;
      const { li, wi } = this.locate(t, lines); const line = lines[li];
      if (this.sceneId === 'constellation' && this.opts.onPath) {
        const path = window.GlowScenes.pathAt(lines,li);
        if (path && this.lastPath !== path) { this.lastPath = path; this.opts.onPath(path); }
      }
      const resting = li < 0 || !line.words.length || (wi === line.words.length - 1 && t > line.words[wi].t + 2.6);
      const L = this.S.lyrics, sc = this.S.scene;
      const artLeft = this.root.classList.contains('has-art') && this.S.stage.art === 'left';
      const pad = Math.min(w, h) * 0.06, left = artLeft ? Math.max(w * 0.42, w * 0.07 + h * 0.38) : pad;
      const caseFn = L.textCase === 'upper' ? s => s.toUpperCase() : L.textCase === 'lower' ? s => s.toLowerCase() : s => s;
      const fam = this.lyricFont || C.FONT_FALLBACK;
      x.save();
      try {
        this.scene.draw({ ctx: x, w, h, box: { x: left, y: pad, w: w - left - pad, h: h - pad * 2 }, t, dt, lines, li, wi: resting ? -1 : wi, resting,
          pulse, level, bands: bands || [], font: (px, wt) => `${wt || 800} ${Math.max(1, px).toFixed(1)}px ${fam}`, text: caseFn,
          ink: this.sceneCols.ink, star: this.sceneCols.star, line: this.sceneCols.line, accent: L.highlight !== false ? (this.accent || this.cols[0]) : this.sceneCols.ink, tglow: L.textGlow, opts: sc });
      } catch (e) { console.error('scene error', e); }
      x.restore();
    }
  }

  /* Wire a Visual to the app's live data. */
  async function connect(vis) {
    const all = await window.glow.getAll();
    vis.setSettings(all.settings); vis.setNowPlaying(all.np);
    if (all.art && all.art.key === all.np.key) vis.setArt(all.art);
    if (all.lyrics && all.lyrics.key === all.np.key) vis.setLyrics(all.lyrics);
    window.glow.onSettings(s => vis.setSettings(s));
    window.glow.onNowPlaying(n => vis.setNowPlaying(n));
    window.glow.onArt(a => vis.setArt(a));
    window.glow.onLyrics(l => vis.setLyrics(l));
    window.glow.onAudio(f => vis.setAudio(f));
    return all;
  }

  window.GlowVisual = { Visual, connect };
})();
