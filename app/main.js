/* Glowline main process */
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, powerMonitor, powerSaveBlocker, globalShortcut,
  session, desktopCapturer, nativeImage, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const Core = require('./core');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('com.glowline.app');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const USER = app.getPath('userData');
const SETTINGS_FILE = path.join(USER, 'settings.json');
const CACHE_DIR = path.join(USER, 'lyrics-cache');
const PRELOAD = path.join(__dirname, 'preload.js');
const startHidden = process.argv.includes('--hidden');

/* ---------------- settings ---------------- */
function loadSettings() {
  try { return Core.merge(Core.DEFAULTS, JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'))); }
  catch (e) { return Core.merge(Core.DEFAULTS, {}); }
}
let settings = loadSettings();
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(USER, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2)); } catch (e) { console.error('save failed', e); }
  }, 300);
}

/* ---------------- state ---------------- */
let np = { none: true };            // now playing
let art = { key: '', data: null };  // album cover
let lyrics = { key: '', status: 'none' };
let audioStatus = { ok: false, message: 'Starting' };
let helperStatus = { ok: false, message: 'Starting' };
let settingsWin = null, stageWin = null, engineWin = null, tray = null;
let stageReason = null;
const overlays = new Map();
let quitting = false;

const wins = () => [settingsWin, stageWin, engineWin, ...overlays.values()].filter(w => w && !w.isDestroyed());
function broadcast(ch, payload) { for (const w of wins()) w.webContents.send(ch, payload); }
function snapshot() {
  return { settings, np, art, lyrics, audioStatus, helperStatus, stageOpen: !!stageWin, platform: process.platform,
    version: app.getVersion(), displays: screen.getAllDisplays().map((d, i) => ({ id: String(d.id), label: `Display ${i + 1} · ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ' (main)' : ''}` })) };
}
const PLAYING_STATE_MAX_AGE_MS = 3_500;
const playing = () => !np.none && np.status === 'Playing'
  && Date.now() - (np.receivedAt || 0) <= PLAYING_STATE_MAX_AGE_MS
  && Core.isAllowed(np.app, settings.behavior.sources);

/* ---------------- now-playing helper ---------------- */
let helper = null;
function startHelper() {
  if (process.platform !== 'win32') { helperStatus = { ok: false, message: 'Song detection works on Windows only.' }; return; }
  const script = path.join(__dirname, 'smtc.ps1').replace('app.asar', 'app.asar.unpacked');
  helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  let buf = '';
  helper.stdout.setEncoding('utf8');
  helper.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) onHelper(line); }
  });
  helper.stderr.on('data', d => console.error('[helper]', String(d)));
  helper.on('exit', code => {
    helper = null;
    np = { none: true };
    broadcast('np', np);
    updateAwake(); updateTray();
    if (!quitting) { helperStatus = { ok: false, message: 'Song detection stopped. Restarting…' }; broadcast('status', snapshot()); setTimeout(startHelper, 3000); }
  });
}
function onHelper(line) {
  let m; try { m = JSON.parse(line.replace(/^\uFEFF/, '')); } catch (e) { return; }
  if (m.type === 'ready') { helperStatus = { ok: true, message: 'Connected to Windows media' }; broadcast('status', snapshot()); sendFilter(); }
  else if (m.type === 'error') { console.error('[helper]', m.message); }
  else if (m.type === 'art') {
    if (m.data || art.key !== m.key) { art = { key: m.key, data: m.data || null }; broadcast('art', art); }
  } else if (m.type === 'state') {
    const prevKey = np.key, prevStatus = np.status;
    // only the music apps chosen in Behaviour count; notifications and other apps are ignored
    const allowed = !m.none && Core.isAllowed(m.app, settings.behavior.sources);
    np = allowed ? { ...m, receivedAt: Date.now() } : { none: true };
    broadcast('np', np);
    if (!np.none && np.key !== prevKey && np.title) onTrackChange();
    if (np.status !== prevStatus) { updateAwake(); updateTray(); }
  }
}
function media(cmd) {
  if (helper && helper.stdin.writable) helper.stdin.write(cmd + '\n');
}
function sendFilter() {
  media('filter ' + Core.sourceFilter(settings.behavior.sources));
}

