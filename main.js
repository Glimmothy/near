const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker } = require('worker_threads');
const { execFile, spawn } = require('child_process');
const Presets = require('./engine/presets');
const Tools = require('./engine/tools');
const Games = require('./engine/games');

const isWin = process.platform === 'win32';
const unpacked = (p) => p.replace('app.asar', 'app.asar.unpacked');
const ENGINE = unpacked(path.join(__dirname, 'engine'));

// ---------- config ----------
const CFG_FILE = () => path.join(app.getPath('userData'), 'near-config.json');
const DEFAULT_CFG = () => ({
  binds: { ...Presets.DEFAULT_BINDS },
  presets: Presets.defaultPresetSettings(),
  bindings: {},            // trigger name -> { name, playback, repeatGap, steps }
  macrosEnabled: false,
  repeatFilter: 4,         // ms – ignores trigger presses closer than this
  rawButtons: false,
  sampling: 1000,          // controller sampling Hz
  triggerTravel: 15,       // % of trigger pull that counts as pressed
  priority: 'normal',
  optimised: false,
  saved: null,             // settings before optimise, for revert
  mouseRate: 1000,
  toggleKey: 'F9'          // pauses / resumes every macro in-game
});
let cfg = DEFAULT_CFG();
function loadCfg() {
  try { cfg = Object.assign(DEFAULT_CFG(), JSON.parse(fs.readFileSync(CFG_FILE(), 'utf8'))); }
  catch (e) { if (e.code !== 'ENOENT') try { fs.copyFileSync(CFG_FILE(), CFG_FILE() + '.bad'); } catch {} } // keep an unreadable file instead of overwriting it
  const defP = Presets.defaultPresetSettings();
  for (const k in defP) cfg.presets[k] = Object.assign(defP[k], cfg.presets[k] || {});
  if (cfg.presets.dragEdit.trigger === 'Mouse4' && !cfg.presets.dragEdit.migrated) { cfg.presets.dragEdit.trigger = cfg.binds.edit; cfg.presets.dragEdit.migrated = true; }
  cfg.binds = Object.assign({ ...Presets.DEFAULT_BINDS }, cfg.binds);
}
function saveCfg() {
  // write then rename, so a crash mid-write can't wipe every macro
  try { const tmp = CFG_FILE() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2)); fs.renameSync(tmp, CFG_FILE()); } catch (e) { console.error(e); }
}

// ---------- window ----------
let win;
function send(ch, data) { if (win && !win.isDestroyed()) win.webContents.send(ch, data); }
function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 1020, minHeight: 680, frame: false, backgroundColor: '#050505',
    title: 'NEAR', icon: path.join(__dirname, 'build', 'icon.png'), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // e.g. a file dropped on the window
}

// ---------- macro runner pool ----------
const POOL = 6;
const pool = [];
let runSeq = 0;
const runs = new Map(); // macro key -> { slot, macro, runId }
function startPool() {
  if (!isWin) return;
  for (let i = 0; i < POOL; i++) addSlot();
}
function addSlot() {
  const sab = new SharedArrayBuffer(8);
  const w = new Worker(path.join(ENGINE, 'worker.js'), { workerData: { sab } });
  const slot = { w, ctrl: new Int32Array(sab), busy: false, key: null, ready: false };
  w.on('message', (m) => {
    if (m.ready) slot.ready = true;
    if (m.done !== undefined) {
      slot.busy = false;
      if (slot.key && runs.get(slot.key)?.runId === m.done) runs.delete(slot.key);
      slot.key = null; refreshInjecting(); emitRuntime();
    }
  });
  w.on('error', (e) => { // a crashed runner would otherwise stay busy forever
    console.error('worker', e);
    pool.splice(pool.indexOf(slot), 1);
    if (slot.key) runs.delete(slot.key);
    refreshInjecting(); emitRuntime();
    if (slot.ready) addSlot();
  });
  pool.push(slot);
}
function runMacro(m) {
  const slot = pool.find(s => !s.busy);
  if (!slot) return false;
  slot.busy = true; slot.key = m.key;
  Atomics.store(slot.ctrl, 0, 0);
  const runId = ++runSeq;
  runs.set(m.key, { slot, macro: m, runId });
  slot.w.postMessage({ runId, steps: m.steps, mode: m.mode, gap: m.gap, releaseSteps: m.releaseSteps || [] });
  refreshInjecting(); emitRuntime();
  return true;
}
function stopRun(r, level) { Atomics.store(r.slot.ctrl, 0, level); Atomics.notify(r.slot.ctrl, 0); }
function stopAll() { for (const s of pool) if (s.busy) { Atomics.store(s.ctrl, 0, 2); Atomics.notify(s.ctrl, 0); } }

