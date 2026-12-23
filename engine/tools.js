// Optimizer + Ping helpers (main process). Windows only; everything else returns "unsupported".
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { execFile } = require('child_process');
const { performance } = require('perf_hooks');

const isWin = process.platform === 'win32';
const run = (file, args, timeout = 10000) => new Promise((res) => {
  execFile(file, args, { timeout, windowsHide: true }, (err, stdout, stderr) => res({ ok: !err, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') }));
});
// -EncodedCommand avoids every quoting problem between Node and PowerShell
const ps = (cmd, timeout) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(cmd, 'utf16le').toString('base64')], timeout);

// ---------------- Fortnite settings file ----------------
const FN_INI = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'FortniteGame', 'Saved', 'Config', 'WindowsClient', 'GameUserSettings.ini');
const SG = '[ScalabilityGroups]';
const FGS = '[/Script/FortniteGame.FortGameUserSettings]';

// Each change: key, section, label, how to show the value, and the value per profile
const FN_SETTINGS = [
  { key: 'sg.ResolutionQuality', sec: SG, label: '3D resolution (%)', kind: 'pct' },
  { key: 'sg.ViewDistanceQuality', sec: SG, label: 'View distance', kind: 'q' },
  { key: 'sg.ShadowQuality', sec: SG, label: 'Shadows', kind: 'q' },
  { key: 'sg.TextureQuality', sec: SG, label: 'Textures', kind: 'q' },
  { key: 'sg.EffectsQuality', sec: SG, label: 'Effects', kind: 'q' },
  { key: 'sg.PostProcessQuality', sec: SG, label: 'Post processing', kind: 'q' },
  { key: 'sg.FoliageQuality', sec: SG, label: 'Foliage', kind: 'q' },
  { key: 'sg.ShadingQuality', sec: SG, label: 'Shading', kind: 'q' },
  { key: 'sg.AntiAliasingQuality', sec: SG, label: 'Anti-aliasing', kind: 'q' },
  { key: 'sg.GlobalIlluminationQuality', sec: SG, label: 'Global illumination', kind: 'q' },
  { key: 'sg.ReflectionQuality', sec: SG, label: 'Reflections', kind: 'q' },
  { key: 'bUseVSync', sec: FGS, label: 'V-Sync', kind: 'bool' },
  { key: 'bMotionBlur', sec: FGS, label: 'Motion blur', kind: 'bool' },
  { key: 'FrameRateLimit', sec: FGS, label: 'Frame rate limit', kind: 'fps' }
];
const PROFILES = {
  potato: { name: 'Potato', 'sg.ResolutionQuality': 50, q: 0 },
  low: { name: 'Low', 'sg.ResolutionQuality': 75, q: 0 },
  competitive: { name: 'Competitive', 'sg.ResolutionQuality': 100, q: 0, 'sg.ViewDistanceQuality': 2, 'sg.TextureQuality': 1 }
};
function profileValues(id, custom = {}) {
  const p = PROFILES[id] || PROFILES.potato, out = {};
  for (const s of FN_SETTINGS) {
    if (s.kind === 'pct') out[s.key] = Number(custom.resolution ?? p['sg.ResolutionQuality']).toFixed(6);
    else if (s.kind === 'q') out[s.key] = String(p[s.key] ?? p.q);
    else if (s.kind === 'bool') out[s.key] = 'False';
    else if (s.kind === 'fps') out[s.key] = (custom.fpsCap ?? 0).toFixed(6);
  }
  return out;
}

function readIni(file) { return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); }
function getIni(text, sec, key) {
  const lines = text.split(/\r?\n/); let inSec = false;
  for (const l of lines) {
    const t = l.trim();
    if (t.startsWith('[')) { inSec = t === sec; continue; }
    if (inSec && t.startsWith(key + '=')) return t.slice(key.length + 1);
  }
  return null;
}
function setIni(text, sec, key, val) {
  const lines = text.split(/\r?\n/); let inSec = false, secAt = -1, lastInSec = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t.startsWith('[')) { inSec = t === sec; if (inSec) { secAt = i; lastInSec = i; } continue; }
    if (inSec) { if (t) lastInSec = i; if (t.startsWith(key + '=')) { lines[i] = key + '=' + val; return lines.join('\r\n'); } }
  }
  if (secAt < 0) { lines.push('', sec, key + '=' + val); return lines.join('\r\n'); }
  lines.splice(lastInSec + 1, 0, key + '=' + val);
  return lines.join('\r\n');
}