// Windows media sessions normally report every second. If reports stop or a player closes,
// clear the session so system audio from another app cannot keep GlowLine active.
setInterval(() => {
  if (!np.none && Date.now() - (np.receivedAt || 0) > PLAYING_STATE_MAX_AGE_MS) {
    np = { none: true };
    broadcast('np', np);
    updateAwake(); updateTray();
  }
}, 1_000).unref?.();

function onTrackChange() {
  if (settings.behavior.shuffle) {
    const pick = (list, cur) => { const o = list.filter(([v]) => v !== cur && v !== 'none'); return o[Math.floor(Math.random() * o.length)][0]; };
    settings = Core.setPath(settings, 'lyrics.anim', pick(Core.ANIMS, settings.lyrics.anim));
    settings = Core.setPath(settings, 'glow.style', pick(Core.GLOWS, settings.glow.style));
    saveSettings(); broadcast('settings', settings);
  }
  fetchLyrics(np);
}

/* ---------------- lyrics ---------------- */
const keyId = k => crypto.createHash('sha1').update(String(k).toLowerCase()).digest('hex');
function readCache(id) { try { return JSON.parse(fs.readFileSync(path.join(CACHE_DIR, id + '.json'), 'utf8')); } catch (e) { return null; } }
function writeCache(id, data) { try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(path.join(CACHE_DIR, id + '.json'), JSON.stringify(data)); } catch (e) {} }

function findLocalLrc(t) {
  const dir = settings.behavior.lyricsFolder;
  if (!dir) return null;
  const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim().toLowerCase();
  const wanted = [`${safe(t.artist)} - ${safe(t.title)}.lrc`, `${safe(t.title)}.lrc`, `${safe(np.artist)} - ${safe(np.title)}.lrc`, `${safe(np.title)}.lrc`];
  try {
    for (const f of fs.readdirSync(dir)) if (wanted.includes(f.toLowerCase())) return fs.readFileSync(path.join(dir, f), 'utf8');
  } catch (e) {}
  return null;
}

async function getJson(url) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': `Glowline/${app.getVersion()} (desktop lyrics app)` }, signal: ctrl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function lookupLrclib(t, durSec, album) {
  const q = new URLSearchParams({ track_name: t.title, artist_name: t.artist });
  if (album) q.set('album_name', album);
  if (durSec) q.set('duration', String(durSec));
  let hit = null;
  if (durSec) { try { hit = await getJson('https://lrclib.net/api/get?' + q); } catch (e) {} }
  if (!hit || !hit.syncedLyrics) {
    const s = new URLSearchParams({ track_name: t.title, artist_name: t.artist });
    let list = await getJson('https://lrclib.net/api/search?' + s);
    if (!list || !list.length) list = await getJson('https://lrclib.net/api/search?' + new URLSearchParams({ q: `${t.artist} ${t.title}` }));
    if (list && list.length) {
      const score = x => (x.syncedLyrics ? 0 : 1000) + (durSec && x.duration ? Math.abs(x.duration - durSec) : 30);
      list.sort((a, b) => score(a) - score(b));
      const best = list[0];
      const close = !durSec || !best.duration || Math.abs(best.duration - durSec) <= 15;
      if (close && (best.syncedLyrics || !hit)) hit = best;
    }
  }
  if (!hit) return { status: 'missing' };
  if (hit.instrumental) return { status: 'instrumental' };
  if (hit.syncedLyrics) return { status: 'found', lrc: hit.syncedLyrics, source: 'LRCLIB' };
  if (hit.plainLyrics) return { status: 'plain', plain: hit.plainLyrics, source: 'LRCLIB' };
  return { status: 'missing' };
}

