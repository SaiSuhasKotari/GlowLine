/* Glowline Lab: song loader, playlist, and the fullscreen stage (same rules as the app:
   mouse shows previous / play-pause / next, Space and arrows work, Esc leaves). */
(() => {
  const $ = s => document.querySelector(s);
  const list = $('#labTracks'), msg = $('#labMsg');

  function renderTracks() {
    const ts = window.Lab.tracks(); list.innerHTML = '';
    ts.forEach(t => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'labtrack' + (t.on ? ' on' : ''); b.id = 'labtrack-' + t.i;
      const n = document.createElement('span'); n.textContent = t.title + (t.artist ? ' · ' + t.artist : '');
      const s = document.createElement('em'); s.textContent = t.lyrics ? 'lyrics' : 'no lyrics';
      b.append(n, s); b.addEventListener('click', () => window.Lab.load(t.i));
      if (t.saved) {
        const row = document.createElement('div'); row.className = 'labrow';
        const x = document.createElement('button'); x.type = 'button'; x.className = 'labdel'; x.id = 'labdel-' + t.i; x.textContent = 'Remove';
        x.setAttribute('aria-label', 'Remove ' + t.title + ' from the Lab');
        x.addEventListener('click', () => window.Lab.remove(t.i));
        row.append(b, x); list.appendChild(row);
      } else list.appendChild(b);
    });
  }
  window.addEventListener('lab-tracks', renderTracks);
  const defaultMsg = msg.textContent;
  msg.textContent = 'Preparing the demo song… (a few seconds)';
  window.Lab.ready.then(() => { renderTracks(); if (msg.textContent.startsWith('Preparing')) msg.textContent = 'Demo song ready. Press play in the preview. ' + defaultMsg; });

  $('#labFiles').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    msg.textContent = 'Loading…';
    msg.textContent = (await window.Lab.addFiles(files)) || 'Added and saved in this browser. It will be here next time.';
  });
  const drop = $('#labDrop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', async e => { e.preventDefault(); msg.textContent = (await window.Lab.addFiles(e.dataTransfer.files)) || 'Added and saved in this browser. It will be here next time.'; });

  /* ---------- fullscreen stage ---------- */
  const preview = $('#preview'); let timer = null, hideDelay = 2.5;
  window.glow.onSettings(s => { hideDelay = s.stage.hideDelay; });
  const isFull = () => document.fullscreenElement === preview || preview.classList.contains('pseudo-full');
  const wake = () => { preview.classList.remove('idle'); clearTimeout(timer); timer = setTimeout(() => preview.classList.add('idle'), hideDelay * 1000); };
  function enter() { preview.classList.remove('mode-preview'); preview.classList.add('mode-stage', 'idle'); }
  function leave() { preview.classList.remove('mode-stage', 'idle', 'pseudo-full'); preview.classList.add('mode-preview'); clearTimeout(timer); }
  window.LabStage = {
    open() {
      const p = preview.requestFullscreen ? preview.requestFullscreen() : Promise.reject();
      Promise.resolve(p).then(enter).catch(() => { preview.classList.add('pseudo-full'); enter(); });
      if (window.Lab.audio.paused) window.glow.media('toggle');
    }
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leave(); });
  preview.addEventListener('mousemove', () => { if (isFull()) wake(); });
  preview.querySelector('.gl-controls').addEventListener('mouseenter', () => clearTimeout(timer));
  document.addEventListener('keydown', e => {
    if (!isFull()) return;
    if (e.key === 'Escape' && preview.classList.contains('pseudo-full')) { leave(); return; }
    if (e.code === 'Space') { e.preventDefault(); window.glow.media('toggle'); }
    else if (e.key === 'ArrowRight') window.glow.media('next');
    else if (e.key === 'ArrowLeft') window.glow.media('prev');
    else return;
    wake();
  });
})();