// inputs currently being sent by Near – ignored as triggers so macros can't fire themselves
let injecting = new Set();
function refreshInjecting() {
  injecting = new Set();
  for (const r of runs.values()) for (const s of [...r.macro.steps, ...(r.macro.releaseSteps || [])]) if (s.input) injecting.add(s.input);
}

// ---------- active macros ----------
let livePresets = new Set();
let triggerMap = new Map();
function rebuildTriggers() {
  triggerMap = new Map();
  const add = (trig, m) => { if (!trig) return; if (!triggerMap.has(trig)) triggerMap.set(trig, []); triggerMap.get(trig).push(m); };
  if (cfg.macrosEnabled) for (const [trig, b] of Object.entries(cfg.bindings)) {
    if (!b.steps?.length) continue;
    add(trig, { key: 'b:' + trig, name: b.name, steps: b.steps, mode: b.playback || 'once', gap: b.repeatGap || 0 });
  }
  for (const id of livePresets) {
    const s = cfg.presets[id]; if (!s) continue;
    const built = Presets.build(id, cfg.binds, s);
    if (built.multi) { for (const m of built.multi) add(m.trigger, { key: 'p:' + id + ':' + m.trigger, name: id, steps: m.steps, releaseSteps: [], mode: m.mode, gap: s.repeatGap }); continue; }
    add(s.trigger, { key: 'p:' + id, name: id, steps: built.steps, releaseSteps: built.releaseSteps, mode: built.mode || modeOf(s.playback), gap: built.gap ?? s.repeatGap });
  }
  // a macro that was just switched off has no trigger left to end it
  const active = new Set([...triggerMap.values()].flat().map(m => m.key));
  for (const [key, r] of runs) if (!key.startsWith('test:') && !active.has(key)) stopRun(r, 1);
}
const modeOf = (p) => (p === 'tap' ? 'once' : p);
function emitRuntime() {
  send('runtime', { live: [...livePresets], macrosEnabled: cfg.macrosEnabled, running: [...runs.keys()], pool: isWin, paused });
}