async function fetchLyrics(track, force) {
  const key = track.key; const id = keyId(key);
  lyrics = { key, status: 'loading' }; broadcast('lyrics', lyrics);
  const t = Core.cleanForSearch(track.title, track.artist);
  let result = null;
  const local = findLocalLrc(t);
  if (local) result = { status: 'found', lrc: local, source: 'Your lyrics folder' };
  if (!result && !force) {
    const c = readCache(id);
    if (c && (c.status === 'found' || c.status === 'plain' || c.status === 'instrumental' || (Date.now() - (c.at || 0) < 864e5))) result = c;
  }
  if (!result) {
    try {
      const durSec = track.dur ? Math.round(track.dur / 1000) : 0;
      result = await lookupLrclib(t, durSec, track.album);
      result.at = Date.now();
      writeCache(id, result);
    } catch (e) { result = { status: 'error', message: 'Could not reach the lyrics service. Check your internet.' }; }
  }
  if (np.key === key) { lyrics = { key, ...result }; broadcast('lyrics', lyrics); }
}

/* ---------------- windows ---------------- */
function targetDisplays(sel) {
  const all = screen.getAllDisplays();
  if (sel === 'all') return all;
  if (sel && sel !== 'primary') { const d = all.find(x => String(x.id) === String(sel)); if (d) return [d]; }
  return [screen.getPrimaryDisplay()];
}

function createOverlay(d) {
  const b = d.bounds, wa = d.workArea;
  const w = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, transparent: true, frame: false, resizable: false, movable: false,
    focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, fullscreenable: false, show: false,
    backgroundColor: '#00000000', webPreferences: { preload: PRELOAD, backgroundThrottling: false }
  });
  w.setIgnoreMouseEvents(true);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.loadFile('overlay.html', { query: { display: String(d.id), bottomInset: String(Math.max(0, (b.y + b.height) - (wa.y + wa.height))) } });
  w.once('ready-to-show', () => { if (!overlayHiddenFor(d)) w.showInactive(); });
  w.on('closed', () => overlays.delete(String(d.id)));
  overlays.set(String(d.id), w);
}
function overlayHiddenFor(d) {
  if (!stageWin || stageWin.isDestroyed()) return false;
  const sd = screen.getDisplayMatching(stageWin.getBounds());
  return sd && sd.id === d.id;
}
function syncOverlays() {
  const want = settings.glow.whileWorking ? targetDisplays(settings.glow.displays) : [];
  const ids = new Set(want.map(d => String(d.id)));
  for (const [id, w] of overlays) if (!ids.has(id)) { w.destroy(); overlays.delete(id); }
  for (const d of want) {
    const w = overlays.get(String(d.id));
    if (!w) createOverlay(d);
    else { w.setBounds(d.bounds); overlayHiddenFor(d) ? w.hide() : w.showInactive(); }
  }
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { if (settingsWin.isMinimized()) settingsWin.restore(); settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 640, show: false, backgroundColor: '#0b0a10', title: 'Glowline',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, webPreferences: { preload: PRELOAD, backgroundThrottling: false }
  });
  settingsWin.loadFile('settings.html');
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.on('closed', () => { settingsWin = null; });
}

