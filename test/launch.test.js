// Runs the Windows code paths with PowerShell replaced, so faults that only show up after a while can be replayed.
const test = require('node:test');
const assert = require('node:assert');
Object.defineProperty(process, 'platform', { value: 'win32' });
const Tools = require('../engine/tools');
let reply = () => ({ ok: false, out: '' });
Tools.ps = async (cmd) => reply(cmd);
const G = require('../engine/games');

const json = (o) => ({ ok: true, out: JSON.stringify(o) });
const store = json({ xbox: [{ id: 'Pub.Game_1a!App', name: 'Game', path: 'C:\\X\\Game' }], ubisoft: [{ id: '5', path: 'C:\\Ubi\\Stealth' }] });
const proc = (o) => ({ pid: 50, name: 'game', path: 'C:\\X\\Game\\game.exe', title: 'Game', win: true, mem: 1, start: '1', ...o });

test('a slow or failed scan keeps the games that were already found launchable', async () => {
  reply = () => store; assert.equal((await G.scan([])).games.length, 2);
  reply = () => ({ ok: false, out: '' });
  const r = await G.scan([]);
  assert.equal(r.errors.length, 1); assert.equal(r.games.length, 2);
  assert.equal(G.find('ubisoft:5').launch.uri, 'uplay://launch/5');
});

test('a game that was uninstalled does leave the list', async () => {
  reply = () => json({ xbox: [], ubisoft: [{ id: '5', path: 'C:\\Ubi\\Stealth' }] });
  assert.deepEqual((await G.scan([])).games.map(g => g.id), ['ubisoft:5']);
});

test('a background process left behind by a closed game does not count as the game running', async () => {
  reply = () => store; await G.scan([]);
  reply = () => json([proc({ win: false, title: '' })]); assert.deepEqual((await G.running()).games, []);
  reply = () => json([proc()]); assert.equal((await G.running()).games.length, 1);
});

test('waiting for a game survives one failed process check', async () => {
  let n = 0;
  reply = (cmd) => cmd.includes('PriorityClass') ? { ok: true, out: 'Normal' } : ++n === 1 ? { ok: false, out: '' } : json([proc()]);
  assert.equal(await G.boostWhenRunning('xbox:Pub.Game_1a!App', 2000, 10), 'ok');
});

test('applying the same Fortnite profile again adds no backup, so Revert still restores the original', async (t) => {
  const fs = require('fs'), path = require('path');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'near-')); t.after(() => fs.rmSync(dir, { recursive: true }));
  process.env.LOCALAPPDATA = dir;
  const cfg = path.join(dir, 'FortniteGame', 'Saved', 'Config', 'WindowsClient'); fs.mkdirSync(cfg, { recursive: true });
  const ini = path.join(cfg, 'GameUserSettings.ini'), original = '[ScalabilityGroups]\r\nsg.ShadowQuality=3\r\n';
  fs.writeFileSync(ini, original);
  await Tools.applyFortnite('low'); await Tools.applyFortnite('low');
  assert.equal(fs.readdirSync(cfg).length, 2);
  await Tools.revertFortnite(); assert.equal(fs.readFileSync(ini, 'utf8'), original);
});