// ---------- input handling ----------
const pressed = new Set();
let paused = false;
const lastDown = {};
let capture = false;
const stats = { mouse: { n: 0, gaps: [], last: 0, peak: 0 }, keyboard: { n: 0, gaps: [], last: 0, peak: 0 }, pad: null, padConnected: [false, false, false, false] };
function tally(dev) {
  const s = stats[dev], t = performance.now();
  if (s.last) s.gaps.push(t - s.last);
  s.last = t; s.n++;
}
function onDown(name, src) {
  tally(src === 'mouse' ? 'mouse' : 'keyboard');
  if (pressed.has(name)) return; // OS key auto-repeat
  pressed.add(name);
  send('input', { name, down: true });
  if (name === 'F10') { if (capture) { capture = false; send('captured', 'Escape'); } stopAll(); if (livePresets.size) { livePresets.clear(); rebuildTriggers(); } send('toast', 'All macros stopped (F10)'); emitRuntime(); return; }
  if (capture) { capture = false; send('captured', name); return; }
  if (name === (cfg.toggleKey || 'F9')) { paused = !paused; if (paused) stopAll(); send('toast', paused ? `Macros paused · ${name} to resume` : 'Macros on'); emitRuntime(); return; }
  if (paused) return;
  if (runs.size && injecting.has(name)) return;
  const now = performance.now();
  const filter = cfg.rawButtons ? 0 : cfg.repeatFilter;
  if (filter && lastDown[name] && now - lastDown[name] < filter) return;
  lastDown[name] = now;
  for (const m of triggerMap.get(name) || []) {
    const r = runs.get(m.key);
    if (r) { if (m.mode === 'toggle') stopRun(r, 1); continue; }
    runMacro(m);
  }
}
function onUp(name) {
  if (!pressed.has(name)) return;
  pressed.delete(name);
  send('input', { name, down: false });
  if (runs.size && injecting.has(name)) return;
  for (const m of triggerMap.get(name) || []) {
    const r = runs.get(m.key);
    if (r && (m.mode === 'hold' || m.mode === 'sustain')) stopRun(r, 1);
  }
}

let codeToName = {};
function startHook() {
  let uIOhook, UiohookKey;
  try { ({ uIOhook, UiohookKey } = require('uiohook-napi')); } catch (e) { console.error('uiohook missing', e); return; }
  for (const [n, c] of Object.entries(UiohookKey)) if (!(c in codeToName)) codeToName[c] = n;
  uIOhook.on('keydown', (e) => { const n = codeToName[e.keycode]; if (n) onDown(n, 'key'); });
  uIOhook.on('keyup', (e) => { const n = codeToName[e.keycode]; if (n) onUp(n); });
  uIOhook.on('mousedown', (e) => { if (e.button >= 1 && e.button <= 5) onDown('Mouse' + e.button, 'mouse'); });
  uIOhook.on('mouseup', (e) => { if (e.button >= 1 && e.button <= 5) onUp('Mouse' + e.button); });
  uIOhook.on('mousemove', () => tally('mouse'));
  uIOhook.on('wheel', (e) => {
    if (e.direction !== 3) return;
    const n = e.rotation < 0 ? 'WheelUp' : 'WheelDown';
    onDown(n, 'mouse'); onUp(n);
  });
  uIOhook.start();
  app.on('will-quit', () => { try { uIOhook.stop(); } catch {} });
}

// ---------- controller sampling ----------
let pad = null;
function startPad() {
  if (!isWin) return;
  const sab = new SharedArrayBuffer(16);
  const ctl = new Int32Array(sab);
  const w = new Worker(path.join(ENGINE, 'padworker.js'), { workerData: { sab } });
  pad = { w, ctl };
  applyPadSettings();
  w.on('message', (m) => {
    if (m.stats) { stats.pad = m.stats; stats.padConnected = m.stats.connected; }
    else if (m.name) (m.down ? onDown : onUp)(m.name, 'pad');
    else if (m.connected !== undefined) { stats.padConnected[m.pad] = m.connected; send('toast', `Controller ${m.pad + 1} ${m.connected ? 'connected' : 'disconnected'}`); }
    else if (m.error) send('toast', m.error);
  });
  w.on('error', (e) => console.error('pad', e));
}
function applyPadSettings() {
  if (!pad) return;
  Atomics.store(pad.ctl, 0, cfg.sampling);
  Atomics.store(pad.ctl, 1, Math.round(255 * cfg.triggerTravel / 100));
}
function applyPriority() {
  try { os.setPriority(process.pid, cfg.priority === 'raised' ? os.constants.priority.PRIORITY_HIGH : os.constants.priority.PRIORITY_NORMAL); } catch {}
}

