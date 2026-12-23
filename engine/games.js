// Finds installed games, lists running ones and changes a process's priority (main process).
// The renderer only ever sees ids and pids; launch targets stay in here.
const fsp = require('fs').promises;
const win = require('path').win32;
const { ps } = require('./tools');

const isWin = process.platform === 'win32';
const diskIo = { list: (dir) => fsp.readdir(dir), read: (file) => fsp.readFile(file, 'utf8') };
const norm = (p) => win.normalize(String(p)).replace(/[\\/]+$/, '').toLowerCase();
const inside = (file, dir) => norm(file).startsWith(norm(dir) + '\\');

// ---------------- store files ----------------
// Valve's text format: "key" "value" pairs and "key" { ... } blocks
function parseVdf(text) {
  const root = {}, stack = [root]; let key = null;
  for (const m of text.matchAll(/"((?:\\.|[^"\\])*)"|([{}])/g)) {
    if (m[2] === '{') { if (key === null) throw new Error('Bad VDF'); const o = {}; stack.at(-1)[key] = o; stack.push(o); key = null; }
    else if (m[2] === '}') { if (stack.length < 2) throw new Error('Bad VDF'); stack.pop(); key = null; }
    else { const s = m[1].replace(/\\(.)/g, '$1'); if (key === null) key = s; else { stack.at(-1)[key] = s; key = null; } }
  }
  if (stack.length !== 1) throw new Error('Bad VDF');
  return root;
}

async function steamGames(steamPath, io = diskIo) {
  const libs = new Map([[norm(steamPath), win.normalize(steamPath)]]);
  try {
    const f = parseVdf(await io.read(win.join(steamPath, 'steamapps', 'libraryfolders.vdf'))).libraryfolders || {};
    for (const l of Object.values(f)) if (l.path) libs.set(norm(l.path), win.normalize(l.path));
  } catch {}
  const out = [];
  for (const lib of libs.values()) {
    const apps = win.join(lib, 'steamapps');
    let files = []; try { files = await io.list(apps); } catch { continue; } // library on an unplugged drive
    for (const f of files) {
      if (!/^appmanifest_\d+\.acf$/i.test(f)) continue;
      try {
        const a = parseVdf(await io.read(win.join(apps, f))).AppState;
        if (!/^\d+$/.test(a.appid) || !a.name || !a.installdir || !(a.StateFlags & 4)) continue; // 4 = fully installed
        if (a.appid === '228980' || /^(Steamworks Common|Proton |Steam Linux Runtime)/i.test(a.name)) continue;
        out.push({ id: 'steam:' + a.appid, store: 'Steam', name: a.name, dir: win.join(apps, 'common', a.installdir), launch: { uri: 'steam://rungameid/' + a.appid } });
      } catch {} // one corrupt manifest must not hide the rest
    }
  }
  return out;
}

function epicGame(text) {
  const m = JSON.parse(text.replace(/^\uFEFF/, '')), cats = m.AppCategories || [];
  if (!m.AppName || !m.DisplayName || !m.InstallLocation || !m.CatalogNamespace || !m.CatalogItemId || m.bIsIncompleteInstall) return null;
  if (m.AppName.startsWith('UE_') || cats.some(c => /^(engines|plugins)/.test(c))) return null;
  if (cats.includes('addons') && !cats.includes('addons/launchable')) return null;
  const app = [m.CatalogNamespace, m.CatalogItemId, m.AppName].map(encodeURIComponent).join('%3A');
  return { id: 'epic:' + m.AppName, store: 'Epic Games', name: m.DisplayName, dir: win.normalize(m.InstallLocation), fortnite: m.AppName === 'Fortnite',
    launch: { uri: `com.epicgames.launcher://apps/${app}?action=launch&silent=true` } };
}
async function epicGames(dir, io = diskIo) {
  let files; try { files = await io.list(dir); } catch { return []; }
  const out = [];
  for (const f of files) if (/\.item$/i.test(f)) try { const g = epicGame(await io.read(win.join(dir, f))); if (g) out.push(g); } catch {}
  return out;
}

async function gogGames(rows, io = diskIo) {
  const out = [];
  for (const r of rows) {
    if (!/^\d+$/.test(r.id) || !r.name || !r.path || r.dependsOn) continue; // dependsOn = DLC
    try {
      const task = (JSON.parse((await io.read(win.join(r.path, `goggame-${r.id}.info`))).replace(/^\uFEFF/, '')).playTasks || []).find(t => t.isPrimary && t.path);
      const exe = task && win.resolve(r.path, task.path);
      if (!exe || !/\.exe$/i.test(exe) || !inside(exe, r.path)) continue;
      out.push({ id: 'gog:' + r.id, store: 'GOG', name: r.name, dir: win.normalize(r.path), launch: { exe, args: task.arguments || '', cwd: task.workingDir ? win.resolve(r.path, task.workingDir) : win.dirname(exe) } });
    } catch {}
  }
  return out;
}
const ubisoftGames = (rows) => rows.filter(r => /^\d+$/.test(r.id) && r.path).map(r => {
  const dir = win.normalize(r.path).replace(/\\+$/, '');
  return { id: 'ubisoft:' + r.id, store: 'Ubisoft Connect', name: win.basename(dir), dir, launch: { uri: 'uplay://launch/' + r.id } };
});
const xboxGames = (rows) => rows.filter(r => /^[\w.-]+![\w.-]+$/.test(r.id) && r.name && r.path)
  .map(r => ({ id: 'xbox:' + r.id, store: 'Xbox', name: r.name, dir: win.normalize(r.path), launch: { app: r.id } }));
