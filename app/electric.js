/* Screen-edge electricity. All coordinates are CSS pixels and remain inside the screen. */
(function (root) {
  const states = new WeakMap();
  const styles = new Set(['lightning', 'plasma', 'storm']);
  function draw(canvas, options) {
    let state = states.get(canvas);
    if (!state) { state = { last: -Infinity, active: false }; states.set(canvas, state); }
    const { style, width: w, height: h, time = 0, pulse = 0, colors = ['#ffb547', '#2ed3c6'], scale = 1, thickness = 14, brightness = 1 } = options;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!styles.has(style) || !w || !h || brightness <= 0) {
      if (state.active) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); state.active = false; }
      return;
    }
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const resized = canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr);
    if (!resized && state.active && time >= state.last && time - state.last < 1 / 30) return;
    if (resized) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    state.last = time; state.active = true;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const unit = Math.max(.4, scale), depth = Math.min(38 * unit, Math.min(w, h) * .09);
    const edges = [
      { len: w, pt: (u, d) => [u, d] }, { len: h, pt: (u, d) => [w - d, u] },
      { len: w, pt: (u, d) => [w - u, h - d] }, { len: h, pt: (u, d) => [d, h - u] }
    ];
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
    edges.forEach(({ len, pt }, edge) => {
      const segments = style === 'storm' ? [[0, len * .22], [len * .78, len]] : [[0, len]];
      for (const [start, end] of segments) {
        for (let strand = 0; strand < (style === 'plasma' ? 3 : 2); strand++) {
          const path = new Path2D(), n = Math.max(3, Math.ceil((end - start) / (style === 'plasma' ? 5 * unit : 9 * unit)));
          for (let i = 0; i <= n; i++) {
            const u = start + (end - start) * i / n;
            const taper = Math.min(1, i / 2, (n - i) / 2);
            const wave = style === 'plasma'
              ? .48 + .25 * Math.sin(u / (18 * unit) - time * 5 + strand * 2 + edge)
              : .38 + .22 * Math.sin(u / (23 * unit) + time * 3 + edge) + .32 * Math.sin(i * 12.9898 + edge * 7 + Math.floor(time * 5) * 4.13 + strand * 2);
            const d = Math.max(1, Math.min(depth, depth * (wave + strand * .13) * taper * (1 + pulse * .3)));
            const [x, y] = pt(u, d); if (!i) path.moveTo(x, y); else path.lineTo(x, y);
          }
          const color = colors[(edge + strand) % colors.length] || '#6bdcff';
          const alpha = Math.min(1, (.48 + pulse * .32) * brightness);
          ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.shadowColor = color;
          ctx.shadowBlur = Math.max(5, thickness * unit * 1.2); ctx.lineWidth = 2.4 * unit; ctx.stroke(path);
          ctx.shadowBlur = 0; ctx.globalAlpha = alpha * .8; ctx.strokeStyle = '#eafaff'; ctx.lineWidth = .75 * unit; ctx.stroke(path);
          if (style !== 'plasma' && strand === 0 && end - start > 70 * unit) {
            for (let k = 1; k <= 3; k++) {
              const u = start + (end - start) * k / 4;
              const branch = new Path2D();
              for (let j = 0; j <= 5; j++) {
                const [x, y] = pt(u + j * 2.2 * unit, depth * (.3 + j * .11) + Math.sin(j * 4 + time * 4) * 2 * unit);
                if (!j) branch.moveTo(x, y); else branch.lineTo(x, y);
              }
              ctx.globalAlpha = alpha * .65; ctx.strokeStyle = color; ctx.shadowColor = color;
              ctx.shadowBlur = 5 * unit; ctx.lineWidth = .9 * unit; ctx.stroke(branch);
            }
          }
        }
      }
    });
    ctx.restore();
  }
  root.GlowElectric = { draw };
})(window);