// stats broadcast
function summarise(s) {
  const avg = s.gaps.length ? s.gaps.reduce((a, b) => a + b, 0) / s.gaps.length : 0;
  const out = { rate: s.n * 4, avgGap: avg, peak: 0 };
  s.n = 0; s.gaps = [];
  return out;
}
const peaks = { mouse: 0, keyboard: 0 };
setInterval(() => {
  const mouse = summarise(stats.mouse), keyboard = summarise(stats.keyboard);
  peaks.mouse = Math.max(peaks.mouse, mouse.rate); peaks.keyboard = Math.max(peaks.keyboard, keyboard.rate);
  mouse.peak = peaks.mouse; keyboard.peak = peaks.keyboard;
  if (win && !win.isDestroyed() && !win.isMinimized()) send('stats', { mouse, keyboard, pad: stats.pad, padConnected: stats.padConnected, sampling: stats.pad?.hz || 0 });
}, 250);

// ---------- IPC ----------
ipcMain.handle('state', () => ({ cfg, platform: process.platform, live: [...livePresets] }));
ipcMain.handle('save', (_e, { customGames, winBackup, ...patch }) => { // those two are only ever set by the main process
  Object.assign(cfg, patch); saveCfg(); rebuildTriggers(); applyPadSettings(); emitRuntime(); return true;
});
ipcMain.handle('macros:enable', (_e, on) => { cfg.macrosEnabled = !!on; saveCfg(); rebuildTriggers(); emitRuntime(); return cfg.macrosEnabled; });
ipcMain.handle('presets:start', (_e, ids) => { livePresets = new Set(ids); rebuildTriggers(); emitRuntime(); return [...livePresets]; });
ipcMain.handle('presets:stop', () => { livePresets.clear(); stopAll(); rebuildTriggers(); emitRuntime(); return []; });
ipcMain.handle('stop', () => { stopAll(); return true; });
ipcMain.handle('capture', () => { capture = true; return true; });
ipcMain.handle('capture:cancel', () => { capture = false; return true; });
ipcMain.handle('test', (_e, { steps, releaseSteps, delay = 2000 }) => {
  setTimeout(() => runMacro({ key: 'test:' + Date.now(), steps, releaseSteps: releaseSteps || [], mode: 'once', gap: 0 }), delay);
  return true;
});
ipcMain.handle('speed:optimise', () => {
  if (!cfg.optimised) cfg.saved = { sampling: cfg.sampling, priority: cfg.priority, repeatFilter: cfg.repeatFilter, triggerTravel: cfg.triggerTravel };
  Object.assign(cfg, { sampling: 2000, priority: 'raised', repeatFilter: 0, triggerTravel: 8, optimised: true });
  saveCfg(); applyPadSettings(); applyPriority(); return cfg;
});
ipcMain.handle('speed:revert', () => {
  Object.assign(cfg, cfg.saved || { sampling: 1000, priority: 'normal', repeatFilter: 4, triggerTravel: 15 }, { optimised: false, saved: null });
  saveCfg(); applyPadSettings(); applyPriority(); return cfg;
});
ipcMain.handle('stats:reset', () => { peaks.mouse = 0; peaks.keyboard = 0; return true; });
ipcMain.handle('mice', () => new Promise((res) => {
  if (!isWin) return res([]);
  execFile('powershell.exe', ['-NoProfile', '-Command', "Get-PnpDevice -Class Mouse -PresentOnly | Where-Object Status -eq 'OK' | Select-Object -ExpandProperty FriendlyName"],
    { timeout: 6000, windowsHide: true }, (err, out) => res(err ? [] : out.split(/\r?\n/).map(s => s.trim()).filter(Boolean)));
}));
ipcMain.on('win', (_e, a) => {
  if (!win) return;
  if (a === 'min') win.minimize();
  else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (a === 'close') win.close();
});