const customGames = (list) => (list || []).map(c => ({ id: 'custom:' + norm(c.exe), store: 'Added by you', name: c.name, dir: win.dirname(c.exe), exe: c.exe, custom: true, launch: { exe: c.exe, args: '', cwd: win.dirname(c.exe) } }));

// the same folder can be registered by two stores (Ubisoft games bought on Steam); the first one wins
function merge(games) {
  const ids = new Set(), dirs = new Set();
  return games.filter(g => {
    if (ids.has(g.id) || (!g.custom && dirs.has(norm(g.dir)))) return false;
    ids.add(g.id); if (!g.custom) dirs.add(norm(g.dir)); return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------- scan ----------------
const PS_HEAD = "$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=New-Object Text.UTF8Encoding $false; ";
const SCAN = PS_HEAD + `
$gog=@(Get-ChildItem 'HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games' | ForEach-Object { $p=Get-ItemProperty $_.PSPath; @{id=$_.PSChildName;name=$p.gameName;path=$p.path;dependsOn=$p.dependsOn} })
$ubi=@(Get-ChildItem 'HKLM:\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs' | ForEach-Object { @{id=$_.PSChildName;path=(Get-ItemProperty $_.PSPath).InstallDir} })
$start=@(Get-StartApps)
$xbox=@(Get-AppxPackage | Where-Object { $_.InstallLocation -and (Test-Path -LiteralPath (Join-Path $_.InstallLocation 'MicrosoftGame.config')) } | ForEach-Object { $k=$_; $a=$start | Where-Object { $_.AppID -like ($k.PackageFamilyName+'!*') } | Select-Object -First 1; if ($a) { @{id=$a.AppID;name=$a.Name;path=$k.InstallLocation} } })
@{steam=(Get-ItemProperty 'HKCU:\\Software\\Valve\\Steam').SteamPath;gog=$gog;ubisoft=$ubi;xbox=$xbox} | ConvertTo-Json -Depth 4 -Compress`;
let known = new Map(); // id -> game with its launch target
async function scan(custom) {
  const errors = []; let found = [];
  const keep = (...stores) => found.push(...[...known.values()].filter(g => stores.includes(g.store))); // a failed check must not make games unlaunchable
  if (isWin) {
    let sys = null;
    const r = await ps(SCAN, 30000);
    try { sys = JSON.parse(r.out.trim()); } catch {}
    if (!sys) { sys = {}; errors.push('Steam, GOG, Ubisoft and Xbox could not be checked'); keep('Steam', 'GOG', 'Ubisoft Connect', 'Xbox'); }
    const src = [
      ['Steam', () => sys.steam ? steamGames(sys.steam) : []],
      ['Epic Games', () => epicGames(win.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'))],
      ['GOG', () => gogGames(sys.gog || [])], ['Ubisoft Connect', () => ubisoftGames(sys.ubisoft || [])], ['Xbox', () => xboxGames(sys.xbox || [])]
    ];
    for (const [name, fn] of src) try { found.push(...await fn()); } catch { errors.push(name + ' could not be read'); keep(name); }
  }
  found = merge([...found, ...customGames(custom)]);
  known = new Map(found.map(g => [g.id, g]));
  return { games: found.map(({ id, store, name, fortnite, custom }) => ({ id, store, name, fortnite: !!fortnite, custom: !!custom })), errors };
}
function find(id) { const g = known.get(id); if (!g) throw new Error('Game not found. Refresh the list.'); return g; }

// ---------------- running games ----------------
const LIST = PS_HEAD + "ConvertTo-Json -Compress @(Get-Process | ForEach-Object { $p=$_; @{pid=$p.Id;name=$p.ProcessName;path=$p.Path;title=$p.MainWindowTitle;win=($p.MainWindowHandle -ne 0);mem=$p.WorkingSet64;start=$(try{$p.StartTime.ToUniversalTime().Ticks.ToString()}catch{})} })";
const BLOCKED = new Set(['near', 'electron', 'steam', 'steamwebhelper', 'steamservice', 'epicgameslauncher', 'epicwebhelper', 'galaxyclient', 'galaxyclient helper', 'upc', 'ubisoftconnect', 'uplaywebcore',
  'eadesktop', 'ealauncher', 'eabackgroundservice', 'origin', 'battle.net', 'xboxpcapp', 'gamingservices', 'gamingservicesnet', 'vgc', 'vgtray', 'applicationframehost', 'textinputhost', 'systemsettings', 'explorer']);
const isBlocked = (p) => BLOCKED.has(p.name.toLowerCase()) || /anti-?cheat|battleye|^be(service|launcher)|_(eac|be)(_|$)|crash(handler|report|pad)/i.test(p.name) || /^[a-z]:\\windows\\/i.test(p.path || '');

function sortRunning(games, procs) {
  const best = new Map(), others = [];
  for (const p of procs) {
    if (!p.name || p.pid === process.pid || isBlocked(p)) continue;
    const g = p.path && games.filter(x => x.exe ? norm(x.exe) === norm(p.path) : inside(p.path, x.dir)).sort((a, b) => b.dir.length - a.dir.length)[0];
    if (!p.win) continue; // helpers can outlive a closed game, so only a window counts as running
    if (!g) { others.push(p); continue; }
    const cur = best.get(g.id);
    if (!cur || p.mem > cur.p.mem) best.set(g.id, { g, p });
  }
  return { games: [...best.values()], others };
}
let listed = new Map(); // pid -> process as last listed
const boosted = new Map(); // pid -> { start, original }
async function running() {
  if (!isWin) return { games: [], others: [] };
  const r = await ps(LIST, 20000);
  let procs; try { procs = [].concat(JSON.parse(r.out.trim())); } catch { throw new Error('Could not list running programs'); }
  const s = sortRunning([...known.values()], procs);
  for (const [pid, b] of boosted) if (!procs.some(p => p.pid === pid && p.start === b.start)) boosted.delete(pid); // closed since
  listed = new Map([...s.games.map(x => x.p), ...s.others].map(p => [p.pid, p]));
  const isBoosted = (p) => boosted.get(p.pid)?.start === p.start;
  return {
    games: s.games.map(({ g, p }) => ({ pid: p.pid, gameId: g.id, name: g.name, boosted: isBoosted(p) })),
    others: s.others.map(p => ({ pid: p.pid, name: p.title || p.name, boosted: isBoosted(p) }))
  };
}

// Checks the start time in the same call, so a reused pid can never be changed by mistake.
const DENIED = 'Windows did not allow it. The game may be protected or running as administrator';
const CLASSES = ['Idle', 'BelowNormal', 'Normal', 'AboveNormal', 'High'];
function priorityScript(pid, start, cls) {
  if (!Number.isInteger(pid) || pid <= 0 || !/^\d+$/.test(start) || !CLASSES.includes(cls)) throw new Error('Bad process');
  return `$p=Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if (!$p) { 'gone' } else { try { if ($p.StartTime.ToUniversalTime().Ticks.ToString() -ne '${start}') { 'gone' } else { $o=[string]$p.PriorityClass; if ($o -ne 'RealTime') { $p.PriorityClass='${cls}' }; $o } } catch { 'denied' } }`;
}
async function setPriority(pid, start, cls) {
  const v = (await ps(priorityScript(pid, start, cls))).out.trim();
  if (v === 'gone') throw new Error('That game is no longer running');
  if (v === 'RealTime') throw new Error('It already runs at Realtime priority, so it was left alone');
  if (!CLASSES.includes(v)) throw new Error(DENIED);
  return v; // priority before the change
}
async function boost(pid) {
  const p = listed.get(pid); if (!p) throw new Error('Refresh the list first');
  if (!p.start) throw new Error(DENIED);
  const original = await setPriority(pid, p.start, 'High');
  if (boosted.get(pid)?.start !== p.start) boosted.set(pid, { start: p.start, original });
  return true;
}
async function undo(pid) {
  const b = boosted.get(pid); if (!b) throw new Error('Nothing to undo');
  try { await setPriority(pid, b.start, b.original); } catch (e) { if (/no longer running/.test(e.message)) boosted.delete(pid); throw e; }
  boosted.delete(pid); return true;
}

let waitSeq = 0;
async function boostWhenRunning(id, timeoutMs = 240000, every = 5000) {
  const me = ++waitSeq, t0 = Date.now(); find(id);
  while (Date.now() - t0 < timeoutMs) {
    await new Promise(r => setTimeout(r, every));
    if (me !== waitSeq) return 'replaced';
    try {
      const g = (await running()).games.find(x => x.gameId === id);
      if (g) { await boost(g.pid); return 'ok'; }
    } catch (e) { if (e.message === DENIED) throw e; } // a slow check or a closing splash screen: try again
  }
  return 'timeout';
}

module.exports = { scan, find, running, boost, undo, boostWhenRunning, parseVdf, steamGames, epicGames, gogGames, ubisoftGames, xboxGames, customGames, merge, sortRunning, priorityScript };
