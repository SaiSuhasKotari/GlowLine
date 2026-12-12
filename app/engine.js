/* Glowline audio engine: listens to the PC's sound output (loopback) and sends
   beat + spectrum frames to the glow and stage windows ~60 times a second. */
(async () => {
  const BANDS = 48;
  let sens = 0.6, playing = false;
  let analyser = null, freq = null, sampleRate = 48000;
  let avg = 0, prevE = 0, lastHit = 0, pulse = 0, lastTick = performance.now();
  const smooth = new Float32Array(BANDS);
  let starting = false;

  async function getStream() {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: { width: 16, height: 16, frameRate: 1 } });
      if (s.getAudioTracks().length) return s;
      s.getTracks().forEach(t => t.stop());
    } catch (e) { /* fall back below */ }
    return navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'desktop' } },
      video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 16, maxHeight: 16, maxFrameRate: 1 } }
    });
  }

  window.startCapture = async () => {
    if (analyser || starting) return;
    starting = true;
    try {
      const stream = await getStream();
      stream.getVideoTracks().forEach(t => t.stop());
      const ctx = new AudioContext();
      sampleRate = ctx.sampleRate;
      const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
      analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser); // not connected to the speakers, so nothing is played twice
      freq = new Uint8Array(analyser.frequencyBinCount);
      window.glow.audioStatus({ ok: true, message: 'Audio analysis is ready for supported music apps' });
    } catch (e) {
      window.glow.audioStatus({ ok: false, message: 'Audio capture is unavailable; supported music playback will use an estimated beat. ' + (e && e.message ? e.message : '') });
    } finally { starting = false; }
  };

  const all = await window.glow.getAll();
  sens = all.settings.glow.sens; playing = !all.np.none && all.np.status === 'Playing';
  window.glow.onSettings(s => { sens = s.glow.sens; });
  window.glow.onNowPlaying(n => { playing = !n.none && n.status === 'Playing'; });

  setTimeout(() => { if (!analyser) window.startCapture(); }, 2500);

  // band edges on a log scale from 40 Hz to 14 kHz
  const edges = [];
  for (let i = 0; i <= BANDS; i++) edges.push(40 * Math.pow(14000 / 40, i / BANDS));

  function tick() {
    const now = performance.now(), dt = Math.min(0.1, (now - lastTick) / 1000); lastTick = now;
    const bands = new Array(BANDS);
    let level = 0, live = false;
    if (playing && analyser) {
      analyser.getByteFrequencyData(freq);
      const hz = sampleRate / analyser.fftSize;
      let e = 0, n = 0;
      for (let k = Math.max(1, Math.floor(40 / hz)); k <= Math.ceil(150 / hz); k++) { e += freq[k]; n++; }
      e = e / (n * 255);
      let total = 0;
      for (let i = 0; i < BANDS; i++) {
        let lo = Math.floor(edges[i] / hz), hi = Math.max(lo + 1, Math.floor(edges[i + 1] / hz));
        let s = 0; for (let k = lo; k < hi; k++) s += freq[k] || 0;
        const v = s / ((hi - lo) * 255);
        smooth[i] = Math.max(v, smooth[i] * 0.85);
        bands[i] = Math.round(smooth[i] * 255); total += v;
      }
      live = total > 0.01;
      avg = avg * 0.965 + e * 0.035;
      const need = 1 + (1 - sens) * 0.55;
      if (e > avg * need && e - prevE > 0.012 && now - lastHit > 170 && e > 0.08) { pulse = 1; lastHit = now; }
      prevE = e; level = e;
    }
    if (!playing) {
      // Desktop loopback contains every app's sound. Discard it unless a supported music app is playing.
      pulse = 0; prevE = 0;
      for (let i = 0; i < BANDS; i++) { smooth[i] = 0; bands[i] = 0; }
      level = 0; live = false;
    } else if (!live) {
      // estimated beat at 112 BPM while music plays, so the glow still moves
      if (playing && now - lastHit > 60000 / 112) { pulse = 0.85; lastHit = now; }
      const t = now / 1000;
      for (let i = 0; i < BANDS; i++) {
        const v = playing ? (0.25 + 0.2 * Math.sin(t * 2.1 + i * 0.5) + 0.35 * pulse * (1 - i / BANDS)) * (1 - i / (BANDS * 1.6)) : 0;
        smooth[i] = Math.max(Math.max(0, v), smooth[i] * 0.85); bands[i] = Math.round(smooth[i] * 255);
      }
      level = playing ? 0.3 + pulse * 0.3 : 0;
    }
    pulse *= Math.pow(0.0008, dt);
    window.glow.sendAudio({ bands, level: +level.toFixed(3), pulse: +pulse.toFixed(3), live });
  }
  setInterval(tick, 16);
})();
