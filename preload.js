const { contextBridge, ipcRenderer } = require('electron');

const on = (ch) => (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on(ch, h); return () => ipcRenderer.removeListener(ch, h); };

contextBridge.exposeInMainWorld('near', {
  state: () => ipcRenderer.invoke('state'),
  save: (patch) => ipcRenderer.invoke('save', patch),
  enableMacros: (on) => ipcRenderer.invoke('macros:enable', on),
  startPresets: (ids) => ipcRenderer.invoke('presets:start', ids),
  stopPresets: () => ipcRenderer.invoke('presets:stop'),
  stop: () => ipcRenderer.invoke('stop'),
  capture: () => ipcRenderer.invoke('capture'),
  cancelCapture: () => ipcRenderer.invoke('capture:cancel'),
  test: (job) => ipcRenderer.invoke('test', job),
  optimise: () => ipcRenderer.invoke('speed:optimise'),
  revert: () => ipcRenderer.invoke('speed:revert'),
  resetStats: () => ipcRenderer.invoke('stats:reset'),
  mice: () => ipcRenderer.invoke('mice'),
  win: (a) => ipcRenderer.send('win', a),
  optScan: () => ipcRenderer.invoke('opt:scan'),
  optApply: (profile, custom) => ipcRenderer.invoke('opt:apply', profile, custom),
  optRevert: () => ipcRenderer.invoke('opt:revert'),
  winApply: () => ipcRenderer.invoke('win:apply'),
  winRevert: () => ipcRenderer.invoke('win:revert'),
  usage: () => ipcRenderer.invoke('sys:usage'),
  regions: () => ipcRenderer.invoke('ping:regions'),
  pingHost: (host, n) => ipcRenderer.invoke('ping:host', host, n),
  netInfo: () => ipcRenderer.invoke('net:info'),
  netOptimise: () => ipcRenderer.invoke('net:optimise'),
  launchApps: () => ipcRenderer.invoke('launch:apps'),
  launchClose: (exes) => ipcRenderer.invoke('launch:close', exes),
  launchRunning: () => ipcRenderer.invoke('launch:running'),
  launchStart: () => ipcRenderer.invoke('launch:start'),
  launchBoost: () => ipcRenderer.invoke('launch:boost'),
  netFlush: () => ipcRenderer.invoke('net:flush'),
  onStats: on('stats'), onRuntime: on('runtime'), onInput: on('input'), onCaptured: on('captured'), onToast: on('toast')
});