async function fortniteRunning() {
  if (!isWin) return false;
  const r = await run('tasklist', ['/FI', 'IMAGENAME eq FortniteClient-Win64-Shipping.exe', '/NH']);
  return /FortniteClient/i.test(r.out);
}

async function scanFortnite() {
  const file = FN_INI();
  if (!isWin || !fs.existsSync(file)) return { found: false, file };
  const text = readIni(file);
  const current = {};
  for (const s of FN_SETTINGS) current[s.key] = getIni(text, s.sec, s.key);
  const dir = path.dirname(file);
  const backups = fs.readdirSync(dir).filter(f => f.startsWith('GameUserSettings.ini.near-')).sort();
  return { found: true, file, current, settings: FN_SETTINGS, backups: backups.length, running: await fortniteRunning() };
}
async function applyFortnite(profile, custom) {
  const file = FN_INI();
  if (!fs.existsSync(file)) throw new Error('Fortnite settings file not found. Start Fortnite once first.');
  if (await fortniteRunning()) throw new Error('Close Fortnite first, it rewrites the file when it exits.');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(file, file + '.near-' + stamp);
  let text = readIni(file);
  const vals = profileValues(profile, custom);
  try { fs.chmodSync(file, 0o666); } catch {}
  for (const s of FN_SETTINGS) text = setIni(text, s.sec, s.key, vals[s.key]);
  fs.writeFileSync(file, text, 'utf8');
  return scanFortnite();
}
async function revertFortnite() {
  const file = FN_INI(), dir = path.dirname(file);
  const backups = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith('GameUserSettings.ini.near-')).sort() : [];
  if (!backups.length) throw new Error('No NEAR backup to restore.');
  if (await fortniteRunning()) throw new Error('Close Fortnite first.');
  const last = path.join(dir, backups[backups.length - 1]);
  try { fs.chmodSync(file, 0o666); } catch {}
  fs.copyFileSync(last, file);
  fs.unlinkSync(last);
  return scanFortnite();
}

