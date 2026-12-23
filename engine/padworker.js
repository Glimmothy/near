// Controller sampling thread (XInput). Works for Xbox pads, and PlayStation pads exposed
// through XInput (Steam Input / DS4Windows / DSX).
// ctl[0] = target Hz, ctl[1] = trigger threshold (0-255), ctl[2] = 1 to quit
const { parentPort, workerData } = require('worker_threads');
const { performance } = require('perf_hooks');
const koffi = require('koffi');
const ctl = new Int32Array(workerData.sab);

let XInputGetState = null;
for (const dll of ['xinput1_4.dll', 'xinput1_3.dll', 'xinput9_1_0.dll']) {
  try {
    const lib = koffi.load(dll);
    const GAMEPAD = koffi.struct('XGAMEPAD', { wButtons: 'uint16', bLeftTrigger: 'uint8', bRightTrigger: 'uint8', sThumbLX: 'int16', sThumbLY: 'int16', sThumbRX: 'int16', sThumbRY: 'int16' });
    const STATE = koffi.struct('XSTATE', { dwPacketNumber: 'uint32', Gamepad: GAMEPAD });
    XInputGetState = lib.func('__stdcall', 'XInputGetState', 'uint32', ['uint32', koffi.out(koffi.pointer(STATE))]);
    break;
  } catch { /* try next */ }
}
try { koffi.load('winmm.dll').func('__stdcall', 'timeBeginPeriod', 'uint32', ['uint32'])(1); } catch {}

const BITS = { Up: 0x1, Down: 0x2, Left: 0x4, Right: 0x8, Start: 0x10, Back: 0x20, LS: 0x40, RS: 0x80, LB: 0x100, RB: 0x200, A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000 };
const prev = [0, 0, 0, 0].map(() => ({ down: new Set(), packet: -1, connected: false }));
let samples = 0, packets = 0, lastReport = performance.now(), gaps = [], lastPacketT = 0;

function poll() {
  const thr = ctl[1] || 30;
  for (let i = 0; i < 4; i++) {
    const p = prev[i];
    // XInputGetState on an empty slot is slow, so only re-check empty slots once a second
    if (!p.connected) { const t = performance.now(); if (t - (p.checked || 0) < 1000) continue; p.checked = t; }
    const st = {};
    const r = XInputGetState(i, st);
    if (r !== 0) { if (p.connected) { p.connected = false; for (const n of p.down) parentPort.postMessage({ pad: i, name: n, down: false }); p.down = new Set(); parentPort.postMessage({ pad: i, connected: false }); } continue; }
    if (!p.connected) { p.connected = true; parentPort.postMessage({ pad: i, connected: true }); }
    if (st.dwPacketNumber === p.packet) continue;
    p.packet = st.dwPacketNumber; packets++;
    const now = performance.now(); if (lastPacketT) gaps.push(now - lastPacketT); lastPacketT = now;
    const g = st.Gamepad, cur = new Set();
    for (const [n, b] of Object.entries(BITS)) if (g.wButtons & b) cur.add('Pad' + n);
    if (g.bLeftTrigger > thr) cur.add('PadLT');
    if (g.bRightTrigger > thr) cur.add('PadRT');
    for (const n of cur) if (!p.down.has(n)) parentPort.postMessage({ pad: i, name: n, down: true });
    for (const n of p.down) if (!cur.has(n)) parentPort.postMessage({ pad: i, name: n, down: false });
    p.down = cur;
  }
}

if (!XInputGetState) parentPort.postMessage({ error: 'XInput not available' });
else {
  let next = performance.now();
  while (!ctl[2]) {
    poll(); samples++;
    const idle = !prev.some(p => p.connected);
    if (idle) { Atomics.wait(ctl, 3, 0, 250); next = performance.now(); } // no controller: don't burn a CPU core
    const period = 1000 / (ctl[0] || 1000);
    next += period;
    const now = performance.now();
    if (next < now - 50) next = now; // fell behind; resync
    const rem = next - performance.now();
    if (rem > 1.6) Atomics.wait(ctl, 3, 0, rem - 1.2);
    while (performance.now() < next) { /* spin for sub-ms accuracy */ }
    if (now - lastReport >= 1000) {
      const dt = (now - lastReport) / 1000;
      const avg = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
      parentPort.postMessage({ stats: { hz: idle ? 0 : Math.round(samples / dt), packets: Math.round(packets / dt), avgGap: avg, connected: prev.map(p => p.connected) } });
      samples = 0; packets = 0; gaps = []; lastReport = now;
    }
  }
}