// ---------- Optimizer + Ping ----------
const wrap = (fn) => async (_e, ...a) => { try { return { ok: true, data: await fn(...a) } } catch (e) { return { ok: false, error: e.message } } };
ipcMain.handle('opt:scan', wrap(async () => ({ fortnite: await Tools.scanFortnite(), windows: await Tools.scanWindows(), pc: await Tools.pcInfo(), profiles: Tools.PROFILES, winSaved: !!cfg.winBackup })));
ipcMain.handle('opt:apply', wrap((profile, custom) => Tools.applyFortnite(profile, custom)));
ipcMain.handle('opt:revert', wrap(() => Tools.revertFortnite()));
ipcMain.handle('win:apply', wrap(async () => { const r = await Tools.applyWindows(cfg.winBackup); cfg.winBackup = r.saved; saveCfg(); return r; }));
ipcMain.handle('win:revert', wrap(async () => { const r = await Tools.revertWindows(cfg.winBackup); cfg.winBackup = null; saveCfg(); return r; }));
ipcMain.handle('sys:usage', () => Tools.usage());
ipcMain.handle('ping:regions', () => Tools.REGIONS);
ipcMain.handle('ping:host', wrap((host, n) => Tools.pingHost(host, n)));
ipcMain.handle('net:info', wrap(() => Tools.netInfo()));
ipcMain.handle('net:optimise', wrap(() => Tools.optimiseConnection()));

ipcMain.handle('launch:apps', wrap(() => Tools.runningApps()));
ipcMain.handle('launch:close', wrap((exes) => Tools.closeApps(exes)));

// ---------- games ----------
async function openGame(t) {
  if (t.uri) await shell.openExternal(t.uri);
  else if (t.app) execFile('explorer.exe', ['shell:AppsFolder\\' + t.app], () => {}); // explorer's exit code means nothing
  else if (t.args) await new Promise((res, rej) => { // verbatim: the store wrote this argument string, and no shell is involved
    const c = spawn(t.exe, [t.args], { cwd: t.cwd, detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
    c.once('error', rej); c.once('spawn', () => { c.unref(); res(); });
  });
  else { const err = await shell.openPath(t.exe); if (err) throw new Error(err); }
}
// Windows may not answer until a prompt is closed; the Launch page must not stay locked until then
async function launchGame(id) {
  let timer;
  try { await Promise.race([openGame(Games.find(id).launch), new Promise(r => { timer = setTimeout(r, 10000); })]); } finally { clearTimeout(timer); }
  return true;
}
ipcMain.handle('games:scan', wrap(() => Games.scan(cfg.customGames)));
ipcMain.handle('games:running', wrap(() => Games.running()));
ipcMain.handle('games:launch', wrap(launchGame));
ipcMain.handle('games:boost', wrap((pid) => Games.boost(pid)));
ipcMain.handle('games:undo', wrap((pid) => Games.undo(pid)));
ipcMain.handle('games:boostWhenRunning', wrap((id) => Games.boostWhenRunning(id)));
ipcMain.handle('games:add', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add game', properties: ['openFile'], filters: [{ name: 'Programs', extensions: ['exe'] }] });
  const exe = r.filePaths[0]; if (r.canceled || !exe) return null;
  if (!/\.exe$/i.test(exe)) throw new Error('Choose an .exe file');
  const add = { exe, name: path.basename(exe).slice(0, -4) }, list = cfg.customGames || [];
  if (!list.some(c => c.exe.toLowerCase() === exe.toLowerCase())) { cfg.customGames = [...list, add]; saveCfg(); }
  return Games.customGames([add])[0].id;
}));
ipcMain.handle('games:remove', wrap((id) => {
  cfg.customGames = (cfg.customGames || []).filter(c => Games.customGames([c])[0].id !== id); saveCfg(); return true;
}));
ipcMain.handle('net:flush', wrap(() => Tools.flushDns()));

// ---------- boot ----------
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  loadCfg(); applyPriority(); rebuildTriggers();
  createWindow(); startPool(); startHook(); startPad();
});
app.on('window-all-closed', () => { stopAll(); setTimeout(() => app.quit(), runs.size ? 100 : 0); }); // let running macros release their keys
