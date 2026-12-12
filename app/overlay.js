/* Edge glow shown on top of everything while you work. Clicks pass straight through it. */
(() => {
  const params = new URLSearchParams(location.search);
  const vis = new GlowVisual.Visual(document.getElementById('glow'), 'overlay', { bottomInset: +(params.get('bottomInset') || 0) });
  GlowVisual.connect(vis);
})();