function openStage(reason, demoTime) {
  if (stageWin && !stageWin.isDestroyed()) { stageWin.focus(); return; }
  const d = targetDisplays(settings.stage.display)[0];
  stageReason = reason;
  stageWin = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, show: false,
    backgroundColor: '#000000', alwaysOnTop: true, fullscreenable: true, title: 'Glowline Stage',
    icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: PRELOAD, backgroundThrottling: false }
  });
  stageWin.setAlwaysOnTop(true, 'screen-saver');
  const query = { reason };
  if (np.none && reason === 'manual' && Number.isFinite(demoTime)) query.demoTime = String(demoTime);
  stageWin.loadFile('stage.html', { query });
  stageWin.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape') { e.preventDefault(); closeStage(); }
  });
  stageWin.once('ready-to-show', () => { stageWin.show(); stageWin.setFullScreen(true); stageWin.focus(); syncOverlays(); });
  stageWin.on('closed', () => {
    const wasIdle = stageReason === 'idle';
    stageWin = null; stageReason = null;
    syncOverlays(); updateAwake(); updateTray(); broadcast('status', snapshot());
    if (wasIdle && settings.behavior.lockOnExit && process.platform === 'win32') execFile('rundll32.exe', ['user32.dll,LockWorkStation']);
  });
  updateAwake(); updateTray(); broadcast('status', snapshot());
}
function closeStage() { if (stageWin && !stageWin.isDestroyed()) stageWin.close(); }
function toggleStage() { stageWin ? closeStage() : openStage('manual'); }

function createEngine() {
  engineWin = new BrowserWindow({ show: false, width: 200, height: 200, skipTaskbar: true, webPreferences: { preload: PRELOAD, backgroundThrottling: false } });
  engineWin.loadFile('engine.html');
  engineWin.webContents.once('did-finish-load', () => {
    engineWin.webContents.executeJavaScript('window.startCapture && window.startCapture()', true).catch(() => {});
  });
  engineWin.on('closed', () => { engineWin = null; if (!quitting) setTimeout(createEngine, 2000); });
}

/* ---------------- keep awake, idle stage ---------------- */
let blockerId = null;
function updateAwake() {
  const want = settings.behavior.keepAwake && playing() && (!!stageWin || settings.behavior.autoStage);
  if (want && blockerId === null) blockerId = powerSaveBlocker.start('prevent-display-sleep');
  if (!want && blockerId !== null) { powerSaveBlocker.stop(blockerId); blockerId = null; }
}
setInterval(() => {
  const b = settings.behavior;
  if (!b.autoStage || stageWin || !playing()) return;
  if (powerMonitor.getSystemIdleTime() >= b.idleMinutes * 60) openStage('idle');
}, 2000);

/* ---------------- tray, hotkey, startup ---------------- */
function updateTray() {
  if (!tray) return;
  const g = settings.glow;
  tray.setToolTip(np.none ? 'Glowline · nothing playing' : `Glowline · ${np.title || ''}${np.artist ? ' – ' + np.artist : ''}`.slice(0, 120));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Glowline', click: openSettings },
    { label: stageWin ? 'Leave stage' : `Enter stage    ${settings.behavior.hotkey.replace(/Control/g, 'Ctrl')}`, click: toggleStage },
    { type: 'separator' },
    { label: playing() ? 'Pause' : 'Play', enabled: !np.none, click: () => media('toggle') },
    { label: 'Next track', enabled: !np.none, click: () => media('next') },
    { label: 'Previous track', enabled: !np.none, click: () => media('prev') },
    { type: 'separator' },
    { label: 'Edge glow while working', type: 'checkbox', checked: g.whileWorking, click: m => setSetting('glow.whileWorking', m.checked) },
    { label: 'Auto stage when idle', type: 'checkbox', checked: settings.behavior.autoStage, click: m => setSetting('behavior.autoStage', m.checked) },
    { label: 'Start with Windows', type: 'checkbox', checked: settings.behavior.startup, click: m => setSetting('behavior.startup', m.checked) },
    { type: 'separator' },
    { label: 'Quit Glowline', click: () => { quitting = true; app.quit(); } }
  ]));
}
let currentHotkey = null;
function registerHotkey() {
  if (currentHotkey) { globalShortcut.unregister(currentHotkey); currentHotkey = null; }
  const k = settings.behavior.hotkey;
  if (!k) return;
  try { if (globalShortcut.register(k, toggleStage)) currentHotkey = k; } catch (e) {}
}
function applyStartup() {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: !!settings.behavior.startup, args: ['--hidden'] });
}

