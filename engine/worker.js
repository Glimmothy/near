// Macro runner thread. One sequence at a time; main keeps a pool of these.
// ctrl[0]: 0 = run, 1 = finish this cycle then stop (release / toggle off), 2 = abort now (F10)
const { parentPort, workerData } = require('worker_threads');
const { performance } = require('perf_hooks');
const koffi = require('koffi');
const { VK, EXTENDED, kind } = require('./keys');

const ctrl = new Int32Array(workerData.sab);
const NEAR_TAG = 0x4e454152; // "NEAR" in dwExtraInfo – lets us recognise our own injected input

const user32 = koffi.load('user32.dll');
const winmm = koffi.load('winmm.dll');
const MOUSEINPUT = koffi.struct('MOUSEINPUT', { dx: 'int32', dy: 'int32', mouseData: 'uint32', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
const KEYBDINPUT = koffi.struct('KEYBDINPUT', { wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
const HARDWAREINPUT = koffi.struct('HARDWAREINPUT', { uMsg: 'uint32', wParamL: 'uint16', wParamH: 'uint16' });
const INPUT_U = koffi.union('INPUT_U', { mi: MOUSEINPUT, ki: KEYBDINPUT, hi: HARDWAREINPUT });
const INPUT = koffi.struct('INPUT', { type: 'uint32', u: INPUT_U });
const SendInput = user32.func('__stdcall', 'SendInput', 'uint32', ['uint32', koffi.pointer(INPUT), 'int']);
const MapVirtualKeyW = user32.func('__stdcall', 'MapVirtualKeyW', 'uint32', ['uint32', 'uint32']);
const timeBeginPeriod = winmm.func('__stdcall', 'timeBeginPeriod', 'uint32', ['uint32']);
timeBeginPeriod(1);
const SIZE = koffi.sizeof(INPUT);

const KEYUP = 0x2, SCANCODE = 0x8, EXT = 0x1;
const MB = {
  Mouse1: [0x2, 0x4, 0], Mouse2: [0x8, 0x10, 0], Mouse3: [0x20, 0x40, 0],
  Mouse4: [0x80, 0x100, 1], Mouse5: [0x80, 0x100, 2]
};
const held = new Set();

function key(name, up) {
  const vk = VK[name]; if (vk === undefined) return;
  const scan = MapVirtualKeyW(vk, 0);
  let flags = SCANCODE | (EXTENDED.has(name) ? EXT : 0) | (up ? KEYUP : 0);
  SendInput(1, [{ type: 1, u: { ki: { wVk: 0, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: NEAR_TAG } } }], SIZE);
}
function mouse(flags, data = 0, dx = 0, dy = 0) {
  SendInput(1, [{ type: 0, u: { mi: { dx, dy, mouseData: data >>> 0, dwFlags: flags, time: 0, dwExtraInfo: NEAR_TAG } } }], SIZE);
}
function press(name, up) {
  if (name === 'WheelUp' || name === 'WheelDown') { if (!up) mouse(0x800, name === 'WheelUp' ? 120 : -120); return; }
  if (kind(name) === 'mouse') { const b = MB[name]; mouse(up ? b[1] : b[0], b[2]); }
  else key(name, up);
  if (up) held.delete(name); else held.add(name);
}

// precise, interruptible sleep. `stopOn` = lowest ctrl value that interrupts.
function sleep(ms, stopOn = 2) {
  const end = performance.now() + ms;
  for (;;) {
    const v = Atomics.load(ctrl, 0);
    if (v >= stopOn) return false;
    const rem = end - performance.now();
    if (rem <= 0) return true;
    if (rem > 1.6) Atomics.wait(ctrl, 0, v, rem - 1.2);
  }
}

function exec(steps) {
  for (const s of steps) {
    if (Atomics.load(ctrl, 0) >= 2) return false;
    if (s.t === 'delay') { if (!sleep(s.ms)) return false; continue; }
    if (s.t === 'move') { mouse(0x1, 0, s.dx | 0, s.dy | 0); continue; }
    if (s.t === 'press') {
      if (kind(s.input) === 'pad') continue; // pad output needs a virtual controller driver
      if (s.action === 'down') press(s.input, false);
      else if (s.action === 'up') press(s.input, true);
      else { press(s.input, false); sleep(s.hold ?? 5); press(s.input, true); }
    }
  }
  return true;
}

parentPort.on('message', (job) => {
  const { steps, mode, gap = 0, releaseSteps = [] } = job;
  let ok = true;
  if (mode === 'sustain') { // run once, keep holding until released
    ok = exec(steps);
    while (ok && Atomics.load(ctrl, 0) === 0) Atomics.wait(ctrl, 0, 0, 50);
  } else do {
    ok = exec(steps);
    if (!ok || mode === 'once') break;
    if (!sleep(gap, 1)) break;
  } while (Atomics.load(ctrl, 0) === 0);
  if (Atomics.load(ctrl, 0) < 2 && releaseSteps.length) exec(releaseSteps);
  for (const n of [...held]) press(n, true); // never leave keys stuck
  parentPort.postMessage({ done: job.runId });
});
parentPort.postMessage({ ready: true });