// ---------------- Windows tweaks (current user, reversible) ----------------
const REG = [
  { id: 'gameDvr', label: 'Game DVR background recording', key: 'HKCU\\System\\GameConfigStore', name: 'GameDVR_Enabled', on: 0 },
  { id: 'capture', label: 'Xbox Game Bar capture', key: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR', name: 'AppCaptureEnabled', on: 0 },
  { id: 'gameMode', label: 'Windows Game Mode', key: 'HKCU\\Software\\Microsoft\\GameBar', name: 'AutoGameModeEnabled', on: 1 }
];
async function regGet(k, n) {
  const r = await run('reg', ['query', k, '/v', n]);
  const m = r.out.match(/REG_DWORD\s+0x([0-9a-f]+)/i);
  return m ? parseInt(m[1], 16) : null;
}
const regSet = (k, n, v) => run('reg', ['add', k, '/v', n, '/t', 'REG_DWORD', '/d', String(v), '/f']);
async function powerPlan() {
  const r = await run('powercfg', ['/getactivescheme']);
  const m = r.out.match(/([0-9a-f-]{36})\s+\((.+)\)/i);
  return m ? { guid: m[1], name: m[2] } : null;
}
async function scanWindows() {
  if (!isWin) return { supported: false };
  const items = [];
  for (const t of REG) { const v = await regGet(t.key, t.name); items.push({ id: t.id, label: t.label, value: v, optimised: v === t.on }); }
  const plan = await powerPlan();
  items.push({ id: 'power', label: 'Power plan', value: plan?.name || '—', optimised: /8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c|e9a42b02-d5df-448d-aa00-03f14749eb61/i.test(plan?.guid || '') });
  return { supported: true, items };
}
async function applyWindows(backup) {
  const saved = backup || {};
  for (const t of REG) { if (!(t.id in saved)) saved[t.id] = await regGet(t.key, t.name); await regSet(t.key, t.name, t.on); }
  const plan = await powerPlan(); if (!('power' in saved)) saved.power = plan?.guid || null;
  const r = await run('powercfg', ['/setactive', 'SCHEME_MIN']);
  return { saved, powerOk: r.ok, scan: await scanWindows() };
}
async function revertWindows(saved) {
  if (!saved) throw new Error('Nothing to restore.');
  for (const t of REG) {
    const v = saved[t.id];
    if (v === null || v === undefined) await run('reg', ['delete', t.key, '/v', t.name, '/f']);
    else await regSet(t.key, t.name, v);
  }
  if (saved.power) await run('powercfg', ['/setactive', saved.power]);
  return scanWindows();
}

// ---------------- PC info + live usage ----------------
let lastCpu = os.cpus();
function usage() {
  const cur = os.cpus(); let idle = 0, total = 0;
  cur.forEach((c, i) => { const p = lastCpu[i] || c; for (const k in c.times) total += c.times[k] - p.times[k]; idle += c.times.idle - p.times.idle; });
  lastCpu = cur;
  return { cpu: total ? Math.round(100 * (1 - idle / total)) : 0, ram: Math.round(100 * (1 - os.freemem() / os.totalmem())) };
}
async function pcInfo() {
  let gpu = '—';
  if (isWin) { const r = await ps("(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Virtual|Parsec' } | Select-Object -ExpandProperty Name) -join ' + '"); if (r.ok && r.out.trim()) gpu = r.out.trim(); }
  return { cpu: (os.cpus()[0]?.model || '—').trim(), cores: os.cpus().length, gpu, ram: +(os.totalmem() / 1073741824).toFixed(1) };
}

// ---------------- Ping ----------------
// Fortnite runs on AWS. These are the public AWS endpoints of each region, timed with a TCP connect.
const REGIONS = [
  ['us-east-1', 'Virginia', 'North America', 'NA-East'], ['us-east-2', 'Ohio', 'North America', 'NA-East'],
  ['us-west-2', 'Oregon', 'North America', 'NA-West'], ['us-west-1', 'California', 'North America', 'NA-West'],
  ['ca-central-1', 'Montreal', 'North America', 'NA-East'], ['sa-east-1', 'São Paulo', 'South America', 'Brazil'],
  ['eu-central-1', 'Frankfurt', 'Europe', 'Europe'], ['eu-west-2', 'London', 'Europe', 'Europe'],
  ['eu-west-3', 'Paris', 'Europe', 'Europe'], ['eu-west-1', 'Ireland', 'Europe', 'Europe'],
  ['eu-north-1', 'Stockholm', 'Europe', 'Europe'], ['eu-south-1', 'Milan', 'Europe', 'Europe'],
  ['me-south-1', 'Bahrain', 'Middle East', 'Middle East'], ['ap-northeast-1', 'Tokyo', 'Asia', 'Asia'],
  ['ap-southeast-1', 'Singapore', 'Asia', 'Asia'], ['ap-southeast-2', 'Sydney', 'Oceania', 'Oceania']
].map(([id, city, area, fn]) => ({ id, city, area, fn, host: `dynamodb.${id}.amazonaws.com` }));

function tcpPing(host, port = 443, timeout = 2000) {
  return new Promise((res) => {
    const t0 = performance.now();
    const s = net.connect({ host, port });
    const done = (v) => { s.destroy(); res(v); };
    s.setTimeout(timeout, () => done(null));
    s.once('connect', () => done(performance.now() - t0));
    s.once('error', () => done(null));
  });
}
async function pingHost(host, n = 10, port = 443) {
  const samples = [];
  await tcpPing(host, port); // warm DNS so the first sample isn't a lookup
  for (let i = 0; i < n; i++) { samples.push(await tcpPing(host, port)); await new Promise(r => setTimeout(r, 120)); }
  const ok = samples.filter(v => v !== null);
  const sorted = [...ok].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
  let jitter = 0; for (let i = 1; i < ok.length; i++) jitter += Math.abs(ok[i] - ok[i - 1]);
  jitter = ok.length > 1 ? jitter / (ok.length - 1) : 0;
  return { samples, median, jitter, loss: Math.round(100 * (n - ok.length) / n), replies: ok.length, n };
}
async function icmp(host) {
  if (!isWin) return null;
  const r = await run('ping', ['-n', '4', '-w', '1000', host], 8000);
  const times = [...r.out.matchAll(/[=<](\d+)\s*ms/gi)].map(m => +m[1]);
  return times.length ? times.sort((a, b) => a - b)[Math.floor(times.length / 2)] : null;
}
async function netInfo() {
  if (!isWin) return { supported: false };
  const r = await ps("$a = Get-NetAdapter | Where-Object Status -eq 'Up' | Where-Object { $_.HardwareInterface } | Sort-Object { $_.MediaType -ne '802.3' } | Select-Object -First 1; $g = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1).NextHop; [pscustomobject]@{ name=$a.InterfaceDescription; speed=$a.LinkSpeed; media=$a.PhysicalMediaType; gateway=$g } | ConvertTo-Json -Compress", 12000);
  let info = {}; try { info = JSON.parse(r.out.trim()); } catch {}
  const wifi = /802\.11|wireless|wi-?fi|native 802/i.test(`${info.media} ${info.name}`);
  const [router, internet] = await Promise.all([info.gateway ? icmp(info.gateway) : null, icmp('1.1.1.1')]);
  return { supported: true, name: info.name || 'Unknown adapter', speed: info.speed || '—', type: wifi ? 'Wi-Fi' : 'Ethernet', router, internet };
}
async function flushDns() { return (await run('ipconfig', ['/flushdns'])).ok ? 'DNS cache cleared' : 'Could not clear DNS cache'; }
async function optimiseConnection() {
  const out = [await flushDns()];
  const p = await ps("$p = Get-Process FortniteClient-Win64-Shipping -ErrorAction SilentlyContinue; if ($p) { try { $p.PriorityClass = 'High'; 'ok' } catch { 'denied' } } else { 'none' }");
  const v = p.out.trim();
  out.push(v === 'ok' ? 'Fortnite priority set to High' : v === 'none' ? 'Start Fortnite to raise its priority' : 'Run NEAR as administrator to raise Fortnite priority');
  return out;
}

// ---------------- Launch + boost ----------------
const FN_URI = 'com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true';
// Background apps people often close before playing. Only the ones that are running are shown, and only ticked ones are closed.
const HEAVY = { 'chrome.exe': 'Google Chrome', 'msedge.exe': 'Microsoft Edge', 'firefox.exe': 'Firefox', 'opera.exe': 'Opera', 'brave.exe': 'Brave',
  'Spotify.exe': 'Spotify', 'Discord.exe': 'Discord', 'Teams.exe': 'Microsoft Teams', 'ms-teams.exe': 'Microsoft Teams', 'OneDrive.exe': 'OneDrive', 'steamwebhelper.exe': 'Steam (browser)',
  'EpicWebHelper.exe': 'Epic web helper', 'Adobe Desktop Service.exe': 'Adobe Creative Cloud', 'Dropbox.exe': 'Dropbox', 'Skype.exe': 'Skype', 'obs64.exe': 'OBS Studio', 'Medal.exe': 'Medal' };
async function runningApps() {
  if (!isWin) return [];
  const r = await run('tasklist', ['/FO', 'CSV', '/NH'], 10000);
  const agg = {};
  for (const line of r.out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)","\d+","[^"]*","\d+","([\d.,\s\u00a0]+)/); if (!m || !HEAVY[m[1]]) continue;
    const kb = parseInt(m[2].replace(/[^\d]/g, ''), 10) || 0;
    const a = agg[m[1]] || (agg[m[1]] = { exe: m[1], name: HEAVY[m[1]], mb: 0, count: 0 }); a.mb += kb / 1024; a.count++;
  }
  return Object.values(agg).sort((a, b) => b.mb - a.mb).map(a => ({ ...a, mb: Math.round(a.mb) }));
}
async function closeApps(exes) {
  const out = [];
  for (const exe of exes) { if (!HEAVY[exe]) continue; const r = await run('taskkill', ['/IM', exe, '/T'], 10000); out.push({ exe, ok: r.ok }); }
  return out;
}
async function raiseWhenRunning(timeoutMs = 240000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await fortniteRunning()) {
      await new Promise(r => setTimeout(r, 4000)); // let the game finish starting
      const v = (await ps("$p = Get-Process FortniteClient-Win64-Shipping -ErrorAction SilentlyContinue; if ($p) { try { $p.PriorityClass = 'High'; 'ok' } catch { 'denied' } } else { 'none' }")).out.trim();
      return v;
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  return 'timeout';
}

module.exports = { FN_URI, runningApps, closeApps, raiseWhenRunning, fortniteRunning, scanFortnite, applyFortnite, revertFortnite, scanWindows, applyWindows, revertWindows, usage, pcInfo, REGIONS, pingHost, netInfo, flushDns, optimiseConnection, PROFILES, FN_SETTINGS, getIni, setIni };