function setSetting(p, value) {
  settings = Core.setPath(settings, p, value);
  afterSettingsChange(p);
}
function afterSettingsChange(p) {
  saveSettings();
  broadcast('settings', settings);
  if (!p || p.startsWith('glow.whileWorking') || p.startsWith('glow.displays')) syncOverlays();
  if (!p || p.startsWith('behavior.sources')) sendFilter();
  if (!p || p.startsWith('behavior.hotkey')) registerHotkey();
  if (!p || p.startsWith('behavior.startup')) applyStartup();
  if (!p || p.startsWith('behavior.')) updateAwake();
  if (!p || p.startsWith('behavior.lyricsFolder')) { if (!np.none && np.key) fetchLyrics(np, true); }
  updateTray();
}

/* ---------------- IPC ---------------- */
ipcMain.handle('get-all', () => snapshot());
ipcMain.on('settings:set', (e, p, v) => setSetting(p, v));
ipcMain.on('settings:patch', (e, patch) => { settings = Core.merge(settings, patch); afterSettingsChange(null); });
ipcMain.on('settings:reset', () => { const keep = { presets: settings.presets, songOffsets: settings.songOffsets }; settings = Core.merge(Core.DEFAULTS, keep); afterSettingsChange(null); });
ipcMain.on('media', (e, cmd) => media(cmd));
ipcMain.on('stage:open', (_, t) => openStage('manual', t));
ipcMain.on('stage:close', closeStage);
ipcMain.on('audio', (e, frame) => {
  // The engine captures system loopback, so only forward live frames for an allowed, playing music session.
  const output = playing() ? frame : { bands: new Array(48).fill(0), level: 0, pulse: 0, live: false };
  for (const w of wins()) if (w !== engineWin) w.webContents.send('audio', output);
});
ipcMain.on('audio:status', (e, s) => { audioStatus = s; broadcast('status', snapshot()); });
ipcMain.on('lyrics:reload', () => { if (!np.none && np.key) fetchLyrics(np, true); });
ipcMain.handle('lyrics:pick', async () => {
  if (np.none || !np.key) return { ok: false, message: 'Play a song first, then pick its lyrics file.' };
  const r = await dialog.showOpenDialog(settingsWin, { title: 'Choose a .lrc lyrics file', filters: [{ name: 'Lyrics', extensions: ['lrc', 'txt'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const text = fs.readFileSync(r.filePaths[0], 'utf8');
  if (!Core.parseLRC(text).lines.length) return { ok: false, message: 'That file has no timed lines like [01:23.45].' };
  const data = { status: 'found', lrc: text, source: 'Your file', at: Date.now() };
  writeCache(keyId(np.key), data); lyrics = { key: np.key, ...data }; broadcast('lyrics', lyrics);
  return { ok: true };
});
ipcMain.handle('lyrics:folder', async () => {
  const r = await dialog.showOpenDialog(settingsWin, { title: 'Choose your lyrics folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  setSetting('behavior.lyricsFolder', r.filePaths[0]); return r.filePaths[0];
});
ipcMain.on('open-external', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

/* ---------------- app lifecycle ---------------- */
app.on('second-instance', () => openSettings());
app.on('window-all-closed', e => { /* keep running in the tray */ });
app.on('before-quit', () => { quitting = true; if (helper) try { helper.stdin.end(); helper.kill(); } catch (e) {} });
app.on('will-quit', () => globalShortcut.unregisterAll());

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(src => cb({ video: src[0], audio: 'loopback' })).catch(() => cb({}));
  });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'display-capture' || perm === 'fullscreen'));

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
  tray.on('click', openSettings);
  tray.on('double-click', toggleStage);
  updateTray();

  createEngine();
  startHelper();
  syncOverlays();
  registerHotkey();
  applyStartup();
  if (!startHidden) openSettings();

  screen.on('display-added', syncOverlays);
  screen.on('display-removed', syncOverlays);
  screen.on('display-metrics-changed', syncOverlays);
});
