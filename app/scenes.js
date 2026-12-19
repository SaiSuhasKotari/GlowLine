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

  // Coordinates are percentages of the available stage, with the label side in column 3.
  const paths = [
    ['Connected Stars','We drew a new sky out of stars then saw the universe in blue',[[32,62,-1],[46,43,1],[45,71,-1],[72,66,-1],[67,40,1],[83,38,1],[56,61,-1],[21,34,1],[19,55,-1],[31,41,1],[56,35,1],[80,56,1],[81,78,-1],[60,74,-1]],[7,11]],
    ['Falling Stars','Moonlight falling over us again tonight',[[43,45,1],[50,63,-1],[73,52,1],[68,73,-1],[55,40,1],[27,58,-1]],[0,5]],
    ['Orion','Your light is written across the midnight sky',[[24,29,1],[47,39,-1],[73,25,1],[62,52,1],[49,56,-1],[38,62,1],[29,78,-1],[75,75,-1]],[1,7]],
    ['Big Dipper','Follow the light that brings us home',[[14,31,1],[29,34,-1],[41,46,1],[54,52,-1],[80,42,-1],[76,70,1],[57,74,1]],[2,6],[[6,3]]],
    ['Cassiopeia','I see your glow beyond the horizon',[[13,33,1],[27,63,-1],[39,77,-1],[52,35,1],[66,65,-1],[77,50,1],[83,21,1]],[3,6]],
    ['Celestial Crown','Let the night shine brighter than before',[[15,36,1],[26,62,-1],[39,43,1],[50,71,1],[64,33,-1],[74,56,1],[84,28,1]],[3,6],[[5,1]]],
    ['Andromeda','Across the distance I can feel your heartbeat',[[14,69,-1],[24,47,1],[35,56,-1],[46,35,1],[57,48,1],[69,27,-1],[80,44,1],[68,69,1]],[2,7],[[4,7]]],
    ['Draco','We wander through the endless sea of light',[[16,65,1],[31,72,-1],[45,56,1],[32,38,-1],[48,23,1],[66,29,-1],[80,51,1],[63,58,1]],[4,7],[[7,5]]],
    ['Northern Cross','Every road leads me back to you',[[50,20,1],[51,42,-1],[22,50,1],[36,48,-1],[65,39,1],[82,34,-1],[53,77,1]],[2,6],[[6,1]]],
    ['Twin Stars','Two little worlds spinning around each other',[[23,23,1],[31,43,-1],[21,70,1],[43,61,-1],[56,36,1],[73,25,-1],[81,52,1],[70,75,1]],[0,7],[[1,3],[4,6]]],
    ['Lyra','Every sound becomes a little piece of magic',[[24,26,1],[41,35,-1],[29,51,1],[44,62,1],[62,39,-1],[79,52,1],[65,75,1],[48,76,-1]],[0,7],[[2,0],[6,3]]],
    ['Scorpius','The night slowly wraps around our dreams',[[14,28,1],[30,41,-1],[42,62,1],[58,76,-1],[75,64,1],[82,39,-1],[69,27,1]],[3,6]],
    ['Pegasus','We fly above the clouds without a sound',[[15,59,1],[28,35,-1],[42,42,1],[66,28,-1],[77,58,1],[56,72,1],[37,68,-1],[26,52,1]],[1,7],[[2,5],[6,2]]],
    ['Celestial Arrow','Take my hand and follow the north star',[[14,65,-1],[28,57,1],[41,48,-1],[53,41,1],[70,30,-1],[61,19,1],[85,23,1],[73,53,1]],[2,7],[[7,4]]],
    ['Stellar Heart','Somewhere in the universe our hearts still glow',[[50,39,1],[34,21,-1],[19,36,1],[25,57,-1],[50,78,1],[75,57,-1],[81,36,1],[66,21,-1]],[4,7],[[7,0]]],
    ['Orbital Ring','Time moves in circles when you are near',[[51,20,-1],[71,28,1],[82,49,1],[70,70,-1],[49,79,1],[28,70,1],[17,49,-1],[30,28,1]],[2,7],[[7,0]]],
    ['Star Spiral','Lost inside a thousand tiny glowing stars',[[17,61,-1],[28,29,1],[60,20,-1],[82,43,1],[69,76,1],[41,70,-1],[48,43,1]],[3,6]],
    ['Infinity','You and I are endless in this moment',[[50,50,-1],[30,26,1],[15,46,1],[29,73,-1],[67,28,-1],[84,46,1],[71,72,1],[54,56,1]],[2,6],[[7,0]]]
  ].map(([name, sample, points, emphasis, links = []], id) => ({id, name, sample, points, emphasis, links}));

  // The sample and the user's LRC both pass through the same song-time renderer.
  function makeDemo() {
    let time = 0;
    const lines = paths.map(path => {
      const line = { t: time, text: path.sample, timed: true, demoPath: path.id };
      const tokens = line.text.split(' ');
      line.words = tokens.map((w, i) => {
        const t = time;
        time += .29 + Math.min(9, w.length) * .048 + (path.emphasis.includes(i) ? .68 : 0) + (i === tokens.length - 1 ? .38 : 0);
        return { w, t, end: time };
      });
      line.end = time += .4;
      return line;
    });
    return {lines, duration: time};
  }

  // Precompute a song-specific order. Seeking, resizing and reopening the stage must agree.
  const schedules = new WeakMap();
  function pathAt(lines, li) {
    if (!lines[li]?.words.length) return null;
    if (lines[li].demoPath != null) return paths[lines[li].demoPath];
    if (!schedules.has(lines)) {
      const rand = rng(hash(lines.map(l => l.text).join('\n')));
      let deck = [], last;
      const order = lines.map(line => {
        if (!line.words.length) return null;
        if (!deck.length) {
          deck = paths.slice();
          for (let k = deck.length - 1; k > 0; k--) {
            const j = Math.floor(rand() * (k + 1));
            [deck[k], deck[j]] = [deck[j], deck[k]];
          }
          const end = deck.length - 1;
          if (deck[end] === last) [deck[end], deck[0]] = [deck[0], deck[end]];
        }
        last = deck.pop();
        return last;
      });
      schedules.set(lines, order);
    }
    return schedules.get(lines)[li];
  }

  function diamond(ctx, x, y, r, color) {
    if (r <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -1);
    ctx.bezierCurveTo(.17,-.42,.38,-.17,1,0);
    ctx.bezierCurveTo(.4,.18,.17,.4,0,1);
    ctx.bezierCurveTo(-.17,.4,-.4,.17,-1,0);
    ctx.bezierCurveTo(-.4,-.17,-.17,-.4,0,-1);
    ctx.fill(); ctx.restore();
  }

  // Distribute extra words along the longest segments. Preserve endpoints and closing links.
  function fitPath(path, count) {
    const nodes = path.points.map(([x,y,side], id) => ({x,y,side,id}));
    if (count === 1) return {nodes:[{x:50, y:46, side:1, id:0}], links:[]};
    if (count < nodes.length) {
      const selected = Array.from({length:count}, (_, i) => nodes[Math.round(i*(nodes.length-1)/(count-1))]);
      nodes.splice(0, nodes.length, ...selected);
    }
    while (nodes.length < count) {
      let best = -1, j = 1;
      for (let i = 1; i < nodes.length; i++) {
        const d = (nodes[i].x-nodes[i-1].x)**2 + (nodes[i].y-nodes[i-1].y)**2;
        if (d > best) { best=d; j=i; }
      }
      const a=nodes[j-1], b=nodes[j];
      nodes.splice(j,0,{x:(a.x+b.x)/2, y:(a.y+b.y)/2, side:-a.side, id:-1});
    }
    const links = path.links.map(pair=>pair.map(id=>nodes.findIndex(n=>n.id===id)))
      .filter(([i,j])=>i>=0 && j>=0 && Math.abs(i-j)>1);
    return {nodes,links};
  }

  register('constellation', 'Constellation', () => {
    const sky = starfield(), shapes = new WeakMap();
    function drawLine(f, gi, opacity) {
      const {ctx, t, opts, box:b, lines} = f, line = lines[gi], path = pathAt(lines, gi);
      if (!path || opacity < .002) return;
      const ws = line.words;
      if (!shapes.has(line)) shapes.set(line, fitPath(path, Math.min(ws.length,64)));
      const {nodes,links} = shapes.get(line);
      const unit = Math.min(b.h / 713, b.w / 1343);
      const ink = opts.color === 'glow' ? rgbaMix(f.star, f.ink, .78, 1) : f.ink;
      const tone = a => rgbaMix(f.star, f.ink, opts.color==='glow' ? .65 : .25, a);
      const points = nodes.map(({x,y,side,id},i) => ({
        x:b.x+b.w*clamp(.5+(x-50)*opts.spread*.0106,.065,.935)+Math.sin(t*.29+i*1.8)*2.5*unit,
        y:b.y+b.h*clamp(.5+(y-50)*opts.spread*.0113,.12,.88)+Math.cos(t*.33+i*1.5)*2.4*unit,
        side,id
      }));
      ctx.save(); ctx.globalAlpha *= opacity; ctx.lineCap='round';
      // Long unbroken transcriptions continue in pages of 64 stars.
      let current = -1;
      while (current+1<ws.length && ws[current+1].t<=t) current++;
      const offset = Math.floor(Math.max(0,current)/64)*64;
      const count = Math.min(points.length,ws.length-offset);
      function connect(i,j,delay=0) {
        if (i>=count || j>=count) return;
        const a=points[i], z=points[j], w=ws[Math.max(i,j)+offset];
        const u=smooth((t-w.t+.075-delay)/clamp((w.end-w.t)*.8,.12,.37));
        if (u<=0) return;
        const x=lerp(a.x,z.x,u), y=lerp(a.y,z.y,u);
        const g=ctx.createLinearGradient(a.x,a.y,x,y);
        const alpha=clamp(.65-(t-w.t)*.12,.27,.72);
        g.addColorStop(0,tone(alpha*.5)); g.addColorStop(1,tone(alpha));
        ctx.strokeStyle=g; ctx.lineWidth=Math.max(.65,1.85*unit);
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(x,y); ctx.stroke();
        if(u<1) diamond(ctx,x,y,4*unit,tone(.95));
      }
      for(let i=1;i<count;i++) connect(i-1,i);
      for(const [a,b] of links) connect(a,b,.18);
      const labels = [];
      for(let i=0;i<count;i++){
        const {x,y,side,id}=points[i], w=ws[i+offset], age=t-w.t;
        if (age<-.08) { if(opts.upcoming) diamond(ctx,x,y,5*unit,tone(.15)); continue; }
        const major=path.emphasis.includes(id) || w.end-w.t>=.92 || count===1;
        const born=ease((age+.08)/.24), appear=ease(age/clamp((w.end-w.t)*.6,.09,.25));
        const hot=appear*(1-smooth((t-w.end+.015)/.36));
        const radius=((major?17:11)+hot*(major?9:4)+Math.sin(Math.PI*clamp(age/.37,0,1))*3)*born*unit;
        ctx.save(); ctx.shadowColor=rgba(f.star,.3); ctx.shadowBlur=radius*.9;
        diamond(ctx,x,y,radius,tone((.65+.23*hot)*born)); ctx.restore();
        if (hot>0) {
          const k=(age%1.16)/1.16;
          ctx.lineWidth=Math.max(.6,1.45*unit); ctx.strokeStyle=tone(.4*(1-k)*hot);
          ctx.beginPath(); ctx.arc(x,y,radius*(1+k),0,Math.PI*2); ctx.stroke();
        }
        if (!appear) continue;
        const txt=f.text(w.w), base=Math.max(28,80*unit);
        const fit=(b.w*.88)*base/Math.max(1,baseWidth(f,txt,base));
        const size=Math.min(fit,lerp(major?36:23,major?78:45,hot)*(.78+.22*appear)*opts.size*unit);
        const width=baseWidth(f,txt,base)*size/base;
        const labelX=clamp(x,b.x+width/2,b.x+b.w-width/2);
        const dist=lerp(major?53:34,major?89:55,hot)*unit*Math.max(.85,opts.size);
        const labelY=clamp(y+side*dist,b.y+size*.6,b.y+b.h-size*.6);
        const alpha=appear*lerp(opts.previous===false?0:major?.56:.5,1,hot);
        labels.push({x:labelX,y:labelY,size,width,txt,base,alpha,hot});
      }
      const active=labels.at(-1);
      for(const l of labels){
        let alpha=l.alpha;
        if(l!==active && Math.abs(l.x-active.x)<(l.width+active.width)*.5+10*unit &&
           Math.abs(l.y-active.y)<(l.size+active.size)*.58) alpha*=1-.87*active.hot;
        if(alpha<.005) continue;
        ctx.save(); ctx.globalAlpha*=alpha;
        word(f,l.txt,l.x,l.y,l.size,l.base,{color:ink,glow:unit*f.tglow*(3+19*l.hot),
          glowColor:rgba(f.star,.5),stroke:'rgba(0,0,0,.82)',lineWidth:4*unit});
        ctx.restore();
      }
      ctx.restore();
    }
    return {draw(f) {
      if (f.opts.sky) sky(f,.56);
      const {li,lines,t}=f;
      if(li<0) return;
      for(let gi=Math.max(0,li-Math.max(1,f.opts.trail||1)+1);gi<=li;gi++){
        const l=lines[gi], distance=li-gi;
        const end=lines[gi+(f.opts.trail||1)]?.t ?? l.end;
        const fade=smooth(((distance ? end : l.end)-t)/Math.min(.4,(l.end-l.t)*.25 || .4));
        const hold=f.opts.trail>1 && gi+1<lines.length ? .20 : 0;
        const a=distance ? .2/distance*smooth((end-t)/.4) : lerp(hold,1,fade);
        drawLine(f,gi,a);
      }
    }};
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
  register('drop', 'Drop In', () => ({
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

  window.GlowScenes = { paths, makeDemo, pathAt, list, create: id => (makers[id] ? makers[id]() : null), register };
})();
