const test = require('node:test');
const assert = require('node:assert');
const G = require('../engine/games');

// like Windows, paths are case-insensitive
const disk = (files) => {
  const all = Object.entries(files), same = (x, y) => x.toLowerCase() === y.toLowerCase();
  return {
    read: async (f) => { const e = all.find(([k]) => same(k, f)); if (!e) throw new Error('ENOENT'); return e[1]; },
    list: async (d) => { const n = all.filter(([k]) => same(k.slice(0, k.lastIndexOf('\\')), d)).map(([k]) => k.slice(k.lastIndexOf('\\') + 1)); if (!n.length) throw new Error('ENOENT'); return n; }
  };
};
const acf = (id, name, dir, flags = 4) => `"AppState"\n{\n "appid" "${id}"\n "name" "${name}"\n "StateFlags" "${flags}"\n "installdir" "${dir}"\n "UserConfig" { "language" "english" }\n}`;

test('Steam: several libraries, corrupt, partial and tool entries', async () => {
  const io = disk({
    'C:\\Steam\\steamapps\\libraryfolders.vdf': '"libraryfolders" { "0" { "path" "C:\\\\Steam" } "1" { "path" "D:\\\\My Games" } "2" { "path" "E:\\\\Unplugged" } }',
    'C:\\Steam\\steamapps\\appmanifest_10.acf': acf(10, 'Say \\"Hi\\"', 'Hi'),
    'C:\\Steam\\steamapps\\appmanifest_11.acf': '"AppState" { "appid" ',
    'C:\\Steam\\steamapps\\appmanifest_228980.acf': acf(228980, 'Steamworks Common Redistributables', 'Shared'),
    'D:\\My Games\\steamapps\\appmanifest_20.acf': acf(20, 'Racer', 'Racer'),
    'D:\\My Games\\steamapps\\appmanifest_21.acf': acf(21, 'Half downloaded', 'Half', 1026)
  });
  const g = await G.steamGames('c:/steam', io);
  assert.deepEqual(g.map(x => [x.id, x.name, x.dir]), [['steam:10', 'Say "Hi"', 'C:\\Steam\\steamapps\\common\\Hi'], ['steam:20', 'Racer', 'D:\\My Games\\steamapps\\common\\Racer']]);
  assert.equal(g[1].launch.uri, 'steam://rungameid/20');
});

test('Epic: corrupt file, add-on and engine are skipped; Fortnite keeps its launch link', async () => {
  const item = (o) => JSON.stringify({ DisplayName: 'X', InstallLocation: 'C:\\Epic\\X', CatalogNamespace: 'fn', CatalogItemId: '4fe75bbc5a674f4f9b356b5c90567da5', AppName: 'X', AppCategories: ['games'], ...o });
  const g = await G.epicGames('M', disk({ 'M\\1.item': item({ AppName: 'Fortnite', DisplayName: 'Fortnite' }), 'M\\2.item': '{bad', 'M\\3.item': item({ AppCategories: ['addons'] }), 'M\\4.item': item({ AppName: 'UE_5.4' }) }));
  assert.equal(g.length, 1); assert.equal(g[0].fortnite, true);
  assert.equal(g[0].launch.uri, 'com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true');
});

test('GOG: never launches anything outside the game folder', async () => {
  const info = (p) => JSON.stringify({ playTasks: [{ isPrimary: true, path: p, arguments: '-w' }] });
  const g = await G.gogGames([{ id: '1', name: 'Quest', path: 'C:\\GOG\\Quest' }, { id: '2', name: 'Bad', path: 'C:\\GOG\\Bad' }, { id: '3', name: 'DLC', path: 'C:\\GOG\\Quest', dependsOn: '1' }],
    disk({ 'C:\\GOG\\Quest\\goggame-1.info': info('bin\\q.exe'), 'C:\\GOG\\Bad\\goggame-2.info': info('..\\..\\Windows\\cmd.exe') }));
  assert.deepEqual(g.map(x => x.launch), [{ exe: 'C:\\GOG\\Quest\\bin\\q.exe', args: '-w', cwd: 'C:\\GOG\\Quest\\bin' }]);
});

test('Ubisoft and Xbox reject malformed ids; the same folder is listed once', () => {
  const u = G.ubisoftGames([{ id: '5', path: 'C:/Ubi/Stealth/' }, { id: '5/../x', path: 'C:/a' }]);
  assert.deepEqual(u.map(x => [x.name, x.launch.uri]), [['Stealth', 'uplay://launch/5']]);
  assert.equal(G.xboxGames([{ id: 'Pub.Game_1a!App', name: 'F', path: 'C:\\X' }, { id: 'a!b & calc', name: 'B', path: 'C:\\Y' }]).length, 1);
  assert.equal(G.merge([{ id: 'steam:1', name: 'S', dir: 'c:\\ubi\\stealth' }, ...u]).length, 1);
});

test('unknown ids and unsafe process values are refused', async () => {
  assert.throws(() => G.find('steam:1; calc'), /not found/);
  await assert.rejects(G.boost(4), /Refresh/); await assert.rejects(G.undo(4), /Nothing/);
  for (const a of [['1; calc', '5', 'High'], [1, "5'; calc", 'High'], [1, '5', 'RealTime']]) assert.throws(() => G.priorityScript(...a), /Bad process/);
});

test('running list picks the game window and hides launchers, anti-cheat and Windows', () => {
  const games = [{ id: 'g', name: 'Game', dir: 'C:\\G\\Game' }], p = (pid, name, path, win, mem = 1) => ({ pid, name, path, win, mem, start: '1' });
  const r = G.sortRunning(games, [p(11, 'helper', 'C:\\G\\Game\\helper.exe', false, 99), p(12, 'game', 'c:\\g\\game\\bin\\game.exe', true), p(13, 'steam', 'C:\\S\\steam.exe', true), p(14, 'EasyAntiCheat', 'C:\\G\\Game\\eac.exe', true, 500),
    p(15, 'notepad', 'C:\\Windows\\notepad.exe', true), p(16, 'other', 'C:\\G\\Game2\\other.exe', true), p(17, 'locked', null, true)]);
  assert.deepEqual(r.games.map(x => x.p.pid), [12]); assert.deepEqual(r.others.map(x => x.pid), [16, 17]);
});
