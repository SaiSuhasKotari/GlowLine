/* Glowline animation scenes: full-screen lyric animations drawn on a canvas.
   To add a new animation, call register('id', 'Name', () => ({ draw(f) { ... } })).
   draw(f) is called every frame with:
     f.ctx, f.w, f.h        canvas context and size in CSS pixels (box: f.box = {x, y, w, h})
     f.t, f.dt              song time (s) and seconds since last frame
     f.lines, f.li, f.wi    parsed lyrics, current line index, current word index (-1 = none)
     f.resting              true between lines
     f.pulse, f.level       beat (0..1) and loudness (0..1)
     f.font(px, weight)     canvas font string in the chosen lyrics font
     f.text(s)              applies the chosen letter case
     f.ink, f.star, f.line  colours for words, stars and connecting lines
     f.opts                 settings.scene (size, spread, trail, upcoming)
   Rule for smooth motion: every position, size and opacity is a continuous function of song time.
   Nothing may change in one frame, so seeking or a new word never makes anything jump. */
(function () {
  const list = [], makers = {};
  function register(id, name, make) { list.push([id, name]); makers[id] = make; }

  /* ---------- maths ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);                      // fast start, soft landing
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };     // soft both ends
  const spring = s => s <= 0 ? 0 : 1 - Math.exp(-7 * s) * Math.cos(11 * s);    // seconds -> 0..~1.1..1, a gentle overshoot
  const fadeIn = (s, d) => clamp(s / d, 0, 1);
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const rgbOf = hex => { let h = String(hex).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (hex, a) => { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`; };
  const rgbaMix = (h1, h2, k, a) => { const A = rgbOf(h1), B = rgbOf(h2); return `rgba(${Math.round(lerp(A[0], B[0], k))},${Math.round(lerp(A[1], B[1], k))},${Math.round(lerp(A[2], B[2], k))},${clamp(a, 0, 1).toFixed(3)})`; };

  /* When a word stops being "the current word": when the next word starts, or when its line ends. */
  function leaveOf(lines, gi, k) {
    const ws = lines[gi].words; if (ws[k + 1]) return ws[k + 1].t;
    const nl = lines[gi + 1];
    return Math.min(ws[k].t + 2.6, ws[k].end + 0.6, nl ? nl.t : 1e9);
  }

  /* ---------- drawing ---------- */
  /* Text is always drawn at one base size and scaled, so growing and shrinking stay perfectly smooth. */
  const widthCache = new Map();
  function baseWidth(f, txt, base) {
    const key = f.font(base) + '|' + txt; let w = widthCache.get(key);
    if (w === undefined) { f.ctx.font = f.font(base); w = f.ctx.measureText(txt).width; widthCache.set(key, w); if (widthCache.size > 800) widthCache.clear(); }
    return w;
  }
  function word(f, txt, x, y, size, base, o) {
    if (o.alpha <= 0.005 || size <= 0.5) return;
    const ctx = f.ctx; const s = size / base;
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); ctx.scale(s, s);
    ctx.font = o.family ? `${o.weight || 700} ${base}px ${o.family}` : f.font(base); ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.baseline || 'middle';
    if (o.glow > 0.5) { ctx.shadowColor = o.glowColor || 'rgba(255,255,255,.8)'; ctx.shadowBlur = o.glow; }
    if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = (o.lineWidth || 1.2) / s; ctx.strokeText(txt, 0, 0); }
    if (o.color) { ctx.fillStyle = o.color; ctx.fillText(txt, 0, 0); }
    ctx.restore();
  }
  function sparkle(ctx, x, y, r, color, a, rot) {
    if (a <= 0.01 || r <= 0.3) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.2 : r; const an = i * Math.PI / 4 - Math.PI / 2; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(an) * rr, Math.sin(an) * rr); }
    ctx.closePath(); ctx.fillStyle = rgba(color, a); ctx.shadowColor = rgba(color, a); ctx.shadowBlur = r * 1.4; ctx.fill();
    ctx.restore();
  }
  function dot(ctx, x, y, r, color, a) { if (a <= 0.01) return; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = rgba(color, a); ctx.fill(); }
  function ring(ctx, x, y, r, color, a) { if (a <= 0.01) return; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.strokeStyle = rgba(color, a); ctx.lineWidth = 1.2; ctx.stroke(); }
  /* faint twinkling background stars that breathe with the beat */
  function starfield() {
    let pts = null, key = '', glow = 0;
    return (f, strength) => {
      const k = Math.round(f.w) + 'x' + Math.round(f.h);
      if (k !== key) { key = k; const r = rng(7); pts = Array.from({ length: Math.round(f.w * f.h / 8000) }, () => ({ x: r() * f.w, y: r() * f.h, s: 0.4 + r() * 1.1, p: r() * 6.28, v: 0.3 + r() * 1.1 })); }
      glow += (f.pulse - glow) * Math.min(1, f.dt * 6);
      const now = performance.now() / 1000;
      for (const p of pts) dot(f.ctx, p.x, p.y, p.s, f.star, strength * (0.22 + 0.22 * Math.sin(now * p.v + p.p)) * (1 + glow * 0.5));
    };
  }

  /* =========================================================
     CONSTELLATION: each lyric line becomes a star constellation drawn across the sky, using star
     patterns inspired by real constellations (Big Dipper, Orion, Cassiopeia...). Every word sits
     on its own star; straight lines connect the stars as the words are sung. The word being sung
     lights up in the album's colour. Lines that are finished fade away as the next one begins.
     ========================================================= */
  /* Each pattern: stars in drawing order [x, y, parent] (parent = the star it connects back to, -1 = none),
     plus extra links that close loops. Coordinates are 0..1; y goes down. */
  const PATTERNS = [
    { name: 'Big Dipper', s: [[0, .12, -1], [.18, .22, 0], [.34, .3, 1], [.48, .42, 2], [.63, .38, 3], [.66, .63, 4], [.9, .67, 5], [.94, .42, 6]], x: [[7, 4]] },
    { name: 'Cassiopeia', s: [[0, .3, -1], [.22, .68, 0], [.46, .42, 1], [.7, .74, 2], [.96, .26, 3]], x: [] },
    { name: 'Orion', s: [[.5, 0, -1], [.27, .13, 0], [.42, .5, 1], [.5, .48, 2], [.58, .46, 3], [.75, .15, 4], [.73, .92, 4], [.3, .9, 2]], x: [[5, 0]] },
    { name: 'Swan', s: [[.5, 0, -1], [.5, .3, 0], [.5, .58, 1], [.5, .97, 2], [.22, .2, 1], [.02, .36, 4], [.8, .22, 1], [.98, .42, 6]], x: [] },
    { name: 'Scorpion', s: [[.14, .2, -1], [.03, .05, 0], [.05, .36, 0], [.27, .26, 0], [.37, .38, 3], [.46, .53, 4], [.51, .7, 5], [.6, .84, 6], [.75, .9, 7], [.88, .82, 8], [.93, .66, 9], [.85, .55, 10]], x: [] },
    { name: 'Lion', s: [[.3, .05, -1], [.17, .12, 0], [.14, .28, 1], [.24, .38, 2], [.33, .52, 3], [.7, .45, 4], [.96, .58, 5], [.72, .72, 6]], x: [[7, 4]] },
    { name: 'Harp', s: [[.5, 0, -1], [.4, .3, 0], [.62, .36, 1], [.56, .82, 2], [.34, .76, 3]], x: [[4, 1], [2, 0]] },
    { name: 'Crown', s: [[0, .35, -1], [.12, .68, 0], [.32, .9, 1], [.55, .95, 2], [.76, .82, 3], [.92, .58, 4], [1, .28, 5]], x: [] },
    { name: 'Twins', s: [[.2, 0, -1], [.24, .32, 0], [.3, .62, 1], [.18, .96, 2], [.56, .05, 0], [.6, .36, 4], [.66, .66, 5], [.78, .97, 6]], x: [] },
    { name: 'Bull', s: [[0, .08, -1], [.3, .4, 0], [.45, .56, 1], [.56, .46, 2], [.94, .04, 3], [.42, .8, 2]], x: [] },
    { name: 'Little Dipper', s: [[0, .2, -1], [.2, .3, 0], [.38, .38, 1], [.52, .5, 2], [.76, .45, 3], [.8, .72, 4], [.56, .77, 5]], x: [[6, 3]] },
    { name: 'Dragon', s: [[.12, .12, -1], [.24, .04, 0], [.29, .2, 1], [.17, .26, 2], [.33, .38, 2], [.52, .42, 4], [.62, .62, 5], [.46, .76, 6], [.6, .92, 7], [.85, .86, 8], [.96, .66, 9]], x: [[3, 0]] },
    { name: 'Winged Horse', s: [[.3, .3, -1], [.7, .3, 0], [.7, .68, 1], [.3, .68, 2], [.14, .84, 3], [0, .7, 4], [.9, .14, 1], [1, .3, 6]], x: [[3, 0]] },
    { name: 'Eagle', s: [[.5, .42, -1], [.44, .3, 0], [.56, .54, 0], [.15, .22, 1], [.86, .62, 2], [.62, .04, 1], [.36, .9, 2]], x: [] },
    { name: 'Southern Cross', s: [[.5, 0, -1], [.5, .58, 0], [.48, 1, 1], [.12, .44, 1], [.86, .38, 1]], x: [] },
    { name: 'Star', s: [[0.5, 0.0, -1], [0.618, 0.338, 0], [0.976, 0.345, 1], [0.69, 0.562, 2], [0.794, 0.905, 3], [0.5, 0.7, 4], [0.206, 0.905, 5], [0.31, 0.562, 6], [0.024, 0.345, 7], [0.382, 0.338, 8]], x: [[9, 0]] },
    { name: 'Pentagram', s: [[0.5, 0.0, -1], [0.794, 0.905, 0], [0.024, 0.345, 1], [0.976, 0.345, 2], [0.206, 0.905, 3]], x: [[4, 0]] },
    { name: 'Sparkle', s: [[0.5, 0.0, -1], [0.599, 0.401, 0], [1.0, 0.5, 1], [0.599, 0.599, 2], [0.5, 1.0, 3], [0.401, 0.599, 4], [0.0, 0.5, 5], [0.401, 0.401, 6]], x: [[7, 0]] },
    { name: 'Heart', s: [[0.5, 0.26, -1], [0.33, 0.06, 0], [0.1, 0.1, 1], [0, 0.33, 2], [0.14, 0.6, 3], [0.5, 0.95, 4], [0.86, 0.6, 5], [1, 0.33, 6], [0.9, 0.1, 7], [0.67, 0.06, 8]], x: [[9, 0]] },
    { name: 'Diamond', s: [[0.5, 0, -1], [0.85, 0.5, 0], [0.5, 1, 1], [0.15, 0.5, 2]], x: [[3, 0]] },
    { name: 'Triangle', s: [[0.5, 0, -1], [1, 0.88, 0], [0, 0.88, 1]], x: [[2, 0]] },
    { name: 'Hexagon', s: [[0.5, 0.0, -1], [0.933, 0.25, 0], [0.933, 0.75, 1], [0.5, 1.0, 2], [0.067, 0.75, 3], [0.067, 0.25, 4]], x: [[5, 0]] },
    { name: 'Arrow', s: [[0, 0.5, -1], [0.36, 0.5, 0], [0.7, 0.5, 1], [1, 0.5, 2], [0.76, 0.18, 3], [0.76, 0.82, 3]], x: [] },
    { name: 'Lightning', s: [[0.62, 0, -1], [0.28, 0.46, 0], [0.58, 0.46, 1], [0.3, 1, 2]], x: [] },
    { name: 'Moon', s: [[0.62, 0.02, -1], [0.3, 0.08, 0], [0.08, 0.32, 1], [0.06, 0.62, 2], [0.28, 0.9, 3], [0.62, 0.98, 4], [0.42, 0.78, 5], [0.34, 0.5, 6], [0.42, 0.22, 7]], x: [[8, 0]] },
    { name: 'Infinity', s: [[0.5, 0.5, -1], [0.7, 0.22, 0], [0.92, 0.3, 1], [0.98, 0.55, 2], [0.8, 0.78, 3], [0.5, 0.5, 4], [0.2, 0.22, 5], [0.02, 0.42, 6], [0.12, 0.72, 7], [0.32, 0.78, 8]], x: [[9, 0]] },
    { name: 'Kite', s: [[0.5, 0, -1], [0.82, 0.3, 0], [0.5, 0.64, 1], [0.18, 0.3, 2], [0.46, 0.78, 2], [0.56, 0.9, 4], [0.47, 1, 5]], x: [[3, 0]] },
    { name: 'Music Note', s: [[0.18, 0.8, -1], [0.3, 0.69, 0], [0.42, 0.8, 1], [0.3, 0.91, 2], [0.42, 0.08, 2], [0.72, 0.3, 4], [0.64, 0.56, 5]], x: [[3, 0]] },
    { name: 'Spiral', s: [[0.5, 0.5, -1], [0.62, 0.45, 0], [0.62, 0.62, 1], [0.4, 0.66, 2], [0.32, 0.42, 3], [0.48, 0.24, 4], [0.78, 0.3, 5], [0.84, 0.66, 6], [0.56, 0.88, 7], [0.18, 0.8, 8], [0.06, 0.42, 9], [0.24, 0.1, 10], [0.66, 0.02, 11]], x: [] }
  ];

  register('constellation', 'Constellation', () => {
    const sky = starfield(); const shapes = new Map();
    /* Fit the line's words onto a pattern: extra words split the longest link, fewer words use part of it. */
    function build(lines, gi, b, spread) {
      const line = lines[gi], n = line.words.length;
      const key = gi + '|' + line.text + '|' + Math.round(b.w) + 'x' + Math.round(b.h) + '|' + spread;
      let S = shapes.get(key); if (S) return S;
      const r0 = rng(hash((lines[0] && lines[0].text) || 'song'));
      const order = PATTERNS.map((p, i) => [r0(), i]).sort((a, c) => a[0] - c[0]).map(x => x[1]);
      // walk this song's shuffled order from this line's place, taking the first pattern that fits the word count
      let pat = PATTERNS[order[gi % order.length]];
      for (let j = 0; j < order.length; j++) {
        const c = PATTERNS[order[(gi + j) % order.length]];
        if (c.s.length <= n + 1 && c.s.length >= Math.min(n, 4) - 0) { pat = c; break; }
      }
      const r = rng(hash(key));
      let st = pat.s.map(([x, y, p]) => ({ x, y, p })); let extra = pat.x.map(e => e.slice());
      while (st.length < n) {
        let best = -1, bl = 0;
        st.forEach((s, i) => { if (s.p >= 0) { const q = st[s.p]; const l = Math.hypot(s.x - q.x, s.y - q.y); if (l > bl) { bl = l; best = i; } } });
        if (best < 0) { const q = st[st.length - 1]; st.push({ x: clamp(q.x + (r() - 0.5) * 0.3, 0, 1), y: clamp(q.y + (r() - 0.5) * 0.3, 0, 1), p: st.length - 1 }); continue; }
        const s = st[best], q = st[s.p], nx = -(s.y - q.y), ny = s.x - q.x, j = (r() - 0.5) * 0.25;
        const mid = { x: (s.x + q.x) / 2 + nx * j, y: (s.y + q.y) / 2 + ny * j, p: s.p };
        st.splice(best, 0, mid);                                    // insert before the star it leads to
        st.forEach((z, i) => { if (i > best && z.p >= best) z.p++; });
        st[best + 1].p = best;
        extra = extra.map(([a, c]) => [a >= best ? a + 1 : a, c >= best ? c + 1 : c]);
      }
      st = st.slice(0, n); extra = extra.filter(([a, c]) => a < n && c < n);
      // place on screen: mirrored or tilted a little, fitted into the middle of the screen
      const mirror = r() < 0.5, rot = (r() - 0.5) * 0.35;
      let P = st.map(s => { const x = (mirror ? 1 - s.x : s.x) - 0.5, y = s.y - 0.5; return [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]; });
      const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const fw = b.w * 0.62 * Math.min(1.2, spread), fh = b.h * 0.6 * Math.min(1.2, spread);
      const sw = maxX - minX || 0.3, sh = maxY - minY || 0.3;
      const sc = Math.min(fw / sw, fh / sh), sx = Math.min(1.4, fw / (sw * sc)) * sc;
      const cx = b.x + b.w / 2 + (r() - 0.5) * b.w * 0.06, cy = b.y + b.h * 0.5 + (r() - 0.5) * b.h * 0.05;
      P = P.map(([x, y]) => [cx + (x - (minX + maxX) / 2) * sx, cy + (y - (minY + maxY) / 2) * sc]);
      const mx = P.reduce((a, p) => a + p[0], 0) / n;
      const stars = st.map((s, i) => ({ x: P[i][0], y: P[i][1], p: s.p, side: P[i][0] < mx - 4 ? -1 : 1, tw: r() * 6.28 }));
      S = { stars, extra }; shapes.set(key, S); if (shapes.size > 30) shapes.delete(shapes.keys().next().value);
      return S;
    }
    return {
      draw(f) {
        const { ctx, lines, li, t, opts } = f; const b = f.box;
        sky(f, 0.55);
        const unit = Math.min(b.w, b.h), size = unit * 0.05 * opts.size;

        // shooting star every few seconds, in the album colour
        const P = 5.5, mi = Math.floor(t / P), ml = t - mi * P;
        if (ml < 1.1 && t > 0) {
          const r = rng(hash('meteor' + mi)), dir = r() < 0.5 ? 1 : -1;
          const sx = b.x + b.w * (dir > 0 ? 0.1 + r() * 0.4 : 0.5 + r() * 0.4), sy = b.y + b.h * (0.05 + r() * 0.25);
          const ang = (0.32 + r() * 0.25), travel = unit * 0.7 * ease(ml / 1.1), tail = unit * 0.16;
          const hx = sx + Math.cos(ang) * travel * dir, hy = sy + Math.sin(ang) * travel;
          const tx = hx - Math.cos(ang) * tail * dir, ty = hy - Math.sin(ang) * tail;
          const fade = 1 - smooth((ml - 0.6) / 0.5);
          const g = ctx.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, rgba(f.accent, 0)); g.addColorStop(1, rgba(f.accent, 0.85 * fade));
          ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
          dot(ctx, hx, hy, 1.8, '#ffffff', 0.9 * fade);
        }
        if (li < 0) return;

        const k = smooth((t - lines[li].t) / 1.1);
        for (const gi of [li - 1, li]) {
          const line = lines[gi]; if (!line || !line.words.length) continue;
          const isCur = gi === li;
          const A = isCur ? smooth((t - line.t + 0.35) / 0.6) : 1 - k;
          if (A <= 0.01) continue;
          const S = build(lines, gi, b, opts.spread), ws = line.words;
          const n = ws.length, last = ws[n - 1];
          const gcx = S.stars.reduce((a, s) => a + s.x, 0) / n, gcy = S.stars.reduce((a, s) => a + s.y, 0) / n;
          // the finished line flashes once, then floats up into the sky and shrinks away
          const flash = t >= last.t ? 1 - smooth((t - last.t) / 0.9) : 0;
          const lineEnd = lines[gi + 1] ? lines[gi + 1].t : last.end + 2;
          const push = 1 + 0.06 * smooth((t - line.t) / Math.max(1, lineEnd - line.t));    // slow camera push-in
          const z = isCur ? push : 1.06 - 0.32 * k, yoff = isCur ? 0 : -k * b.h * 0.14;

          // soft nebula behind the constellation, tinted by the album
          const neb = ctx.createRadialGradient(gcx, gcy + yoff, 0, gcx, gcy + yoff, unit * 0.6 * z);
          neb.addColorStop(0, rgba(f.accent, (0.11 + 0.07 * f.pulse + 0.08 * flash) * A)); neb.addColorStop(1, rgba(f.accent, 0));
          ctx.fillStyle = neb; ctx.fillRect(b.x - 40, b.y - 40, b.w + 80, b.h + 80);

          ctx.save(); ctx.translate(gcx, gcy + yoff); ctx.scale(z, z); ctx.translate(-gcx, -gcy);
          const drawn = i => smooth((t - (ws[i].t - 0.25)) / 0.3);
          ctx.lineCap = 'round';
          let li2 = 0;
          const link = (a, c, g) => {
            if (g <= 0) return; const p = S.stars[a], q = S.stars[c];
            const ex = lerp(p.x, q.x, g), ey = lerp(p.y, q.y, g);
            ctx.lineWidth = 1.3 / z; ctx.strokeStyle = rgba(f.line, (0.5 + 0.15 * f.pulse + 0.4 * flash) * A);
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
            if (g < 1) { ctx.save(); ctx.shadowColor = rgba(f.accent, A); ctx.shadowBlur = 14; dot(ctx, ex, ey, 2.8, f.accent, A); ctx.restore(); }
            else { // a little light travels along each finished link
              const ph = (t * 0.45 + (li2 * 0.31)) % 1, bell = Math.sin(Math.PI * ph);
              dot(ctx, lerp(p.x, q.x, ph), lerp(p.y, q.y, ph), 1.9, f.accent, 0.7 * A * bell);
            }
            li2++;
          };
          S.stars.forEach((s, i) => { if (s.p >= 0) link(s.p, i, drawn(i)); });
          S.extra.forEach(([a, c]) => link(Math.min(a, c), Math.max(a, c), drawn(Math.max(a, c))));

          ws.forEach((w, i) => {
            const s = S.stars[i], age = t - w.t;
            if (age < 0) { if (opts.upcoming) dot(ctx, s.x, s.y, 1.6, f.star, (0.25 + 0.15 * Math.sin(t * 3 + s.tw)) * A); return; }
            const leave = leaveOf(lines, gi, i), hi = smooth(age / 0.1) * (1 - smooth((t - leave) / 0.4));
            const pop = clamp(spring(age * 0.9), 0, 1.15), tw = 1 + 0.15 * Math.sin(t * 2.4 + s.tw);
            const r = (lerp(3.4, size * 0.36 * (1 + f.pulse * 0.45), hi) + 3 * flash) * pop * tw;
            // burst of sparks when the star is born
            if (age < 0.7) {
              const sr = rng(hash(gi + ':' + i + 's')), e = ease(age / 0.7);
              for (let q = 0; q < 10; q++) {
                const an = q / 10 * Math.PI * 2 + sr() * 0.5, d = size * (0.6 + sr() * 1.2) * e;
                dot(ctx, s.x + Math.cos(an) * d, s.y + Math.sin(an) * d, 1.4, f.accent, (1 - e) * A);
              }
            }
            sparkle(ctx, s.x, s.y, r, hi > 0.05 ? f.accent : f.star, A, age * 0.6 * hi);
            if (age < 0.9) ring(ctx, s.x, s.y, ease(age / 0.9) * size * 1.4, f.accent, (1 - age / 0.9) * 0.55 * A);
            const txt = f.text(w.w), tw2 = baseWidth(f, txt, size), off = Math.max(r, 5) + size * 0.25;
            let side = s.side;
            if (side > 0 && s.x + off + tw2 > b.x + b.w - 6) side = -1;
            if (side < 0 && s.x - off - tw2 < b.x + 6) side = 1;
            const lift = size * 0.1 * hi * clamp(spring(age * 0.9), 0, 1.15), slide = (1 - ease(age / 0.35)) * size * 0.4 * side;
            const y = clamp(s.y + size * 0.34 - lift, b.y + size, b.y + b.h - 4);
            word(f, txt, s.x + side * off - slide, y, size * (1 + 0.12 * hi), size, {
              align: side > 0 ? 'left' : 'right', baseline: 'alphabetic',
              color: rgbaMix(f.ink, f.accent, Math.max(hi, flash * 0.5), A * fadeIn(age, 0.18) * lerp(0.82, 1, hi)),
              glow: hi > 0.05 ? size * 0.7 * f.tglow * hi * (1 + f.pulse * 0.5) : size * 0.35,
              glowColor: hi > 0.05 ? rgba(f.accent, 0.95 * A) : 'rgba(0,0,0,' + (0.85 * A).toFixed(3) + ')'
            });
          });
          ctx.restore();
        }
      }
    };
  });

  /* =========================================================
     GALAXY: the sung word shines in the centre, then glides out onto turning spiral arms.
     ========================================================= */
  register('galaxy', 'Galaxy', () => {
    const sky = starfield();
    return {
      draw(f) {
        const { ctx, lines, li, t, opts } = f; const b = f.box;
        sky(f, 0.45);
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, unit = Math.min(b.w, b.h), rot = t * 0.1;
        for (let arm = 0; arm < 2; arm++) for (let s = 0; s < 80; s++) {
          const a = s * 0.1 + rot + arm * Math.PI, r = unit * (0.08 + s * 0.0058) * opts.spread;
          dot(ctx, cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 0.8, 1.1, f.star, 0.16 * (1 - s / 80) * (1 + f.pulse * 0.8));
        }
        if (li < 0) return;
        const big = unit * 0.12 * opts.size, small = Math.max(11, unit * 0.03 * opts.size);
        const items = [];
        for (let gi = Math.max(0, li - 8); gi <= li; gi++) lines[gi].words.forEach((w, k) => { if (w.t <= t) items.push({ w, gi, k, leave: leaveOf(lines, gi, k) }); });
        // draw the travelling words first, the centre word last (on top)
        items.sort((a, z) => (a.leave > t) - (z.leave > t) || a.leave - z.leave);
        items.forEach(({ w, gi, k, leave }) => {
          const age = t - w.t, e = t - leave, txt = f.text(w.w);
          if (e < 0) {
            const pop = clamp(spring(age * 0.9), 0, 1.12);
            word(f, txt, cx, cy, big * (0.6 + 0.4 * pop), big, { color: rgbaMix(f.ink, f.accent, 0.9, smooth(age / 0.28)), glow: big * 0.5 * f.tglow * (1 + f.pulse * 0.5), glowColor: rgba(f.accent, 0.9) });
            sparkle(ctx, cx, cy - big * 0.85, (5 + f.pulse * 7) * pop, f.accent, 0.85 * fadeIn(age, 0.2), t * 1.2);
            return;
          }
          const m = ease(e / 0.7);
          const a0 = (gi * 7 + k) * 2.39996;
          const R = unit * (0.27 + 0.26 * (1 - Math.exp(-e / 6))) * opts.spread;
          const ang = a0 + rot + e * 0.08;
          const x = lerp(cx, cx + Math.cos(ang) * R * 1.35, m), y = lerp(cy, cy + Math.sin(ang) * R * 0.8, m);
          const alpha = lerp(0.9, 0.75, m) * (1 - 0.45 * Math.sin(Math.PI * clamp(e / 0.5, 0, 1))) * clamp(1 - (e - 10) / 10, 0, 1);
          if (alpha <= 0.01) return;
          const size = lerp(big, small * (1 - Math.min(e, 20) / 45), ease(e / 0.45));
          word(f, txt, x, y, size, big, { color: rgbaMix(f.ink, f.accent, 0.9 * (1 - smooth(e / 0.6)), alpha), glow: big * 0.4 * f.tglow * (1 - m), glowColor: rgba(f.accent, 0.8) });
          dot(ctx, x, y + size * 0.72, 1.3, f.star, alpha * 0.8 * m);
        });
      }
    };
  });

  /* =========================================================
     FIREFLIES: words glow in the middle, then float upward and fade like fireflies.
     ========================================================= */
  register('fireflies', 'Fireflies', () => {
    let bugs = null, bkey = '';
    return {
      draw(f) {
        const { ctx, lines, li, t, opts } = f; const b = f.box;
        const k = Math.round(b.w) + 'x' + Math.round(b.h);
        if (k !== bkey) { bkey = k; const r = rng(3); bugs = Array.from({ length: 45 }, () => ({ x: r(), y: r(), p: r() * 6.28, v: 0.15 + r() * 0.35, s: 1.2 + r() * 1.4 })); }
        const now = performance.now() / 1000;
        for (const g of bugs) {
          const x = b.x + (((g.x + Math.sin(now * g.v + g.p) * 0.03) % 1) + 1) % 1 * b.w;
          const y = b.y + ((g.y - now * g.v * 0.015) % 1 + 1) % 1 * b.h;
          const a = (0.2 + 0.55 * smooth(0.5 + 0.5 * Math.sin(now * 1.6 * g.v + g.p))) * (0.7 + f.pulse * 0.5);
          ctx.save(); ctx.shadowColor = rgba(f.star, a); ctx.shadowBlur = 12; dot(ctx, x, y, g.s, f.star, a); ctx.restore();
        }
        if (li < 0) return;
        const unit = Math.min(b.w, b.h), cx = b.x + b.w / 2, cy = b.y + b.h * 0.6;
        const big = unit * 0.11 * opts.size, small = Math.max(11, unit * 0.034 * opts.size);
        const items = [];
        for (let gi = Math.max(0, li - 3); gi <= li; gi++) lines[gi].words.forEach((w, j) => { if (w.t <= t) items.push({ w, gi, j, leave: leaveOf(lines, gi, j) }); });
        items.sort((a, z) => (a.leave > t) - (z.leave > t) || a.leave - z.leave);
        items.forEach(({ w, gi, j, leave }) => {
          const age = t - w.t, e = Math.max(0, t - leave), txt = f.text(w.w);
          if (t < leave) {
            const pop = clamp(spring(age * 0.9), 0, 1.1);
            word(f, txt, cx, cy + (1 - ease(age / 0.45)) * big * 0.6, big * (0.75 + 0.25 * pop), big,
              { color: rgbaMix(f.ink, f.accent, 0.9, smooth(age / 0.3)), glow: big * 0.45 * f.tglow * (1 + f.pulse * 0.4), glowColor: rgba(f.accent, 0.9) });
            return;
          }
          const r = rng(hash(gi + ':' + j)); const dx = (r() - 0.5) * b.w * 0.78 * opts.spread, sway = r() * 6.28, spd = 0.75 + r() * 0.5;
          const m = ease(e / 0.45);
          const x = cx + dx * ease(e / 2.6) + Math.sin(t * 1.1 + sway) * unit * 0.018 * smooth(e);
          const y = cy - ease(e / 0.4) * big * 1.05 - e * b.h * 0.06 * spd;
          const alpha = lerp(1, 0.85, m) * clamp(1 - (e - 2.5) / 4, 0, 1);
          if (alpha <= 0.01 || y < b.y - 40) return;
          word(f, txt, x, y, lerp(big, small, m), big, { color: rgbaMix(f.accent, f.star, smooth(e / 1.2), alpha), glow: big * 0.55 * f.tglow, glowColor: rgbaMix(f.accent, f.star, smooth(e / 1.2), 0.7 * alpha) });
        });
      }
    };
  });

  /* =========================================================
     DROP IN: each word falls from above and lands in place as it is sung; finished lines float away.
     ========================================================= */
  register('drop', 'Drop in', () => ({
    draw(f) {
      const { lines, li, t, opts } = f; const b = f.box;
      if (li < 0) return;
      const unit = Math.min(b.w, b.h), size = unit * 0.075 * opts.size, lh = size * 1.18;
      const layout = (ws) => {
        const gap = baseWidth(f, ' ', size) * 1.1, maxW = b.w * 0.84 * Math.min(1.1, opts.spread);
        const rows = [[]]; let rw = 0;
        ws.forEach((w, k) => { const tw = baseWidth(f, f.text(w.w), size); if (rw + tw > maxW && rows[rows.length - 1].length) { rows.push([]); rw = 0; } rows[rows.length - 1].push({ w, k, tw }); rw += tw + gap; });
        return { rows, gap };
      };
      const cur = lines[li].words.length ? layout(lines[li].words) : { rows: [], gap: 0 };
      const curTop = b.y + b.h * 0.56 - cur.rows.length * lh / 2;
      for (let gi = Math.max(0, li - 1); gi <= li; gi++) {
        const line = lines[gi]; if (!line.words.length) continue;
        const old = gi < li; const L = old ? layout(line.words) : cur;
        const since = t - lines[li].t;
        const top = old ? curTop - lh * 0.6 - L.rows.length * lh - ease(since / 1.5) * lh * 1.2 : curTop;
        const la = old ? clamp(1 - smooth(since / 1.2), 0, 1) * 0.55 : 1;
        if (la <= 0.005) continue;
        L.rows.forEach((row, ri) => {
          const rowW = row.reduce((s, c) => s + c.tw, 0) + L.gap * (row.length - 1); let x = b.x + (b.w - rowW) / 2;
          const baseY = top + (ri + 1) * lh - lh * 0.22;
          row.forEach(({ w, k, tw }) => {
            const txt = f.text(w.w); const land = (t - (w.t - 0.22)) / 0.36;
            if (land < 0) {
              if (opts.upcoming && !old) word(f, txt, x, baseY, size, size, { align: 'left', baseline: 'alphabetic', color: rgba(f.ink, 0.09 * smooth((t - line.t + 0.4) / 0.6)) });
              x += tw + L.gap; return;
            }
            const fall = 1 - clamp(spring(land * 0.42), 0, 1.08);
            const leave = leaveOf(lines, gi, k); const glowK = (t >= w.t ? 1 : 0.4) * (1 - ease((t - leave) / 0.6));
            word(f, txt, x, baseY - fall * b.h * 0.3, size, size, {
              align: 'left', baseline: 'alphabetic',
              color: rgbaMix(f.ink, f.accent, t >= w.t ? glowK : 0, la * clamp(land * 2.5, 0, 1) * lerp(0.78, 1, glowK)),
              glow: size * 0.5 * f.tglow * glowK * (1 + f.pulse * 0.4), glowColor: rgba(f.accent, 0.9)
            });
            x += tw + L.gap;
          });
        });
      }
    }
  }));

  /* =====================================================================
     SHARED TOOLKIT for the line-based animations below.
     place()    lays a lyric line out in centred rows and gives every word its centre, baseline and state.
     lineSwap() draws the current line, and the previous line on its way out.
     wopts()    standard look for a word: album-colour highlight when sung, soft dark shadow otherwise.
     ===================================================================== */
  const TAU = Math.PI * 2;
  const LAY = new Map();
  function lineRows(f, line, gi, size, maxW) {
    const key = gi + '|' + line.text + '|' + size.toFixed(1) + '|' + Math.round(maxW) + '|' + f.font(size);
    let L = LAY.get(key); if (L) return L;
    const gap = baseWidth(f, ' ', size) * 1.1, lh = size * 1.3, rows = [{ items: [], width: 0 }];
    line.words.forEach((w, k) => {
      const txt = f.text(w.w), tw = baseWidth(f, txt, size); let row = rows[rows.length - 1];
      if (row.items.length && row.width + gap + tw > maxW) { row = { items: [], width: 0 }; rows.push(row); }
      row.items.push({ k, txt, tw, x: row.width + (row.items.length ? gap : 0) }); row.width += (row.items.length > 1 ? gap : 0) + tw;
    });
    L = { rows, lh, h: rows.length * lh, gap }; LAY.set(key, L); if (LAY.size > 80) LAY.delete(LAY.keys().next().value);
    return L;
  }
  function wstate(lines, gi, k, t) {
    const w = lines[gi].words[k], age = t - w.t, leave = leaveOf(lines, gi, k);
    const sung = age >= 0, hi = sung ? smooth(age / 0.1) * (1 - smooth((t - leave) / 0.35)) : 0;
    return { w, age, sung, leave, hi, e: t - leave };
  }
  function place(f, gi, size, cx, cy, maxW) {
    const L = lineRows(f, f.lines[gi], gi, size, maxW), out = [];
    L.rows.forEach((row, ri) => {
      const y = cy - L.h / 2 + (ri + 0.78) * L.lh, x0 = cx - row.width / 2;
      row.items.forEach(it => out.push({ ...it, cx: x0 + it.x + it.tw / 2, x0: x0 + it.x, y, row: ri, st: wstate(f.lines, gi, it.k, f.t) }));
    });
    return { words: out, h: L.h, lh: L.lh, rows: L.rows.length };
  }
  /* one row that always fits the width: used by animations that place words along a curve */
  function placeRow(f, gi, size, cx, maxW) {
    const line = f.lines[gi]; let L = lineRows(f, line, gi, size, 1e9);
    const total = L.rows[0].width; const s2 = total > maxW ? size * maxW / total : size;
    if (s2 !== size) L = lineRows(f, line, gi, s2, 1e9);
    const x0 = cx - L.rows[0].width / 2;
    return { size: s2, words: L.rows[0].items.map(it => ({ ...it, cx: x0 + it.x + it.tw / 2, st: wstate(f.lines, gi, it.k, f.t) })) };
  }
  function lineSwap(f, fn, outDur) {
    const { lines, li, t } = f; if (li < 0) return;
    const k = smooth((t - lines[li].t) / (outDur || 0.7));
    if (lines[li - 1] && lines[li - 1].words.length && k < 1) fn(li - 1, 1 - k, k, false);
    if (lines[li].words.length) fn(li, smooth((t - lines[li].t + 0.3) / 0.4), k, true);
  }
  function dims(f, sizeK) {
    const b = f.box, unit = Math.min(b.w, b.h);
    return { b, unit, size: unit * (sizeK || 0.068) * f.opts.size, cx: b.x + b.w / 2, cy: b.y + b.h * 0.55, maxW: b.w * 0.8 };
  }
  function wopts(f, st, A, size, extra) {
    const hl = st.hi > 0.05;
    return Object.assign({
      align: 'center', baseline: 'alphabetic',
      color: rgbaMix(f.ink, f.accent, st.hi, A * (st.sung ? lerp(0.92, 1, st.hi) : (f.opts.upcoming ? 0.26 : 0))),
      glow: hl ? size * 0.6 * f.tglow * st.hi * (1 + f.pulse * 0.4) : size * 0.3,
      glowColor: hl ? rgba(f.accent, 0.9 * A) : 'rgba(0,0,0,' + (0.75 * A).toFixed(3) + ')'
    }, extra || {});
  }
  const palette = f => [f.accent, f.star, f.line, rgbaMix(f.accent, '#ffffff', 0.45, 1)];
  const colorAt = (f, i, a) => { const p = [f.accent, f.star, f.line]; return rgba(p[i % 3], a); };

  register('vinyl', 'Vinyl Record', () => {
    let needle = -2.2;
    return {
      draw(f) {
        const { ctx, lines, li, t } = f; const D = dims(f, 0.042), b = D.b, cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.52, R = D.unit * 0.27 * f.opts.spread;
        // Polished record body and grooves: the rotating specular arc gives the vinyl a visible sense of motion.
        ctx.save(); ctx.shadowColor = rgba(f.accent, 0.2 + f.pulse * 0.18); ctx.shadowBlur = 34 + f.pulse * 18;
        const body = ctx.createRadialGradient(cx - R * .18, cy - R * .2, R * .08, cx, cy, R);
        body.addColorStop(0, '#27232d'); body.addColorStop(.62, '#111016'); body.addColorStop(1, '#050507');
        ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.restore();
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 1.8);
        for (let i = 0; i < 17; i++) {
          const r = R * (.38 + i * .034), alpha = .025 + (i % 3) * .012;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = `rgba(230,224,255,${alpha})`; ctx.lineWidth = i % 4 === 0 ? 1.4 : .7; ctx.stroke();
        }
        const sheen = ctx.createLinearGradient(-R, -R * .2, R, R * .2);
        sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(.45, rgba(f.accent, .03 + f.pulse * .06)); sheen.addColorStop(.5, 'rgba(255,255,255,.13)'); sheen.addColorStop(.56, rgba(f.accent, .04)); sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen; ctx.beginPath(); ctx.arc(0, 0, R * .96, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = rgba(f.accent, .26 + f.pulse * .35); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R * 1.01, 0, TAU); ctx.stroke();
        const spin = t * 1.8;
        ctx.strokeStyle = rgba(f.accent, 0.36 + f.pulse * .3); ctx.lineWidth = R * 0.025; ctx.beginPath(); ctx.arc(cx, cy, R * 0.71, spin, spin + 0.72); ctx.stroke();
        const labelR = R * .31, lg = ctx.createRadialGradient(cx - labelR * .25, cy - labelR * .35, 0, cx, cy, labelR);
        lg.addColorStop(0, '#fff0bd'); lg.addColorStop(.2, f.accent); lg.addColorStop(.72, rgbaMix(f.accent, '#30234e', .44, 1)); lg.addColorStop(1, '#16131c');
        ctx.save(); ctx.shadowColor = rgba(f.accent, .8); ctx.shadowBlur = 14 + f.pulse * 15; ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, labelR * (1 + f.pulse * .025), 0, TAU); ctx.fill(); ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, labelR * .82, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(18,14,24,.82)'; ctx.font = `700 ${Math.max(8, D.size * .21)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SIDE A', cx, cy - labelR * .23);
        ctx.font = `600 ${Math.max(6, D.size * .12)}px system-ui`; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText('GLOWLINE · 33 RPM', cx, cy + labelR * .24);
        ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, labelR * .58, spin, spin + 2.2); ctx.stroke();
        dot(ctx, cx, cy, R * 0.025, '#09080c', 1); ring(ctx, cx, cy, labelR * (1.12 + f.pulse * .05), f.accent, .22 + f.pulse * .24);
        let target = null;
        lineSwap(f, (gi, A, k, cur) => {
          const ws = lines[gi].words, n = ws.length;
          ws.forEach((w, i) => {
            const st = wstate(lines, gi, i, t), a = -Math.PI * 0.92 + (n > 1 ? i / (n - 1) : 0.5) * Math.PI * 0.84 + (cur ? 0 : -k * 0.6);
            const rr = R * 1.2 + D.size * 0.6, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
            if (st.sung && cur && st.e < 0) target = { a, x, y };
            word(f, f.text(w.w), x, y + D.size * 0.35, D.size, D.size, wopts(f, st, A, D.size));
          });
        });
        // the tonearm swings to point at the word being sung
        const want = target ? target.a : -2.4; needle += (want - needle) * Math.min(1, f.dt * 5);
        const pvx = cx + R * 1.05, pvy = cy - R * 1.08, tipx = cx + Math.cos(needle) * R * 0.92, tipy = cy + Math.sin(needle) * R * 0.92;
        ctx.strokeStyle = 'rgba(220,220,230,.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(pvx, pvy); ctx.lineTo(tipx, tipy); ctx.stroke();
        dot(ctx, pvx, pvy, 9, '#c9c9d4', 1); dot(ctx, tipx, tipy, 4, f.accent, 1);
      }
    };
  });

  window.GlowScenes = { list, create: id => (makers[id] ? makers[id]() : null), register };
})();
