// Browser-preview stand-in for the Electron bridge (only used when window.near is missing).
if (!window.near) (() => {
  const P = window.NearPresets;
  const cfg = {
    binds: { ...P.DEFAULT_BINDS }, presets: P.defaultPresetSettings(), bindings: {}, macrosEnabled: false,
    repeatFilter: 4, rawButtons: false, sampling: 1000, triggerTravel: 15, priority: 'normal', optimised: false, saved: null, mouseRate: 1000
  };
  const L = {}; const on = (k) => (fn) => { (L[k] = L[k] || []).push(fn); return () => {}; };
  const emit = (k, d) => (L[k] || []).forEach(f => f(d));
  let live = [];
  const boosted = new Set();
  setInterval(() => {
    const j = () => Math.random();
    const hz = cfg.sampling - 140 + Math.round(j() * 30);
    emit('stats', {
      mouse: { rate: 960 + Math.round(j() * 30), avgGap: 1.02 + j() * 0.03, peak: 1001 },
      keyboard: { rate: 0, avgGap: 0, peak: 12 },
      pad: { hz, packets: 0, avgGap: 0 }, padConnected: [false, false, false, false], sampling: hz
    });
  }, 250);
  window.near = {
    preview: true,
    state: async () => ({ cfg, platform: 'preview', live }),
    save: async (p) => Object.assign(cfg, p),
    enableMacros: async (v) => { cfg.macrosEnabled = v; emit('runtime', { live, macrosEnabled: v, running: [] }); return v; },
    startPresets: async (ids) => { live = ids; emit('runtime', { live, macrosEnabled: cfg.macrosEnabled, running: [] }); return ids; },
    stopPresets: async () => { live = []; emit('runtime', { live, macrosEnabled: cfg.macrosEnabled, running: [] }); return []; },
    stop: async () => true,
    capture: async () => { const h = (e) => { removeEventListener('keydown', h, true); e.preventDefault(); const k = e.key.length === 1 ? e.key.toUpperCase() : ({ ' ': 'Space', Control: 'Ctrl' }[e.key] || e.key); emit('captured', k === ' ' ? 'Space' : k); }; addEventListener('keydown', h, true); return true; },
    cancelCapture: async () => true,
    test: async () => true,
    optimise: async () => { cfg.saved = { sampling: cfg.sampling, priority: cfg.priority, repeatFilter: cfg.repeatFilter, triggerTravel: cfg.triggerTravel }; Object.assign(cfg, { sampling: 2000, priority: 'raised', repeatFilter: 0, triggerTravel: 8, optimised: true }); return cfg; },
    revert: async () => { Object.assign(cfg, cfg.saved, { optimised: false, saved: null }); return cfg; },
    resetStats: async () => true,
    mice: async () => ['Example Mouse'],
    usage: async () => ({ cpu: 20 + Math.round(Math.random() * 40), ram: 61 }),
    optScan: async () => ({ ok: true, data: { pc: { cpu: 'Example CPU', gpu: 'Example GPU', ram: 16 }, winSaved: false,
      profiles: { potato: { name: 'Potato', 'sg.ResolutionQuality': 50, q: 0 }, low: { name: 'Low', 'sg.ResolutionQuality': 75, q: 0 }, competitive: { name: 'Competitive', 'sg.ResolutionQuality': 100, q: 0, 'sg.ViewDistanceQuality': 2, 'sg.TextureQuality': 1 } },
      windows: { supported: true, items: [{ id: 'gameDvr', label: 'Game DVR background recording', value: 1 }, { id: 'capture', label: 'Xbox Game Bar capture', value: 1 }, { id: 'gameMode', label: 'Windows Game Mode', value: 1, optimised: true }, { id: 'power', label: 'Power plan', value: 'Balanced' }] },
      fortnite: { found: true, backups: 0, running: false, current: { 'sg.ResolutionQuality': '100.000000', 'sg.ViewDistanceQuality': '3', 'sg.ShadowQuality': '3', 'sg.TextureQuality': '2', 'sg.EffectsQuality': '3', 'sg.PostProcessQuality': '3', 'sg.FoliageQuality': '3', 'sg.ShadingQuality': '3', 'sg.AntiAliasingQuality': '3', 'sg.GlobalIlluminationQuality': '2', 'sg.ReflectionQuality': '2', bUseVSync: 'True', bMotionBlur: 'True', FrameRateLimit: '240.000000' },
        settings: [['sg.ResolutionQuality', '3D resolution (%)', 'pct'], ['sg.ViewDistanceQuality', 'View distance', 'q'], ['sg.ShadowQuality', 'Shadows', 'q'], ['sg.TextureQuality', 'Textures', 'q'], ['sg.EffectsQuality', 'Effects', 'q'], ['sg.PostProcessQuality', 'Post processing', 'q'], ['sg.FoliageQuality', 'Foliage', 'q'], ['sg.ShadingQuality', 'Shading', 'q'], ['sg.AntiAliasingQuality', 'Anti-aliasing', 'q'], ['sg.GlobalIlluminationQuality', 'Global illumination', 'q'], ['sg.ReflectionQuality', 'Reflections', 'q'], ['bUseVSync', 'V-Sync', 'bool'], ['bMotionBlur', 'Motion blur', 'bool'], ['FrameRateLimit', 'Frame rate limit', 'fps']].map(([key, label, kind]) => ({ key, label, kind })) } } }),
    optApply: async () => ({ ok: false, error: 'Preview only' }), optRevert: async () => ({ ok: false, error: 'Preview only' }),
    winApply: async () => ({ ok: false, error: 'Preview only' }), winRevert: async () => ({ ok: false, error: 'Preview only' }),
    regions: async () => [['us-east-1', 'Virginia', 'North America', 'NA-East'], ['us-east-2', 'Ohio', 'North America', 'NA-East'], ['eu-central-1', 'Frankfurt', 'Europe', 'Europe'], ['eu-west-2', 'London', 'Europe', 'Europe'], ['eu-north-1', 'Stockholm', 'Europe', 'Europe'], ['eu-west-3', 'Paris', 'Europe', 'Europe']].map(([id, city, area, fn]) => ({ id, city, area, fn, host: id })),
    pingHost: async (host) => { await new Promise(r => setTimeout(r, 150)); const base = 40; const samples = Array.from({ length: 10 }, () => base + Math.random() * 4); return { ok: true, data: { samples, median: base + 2, jitter: 1.4, loss: 0, replies: 10, n: 10 } }; },
    netInfo: async () => ({ ok: true, data: { supported: true, name: 'Example Wi-Fi adapter', speed: '1 Gbps', type: 'Wi-Fi', router: 5, internet: 20 } }),
    netOptimise: async () => ({ ok: true, data: ['DNS cache cleared'] }),
    netFlush: async () => ({ ok: true, data: 'DNS cache cleared' }),
    launchApps: async () => ({ ok: true, data: [{ exe: 'chrome.exe', name: 'Google Chrome', mb: 1840, count: 23 }, { exe: 'Discord.exe', name: 'Discord', mb: 420, count: 6 }, { exe: 'Spotify.exe', name: 'Spotify', mb: 310, count: 5 }, { exe: 'OneDrive.exe', name: 'OneDrive', mb: 95, count: 1 }] }),
    launchClose: async (x) => ({ ok: true, data: x.map(exe => ({ exe, ok: true })) }),
    gamesScan: async () => ({ ok: true, data: { games: [
      { id: 'steam:1', store: 'Steam', name: 'Example Racer' }, { id: 'steam:2', store: 'Steam', name: 'Example Strategy' }, { id: 'epic:Fortnite', store: 'Epic Games', name: 'Fortnite', fortnite: true },
      { id: 'gog:3', store: 'GOG', name: 'Example Quest' }, { id: 'ubisoft:4', store: 'Ubisoft Connect', name: 'Example Stealth' }, { id: 'xbox:5', store: 'Xbox', name: 'Example Flight' }, { id: 'custom:6', store: 'Added by you', name: 'Example Indie', custom: true }], errors: [] } }),
    gamesRunning: async () => ({ ok: true, data: { games: [{ pid: 101, gameId: 'steam:1', name: 'Example Racer', boosted: boosted.has(101) }], others: [{ pid: 202, name: 'Example window', boosted: boosted.has(202) }] } }),
    gameLaunch: async () => ({ ok: true, data: true }),
    gameBoost: async (pid) => { boosted.add(pid); return { ok: true, data: true }; },
    gameUndo: async (pid) => { boosted.delete(pid); return { ok: true, data: true }; },
    gameBoostWhenRunning: async () => { await new Promise(r => setTimeout(r, 1500)); return { ok: true, data: 'ok' }; },
    gameAdd: async () => ({ ok: false, error: 'Preview only' }), gameRemove: async () => ({ ok: false, error: 'Preview only' }),
    win: () => {},
    onStats: on('stats'), onRuntime: on('runtime'), onInput: on('input'), onCaptured: on('captured'), onToast: on('toast')
  };
})();
