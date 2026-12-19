/* Fullscreen stage: lyrics + glow. Only previous / play-pause / next are available here; Esc leaves. */
(async () => {
  const root = document.getElementById('stage');
  const params = new URLSearchParams(location.search);
  const vis = new GlowVisual.Visual(root, 'stage', {
    onMedia: cmd => window.glow.media(cmd),
    manualDemo: params.has('demoTime'), demoTime: params.get('demoTime')
  });
  const all = await GlowVisual.connect(vis);
  let hideDelay = all.settings.stage.hideDelay;
  window.glow.onSettings(s => { hideDelay = s.stage.hideDelay; });

  let timer = null;
  root.classList.add('idle');
  const wake = () => { root.classList.remove('idle'); clearTimeout(timer); timer = setTimeout(() => root.classList.add('idle'), hideDelay * 1000); };
  const controls = root.querySelector('.gl-controls');
  let lastX = -1, lastY = -1;
  document.addEventListener('mousemove', e => {
    if (Math.abs(e.screenX - lastX) + Math.abs(e.screenY - lastY) < 3) return; // ignore tiny jitter
    lastX = e.screenX; lastY = e.screenY; wake();
  });
  controls.addEventListener('mouseenter', () => clearTimeout(timer));
  controls.addEventListener('mouseleave', wake);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { window.glow.closeStage(); return; }
    if (e.code === 'Space') { e.preventDefault(); vis.media('toggle'); }
    else if (e.key === 'ArrowRight') vis.media('next');
    else if (e.key === 'ArrowLeft') vis.media('prev');
    else return;
    wake();
  });
})();
