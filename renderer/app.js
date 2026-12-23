/* NEAR renderer */
const P = window.NearPresets;
const I = (n) => window.ICONS[n] || '';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clone = (o) => JSON.parse(JSON.stringify(o));

const S = {
  cfg: null, view: 'bindings', live: [], running: [], hot: new Set(), stats: null,
  bind: { device: 'ps', sel: null },
  fort: { cur: 'doubleEdit', out: 'keyboard' },
  mouse: { sel: null, tab: 'perf', name: 'Mouse', devices: [] },
  samplingHist: [], prevRate: 0, onStats: null
};

// ---------- labels ----------
const PS = { PadA: '✕', PadB: '○', PadX: '□', PadY: '△', PadLB: 'L1', PadRB: 'R1', PadLT: 'L2', PadRT: 'R2', PadBack: 'Share', PadStart: 'Options', PadLS: 'L3', PadRS: 'R3', PadUp: 'Up', PadDown: 'Down', PadLeft: 'Left', PadRight: 'Right' };
const PS_NAME = { PadA: 'Cross', PadB: 'Circle', PadX: 'Square', PadY: 'Triangle' };
const XB = { PadA: 'A', PadB: 'B', PadX: 'X', PadY: 'Y', PadLB: 'LB', PadRB: 'RB', PadLT: 'LT', PadRT: 'RT', PadBack: 'View', PadStart: 'Menu', PadLS: 'LS', PadRS: 'RS', PadUp: 'D-pad up', PadDown: 'D-pad down', PadLeft: 'D-pad left', PadRight: 'D-pad right' };
const KL = { Mouse1: 'Left click', Mouse2: 'Right click', Mouse3: 'Middle click', Mouse4: 'Mouse 4', Mouse5: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Escape: 'Esc', Backspace: '⌫', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', CapsLock: 'Caps', ShiftRight: 'Shift', CtrlRight: 'Ctrl', AltRight: 'Alt', Meta: 'Win', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
function label(n, style) {
  if (!n) return '—';
  if (n.startsWith('Pad')) return (style === 'xbox' ? XB : PS)[n] || n;
  return KL[n] || n;
}
const longLabel = (n, style) => n?.startsWith('Pad') ? (style === 'xbox' ? XB[n] : (PS_NAME[n] || PS[n])) : label(n);

// ---------- toast / capture ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
let pendingCapture = null;
function capture(cb, el) {
  cancelCapture();
  pendingCapture = { cb, el, prev: el.innerHTML };
  el.classList.add('capturing'); el.textContent = 'Press any input…';
  near.capture();
}
function endCapture() {
  const p = pendingCapture; pendingCapture = null;
  if (p) { p.el.classList.remove('capturing'); p.el.innerHTML = p.prev; }
  return p;
}
function cancelCapture() { if (endCapture()) near.cancelCapture(); }
near.onCaptured((name) => {
  const p = endCapture();
  if (p && name !== 'Escape') p.cb(name);
});

async function save(patch) { Object.assign(S.cfg, patch); await near.save(patch); }

// ---------- shared: sequence editor ----------
function stepMs(steps) { return steps.reduce((a, s) => a + (s.t === 'delay' ? s.ms : s.t === 'press' && s.action === 'tap' ? (s.hold ?? 5) : 0), 0); }
function seqEditor(root, steps, onChange) {
  root.innerHTML = '';
  const list = h(`<div class="seq"></div>`);
  const adders = h(`<div class="adders">
      <button data-a="key">${I('key')}Key</button>
      <button data-a="mouse">${I('mouse')}Mouse</button>
      <button data-a="pad" disabled title="Controller output needs a virtual controller driver (ViGEmBus). Controllers work as triggers.">${I('pad')}Pad</button>
      <button data-a="delay">${I('clock')}Delay</button></div>`);
  root.append(list, adders);
  const changed = () => { draw(); onChange(steps); };
  function draw() {
    list.innerHTML = '';
    list.classList.toggle('empty', !steps.length);
    if (!steps.length) { list.append(h(`<div><div class="plus" style="margin:0 auto 6px">${I('plus')}</div><div style="font-weight:600;color:#ddd">Add your first action</div><div class="note" style="margin-top:4px">Use the controls below to build a sequence.</div></div>`)); return; }
    steps.forEach((s, i) => {
      let body = '';
      if (s.t === 'press') {
        const isMouse = /^(Mouse|Wheel)/.test(s.input);
        body = `<div class="ic">${I(isMouse ? 'mouse' : 'key')}</div><div class="nm">${label(s.input)}</div>
          <select data-f="action">${['tap', 'down', 'up'].map(a => `<option ${s.action === a ? 'selected' : ''}>${a}</option>`).join('')}</select>
          ${s.action === 'tap' ? `<input class="num" data-f="hold" type="number" min="0" max="5000" value="${s.hold ?? 5}"><span class="u">ms</span>` : ''}`;
      } else if (s.t === 'delay') {
        body = `<div class="ic">${I('clock')}</div><div class="nm">Delay</div><input class="num" data-f="ms" type="number" min="0" max="60000" value="${s.ms}"><span class="u">ms</span>`;
      } else if (s.t === 'move') {
        body = `<div class="ic">${I('move')}</div><div class="nm">Move</div><span class="u">x</span><input class="num" data-f="dx" type="number" value="${s.dx}"><span class="u">y</span><input class="num" data-f="dy" type="number" value="${s.dy}">`;
      }
      const row = h(`<div class="step">${body}<div class="x"><button data-m="up">${I('up')}</button><button data-m="down">${I('down')}</button><button data-m="del">${I('x')}</button></div></div>`);
      row.addEventListener('change', (e) => {
        const f = e.target.dataset.f; if (!f) return;
        s[f] = f === 'action' ? e.target.value : Number(e.target.value) || 0;
        if (f === 'action') draw();
        onChange(steps);
      });
      row.querySelector('.x').addEventListener('click', (e) => {
        const m = e.target.closest('button')?.dataset.m; if (!m) return;
        if (m === 'del') steps.splice(i, 1);
        if (m === 'up' && i > 0) [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
        if (m === 'down' && i < steps.length - 1) [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]];
        changed();
      });
      list.append(row);
    });
    list.scrollTop = list.scrollHeight;
  }
  adders.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'delay') { steps.push({ t: 'delay', ms: 10 }); changed(); }
    if (a === 'key') capture((n) => { steps.push({ t: 'press', input: n, action: 'tap', hold: 5 }); changed(); }, b);
    if (a === 'mouse') {
      const opts = [['Mouse1', 'Left click'], ['Mouse2', 'Right click'], ['Mouse3', 'Middle click'], ['Mouse4', 'Mouse 4'], ['Mouse5', 'Mouse 5'], ['WheelUp', 'Wheel up'], ['WheelDown', 'Wheel down'], ['move', 'Move cursor']];
      popMenu(b, opts, (v) => { steps.push(v === 'move' ? { t: 'move', dx: 0, dy: 0 } : { t: 'press', input: v, action: 'tap', hold: 5 }); changed(); });
    }
  });
  draw();
}
function popMenu(anchor, opts, cb) {
  document.querySelector('.menu')?.remove();
  const r = anchor.getBoundingClientRect();
  const m = h(`<div class="menu">${opts.map(([v, l]) => `<button data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`);
  document.body.append(m);
  m.style.left = Math.min(r.left, innerWidth - 180) + 'px';
  const above = r.top - m.offsetHeight - 6;
  m.style.top = (above < 8 ? r.bottom + 6 : above) + 'px';
  m.addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) { m.remove(); cb(v); } });
  setTimeout(() => document.addEventListener('click', () => m.remove(), { once: true }), 0);
}

// ---------- shared: macro editor (right panel) ----------
function macroEditor(root, trigger, style, onSaved) {
  const existing = trigger && S.cfg.bindings[trigger];
  const d = existing ? clone(existing) : { name: trigger ? `${longLabel(trigger, style)} macro` : '', playback: 'once', repeatGap: 0, steps: [] };
  root.innerHTML = `
    <div class="row between"><h2>Macro editor</h2>${trigger ? `<div class="badge-key">${label(trigger, style)}</div>` : ''}</div>
    <div style="margin-top:16px"><div class="lbl">Macro name</div><input class="field" id="me-name" style="margin-top:8px" value="${esc(d.name)}" ${trigger ? '' : 'disabled'} placeholder="Select a button first"></div>
    <div class="grid2" style="margin-top:14px">
      <div><div class="lbl">Playback</div><select class="field" id="me-pb" style="margin-top:8px" ${trigger ? '' : 'disabled'}>
        ${[['once', 'Once'], ['hold', 'Repeat while held'], ['toggle', 'Toggle repeat']].map(([v, l]) => `<option value="${v}" ${d.playback === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><div class="lbl">Repeat gap</div><div class="row" style="margin-top:8px"><input class="field" id="me-gap" type="number" min="0" value="${d.repeatGap}" ${d.playback === 'once' ? 'disabled' : ''}><span class="note">ms</span></div></div>
    </div>
    <div class="row between" style="margin:16px 0 8px"><div class="lbl">Sequence</div><div class="note" id="me-tot"></div></div>
    <div id="me-seq" class="col" style="flex:1;min-height:0;gap:10px"></div>
    <div class="row" style="margin-top:12px"><button class="icon-btn" id="me-del" title="Delete binding">${I('trash')}</button><button class="btn primary" id="me-save" style="flex:1" disabled>Save binding</button></div>`;
  const tot = () => { $('#me-tot', root).textContent = `${stepMs(d.steps)} ms · ${d.steps.length} steps`; $('#me-save', root).disabled = !trigger || !d.steps.length; };
  if (trigger) seqEditor($('#me-seq', root), d.steps, tot);
  else $('#me-seq', root).innerHTML = `<div class="seq empty"><div class="note">Select a button to edit its macro.</div></div>`;
  tot();
  $('#me-name', root).oninput = (e) => d.name = e.target.value;
  $('#me-pb', root).onchange = (e) => { d.playback = e.target.value; $('#me-gap', root).disabled = d.playback === 'once'; };
  $('#me-gap', root).oninput = (e) => d.repeatGap = Number(e.target.value) || 0;
  $('#me-save', root).onclick = async () => {
    const bindings = { ...S.cfg.bindings, [trigger]: d }; await save({ bindings });
    toast(S.cfg.macrosEnabled ? 'Binding saved' : 'Binding saved — enable macros to use it'); onSaved?.();
  };
  $('#me-del', root).onclick = async () => {
    if (!trigger || !S.cfg.bindings[trigger]) return;
    const bindings = { ...S.cfg.bindings }; delete bindings[trigger]; await save({ bindings }); toast('Binding removed'); onSaved?.();
  };
}

// ---------- controller drawings ----------
// Original NEAR controller designs: "Sym" (PlayStation tab, symmetric sticks) and "Off" (Xbox tab, offset sticks)
function controllerSVG(type) {
  const sym = type === 'ps';
  const style = sym ? 'ps' : 'xbox';
  const body = sym
    ? 'M120 72L208 60L312 60L400 72Q440 78 458 106L496 228Q508 272 478 296Q452 314 424 290L372 238Q360 226 344 226L176 226Q160 226 148 238L96 290Q68 314 42 296Q12 272 24 228L62 106Q80 78 120 72Z'
    : 'M150 64Q260 42 370 64Q430 72 458 112Q500 192 490 260Q484 302 450 302Q420 302 400 264L384 238Q374 226 356 226L164 226Q146 226 136 238L120 264Q100 302 70 302Q36 302 30 260Q20 192 62 112Q90 72 150 64Z';
  const gripL = sym ? 'M40 230L70 120L120 140L100 270Q70 300 46 286Q28 270 40 230Z' : 'M40 250Q36 190 66 130L118 150L112 250Q98 290 70 290Q44 288 40 250Z';
  const gripR = sym ? 'M480 230L450 120L400 140L420 270Q450 300 474 286Q492 270 480 230Z' : 'M480 250Q484 190 454 130L402 150L408 250Q422 290 450 290Q476 288 480 250Z';
  const tip = (k) => `<title>${longLabel(k, style)}</title>`;
  const well = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#080808" stroke="#1f1f1f" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="${r - 2}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3"/>`;
  const face = (k, x, y) => `<g class="hit" data-k="${k}">${tip(k)}<circle class="cap" cx="${x}" cy="${y}" r="12.5" fill="url(#btn)" stroke="#3a3a3a" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="4" fill="none" stroke="#5a5a5a" stroke-width="1.2" pointer-events="none"/></g>`;
  const faces = (x, y) => well(x, y, 46) + face('PadY', x, y - 25) + face('PadX', x - 25, y) + face('PadB', x + 25, y) + face('PadA', x, y + 25);
  const stick = (k, x, y) => `${well(x, y, 34)}<g class="hit" data-k="${k}">${tip(k)}<circle class="cap" cx="${x}" cy="${y}" r="23" fill="url(#stick)" stroke="#3a3a3a" stroke-width="1.2"/>
    <circle cx="${x}" cy="${y}" r="20" fill="none" stroke="#2b2b2b" stroke-width="3" stroke-dasharray="1.6 2.4" pointer-events="none"/><circle cx="${x}" cy="${y}" r="13" fill="url(#dish)" pointer-events="none"/></g>`;
  const dpad = (x, y) => {
    // four separate chevron petals
    const petal = (k, rot) => `<g class="hit" data-k="${k}" transform="rotate(${rot} ${x} ${y})">${tip(k)}<path class="cap" d="M${x - 9} ${y - 33}L${x + 9} ${y - 33}Q${x + 12} ${y - 33} ${x + 12} ${y - 30}L${x + 12} ${y - 17}L${x} ${y - 7}L${x - 12} ${y - 17}L${x - 12} ${y - 30}Q${x - 12} ${y - 33} ${x - 9} ${y - 33}Z" fill="url(#btn)" stroke="#3a3a3a" stroke-width="1.2"/></g>`;
    return well(x, y, 44) + petal('PadUp', 0) + petal('PadRight', 90) + petal('PadDown', 180) + petal('PadLeft', 270);
  };
  const pill = (k, x, y) => `<g class="hit" data-k="${k}">${tip(k)}<rect class="cap" x="${x - 11}" y="${y - 4.5}" width="22" height="9" rx="4.5" fill="url(#btn)" stroke="#3a3a3a"/></g>`;
  const bumper = (k, d) => `<g class="hit" data-k="${k}">${tip(k)}<path class="cap" d="${d}" fill="url(#bump)" stroke="#2f2f2f" stroke-width="1.2"/></g>`;
  const logo = (x, y, w) => `<image href="logo.svg" x="${x - w / 2}" y="${y - w / 2}" width="${w}" height="${w}"/>`;
  const defs = `<defs>
    <linearGradient id="bodyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262626"/><stop offset=".5" stop-color="#131313"/><stop offset="1" stop-color="#070707"/></linearGradient>
    <linearGradient id="bump" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c2c"/><stop offset="1" stop-color="#101010"/></linearGradient>
    <radialGradient id="btn" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#303030"/><stop offset="1" stop-color="#111"/></radialGradient>
    <radialGradient id="stick" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#2e2e2e"/><stop offset="1" stop-color="#0c0c0c"/></radialGradient>
    <radialGradient id="dish" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#1c1c1c"/><stop offset="1" stop-color="#0a0a0a"/></radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".09"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <pattern id="knurl" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#0d0d0d"/><rect width="2.2" height="6" fill="#1b1b1b"/></pattern>
    <filter id="glow" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="3"/></filter></defs>`;
  let inner;
  if (sym) {
    inner = `${bumper('PadLB', 'M84 84Q96 64 122 60L200 50L204 60L120 72Q96 76 84 84Z')}${bumper('PadRB', 'M436 84Q424 64 398 60L320 50L316 60L400 72Q424 76 436 84Z')}
      <path d="${body}" fill="url(#bodyg)" stroke="#2e2e2e" stroke-width="1.5"/>
      <path d="${gripL}" fill="url(#knurl)" opacity=".9"/><path d="${gripR}" fill="url(#knurl)" opacity=".9"/>
      <path d="${body}" fill="url(#sheen)"/>
      <path d="M214 74L306 74L296 132L224 132Z" fill="#0b0b0b" stroke="#232323"/>${logo(260, 103, 50)}
      <rect x="222" y="146" width="76" height="3" rx="1.5" fill="#fff" opacity=".85"/><rect x="222" y="146" width="76" height="3" rx="1.5" fill="#fff" filter="url(#glow)" opacity=".7"/>
      ${pill('PadBack', 196, 92)}${pill('PadStart', 324, 92)}
      ${dpad(138, 130)}${faces(382, 130)}${stick('PadLS', 205, 192)}${stick('PadRS', 315, 192)}`;
  } else {
    inner = `${bumper('PadLB', 'M70 104Q92 66 148 60L206 54L208 62L150 70Q100 78 70 104Z')}${bumper('PadRB', 'M450 104Q428 66 372 60L314 54L312 62L370 70Q420 78 450 104Z')}
      <path d="${body}" fill="url(#bodyg)" stroke="#2e2e2e" stroke-width="1.5"/>
      <path d="${gripL}" fill="url(#knurl)" opacity=".9"/><path d="${gripR}" fill="url(#knurl)" opacity=".9"/>
      <path d="${body}" fill="url(#sheen)"/>
      <path d="M260 66L292 92L260 118L228 92Z" fill="#0b0b0b" stroke="#2a2a2a"/>${logo(260, 92, 32)}
      <path d="M236 140L284 140" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/><path d="M236 140L284 140" stroke="#fff" stroke-width="3" filter="url(#glow)" opacity=".6"/>
      ${pill('PadBack', 226, 120)}${pill('PadStart', 294, 120)}
      ${stick('PadLS', 150, 124)}${dpad(210, 188)}${stick('PadRS', 314, 188)}${faces(372, 124)}`;
  }
  return `<svg class="ctrl" viewBox="0 0 520 330">${defs}${inner}</svg>`;
}

const KB_ROWS = [
  [['Escape', 1], ['_', .5], ['F1'], ['F2'], ['F3'], ['F4'], ['_', .5], ['F5'], ['F6'], ['F7'], ['F8'], ['_', .5], ['F9'], ['F10'], ['F11'], ['F12'], ['Delete', 1]],
  [['Backquote'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['Minus'], ['Equal'], ['Backspace', 2]],
  [['Tab', 1.5], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P'], ['BracketLeft'], ['BracketRight'], ['Backslash', 1.5]],
  [['CapsLock', 1.75], ['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], ['Semicolon'], ['Quote'], ['Enter', 2.25]],
  [['Shift', 2.25], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M'], ['Comma'], ['Period'], ['Slash'], ['ShiftRight', 2.75]],
  [['Ctrl', 1.5], ['Meta', 1.25], ['Alt', 1.25], ['Space', 6.25], ['AltRight', 1.25], ['ArrowLeft', 1.25], ['ArrowDown', 1.25], ['CtrlRight', 1.5]]
];
function keyboardHTML() {
  return `<div class="kb">${KB_ROWS.map(r => `<div class="r">${r.map(([k, w = 1]) => k === '_' ? `<span class="sp" style="flex:${w} 1 0"></span>` : `<button data-k="${k}" style="flex:${w} 1 0">${label(k)}</button>`).join('')}</div>`).join('')}</div>`;
}


// ---------- custom device images (your own renders/photos) with clickable hotspots ----------
const HS_DEFAULT = (() => {
  const c = (pts, w, hh) => Object.fromEntries(Object.entries(pts).map(([k, [x, y]]) => [k, [+(x / w * 100).toFixed(1), +(y / hh * 100).toFixed(1)]]));
  return {
    ps: c({ PadY: [380, 101], PadX: [353, 128], PadB: [407, 128], PadA: [380, 155], PadUp: [140, 106], PadDown: [140, 150], PadLeft: [118, 128], PadRight: [162, 128], PadLS: [205, 190], PadRS: [315, 190], PadBack: [175, 78], PadStart: [345, 78], PadLB: [130, 40], PadRB: [390, 40], PadLT: [110, 20], PadRT: [410, 20] }, 520, 330),
    xbox: c({ PadY: [372, 96], PadX: [346, 122], PadB: [398, 122], PadA: [372, 148], PadUp: [208, 168], PadDown: [208, 212], PadLeft: [186, 190], PadRight: [230, 190], PadLS: [150, 126], PadRS: [316, 190], PadBack: [224, 128], PadStart: [296, 128], PadLB: [130, 45], PadRB: [390, 45], PadLT: [115, 22], PadRT: [405, 22] }, 520, 330),
    mouse: c({ Mouse1: [45, 60], Mouse2: [115, 60], Mouse3: [80, 54], WheelUp: [80, 38], WheelDown: [80, 72], Mouse5: [12, 132], Mouse4: [12, 164] }, 160, 260)
  };
})();
const S_EDIT = { on: false };
function hotspots(dev) { return Object.assign({}, HS_DEFAULT[dev], (S.cfg.hotspots || {})[dev]); }
function imageStageHTML(dev, style) {
  const hs = hotspots(dev);
  return `<div class="imgframe ${S_EDIT.on ? 'editing' : ''}" data-dev="${dev}"><img src="${S.cfg.images[dev]}" draggable="false">
    ${Object.entries(hs).map(([k, [x, y]]) => `<button class="hs" data-k="${k}" style="left:${x}%;top:${y}%"><span>${label(k, style)}</span></button>`).join('')}</div>`;
}
function wireImageStage(root) {
  const fr = $('.imgframe', root); if (!fr || !S_EDIT.on) return;
  const dev = fr.dataset.dev;
  fr.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.hs'); if (!b) return;
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    const r = fr.getBoundingClientRect();
    const move = (ev) => { b.style.left = Math.max(0, Math.min(100, (ev.clientX - r.left) / r.width * 100)).toFixed(1) + '%'; b.style.top = Math.max(0, Math.min(100, (ev.clientY - r.top) / r.height * 100)).toFixed(1) + '%'; };
    const up = async () => {
      b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', up);
      const all = Object.assign({}, S.cfg.hotspots || {}); all[dev] = Object.assign({}, all[dev], { [b.dataset.k]: [parseFloat(b.style.left), parseFloat(b.style.top)] });
      await save({ hotspots: all });
    };
    b.addEventListener('pointermove', move); b.addEventListener('pointerup', up);
  });
}
function imageTools(dev) {
  const has = !!(S.cfg.images || {})[dev];
  return `<button class="btn sm" data-img="pick" data-dev="${dev}">${I('plus')}${has ? 'Change image' : 'Custom image'}</button>
    ${has ? `<button class="btn sm ${S_EDIT.on ? 'primary' : ''}" data-img="edit">${S_EDIT.on ? 'Done placing' : 'Place buttons'}</button><button class="icon-btn" data-img="clear" data-dev="${dev}" title="Use the built-in drawing">${I('trash')}</button>` : ''}`;
}
function pickImage(dev) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp';
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => { await save({ images: Object.assign({}, S.cfg.images, { [dev]: rd.result }) }); S_EDIT.on = true; render(); toast('Drag each button onto your image, then click Done placing'); };
    rd.readAsDataURL(f);
  };
  inp.click();
}
async function onImageTool(e) {
  const b = e.target.closest('[data-img]'); if (!b) return false;
  const a = b.dataset.img, dev = b.dataset.dev;
  if (a === 'pick') pickImage(dev);
  if (a === 'edit') { S_EDIT.on = !S_EDIT.on; render(); }
  if (a === 'clear') { const im = Object.assign({}, S.cfg.images); delete im[dev]; S_EDIT.on = false; await save({ images: im }); render(); }
  return true;
}

// ---------- footer shared ----------
function presetCount() { return Object.values(S.cfg.presets).filter(p => p.selected).length; }
function macroFooter() {
  const on = S.cfg.macrosEnabled;
  return `<div class="footer"><div><b>${S.paused ? 'Macros paused' : on ? 'Macros enabled' : 'Macros disabled'}</b><span class="note">${presetCount()} Fortnite selected · ${label(S.cfg.toggleKey || 'F9')} on/off · F10 to stop</span></div>
    <div class="spacer"></div><button class="icon-btn" data-act="help" title="Help">${I('help')}</button><button class="icon-btn" data-act="stop" title="Stop running macros">${I('lock')}</button>
    <button class="btn ${on ? '' : 'primary'}" data-act="toggleMacros">${on ? 'Disable macros' : 'Enable macros'}</button></div>`;
}
function wireFooterOnce(root) {
  root.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'toggleMacros') { await near.enableMacros(!S.cfg.macrosEnabled); S.cfg.macrosEnabled = !S.cfg.macrosEnabled; render(); toast(S.cfg.macrosEnabled ? 'Macros enabled' : 'Macros disabled'); }
    if (a === 'stop') { near.stop(); toast('Stopped running macros'); }
    if (a === 'help') toast('Pick a button, build a sequence, save, then enable macros. F10 stops everything.');
  });
}

// ================= VIEWS =================
function viewBindings(v) {
  const b = S.bind; const n = Object.keys(S.cfg.bindings).length;
  v.innerHTML = `
  <section class="card grow">
    <div class="pad" style="padding-bottom:10px">
      <div class="row between"><div class="wordmark">NEAR</div><div class="status" id="dev-status"><i></i><span>Not connected</span></div></div>
      <div class="seg" style="margin-top:16px" id="devseg">
        <button data-d="ps" class="${b.device === 'ps' ? 'on' : ''}">${I('ps')}PlayStation</button>
        <button data-d="xbox" class="${b.device === 'xbox' ? 'on' : ''}">${I('xbox')}Xbox</button>
        <button data-d="kb" class="${b.device === 'kb' ? 'on' : ''}">${I('keyboard')}Keyboard</button></div>
    </div>
    <div class="stage" id="stage"></div>
    <div class="pad" style="padding-top:0"><div class="bottombar"><span style="width:14px;height:14px;color:#777">${I('gear')}</span><span class="note">Select a button to edit its macro.</span><div class="spacer"></div>
      ${b.device === 'kb' ? '' : imageTools(b.device)}<button class="btn sm" id="settrig">Set trigger</button><span class="pill">${n} binding${n === 1 ? '' : 's'}</span></div></div>
    ${macroFooter()}
  </section>
  <section class="card side pad" id="editor"></section>`;
  const style = b.device === 'xbox' ? 'xbox' : 'ps';
  const stage = $('#stage', v);
  if (b.device === 'kb') stage.innerHTML = keyboardHTML();
  else {
    const sh = b.device === 'ps' ? [['PadLT', 'L2'], ['PadLB', 'L1'], ['PadRB', 'R1'], ['PadRT', 'R2']] : [['PadLT', 'LT'], ['PadLB', 'LB'], ['PadRB', 'RB'], ['PadRT', 'RT']];
    stage.innerHTML = `<div class="shoulders"><div class="grp">${sh.slice(0, 2).map(([k, l]) => `<button class="sbtn" data-k="${k}">${l}</button>`).join('')}</div><div class="gap"></div><div class="grp r">${sh.slice(2).map(([k, l]) => `<button class="sbtn" data-k="${k}">${l}</button>`).join('')}</div></div>${(S.cfg.images || {})[b.device] ? imageStageHTML(b.device, style) : controllerSVG(b.device)}`;
    wireImageStage(stage);
  }
  const mark = () => $$('[data-k]', stage).forEach(el => { const k = el.dataset.k; el.classList.toggle('sel', k === b.sel); el.classList.toggle('bound', !!S.cfg.bindings[k]); });
  mark();
  v.querySelector('.bottombar').addEventListener('click', onImageTool);
  stage.addEventListener('click', (e) => { if (S_EDIT.on && e.target.closest('.hs')) return; const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; b.sel = k; mark(); macroEditor($('#editor', v), k, style, render); });
  $('#devseg', v).onclick = (e) => { const d = e.target.closest('button')?.dataset.d; if (d) { b.device = d; b.sel = null; render(); } };
  $('#settrig', v).onclick = (e) => capture((nm) => {
    b.sel = nm; if (nm.startsWith('Pad') && b.device === 'kb') b.device = 'xbox';
    else if (!nm.startsWith('Pad') && !/^(Mouse|Wheel)/.test(nm)) b.device = 'kb';
    render();
  }, e.currentTarget);
  macroEditor($('#editor', v), b.sel, style, render);
  S.onStats = (st) => {
    const el = $('#dev-status', v); if (!el) return;
    const pad = st.padConnected?.some(Boolean);
    const ok = b.device === 'kb' ? true : pad;
    el.classList.toggle('ok', ok);
    el.querySelector('span').textContent = b.device === 'kb' ? 'Keyboard ready' : pad ? 'Controller connected' : 'Not connected';
  };
}

function viewFortnite(v) {
  const f = S.fort, cfg = S.cfg;
  const def = P.PRESETS.find(p => p.id === f.cur), ps = cfg.presets[f.cur];
  const running = S.live.length > 0;
  const sel = P.PRESETS.filter(p => cfg.presets[p.id].selected);
  v.innerHTML = `
  <section class="card plist pad">
    <h1>Fortnite</h1><div class="sub">Presets</div>
    <div class="pitems">${P.PRESETS.map(p => {
      const st = cfg.presets[p.id]; const live = S.live.includes(p.id);
      return `<div class="pitem ${p.id === f.cur ? 'cur' : ''}" data-id="${p.id}">${I(p.icon)}<span>${p.name}</span><span class="end">${live ? 'LIVE' : ''}${st.selected && !running ? `<span class="chk">${I('check')}</span>` : ''}</span></div>`;
    }).join('')}</div>
    <div class="pfoot"><div class="st">${S.paused ? `<b>Paused</b> · ${label(cfg.toggleKey || 'F9')} to resume` : running ? `<b>Listening</b> · ${label(cfg.toggleKey || 'F9')} pauses · F10 stops all` : `<b>Stopped</b> · ${sel.length} selected`}</div>
      <button class="btn ${running ? '' : 'primary'} wide" id="startsel">${running ? 'Stop macros · F10' : 'Start selected macros'}</button></div>
  </section>
  <section class="card grow pad" style="overflow:auto">
    <div class="row between"><div><h1>${def.name}</h1><div class="sub">${def.desc}</div></div>
      <div class="row"><span class="note" style="color:#bbb">Include in playback</span><button class="toggle ${ps.selected ? 'on' : ''}" role="switch" aria-checked="${!!ps.selected}" id="incl"></button></div></div>
    <div class="box" style="margin-top:18px">
      <div class="row between"><div class="lbl">Game actions — what Near sends</div></div>
      <div class="row" style="margin-top:10px"><div class="seg grow">
        <button class="on">Keyboard</button><button disabled title="Controller output needs a virtual controller driver">PlayStation</button><button disabled title="Controller output needs a virtual controller driver">Xbox</button></div>
        <button class="btn" data-go="input">${I('grid')}All binds</button></div>
      <div class="note" style="margin:10px 0">Choose the keys or mouse buttons your game uses. Any device can trigger them.</div>
      <div class="action-grid">${def.actions.map(a => `<div><div class="lbl">${P.ACTION_LABEL[a]}</div><button class="field keyfield" data-bind="${a}">${label(cfg.binds[a])}</button></div>`).join('')}</div>
    </div>
${f.cur === 'instantBuild' ? instantHTML(ps, cfg) : f.cur === 'prefire' ? prefireHTML(ps, cfg) : f.cur === 'dragEdit' ? `    <div class="grid2" style="margin-top:14px">
      <div class="box"><div class="lbl">Trigger — what you press</div>
        <div class="row" style="margin-top:10px"><button class="field keyfield" id="trig" style="justify-content:space-between">${longLabel(ps.trigger)}<span style="width:14px;height:14px;color:#888">${I('edit')}</span></button></div>
        <div class="note" style="margin-top:8px">${ps.trigger === cfg.binds.edit ? 'Same as your Edit key, so Edit passes straight to the game.' : 'Near presses Edit for you first.'}</div></div>
      <div class="box"><div class="lbl">Playback</div>
        <div class="seg" style="margin-top:10px" id="pbseg">${[['once', 'Tap'], ['hold', 'Hold'], ['toggle', 'Toggle']].map(([k, l]) => `<button data-p="${k}" class="${ps.playback === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="box slider-box"><div class="head"><div class="lbl">Response delay</div><div class="row" style="gap:6px"><input class="field" id="rd-n" type="number" min="0" max="50" step="0.1" value="${ps.responseDelay}" style="width:72px;height:28px;text-align:center"><span class="note">ms</span></div></div>
        <input type="range" min="0" max="50" step="0.1" value="${ps.responseDelay}" id="rd"><div class="note" style="margin-top:8px">Release the trigger to lift Select.</div></div>
      <div class="box"><div class="lbl">Select only</div><div style="margin-top:10px;font-weight:600">Hold ${label(ps.trigger)} to hold ${label(cfg.binds.select)}.</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="box"><div class="row"><button class="toggle ${ps.pullShotgun ? 'on' : ''}" role="switch" aria-checked="${!!ps.pullShotgun}" id="sg-t"></button><b style="font-weight:600" class="grow">Pull out shotgun</b><button class="field keyfield" id="sg-k" style="width:90px">${label(ps.shotgunKey)}</button></div></div>
      <div class="box"><div class="row"><button class="toggle ${ps.sprintAfter ? 'on' : ''}" role="switch" aria-checked="${!!ps.sprintAfter}" id="sp-t"></button><b style="font-weight:600" class="grow">Sprint after edit</b><button class="field keyfield" id="sp-k" style="width:90px">${label(ps.sprintKey)}</button></div></div>
    </div>
` : `    <div class="grid2" style="margin-top:14px">
      <div class="box"><div class="lbl">Trigger — what you press</div>
        <div class="row" style="margin-top:10px"><button class="field keyfield" id="trig" style="justify-content:space-between">${longLabel(ps.trigger)}<span style="width:14px;height:14px;color:#888">${I('edit')}</span></button></div></div>
      <div class="box"><div class="lbl">Playback</div>
        <div class="seg" style="margin-top:10px" id="pbseg">${[['once', 'Tap'], ['hold', 'Hold'], ['toggle', 'Toggle']].map(([k, l]) => `<button data-p="${k}" class="${ps.playback === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="box slider-box"><div class="head"><div class="lbl">Button hold</div><span id="bh-v">${ps.buttonHold} ms</span></div><input type="range" min="1" max="40" value="${ps.buttonHold}" id="bh"></div>
      <div class="box slider-box"><div class="head"><div class="lbl">Repeat gap</div><span id="rg-v">${ps.repeatGap} ms</span></div><input type="range" min="0" max="100" value="${ps.repeatGap}" id="rg"></div>
    </div>
    <div class="box" style="margin-top:14px"><div class="row"><button class="toggle ${ps.confirmOnRelease ? 'on' : ''}" role="switch" aria-checked="${!!ps.confirmOnRelease}" id="cor"></button><b style="font-weight:600">Confirm on release</b></div>
      <div class="note" style="margin-top:8px">Release to finish this sequence. F10 stops immediately.</div></div>
`}
    ${ps.customSteps ? `<div class="note" style="margin-top:10px">Using a custom sequence (${ps.customSteps.length} steps).</div>` : ''}
    <div class="spacer" style="min-height:14px"></div>
    <div class="row"><button class="btn" id="test">${I('flask')}Test preset</button>${f.cur === 'instantBuild' || f.cur === 'prefire' ? '' : f.cur === 'dragEdit' ? `<button class="btn" id="chsel">${I('mouse')}Change Select</button>` : `<button class="btn" id="editseq">${I('edit')}Edit sequence</button>`}<div class="spacer"></div>
      <button class="btn primary" id="startone">${I('play')}${f.cur === 'instantBuild' ? 'Start Instant build' : `Start ${label(ps.trigger)} → ${def.name}`}</button></div>
  </section>`;
  const setP = async (patch) => { Object.assign(ps, patch); await save({ presets: cfg.presets }); if (S.live.includes(f.cur)) await near.startPresets(S.live); };
  $$('.pitem', v).forEach(el => el.onclick = () => { f.cur = el.dataset.id; render(); });
  $('#incl', v).onclick = async () => { await setP({ selected: !ps.selected }); render(); };
  $$('[data-bind]', v).forEach(el => el.onclick = () => capture(async (n) => { cfg.binds[el.dataset.bind] = n; await save({ binds: cfg.binds }); render(); }, el));
  if ($('#trig', v)) $('#trig', v).onclick = (e) => capture(async (n) => { await setP({ trigger: n }); render(); }, e.currentTarget);
  if ($('#pbseg', v)) $('#pbseg', v).onclick = async (e) => { const p = e.target.closest('button')?.dataset.p; if (p) { await setP({ playback: p }); render(); } };
  const slider = (id, key) => { const el = $('#' + id, v); const paint = () => el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min) * 100 + '%'); paint(); el.oninput = () => { paint(); $('#' + id + '-v', v).textContent = el.value + ' ms'; }; el.onchange = () => setP({ [key]: Number(el.value) }); };
  if ($('#bh', v)) { slider('bh', 'buttonHold'); slider('rg', 'repeatGap'); $('#cor', v).onclick = async () => { await setP({ confirmOnRelease: !ps.confirmOnRelease }); render(); }; }
  if (f.cur === 'prefire') {
    $('#pf-w', v).onclick = (e) => capture(async (n) => { await setP({ weaponKey: n }); render(); }, e.currentTarget);
    $$('[data-shots]', v).forEach(b => b.onclick = async () => { await setP({ shots: Number(b.dataset.shots) }); render(); });
    for (const [id, key, max] of [['pf-d', 'swapDelay', 150], ['pf-g', 'shotGap', 300]]) {
      const r = $('#' + id, v), n = $('#' + id + 'n', v); if (!r) continue; const paint = () => r.style.setProperty('--p', r.value / max * 100 + '%'); paint();
      r.oninput = () => { n.value = r.value; paint(); }; r.onchange = () => setP({ [key]: Number(r.value) });
      n.onchange = () => { const x = Math.min(max, Math.max(0, Number(n.value) || 0)); n.value = r.value = x; paint(); setP({ [key]: x }); };
    }
  }
  if (f.cur === 'instantBuild') {
    $('#ib-on', v).onclick = async () => { const on = !S.live.includes('instantBuild'); S.live = on ? await near.startPresets([...new Set([...S.live, 'instantBuild'])]) : await near.startPresets(S.live.filter(x => x !== 'instantBuild')); toast(on ? 'Instant build on' : 'Instant build off'); render(); };
    $$('[data-piece]', v).forEach(b => b.onclick = async () => { const pc = { ...ps.pieces, [b.dataset.piece]: !ps.pieces[b.dataset.piece] }; await setP({ pieces: pc }); render(); });
    const rd = $('#ib-d', v), rn = $('#ib-dn', v), paint = () => rd.style.setProperty('--p', rd.value / 30 * 100 + '%'); paint();
    rd.oninput = () => { rn.value = rd.value; paint(); }; rd.onchange = () => setP({ instantDelay: Number(rd.value) });
    rn.onchange = () => { const x = Math.min(30, Math.max(0, Number(rn.value) || 0)); rn.value = rd.value = x; paint(); setP({ instantDelay: x }); };
  }
  if (f.cur === 'dragEdit') {
    const rd = $('#rd', v), rn = $('#rd-n', v);
    const paint = () => rd.style.setProperty('--p', rd.value / 50 * 100 + '%'); paint();
    rd.oninput = () => { rn.value = rd.value; paint(); }; rd.onchange = () => setP({ responseDelay: Number(rd.value) });
    rn.onchange = () => { const x = Math.min(50, Math.max(0, Number(rn.value) || 0)); rn.value = x; rd.value = x; paint(); setP({ responseDelay: x }); };
    $('#sg-t', v).onclick = async () => { await setP({ pullShotgun: !ps.pullShotgun }); render(); };
    $('#sp-t', v).onclick = async () => { await setP({ sprintAfter: !ps.sprintAfter }); render(); };
    $('#sg-k', v).onclick = (e) => capture(async (n) => { await setP({ shotgunKey: n }); render(); }, e.currentTarget);
    $('#sp-k', v).onclick = (e) => capture(async (n) => { await setP({ sprintKey: n }); render(); }, e.currentTarget);
    $('#chsel', v).onclick = (e) => capture(async (n) => { cfg.binds.select = n; await save({ binds: cfg.binds }); if (S.live.includes(f.cur)) await near.startPresets(S.live); render(); toast('Select is now ' + label(n)); }, e.currentTarget);
  }
  $('#startsel', v).onclick = async () => {
    if (running) { S.live = await near.stopPresets(); toast('Macros stopped'); }
    else { const ids = sel.map(p => p.id); if (!ids.length) return toast('Select at least one preset'); S.live = await near.startPresets(ids); toast(`${ids.length} preset${ids.length > 1 ? 's' : ''} live · F10 stops all`); }
    render();
  };
  $('#startone', v).onclick = async () => { const ids = [...new Set([...S.live, f.cur])]; S.live = await near.startPresets(ids); toast(`${def.name} live on ${label(ps.trigger)}`); render(); };
  $('#test', v).onclick = async () => { const b = P.build(f.cur, cfg.binds, ps); await near.test({ steps: b.steps, releaseSteps: b.releaseSteps, delay: 2000 }); toast('Test runs in 2 s — switch to the game'); };
  if ($('#editseq', v)) $('#editseq', v).onclick = () => openSeqModal(f.cur);
  $('[data-go]', v).onclick = () => go('input');
}
function prefireHTML(ps, cfg) {
  const sl = (id, lbl, val, max, note) => `<div class="box slider-box"><div class="head"><div class="lbl">${lbl}</div><div class="row" style="gap:6px"><input class="field" id="${id}n" type="number" min="0" max="${max}" value="${val}" style="width:72px;height:28px;text-align:center"><span class="note">ms</span></div></div>
    <input type="range" min="0" max="${max}" value="${val}" id="${id}"><div class="note" style="margin-top:8px">${note}</div></div>`;
  return `
    <div class="grid2" style="margin-top:14px">
      <div class="box"><div class="lbl">Trigger — what you press</div>
        <div class="row" style="margin-top:10px"><button class="field keyfield" id="trig" style="justify-content:space-between">${longLabel(ps.trigger)}<span style="width:14px;height:14px;color:#888">${I('edit')}</span></button></div></div>
      <div class="box"><div class="lbl">Weapon slot</div>
        <div class="row" style="margin-top:10px"><button class="field keyfield" id="pf-w">${label(ps.weaponKey)}</button></div>
        <div class="note" style="margin-top:8px">The key for the weapon to pull out, e.g. your shotgun slot.</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      ${sl('pf-d', 'Swap delay', ps.swapDelay, 150, 'Wait after swapping before the first shot.')}
      <div class="box"><div class="lbl">Playback</div>
        <div class="seg" style="margin-top:10px" id="pbseg">${[['once', 'Tap'], ['hold', 'Hold']].map(([k, l]) => `<button data-p="${k}" class="${ps.playback === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="note" style="margin-top:8px">${ps.playback === 'hold' ? 'Hold the trigger to keep firing.' : 'One press fires a set number of shots.'}</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      ${ps.playback === 'hold' ? '<div class="box"><div class="lbl">Shots</div><div style="margin-top:10px;font-weight:600">Until you release</div></div>' : `<div class="box"><div class="lbl">Shots</div><div class="seg" style="margin-top:10px">${[1, 2, 3].map(n => `<button data-shots="${n}" class="${ps.shots === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="note" style="margin-top:8px">Near fires with ${label(cfg.binds.fire)}.</div></div>`}
      ${ps.playback === 'hold' || ps.shots > 1 ? sl('pf-g', 'Shot gap', ps.shotGap, 300, 'Time between shots.') : '<div></div>'}
    </div>`;
}
function instantHTML(ps, cfg) {
  const on = S.live.includes('instantBuild');
  const clash = ['wall', 'floor', 'stairs', 'cone'].filter(k => cfg.binds[k] === cfg.binds.place);
  return `
    <div class="box" style="margin-top:14px"><div class="row between"><div><div style="font-size:18px;font-weight:600">Instant Build</div><div class="note" style="margin-top:4px">Near clicks Place the moment you press a build key. The build key still reaches the game.</div></div>
      <div class="row"><b style="font-weight:600">Enable Instant Build</b><button class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" id="ib-on"></button><span class="note" style="width:24px;color:${on ? '#fff' : ''}">${on ? 'On' : 'Off'}</span></div></div></div>
    <div class="grid2" style="margin-top:14px">
      <div class="box"><div class="lbl">Build keys</div><div class="seg" style="margin-top:10px">${['wall', 'floor', 'stairs', 'cone'].map(k => `<button data-piece="${k}" class="${ps.pieces[k] ? 'on' : ''}">${P.ACTION_LABEL[k]} · ${label(cfg.binds[k])}</button>`).join('')}</div>
        ${clash.length ? `<div class="note" style="margin-top:8px;color:#ddd">${clash.map(k => P.ACTION_LABEL[k]).join(', ')} uses the same key as Place, so it is skipped.</div>` : ''}</div>
      <div class="box"><div class="lbl">Playback</div>
        <div class="seg" style="margin-top:10px" id="pbseg">${[['once', 'Tap'], ['hold', 'Hold'], ['toggle', 'Toggle']].map(([k, l]) => `<button data-p="${k}" class="${ps.playback === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="note" style="margin-top:8px">Hold keeps placing while the build key is down.</div></div>
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="box slider-box"><div class="head"><div class="lbl">Place delay</div><div class="row" style="gap:6px"><input class="field" id="ib-dn" type="number" min="0" max="30" step="0.5" value="${ps.instantDelay}" style="width:72px;height:28px;text-align:center"><span class="note">ms</span></div></div>
        <input type="range" min="0" max="30" step="0.5" value="${ps.instantDelay}" id="ib-d"><div class="note" style="margin-top:8px">Time for Fortnite to switch piece before the click.</div></div>
      <div class="box"><div class="lbl">Place</div><div style="margin-top:10px;font-weight:600">Near clicks ${label(cfg.binds.place)}</div><div class="note" style="margin-top:6px">Change it in Game actions above or in Input settings.</div></div>
    </div>`;
}
function openSeqModal(id) {
  const ps = S.cfg.presets[id]; const def = P.PRESETS.find(p => p.id === id);
  const built = P.build(id, S.cfg.binds, { ...ps, customSteps: null });
  const steps = clone(ps.customSteps || built.steps.concat(built.releaseSteps));
  const bg = h(`<div class="modal-bg"><div class="card modal pad"><div class="row between"><h2>${def.name} sequence</h2><button class="icon-btn" data-x>${I('x')}</button></div>
    <div class="note" style="margin:6px 0 12px">Custom steps replace the generated preset. Release-steps are merged in.</div>
    <div id="mseq" class="col" style="gap:10px;height:380px"></div>
    <div class="row" style="margin-top:14px"><button class="btn" data-reset>${I('revert')}Reset to preset</button><div class="spacer"></div><button class="btn primary" data-save>Save sequence</button></div></div></div>`);
  document.body.append(bg);
  seqEditor($('#mseq', bg), steps, () => {});
  const close = () => { cancelCapture(); bg.remove(); };
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('[data-x]')) close();
    if (e.target.closest('[data-reset]')) { ps.customSteps = null; await save({ presets: S.cfg.presets }); close(); render(); toast('Back to preset sequence'); }
    if (e.target.closest('[data-save]')) { ps.customSteps = steps; await save({ presets: S.cfg.presets }); if (S.live.includes(id)) await near.startPresets(S.live); close(); render(); toast('Sequence saved'); }
  });
}

function viewInput(v) {
  const c = S.cfg;
  v.innerHTML = `
  <section class="card grow pad" style="overflow:auto">
    <div class="row between"><div><h1>Input settings</h1><div class="sub">Your in-game keybinds. Presets send exactly these.</div></div><button class="btn" id="resetb">${I('revert')}Restore defaults</button></div>
    <div class="lbl" style="margin:22px 0 10px">Game binds</div>
    <div class="binds-grid">${Object.keys(P.ACTION_LABEL).map(a => `<div class="bind"><div class="lbl">${P.ACTION_LABEL[a]}</div><button class="field keyfield" data-bind="${a}">${label(c.binds[a])}</button></div>`).join('')}</div>
    <div class="note" style="margin-top:12px">Click a bind, then press the key or mouse button you use in Fortnite. Esc cancels.</div>
  </section>
  <section class="card side pad">
    <h2>Input</h2><div class="sub">How Near reads your triggers.</div>
    <div style="margin-top:10px">
      <div class="optrow"><div class="t"><b>Pause key</b><span class="note">Turns every macro off and on in-game.</span></div><button class="field keyfield" id="tk" style="width:90px">${label(c.toggleKey || 'F9')}</button></div>
      <div class="optrow"><div class="t"><b>Repeat filter</b><span class="note">Ignores a trigger pressed again within this time.</span></div><input class="field" style="width:70px" type="number" min="0" max="50" id="rf" value="${c.repeatFilter}"><span class="note">ms</span></div>
      <div class="optrow"><div class="t"><b>Trigger travel</b><span class="note">How far L2/R2 (LT/RT) must be pulled to count.</span></div><input class="field" style="width:70px" type="number" min="1" max="100" id="tt" value="${c.triggerTravel}"><span class="note">%</span></div>
      <div class="optrow"><div class="t"><b>Controller sampling</b><span class="note">How often controllers are read.</span></div><select class="field" style="width:110px" id="smp">${[250, 500, 1000, 2000].map(r => `<option value="${r}" ${c.sampling === r ? 'selected' : ''}>${fmt(r)} Hz</option>`).join('')}</select></div>
      <div class="optrow"><div class="t"><b>Raw button input</b><span class="note">Turns the repeat filter off so very short taps register.</span></div><button class="toggle ${c.rawButtons ? 'on' : ''}" role="switch" aria-checked="${!!c.rawButtons}" id="raw"></button></div>
    </div>
    <div class="spacer"></div>
    <div class="note">PlayStation controllers are read through XInput — run them via Steam Input, DS4Windows or DSX.</div>
  </section>`;
  $$('[data-bind]', v).forEach(el => el.onclick = () => capture(async (n) => { c.binds[el.dataset.bind] = n; await save({ binds: c.binds }); render(); }, el));
  $('#resetb', v).onclick = async () => { await save({ binds: { ...P.DEFAULT_BINDS } }); render(); toast('Binds restored'); };
  $('#tk', v).onclick = (e) => capture(async (n) => { if (n === 'F10') return toast('F10 is the stop key'); await save({ toggleKey: n }); render(); toast('Pause key is ' + label(n)); }, e.currentTarget);
  $('#rf', v).onchange = (e) => save({ repeatFilter: Number(e.target.value) || 0 });
  $('#tt', v).onchange = (e) => save({ triggerTravel: Math.min(100, Math.max(1, Number(e.target.value) || 15)) });
  $('#smp', v).onchange = (e) => save({ sampling: Number(e.target.value) });
  $('#raw', v).onclick = async () => { await save({ rawButtons: !c.rawButtons }); render(); };
}

function gaugeSVG(val, max = 2200) {
  const cx = 140, cy = 140, r = 108, a0 = 135, sweep = 270;
  const pt = (deg, rr) => { const a = deg * Math.PI / 180; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
  const arc = (from, to, rr) => { const [x1, y1] = pt(from, rr), [x2, y2] = pt(to, rr); return `M${x1} ${y1}A${rr} ${rr} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
  const f = Math.max(0, Math.min(1, val / max));
  let ticks = '';
  for (let i = 0; i <= 40; i++) { const d = a0 + sweep * i / 40; const [x1, y1] = pt(d, r - 16), [x2, y2] = pt(d, r - (i % 5 ? 21 : 26)); ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i / 40 <= f ? '#e6e6e6' : '#333'}" stroke-width="${i % 5 ? 1 : 1.6}"/>`; }
  const [nx, ny] = pt(a0 + sweep * f, r);
  const [lx, ly] = pt(a0, r + 6), [rx, ry] = pt(a0 + sweep, r + 6);
  return `<svg viewBox="0 0 280 250"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#555"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>
    <path d="${arc(a0, a0 + sweep, r)}" stroke="#1f1f1f" stroke-width="10" fill="none" stroke-linecap="round"/>
    ${f > 0.002 ? `<path d="${arc(a0, a0 + sweep * f, r)}" stroke="url(#gg)" stroke-width="10" fill="none" stroke-linecap="round"/>` : ''}
    <circle cx="${nx}" cy="${ny}" r="7" fill="#fff" style="filter:drop-shadow(0 0 6px #fff)"/>${ticks}
    <svg x="131" y="92" width="18" height="18" color="#ddd">${I('bolt')}</svg>
    <text x="140" y="152" text-anchor="middle" font-size="46" font-weight="700" fill="#fff" font-family="Inter" letter-spacing="-1">${fmt(val)}</text>
    <text x="140" y="176" text-anchor="middle" font-size="12" fill="#888" font-family="Inter">Hz</text>
    <text x="${lx - 4}" y="${ly + 16}" font-size="10" fill="#666" font-family="Inter">0</text><text x="${rx - 18}" y="${ry + 16}" font-size="10" fill="#666" font-family="Inter">${fmt(max)}</text></svg>`;
}
function viewSpeed(v) {
  const c = S.cfg, s = c.saved || { sampling: c.sampling, priority: c.priority, repeatFilter: c.repeatFilter, triggerTravel: c.triggerTravel };
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  v.innerHTML = `
  <section class="card pad" style="width:380px;flex:none">
    <div class="row between"><div><h2>Near sampling</h2><div class="sub">Keyboard, mouse and controller</div></div>${c.optimised ? '<span class="pill white">Optimised</span>' : '<span class="pill">Default</span>'}</div>
    <div class="gauge-wrap" id="gauge">${gaugeSVG(0)}</div>
    <table class="ptable"><tr><th>PROFILE</th><th>SAVED</th><th>OPTIMIZED</th></tr>
      <tr><td>Sampling target</td><td>${fmt(s.sampling)} Hz</td><td class="${c.optimised ? 'hi' : ''}">2,000 Hz</td></tr>
      <tr><td>Input priority</td><td>${cap(s.priority)}</td><td class="${c.optimised ? 'hi' : ''}">Raised</td></tr>
      <tr><td>Repeat filter</td><td>${s.repeatFilter} ms</td><td class="${c.optimised ? 'hi' : ''}">0 ms</td></tr>
      <tr><td>Trigger travel</td><td>${s.triggerTravel}%</td><td class="${c.optimised ? 'hi' : ''}">8%</td></tr></table>
    <div class="note" style="margin:14px 0">${c.optimised ? 'Active in Near. Revert restores your saved settings instantly, even after you reopen the app.' : 'Optimise raises Near\'s sampling and priority. Your current settings are saved so you can revert.'}</div>
    <div class="spacer"></div>
    <button class="btn ${c.optimised ? '' : 'primary'} wide" id="opt">${c.optimised ? `${I('revert')}Revert changes` : `${I('bolt')}Optimise`}</button>
  </section>
  <div class="col grow">
    <section class="card pad">
      <div class="row between"><h2>Sampling performance</h2><span class="pill live">LIVE / 20s</span></div>
      <div class="stat3"><div><div class="lbl">Previous rate</div><div class="v" id="sp-prev">—</div></div><div><div class="lbl">Current target</div><div class="v">${fmt(c.sampling)} Hz</div></div><div><div class="lbl">Avg. check interval</div><div class="v" id="sp-int">—</div></div></div>
      <canvas class="chart" id="chart"></canvas>
      <div class="row between note" style="margin-top:6px"><span>Near sampling rate · Hz</span><span>Now</span></div>
    </section>
    <section class="card pad grow">
      <div class="row between"><div><h2>Devices</h2><div class="sub">Move your mouse, press keys or move a stick with Near in focus. Compare peaks after switching modes.</div></div><button class="btn sm" id="rst">Reset stats</button></div>
      <table class="dtable" style="margin-top:10px"><tr><th>DEVICE</th><th>LIVE / S</th><th>AVG. GAP</th><th>PEAK / S</th><th>PRIOR PEAK</th></tr>
        <tr data-r="mouse"><td>${I('mouse')}Mouse <small>reports</small></td><td>—</td><td>—</td><td>—</td><td>—</td></tr>
        <tr data-r="keyboard"><td>${I('keyboard')}Keyboard <small>events</small></td><td>—</td><td>—</td><td>—</td><td>—</td></tr>
        <tr data-r="xbox"><td>${I('xbox')}Xbox <small>changes</small></td><td>—</td><td>—</td><td>—</td><td>—</td></tr>
        <tr data-r="ps"><td>${I('ps')}PlayStation <small>via XInput</small></td><td>—</td><td>—</td><td>—</td><td>—</td></tr></table>
      <div class="note" style="margin-top:10px">Near sampling reads 0 until a controller is connected. Counts are the last second of activity. Open Mouse for device report rates. The average gap is the time between events, separate from Fortnite's input delay.</div>
    </section>
  </div>`;
  $('#opt', v).onclick = async () => { S.cfg = c.optimised ? await near.revert() : await near.optimise(); S.prevRate = S.samplingHist.at(-1) || 0; toast(S.cfg.optimised ? 'Optimised' : 'Reverted to saved settings'); render(); };
  const prior = { ...(S.priorPeaks || {}) };
  $('#rst', v).onclick = () => { near.resetStats(); S.priorPeaks = { mouse: S.stats?.mouse.peak, keyboard: S.stats?.keyboard.peak }; render(); };
  const cv = $('#chart', v);
  S.onStats = (st) => {
    $('#gauge', v).innerHTML = gaugeSVG(st.sampling || 0);
    $('#sp-prev', v).textContent = S.prevRate ? fmt(S.prevRate) + ' Hz' : '—';
    $('#sp-int', v).textContent = st.sampling ? (1000 / st.sampling).toFixed(2) + ' ms' : '—';
    const row = (k, rate, gap, peak, pp, off) => { const tds = $(`[data-r="${k}"]`, v).children; tds[1].textContent = off ? 'Offline' : fmt(rate); tds[1].className = off ? 'off' : ''; tds[2].textContent = off || !gap ? '—' : gap.toFixed(2) + ' ms'; tds[3].textContent = off ? '—' : fmt(peak); tds[4].textContent = pp ? fmt(pp) : '—'; };
    row('mouse', st.mouse.rate, st.mouse.avgGap, st.mouse.peak, prior.mouse);
    row('keyboard', st.keyboard.rate, st.keyboard.avgGap, st.keyboard.peak, prior.keyboard, false);
    const pc = st.padConnected?.some(Boolean);
    row('xbox', st.pad?.packets || 0, st.pad?.avgGap, st.pad?.packets || 0, 0, !pc);
    row('ps', 0, 0, 0, 0, true);
    drawChart(cv, S.samplingHist);
  };
}
function drawChart(cv, data) {
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, hh = cv.clientHeight;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = hh * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
  g.strokeStyle = '#1c1c1c'; g.lineWidth = 1;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, hh * i / 4); g.lineTo(w, hh * i / 4); g.stroke(); }
  if (data.length < 2) return;
  const max = Math.max(2200, ...data), n = 80;
  const pts = data.slice(-n).map((d, i, a) => [w - (a.length - 1 - i) * (w / (n - 1)), hh - 6 - (d / max) * (hh - 12)]);
  const grad = g.createLinearGradient(0, 0, 0, hh); grad.addColorStop(0, 'rgba(255,255,255,.18)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineTo(pts.at(-1)[0], hh); g.lineTo(pts[0][0], hh); g.closePath(); g.fillStyle = grad; g.fill();
  g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = '#f0f0f0'; g.lineWidth = 1.6; g.stroke();
}

function mouseSVG() {
  const body = 'M80 8C128 8 150 56 150 128C150 208 126 252 80 252C34 252 10 208 10 128C10 56 32 8 80 8Z';
  return `<svg class="m" viewBox="0 0 160 260"><defs>
    <linearGradient id="mb" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#262626"/><stop offset=".6" stop-color="#121212"/><stop offset="1" stop-color="#080808"/></linearGradient></defs>
    <path d="${body}" fill="url(#mb)" stroke="#2f2f2f" stroke-width="1.5"/>
    <g class="hit" data-k="Mouse1"><path class="cap" d="M78 10C34 12 14 52 12 104L78 104Z" fill="#161616" stroke="#2c2c2c"/></g>
    <g class="hit" data-k="Mouse2"><path class="cap" d="M82 10C126 12 146 52 148 104L82 104Z" fill="#161616" stroke="#2c2c2c"/></g>
    <g class="hit" data-k="Mouse3"><rect class="cap" x="72" y="36" width="16" height="36" rx="8" fill="#0b0b0b" stroke="#3a3a3a"/><path d="M74 46h12M74 54h12M74 62h12" stroke="#2a2a2a"/></g>
    <g class="hit" data-k="Mouse5"><rect class="cap" x="7" y="118" width="7" height="28" rx="3" fill="#1d1d1d" stroke="#3a3a3a"/></g>
    <g class="hit" data-k="Mouse4"><rect class="cap" x="7" y="150" width="7" height="28" rx="3" fill="#1d1d1d" stroke="#3a3a3a"/></g>
    <circle cx="80" cy="196" r="12" fill="none" stroke="#2c2c2c" stroke-width="2"/></svg>`;
}
function viewMouse(v) {
  const m = S.mouse, c = S.cfg;
  if (!m.loaded) { m.loaded = true; loadMice(); } // starts PowerShell, so only when this page is opened
  const slot = (k, sub) => { const b = c.bindings[k]; return `<div class="mlab ${m.sel === k ? 'sel' : ''}" data-k="${k}"><div><b>${label(k)}</b><small>${b ? esc(b.name) : sub}</small></div><span class="add">${I('plus')}</span></div>`; };
  v.innerHTML = `
  <section class="card grow">
    <div class="pad"><div class="row between"><div><h2 id="mname">${esc(m.name)}</h2><div class="sub">${m.devices.length} pointing device${m.devices.length === 1 ? '' : 's'} · Windows</div></div>
      <div class="row"><button class="icon-btn" title="Refresh devices" id="mref">${I('swap')}</button><button class="btn sm ghost" id="mother">Other devices ${I('chevron')}</button></div></div></div>
    <div class="mouse-stage">
      <div class="mlabels l">${slot('WheelUp', 'Assign macro')}${slot('Mouse1', 'Assign macro')}${slot('Mouse5', 'Forward')}${slot('Mouse4', 'Back')}</div>
      <div class="mcenter">${(S.cfg.images || {}).mouse ? imageStageHTML('mouse') : mouseSVG()}</div>
      <div class="mlabels">${slot('Mouse2', 'Assign macro')}${slot('Mouse3', 'Assign macro')}${slot('WheelDown', 'Assign macro')}</div>
    </div>
    <div class="pad" style="padding-top:6px"><div class="row" style="justify-content:center;gap:8px" id="mimg"><span class="note">Select a button to assign a macro. Bindings work across all mice.</span>${imageTools('mouse')}</div></div>
    <div class="footer"><div class="seg" id="mtab" style="width:240px"><button data-t="perf" class="${m.tab === 'perf' ? 'on' : ''}">${I('bolt')}Performance</button><button data-t="macro" class="${m.tab === 'macro' ? 'on' : ''}">${I('mouse')}Macros</button></div>
      <div class="spacer"></div><button class="btn ${c.macrosEnabled ? '' : 'primary'}" data-act="toggleMacros">${c.macrosEnabled ? 'Disable macros' : 'Enable macros'}</button></div>
  </section>
  <section class="card side pad" id="mside"></section>`;
  const side = $('#mside', v);
  if (m.tab === 'macro') macroEditor(side, m.sel, 'ps', render);
  else {
    side.innerHTML = `
      <div class="row between"><h2>Performance</h2><span style="width:16px;height:16px;color:#aaa">${I('bolt')}</span></div>
      <div class="lbl" style="margin-top:18px">Device report rate</div>
      <div class="row between" style="margin-top:6px"><div class="big-rate" id="mr">—</div><span class="pill" id="mrs">Measuring</span></div>
      <div class="seg" style="margin-top:12px" id="rates">${[1000, 500, 250, 125].map(r => `<button data-r="${r}" class="${c.mouseRate === r ? 'on' : ''}">${r >= 1000 ? fmt(r) + ' Hz' : r + ' Hz'}</button>`).join('')}</div>
      <div class="note" style="margin-top:8px">${(1000 / c.mouseRate).toFixed(c.mouseRate > 1000 ? 2 : 0)} ms per report · Target ${fmt(c.mouseRate)} Hz</div>
      <div class="row" style="margin-top:12px"><button class="btn grow" id="mrestore">Restore mouse</button><button class="btn primary grow" id="mapply">Apply rate</button></div>
      <div class="divider" style="margin:18px 0"></div>
      <div class="row between"><b style="font-weight:600">Raw button input</b><button class="toggle ${c.rawButtons ? 'on' : ''}" role="switch" aria-checked="${!!c.rawButtons}" id="mraw"></button></div>
      <div class="note" style="margin-top:6px">Reads every button event with no repeat filter, so short taps between samples can register.</div>
      <div class="divider" style="margin:18px 0"></div>
      <div class="row between"><b style="font-weight:600">Live activity</b><button class="btn sm ghost" id="mreset">Reset</button></div>
      <div class="live3"><div><div class="lbl">Reports</div><div class="v" id="l1">—</div></div><div><div class="lbl">Avg. gap</div><div class="v" id="l2">—</div></div><div><div class="lbl">Peak</div><div class="v" id="l3">—</div></div></div>
      <div class="spacer"></div><div class="note">Move your mouse fast to measure incoming events across all mice.</div>`;
    $('#rates', side).onclick = (e) => { const r = e.target.closest('button')?.dataset.r; if (r) { c.mouseRate = Number(r); render(); } };
    $('#mapply', side).onclick = async () => { await save({ mouseRate: c.mouseRate }); const got = S.stats?.mouse.peak || 0; toast(got && got < c.mouseRate * 0.8 ? `Measured ${fmt(got)} Hz — set ${fmt(c.mouseRate)} Hz in your mouse software` : `Target ${fmt(c.mouseRate)} Hz saved`); };
    $('#mrestore', side).onclick = async () => { await save({ mouseRate: 1000, rawButtons: false }); render(); toast('Mouse settings restored'); };
    $('#mraw', side).onclick = async () => { await save({ rawButtons: !c.rawButtons }); render(); };
    $('#mreset', side).onclick = () => near.resetStats();
  }
  $('#mimg', v).addEventListener('click', onImageTool);
  wireImageStage($('.mouse-stage', v));
  $$('.mlab, .mouse-stage .hit, .mouse-stage .hs', v).forEach(el => el.onclick = () => { if (S_EDIT.on && el.classList.contains('hs')) return; m.sel = el.dataset.k; m.tab = 'macro'; render(); });
  $('#mtab', v).onclick = (e) => { const t = e.target.closest('button')?.dataset.t; if (t) { m.tab = t; render(); } };
  $('#mref', v).onclick = loadMice;
  $('#mother', v).onclick = (e) => { e.stopPropagation(); if (m.devices.length) popMenu(e.currentTarget, m.devices.map(d => [d, d]), (d) => { m.name = d; render(); }); else toast('No other devices found'); };
  $$('.mouse-stage .hit, .mouse-stage .hs', v).forEach(el => { el.classList.toggle('sel', el.dataset.k === m.sel); el.classList.toggle('bound', !!c.bindings[el.dataset.k]); });
  S.onStats = (st) => {
    if (m.tab !== 'perf') return;
    const ms = st.mouse;
    $('#mr', v).textContent = fmt(ms.peak) + ' Hz';
    const at = ms.peak >= c.mouseRate * 0.95; $('#mrs', v).textContent = ms.peak ? (at ? 'At maximum' : 'Below target') : 'Move mouse';
    $('#mrs', v).className = 'pill' + (at ? ' white' : '');
    $('#l1', v).textContent = fmt(ms.rate) + '/s'; $('#l2', v).textContent = ms.avgGap ? ms.avgGap.toFixed(2) + ' ms' : '—'; $('#l3', v).textContent = fmt(ms.peak) + '/s';
  };
}
async function loadMice() {
  const list = await near.mice(); S.mouse.devices = list;
  const pick = list.find(n => !/^HID-compliant mouse$/i.test(n)) || list[0];
  if (pick && S.mouse.name === 'Mouse') S.mouse.name = pick;
  if (S.view === 'mouse') render();
}


// ================= OPTIMIZER =================
const OPT = { tab: 'dashboard', scan: null, loading: false, modal: false, profile: 'potato', before: '', after: '' };
const qLabel = (k, v) => { if (v === null || v === undefined) return '—'; if (k === 'pct') return Math.round(parseFloat(v)) + '%'; if (k === 'q') return +v === 0 ? 'Lowest' : String(+v); if (k === 'bool') return /true/i.test(v) ? 'On' : 'Off'; if (k === 'fps') return +v === 0 ? 'Unlimited' : Math.round(+v) + ' FPS'; return v; };
function fpsBoost(oldRes, newRes) { const r = newRes / oldRes; return (1 / (0.75 + 0.25 * r * r) - 1) * 100; }
function pctGauge(pct, max = 30) {
  const cx = 140, cy = 140, r = 108, a0 = 135, sweep = 270, f = Math.max(0, Math.min(1, pct / max));
  const pt = (d, rr) => { const a = d * Math.PI / 180; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
  let ticks = '';
  for (let i = 0; i <= 60; i++) { const d = a0 + sweep * i / 60; const [x1, y1] = pt(d, r - 4), [x2, y2] = pt(d, r - (i % 5 ? 18 : 26)); ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i / 60 <= f ? '#f2f2f2' : '#333'}" stroke-width="${i % 5 ? 2.2 : 3}" stroke-linecap="round"/>`; }
  const [nx, ny] = pt(a0 + sweep * f, r - 14), [lx, ly] = pt(a0, r + 6), [rx, ry] = pt(a0 + sweep, r + 6);
  return `<svg viewBox="0 0 280 250">${ticks}<circle cx="${nx}" cy="${ny}" r="6" fill="#0a0a0a" stroke="#fff" stroke-width="2.5"/>
    <svg x="131" y="88" width="18" height="18" color="#ddd">${I('bolt')}</svg>
    <text x="140" y="150" text-anchor="middle" font-size="44" font-weight="700" fill="#fff" font-family="Inter">${pct > 0 ? '+' : ''}${pct.toFixed(1)}%</text>
    <text x="140" y="174" text-anchor="middle" font-size="12" fill="#bbb" font-family="Inter">Estimated FPS boost</text>
    <text x="${lx}" y="${ly + 16}" font-size="10" fill="#777" font-family="Inter">0</text><text x="${rx - 18}" y="${ry + 16}" font-size="10" fill="#777" font-family="Inter">${max}%</text></svg>`;
}
async function optLoad() {
  if (OPT.loading) return; OPT.loading = true; setTimeout(() => { if (S.view === 'optimizer') render(); }, 0);
  const r = await near.optScan(); OPT.loading = false;
  if (r.ok) OPT.scan = r.data; else toast(r.error);
  if (S.view === 'optimizer') render();
}
function viewOptimizer(v) {
  const sc = OPT.scan, fn = sc?.fortnite, win = sc?.windows, pc = sc?.pc;
  if (!sc && !OPT.loading) optLoad();
  const curRes = fn?.found ? Math.round(parseFloat(fn.current['sg.ResolutionQuality'] ?? 100)) : 100;
  const optimised = fn?.found && fn.backups > 0;
  const tabs = [['dashboard', 'gauge', 'Dashboard'], ['pc', 'gear', 'PC settings'], ['restore', 'revert', 'Restore']];
  let main = '';
  if (OPT.loading && !sc) main = `<section class="card grow pad" style="align-items:center;justify-content:center"><div class="note">Scanning your PC…</div></section>`;
  else if (OPT.tab === 'dashboard') main = `
    <div class="col grow" style="overflow:auto">
      <div class="row between"><div><h1 style="font-size:30px">Dashboard</h1><div class="sub">${fn?.found ? '1 game detected on this PC' : 'Fortnite settings not found yet'}</div></div>
        <div class="row"><button class="btn" id="o-scan">${I('swap')}Scan PC</button></div></div>
      <section class="card pad opt-hero">
        <div class="lbl">Fortnite profile</div>
        <div class="opt-title">Fortnite</div>
        <div class="sub" style="font-size:13px">${fn?.found ? (optimised ? `Optimized · 3D resolution ${curRes}%` : `3D resolution ${curRes}% · ready to optimize`) : 'Start Fortnite once so it creates its settings file, then scan again.'}</div>
        <div class="row" style="margin-top:22px"><button class="btn primary" id="o-open" ${fn?.found ? '' : 'disabled'}>${I('bolt')}Optimize Fortnite</button>${optimised ? `<button class="btn" id="o-rev">${I('revert')}Revert latest</button>` : ''}</div>
      </section>
      <section class="card pad row between" style="flex-direction:row;flex-wrap:wrap;gap:14px">
        <div><div class="lbl">Windows</div><div class="sub" style="font-size:13px">Game DVR, Game Bar capture, Game Mode and power plan. Saved first so you can restore.</div></div>
        <div class="row">${sc?.winSaved ? `<button class="btn" id="w-rev">${I('revert')}Restore Windows</button>` : ''}<button class="btn ${sc?.winSaved ? '' : 'primary'}" id="w-app">${I('bolt')}Optimize Windows</button></div>
      </section>
      <section class="card pad"><div class="grid3">
        <div><div class="lbl">Processor</div><div class="spec">${pc?.cpu || '—'}</div></div>
        <div><div class="lbl">Graphics</div><div class="spec">${pc?.gpu || '—'}</div></div>
        <div><div class="lbl">Memory</div><div class="spec">${pc ? pc.ram + ' GB' : '—'}</div></div></div></section>
    </div>`;
  else if (OPT.tab === 'pc') main = `
    <section class="card grow pad" style="overflow:auto"><h1 style="font-size:30px">PC settings</h1><div class="sub">Current user settings NEAR can change and restore.</div>
      <table class="ptable" style="margin-top:18px"><tr><th>SETTING</th><th>NOW</th><th>OPTIMIZED</th></tr>
      ${(win?.items || []).map(i => `<tr><td>${i.label}</td><td>${i.id === 'power' ? i.value : i.value === null ? 'Default' : (i.value ? 'On' : 'Off')}</td><td class="${i.optimised ? 'hi' : ''}">${i.optimised ? 'Yes' : i.id === 'power' ? 'High performance' : i.id === 'gameMode' ? 'On' : 'Off'}</td></tr>`).join('') || '<tr><td colspan="3">Only available on Windows.</td></tr>'}</table>
      <div class="spacer"></div><div class="row" style="margin-top:16px">${sc?.winSaved ? `<button class="btn" id="w-rev">${I('revert')}Restore Windows</button>` : ''}<div class="spacer"></div><button class="btn primary" id="w-app">${I('bolt')}Optimize Windows</button></div></section>`;
  else main = `
    <section class="card grow pad"><h1 style="font-size:30px">Restore</h1><div class="sub">Every change is backed up before it is made.</div>
      <div class="optrow" style="margin-top:14px"><div class="t"><b>Fortnite settings</b><span class="note">${fn?.backups ? fn.backups + ' backup' + (fn.backups > 1 ? 's' : '') + ' next to GameUserSettings.ini' : 'No backups yet'}</span></div><button class="btn" id="o-rev" ${fn?.backups ? '' : 'disabled'}>${I('revert')}Restore latest</button></div>
      <div class="optrow"><div class="t"><b>Windows settings</b><span class="note">${sc?.winSaved ? 'Your previous values are saved' : 'Nothing changed yet'}</span></div><button class="btn" id="w-rev" ${sc?.winSaved ? '' : 'disabled'}>${I('revert')}Restore</button></div></section>`;
  v.innerHTML = `
  <section class="card pad" style="width:230px;flex:none">
    <div class="lbl" style="margin-bottom:12px">Workspace</div>
    <div class="col" style="gap:4px">${tabs.map(([k, ic, l]) => `<div class="pitem ${OPT.tab === k ? 'cur' : ''}" data-t="${k}">${I(ic)}<span>${l}</span></div>`).join('')}</div>
    <div class="spacer"></div>
    <div class="lbl">Catalog</div><div style="font-size:22px;font-weight:700;margin-top:6px">${fn?.found ? 1 : 0} game</div>
    <div class="note" style="margin-top:4px">${FN_COUNT} Fortnite graphics options, read from the game's own settings file.</div>
  </section>${main}`;
  $$('[data-t]', v).forEach(el => el.onclick = () => { OPT.tab = el.dataset.t; render(); });
  const on = (id, fn2) => { const el = $(id, v); if (el) el.onclick = fn2; };
  on('#o-scan', () => { OPT.scan = null; optLoad(); });
  on('#o-open', () => { OPT.modal = true; optModal(); });
  on('#o-rev', async () => { const r = await near.optRevert(); if (r.ok) { OPT.scan.fortnite = r.data; toast('Fortnite settings restored'); render(); } else toast(r.error); });
  on('#w-app', async (e) => { e.currentTarget.disabled = true; const r = await near.winApply(); if (r.ok) { toast(r.data.powerOk ? 'Windows optimized' : 'Windows optimized · power plan unchanged (not available on this PC)'); OPT.scan = null; optLoad(); } else toast(r.error); });
  on('#w-rev', async () => { const r = await near.winRevert(); if (r.ok) { toast('Windows settings restored'); OPT.scan = null; optLoad(); } else toast(r.error); });
}
const FN_COUNT = 14;
function optModal() {
  const fn = OPT.scan.fortnite, prof = OPT.scan.profiles;
  const draw = () => {
    const p = prof[OPT.profile], newRes = p['sg.ResolutionQuality'];
    const oldRes = Math.round(parseFloat(fn.current['sg.ResolutionQuality'] ?? 100)) || 100;
    const est = fpsBoost(oldRes, newRes);
    const measured = OPT.before && OPT.after ? (OPT.after / OPT.before - 1) * 100 : null;
    const rows = fn.settings.map(s => {
      const nv = s.kind === 'pct' ? String(newRes) : s.kind === 'q' ? String(p[s.key] ?? p.q) : s.kind === 'bool' ? 'False' : '0';
      return `<tr><td>${s.label}</td><td>${qLabel(s.kind, fn.current[s.key])}</td><td class="hi">${qLabel(s.kind, nv)}</td></tr>`;
    }).join('');
    return `<div class="card modal pad opt-modal">
      <div class="row between"><div><h1>Fortnite</h1><div class="sub">${p.name} / ${fn.settings.length} changes</div></div><div class="row">${fn.backups ? '<span class="pill white">Optimized</span>' : ''}<button class="icon-btn" data-x>${I('x')}</button></div></div>
      <div class="seg" style="margin-top:14px" id="profs">${Object.entries(prof).map(([k, x]) => `<button data-p="${k}" class="${OPT.profile === k ? 'on' : ''}">${x.name}</button>`).join('')}</div>
      <div class="gauge-wrap">${pctGauge(measured ?? est)}</div>
      <div class="note" style="color:#aaa">${measured !== null ? 'Measured from the FPS you entered.' : `Model for ${oldRes}% → ${newRes}% render scale if 25% of frame time scales with pixels. CPU limits or an FPS cap can erase the gain.`}</div>
      <div class="row" style="margin:12px 0"><b style="font-weight:600" class="grow">FPS before <span class="note">(optional)</span></b><input class="field" id="fb" type="number" style="width:84px" value="${OPT.before}"><span class="note">After</span><input class="field" id="fa" type="number" style="width:84px" value="${OPT.after}"></div>
      <div class="scroll" style="max-height:190px;overflow:auto"><table class="ptable"><tr><th>SETTING</th><th>SAVED</th><th>OPTIMIZED</th></tr>${rows}</table></div>
      <div class="note" style="margin:12px 0">${fn.running ? '<b style="color:#fff">Close Fortnite first</b> — it rewrites the file when it exits.' : 'Relaunch the game to load these settings.'}</div>
      <div class="row">${fn.backups ? `<button class="btn grow" data-rev>${I('revert')}Revert changes</button>` : ''}<button class="btn primary grow" data-apply>${I('bolt')}Apply ${p.name}</button><button class="btn" data-x>Done</button></div></div>`;
  };
  const bg = h(`<div class="modal-bg">${draw()}</div>`); document.body.append(bg);
  const re = () => { bg.innerHTML = draw(); };
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('[data-x]')) { bg.remove(); render(); return; }
    const pb = e.target.closest('#profs button'); if (pb) { OPT.profile = pb.dataset.p; re(); }
    if (e.target.closest('[data-apply]')) { const r = await near.optApply(OPT.profile, {}); if (r.ok) { OPT.scan.fortnite = r.data; Object.assign(fn, r.data); toast('Fortnite optimized · relaunch the game'); re(); } else toast(r.error); }
    if (e.target.closest('[data-rev]')) { const r = await near.optRevert(); if (r.ok) { OPT.scan.fortnite = r.data; Object.assign(fn, r.data); toast('Fortnite settings restored'); re(); } else toast(r.error); }
  });
  bg.addEventListener('change', (e) => { if (e.target.id === 'fb') OPT.before = Number(e.target.value) || ''; if (e.target.id === 'fa') OPT.after = Number(e.target.value) || ''; re(); });
}

// ================= PING =================
const rp = () => { if (S.view === 'ping') render(); };
const PING = { tab: 'overview', regions: [], results: {}, net: null, area: null, busy: false, last: null, sel: null };
const defaultArea = () => { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return tz.startsWith('Europe') ? 'Europe' : tz.startsWith('America/Sao') || tz.startsWith('America/Argentina') ? 'South America' : tz.startsWith('America') ? 'North America' : tz.startsWith('Asia/Dubai') || tz.startsWith('Asia/Riyadh') ? 'Middle East' : tz.startsWith('Asia') ? 'Asia' : tz.startsWith('Australia') ? 'Oceania' : 'Europe'; };
async function pingTest(list) {
  if (PING.busy) return; PING.busy = true; rp();
  for (const r of list) { const res = await near.pingHost(r.host, 10); PING.results[r.id] = res.ok ? res.data : { median: null, loss: 100, replies: 0, n: 10, samples: [] }; rp(); }
  PING.busy = false; PING.last = new Date(); rp();
}
function areaRegions() { return PING.regions.filter(r => r.area === PING.area); }
function bestOf(list) { return list.filter(r => PING.results[r.id]?.median != null).sort((a, b) => PING.results[a.id].median - PING.results[b.id].median)[0]; }
function spark(samples) {
  const ok = samples.filter(x => x != null); if (ok.length < 2) return '';
  const w = 420, hh = 60, mx = Math.max(...ok) * 1.25, mn = Math.min(...ok) * 0.75;
  const pts = samples.map((x, i) => x == null ? null : [i / (samples.length - 1) * w, hh - (x - mn) / (mx - mn || 1) * hh]).filter(Boolean);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  return `<svg viewBox="0 0 ${w} ${hh + 4}" preserveAspectRatio="none" style="width:100%;height:70px;margin-top:14px"><path d="${d}L${w} ${hh + 4}L0 ${hh + 4}Z" fill="var(--mint)" opacity=".12"/><path d="${d}" fill="none" stroke="var(--mint)" stroke-width="2"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--mint)"/>`).join('')}</svg>`;
}
const ms = (x) => x == null ? '—' : x.toFixed(x < 10 ? 1 : 0) + ' ms';
function viewPing(v) {
  if (!PING.regions.length) { near.regions().then(r => { PING.regions = r; PING.area = PING.area || defaultArea(); rp(); }); }
  if (!PING.net) { PING.net = 'loading'; near.netInfo().then(r => { PING.net = r.ok ? r.data : { supported: false }; rp(); }); }
  PING.area = PING.area || defaultArea();
  const list = areaRegions(), best = bestOf(list), cur = PING.results[(PING.sel && PING.results[PING.sel]) ? PING.sel : best?.id];
  const curReg = PING.regions.find(r => r.id === (PING.sel || best?.id));
  const net = PING.net && PING.net !== 'loading' ? PING.net : null;
  const areas = [...new Set(PING.regions.map(r => r.area))];
  const tested = list.filter(r => PING.results[r.id]).sort((a, b) => (PING.results[a.id].median ?? 1e9) - (PING.results[b.id].median ?? 1e9));
  const table = (rows, n) => `<table class="dtable ping-t"><tr><th></th><th>LOCATION</th><th>STATUS</th><th>PING</th><th>JITTER</th></tr>
    ${rows.slice(0, n).map((r, i) => { const x = PING.results[r.id]; return `<tr data-r="${r.id}"><td><span class="num-b ${r === best ? 'best' : ''}">${String(i + 1).padStart(2, '0')}</span></td><td><b>${r.city}</b><br><small>${r.area}${r.fn !== r.area ? ' · ' + r.fn : ''}</small></td>
      <td>${!x ? '<span class="pill">Not tested</span>' : x.median == null ? '<span class="pill">No reply</span>' : r === best ? '<span class="pill mint">Best route</span>' : '<span class="pill">Tested</span>'}</td>
      <td class="${r === best ? 'mint-t' : ''}" style="font-weight:700">${ms(x?.median)}</td><td>${ms(x?.jitter)}</td></tr>`; }).join('')}</table>`;
  const overview = `
    <div class="ping-grid">
      <section class="card pad ping-hero">
        <div class="row" style="gap:14px"><span style="width:16px;height:16px;color:#ccc">${I('pad')}</span><span class="lbl">Selected game</span><span class="note" style="color:#ddd">Fortnite</span></div>
        <div class="opt-title" style="margin-top:18px">Fortnite</div>
        <div class="row" style="margin-top:4px"><span class="sub" style="margin:0">Region</span><select class="field" id="area" style="width:200px;height:32px">${areas.map(a => `<option ${a === PING.area ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        <div class="spacer"></div>
        <div class="row" style="margin-top:20px"><button class="btn mint" id="p-opt">${I('bolt')}Optimize connection</button><button class="btn" data-pt="regions">${I('grid')}Regions</button></div>
        <div class="note" style="margin-top:10px">Clears the DNS cache and raises Fortnite's priority. Priority needs NEAR to run as administrator.</div>
      </section>
      <section class="card pad">
        <div class="row between"><h2>${I('bars').replace('<svg', '<svg style="width:16px;height:16px;display:inline;vertical-align:-2px;margin-right:8px;color:var(--mint)"')}Fortnite test</h2>${curReg ? `<span class="pill mint">${curReg.city}</span>` : ''}</div>
        <div style="margin-top:14px"><span style="font-size:44px;font-weight:700;letter-spacing:-.02em">${cur?.median != null ? cur.median.toFixed(1) : '—'}</span> <span class="mint-t">ms</span> <span class="note">median ping</span></div>
        ${cur ? spark(cur.samples) : `<div class="note" style="margin:24px 0">${PING.busy ? 'Testing…' : 'Press Test again to measure.'}</div>`}
        <div class="divider" style="margin:12px 0"></div>
        <div class="grid3"><div><div class="note">Jitter</div><div class="v3">${ms(cur?.jitter)}</div></div><div><div class="note">Ping loss</div><div class="v3">${cur ? cur.loss + '%' : '—'}</div></div><div><div class="note">Replies</div><div class="v3">${cur ? cur.replies + ' / ' + cur.n : '—'}</div></div></div>
      </section>
      <section class="card pad">
        <div class="row between"><h2>${PING.area} locations</h2><button class="btn sm" data-pt="regions">${I('arrow')}All ${PING.regions.length}</button></div>
        ${table(tested.length ? tested : list, 3)}
        <div class="note" style="margin-top:10px">Timed with a TCP connect to each AWS region Fortnite runs on. Compare with your in-game matchmaking region.</div>
      </section>
      <section class="card pad">
        <div class="row between"><h2>Your connection</h2>${net?.supported ? `<span class="pill mint">${net.type}</span>` : ''}</div>
        <div class="note" style="margin-top:6px">${net ? (net.supported ? esc(net.name) : 'Only available on Windows.') : 'Checking adapter…'}</div>
        <div class="divider" style="margin:12px 0"></div>
        ${[['Adapter link speed', net?.speed], ['Router ping', net?.router != null ? net.router + ' ms' : '—'], ['Internet ping', net?.internet != null ? net.internet + ' ms' : '—'], ['Connection', net?.type]].map(([a, b]) => `<div class="row between kv"><span>${a}</span><b>${b || '—'}</b></div>`).join('')}
        <div class="note" style="margin-top:10px">${net?.type === 'Wi-Fi' ? 'Wi-Fi adds jitter. A cable usually gives steadier ping.' : 'Compare another test during play. Traffic and matchmaking can change the route.'}</div>
      </section>
    </div>`;
  const regions = `<section class="card pad grow" style="overflow:auto"><div class="row between"><div><h2>All locations</h2><div class="sub">Test every region and see where your best route is.</div></div><button class="btn primary" id="p-all" ${PING.busy ? 'disabled' : ''}>${PING.busy ? 'Testing…' : 'Test all ' + PING.regions.length}</button></div>
    ${table([...PING.regions].sort((a, b) => (PING.results[a.id]?.median ?? 1e9) - (PING.results[b.id]?.median ?? 1e9)), 99)}</section>`;
  v.innerHTML = `<div class="col grow">
    <div class="row between"><div class="row" style="gap:14px"><h1 style="font-size:30px">Connection overview</h1><div class="seg" id="ptabs" style="width:240px"><button data-pt="overview" class="${PING.tab === 'overview' ? 'on' : ''}">Overview</button><button data-pt="regions" class="${PING.tab === 'regions' ? 'on' : ''}">Regions</button></div></div>
      <div class="row">${PING.last ? `<span class="pill">Last test ${PING.last.toTimeString().slice(0, 5)}</span>` : ''}<button class="btn" id="p-again" ${PING.busy ? 'disabled' : ''}>${I('swap')}${PING.busy ? 'Testing…' : 'Test again'}</button></div></div>
    ${PING.tab === 'overview' ? overview : regions}</div>`;
  $$('[data-pt]', v).forEach(b => b.onclick = () => { PING.tab = b.dataset.pt; render(); });
  const area = $('#area', v); if (area) area.onchange = () => { PING.area = area.value; PING.sel = null; render(); if (!areaRegions().some(r => PING.results[r.id])) pingTest(areaRegions()); };
  $('#p-again', v).onclick = () => pingTest(PING.tab === 'regions' ? PING.regions : areaRegions());
  const all = $('#p-all', v); if (all) all.onclick = () => pingTest(PING.regions);
  const opt = $('#p-opt', v); if (opt) opt.onclick = async () => { const r = await near.netOptimise(); toast(r.ok ? r.data.join(' · ') : r.error); };
  $$('tr[data-r]', v).forEach(tr => tr.onclick = () => { PING.sel = tr.dataset.r; PING.tab = 'overview'; render(); });
  if (PING.regions.length && !Object.keys(PING.results).length && !PING.busy) setTimeout(() => pingTest(areaRegions()), 0);
}

// ================= LAUNCH =================
const LAUNCH = { games: null, errors: [], running: null, others: [], q: '', scroll: 0, side: 0, loading: false, apps: null, sel: new Set(), log: [], busy: false };
const LAUNCH_DEFAULT = { closeApps: true, dns: true, windows: false, optimizer: false, profile: 'competitive', macros: true, priority: true };
const lopts = () => Object.assign({}, LAUNCH_DEFAULT, S.cfg.launchOpts || {});
const drawLaunch = () => { if (S.view === 'launch') render(); };
const must = (r) => { if (!r.ok) throw new Error(r.error); return r.data; };
const pickedGame = () => { const g = LAUNCH.games || []; return g.find(x => x.id === S.cfg.lastGame) || g.find(x => x.fortnite) || g[0]; };
async function loadApps() { const r = await near.launchApps(); LAUNCH.apps = r.ok ? r.data : []; drawLaunch(); }
async function loadRunning() {
  const r = await near.gamesRunning();
  LAUNCH.running = r.ok ? r.data.games : []; LAUNCH.others = r.ok ? r.data.others : [];
  if (!r.ok) toast(r.error);
}
async function loadGames() {
  if (LAUNCH.loading) { LAUNCH.again = true; return; } // e.g. a game added during a scan
  LAUNCH.loading = true; drawLaunch();
  const r = await near.gamesScan();
  if (r.ok) { LAUNCH.games = r.data.games; LAUNCH.errors = r.data.errors; } else { LAUNCH.games = LAUNCH.games || []; LAUNCH.errors = [r.error]; }
  drawLaunch(); await loadRunning();
  LAUNCH.loading = false; drawLaunch();
  if (LAUNCH.again) { LAUNCH.again = false; return loadGames(); }
}
function gameRows() {
  const all = LAUNCH.games, q = LAUNCH.q.trim().toLowerCase(), cur = pickedGame();
  if (!all) return '<div class="note empty">Looking for installed games…</div>';
  if (!all.length) return '<div class="note empty">No installed games found. Use Add game to pick a game\'s .exe file.</div>';
  const list = all.filter(g => (g.name + ' ' + g.store).toLowerCase().includes(q));
  return list.map(g => `<div class="grow-row ${g === cur ? 'cur' : ''}"><button class="gpick" data-g="${esc(g.id)}" aria-pressed="${g === cur}"><b>${esc(g.name)}</b><small>${esc(g.store)}</small></button>
    ${(LAUNCH.running || []).some(x => x.gameId === g.id) ? '<span class="pill mint">Running</span>' : ''}${g.custom ? `<button class="icon-btn" data-rm="${esc(g.id)}" title="Remove from list" aria-label="Remove ${esc(g.name)} from list">${I('trash')}</button>` : ''}</div>`).join('') || '<div class="note empty">No games match your search.</div>';
}
function viewLaunch(v) {
  const o = lopts(), game = pickedGame();
  if (!LAUNCH.apps) loadApps();
  const opts = [
    ['closeApps', 'Close background apps', 'Closes the apps you tick below to free memory and CPU.'],
    ['dns', 'Clear DNS cache', 'Fresh lookups for game servers.'],
    ['windows', 'Optimize Windows', 'Game Mode on, Game DVR and capture off, High performance power plan. Restore it in Optimizer.'],
    ['priority', 'High priority for the game', 'Raises the game\'s CPU priority once its window opens.']
  ];
  if (game?.fortnite) opts.push(
    ['optimizer', 'Apply Fortnite graphics profile', 'Writes the profile below to Fortnite\'s settings file before it starts.'],
    ['macros', 'Start selected macros', 'Your ticked Fortnite presets go live.']);
  const mem = (LAUNCH.apps || []).filter(a => LAUNCH.sel.has(a.exe)).reduce((t, a) => t + a.mb, 0);
  const open = (LAUNCH.running || []), off = LAUNCH.busy || !game;
  const proc = (p) => `<div class="optrow"><div class="t"><b>${esc(p.name)}</b><span class="note">${p.boosted ? 'High priority' : 'Not boosted'}</span></div>${p.boosted ? `<button class="btn sm" data-undo="${p.pid}">${I('revert')}Undo boost</button>` : `<button class="btn sm primary" data-boost="${p.pid}" ${LAUNCH.busy ? 'disabled' : ''}>${I('bolt')}Boost now</button>`}</div>`;
  v.innerHTML = `
  <div class="col grow" style="min-width:0">
    <section class="card pad launch-hero">
      <div class="lbl">${game ? esc(game.store) : 'Ready to play'}</div>
      <div class="opt-title launch-name">${game ? esc(game.name) : LAUNCH.games ? 'No game selected' : 'Finding games…'}</div>
      <div class="sub" style="font-size:13px">${o.closeApps && mem ? `Frees about ${fmt(mem)} MB first.` : 'Pick a game below, then launch it.'}</div>
      <div class="spacer"></div>
      <div class="row" style="margin-top:18px"><button class="btn primary launch-go" id="l-go" ${off ? 'disabled' : ''}>${I('bolt')}${LAUNCH.busy ? 'Boosting…' : 'Launch &amp; boost'}</button><button class="btn" id="l-plain" ${off ? 'disabled' : ''}>${I('play')}Launch only</button></div>
    </section>
    <section class="card pad grow" style="min-height:170px">
      <div class="row"><h2 class="grow">Installed games</h2><input class="field" id="g-q" type="search" placeholder="Search games" aria-label="Search games" value="${esc(LAUNCH.q)}" style="width:170px;height:30px"><button class="btn sm" id="g-add">${I('plus')}Add game</button><button class="icon-btn" id="g-ref" title="Refresh games" aria-label="Refresh games" ${LAUNCH.loading ? 'disabled' : ''}>${I('swap')}</button></div>
      ${LAUNCH.errors.length ? `<div class="note" style="margin-top:8px;color:#ffd2a6">${LAUNCH.errors.map(esc).join(' · ')}</div>` : ''}
      <div class="glist" id="g-list">${gameRows()}</div>
    </section>
    ${LAUNCH.log.length ? `<section class="card pad" style="max-height:190px"><div class="row between"><h2>Activity</h2><button class="btn sm ghost" id="l-clear">Clear</button></div>
      <div class="llog" style="overflow:auto">${LAUNCH.log.map(l => `<div class="lrow ${l.state}"><span class="ld"></span><span>${esc(l.text)}</span></div>`).join('')}</div></section>` : ''}
  </div>
  <div class="col launch-side" id="l-side">
    <section class="card pad">
      <h2>Boost an open game</h2>
      ${LAUNCH.running === null ? '<div class="note" style="margin-top:6px">Checking open games…</div>' : open.length ? open.map(proc).join('') : '<div class="note" style="margin-top:6px">No detected game is open. Start one and refresh, or choose its window below.</div>'}
      ${LAUNCH.others.filter(p => p.boosted).map(proc).join('')}
      ${LAUNCH.others.some(p => !p.boosted) ? `<div class="row" style="margin-top:10px"><select class="field" id="p-other" aria-label="Another open window"><option value="">Another open window…</option>${LAUNCH.others.filter(p => !p.boosted).map(p => `<option value="${p.pid}">${esc(p.name)}</option>`).join('')}</select><button class="btn sm" id="p-go" ${LAUNCH.busy ? 'disabled' : ''}>Boost</button></div>` : ''}
    </section>
    <section class="card pad">
      <h2>Boost steps</h2>
      ${opts.map(([k, t, n]) => `<div class="optrow"><div class="t"><b>${t}</b><span class="note">${n}</span></div><button class="toggle ${o[k] ? 'on' : ''}" role="switch" aria-checked="${!!o[k]}" aria-label="${t}" data-o="${k}"></button></div>`).join('')}
      ${game?.fortnite && o.optimizer ? `<div class="seg" id="l-prof" style="margin-top:6px">${[['potato', 'Potato'], ['low', 'Low'], ['competitive', 'Competitive']].map(([k, l]) => `<button data-p="${k}" class="${o.profile === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
    </section>
    <section class="card pad">
      <div class="row between"><h2>Background apps</h2><button class="icon-btn" id="l-ref" title="Refresh" aria-label="Refresh background apps">${I('swap')}</button></div>
      <div class="note" style="margin:4px 0 8px">Tick the apps to close. Save your work in them first.</div>
      ${LAUNCH.apps === null ? '<div class="note">Looking for apps…</div>' : LAUNCH.apps.length ? LAUNCH.apps.map(a => `<label class="lapp"><input type="checkbox" data-a="${a.exe}" ${LAUNCH.sel.has(a.exe) ? 'checked' : ''}><span class="grow"><b>${a.name}</b><small>${a.count} process${a.count > 1 ? 'es' : ''}</small></span><span class="note">${fmt(a.mb)} MB</span></label>`).join('') : '<div class="note">No heavy background apps running.</div>'}
    </section>
  </div>`;
  const list = $('#g-list', v), side = $('#l-side', v);
  list.scrollTop = LAUNCH.scroll; list.onscroll = () => { LAUNCH.scroll = list.scrollTop; };
  side.scrollTop = LAUNCH.side; side.onscroll = () => { LAUNCH.side = side.scrollTop; };
  $('#g-q', v).oninput = (e) => { LAUNCH.q = e.target.value; list.innerHTML = gameRows(); }; // only the list, so typing keeps focus
  list.onclick = async (e) => {
    const pick = e.target.closest('[data-g]'), rm = e.target.closest('[data-rm]');
    if (pick) { await save({ lastGame: pick.dataset.g }); drawLaunch(); }
    if (rm) { const r = await near.gameRemove(rm.dataset.rm); if (r.ok) loadGames(); else toast(r.error); }
  };
  $('#g-ref', v).onclick = loadGames;
  $('#g-add', v).onclick = async () => { const r = await near.gameAdd(); if (!r.ok) return toast(r.error); if (r.data) { await save({ lastGame: r.data }); loadGames(); } };
  $$('[data-boost]', v).forEach(b => b.onclick = () => boostOpen(Number(b.dataset.boost)));
  $$('[data-undo]', v).forEach(b => b.onclick = async () => { const r = await near.gameUndo(Number(b.dataset.undo)); toast(r.ok ? 'Previous priority restored' : r.error); await loadRunning(); drawLaunch(); });
  const go2 = $('#p-go', v); if (go2) go2.onclick = () => { const pid = Number($('#p-other', v).value); if (pid) boostOpen(pid); else toast('Choose a window first'); };
  $$('[data-o]', v).forEach(b => b.onclick = async () => { await save({ launchOpts: Object.assign(lopts(), { [b.dataset.o]: !o[b.dataset.o] }) }); render(); });
  const pr = $('#l-prof', v); if (pr) pr.onclick = async (e) => { const p = e.target.closest('button')?.dataset.p; if (p) { await save({ launchOpts: Object.assign(lopts(), { profile: p }) }); render(); } };
  $$('[data-a]', v).forEach(c => c.onchange = () => { c.checked ? LAUNCH.sel.add(c.dataset.a) : LAUNCH.sel.delete(c.dataset.a); render(); });
  $('#l-ref', v).onclick = () => { LAUNCH.apps = null; render(); };
  const cl = $('#l-clear', v); if (cl) cl.onclick = () => { LAUNCH.log = []; render(); };
  $('#l-go', v).onclick = () => launchGame(game, true);
  $('#l-plain', v).onclick = () => launchGame(game, false);
}
async function step(text, fn) {
  const l = { text, state: 'run' }; LAUNCH.log.push(l); drawLaunch();
  try { const r = await fn(); l.state = 'ok'; if (typeof r === 'string') l.text = r; } catch (e) { l.state = 'warn'; l.text = text + ' — ' + e.message; }
  drawLaunch(); return l.state === 'ok';
}
async function sharedBoost(o) {
  if (o.closeApps && LAUNCH.sel.size) await step(`Closing ${LAUNCH.sel.size} app${LAUNCH.sel.size > 1 ? 's' : ''}`, async () => { const r = must(await near.launchClose([...LAUNCH.sel])); const n = r.filter(x => x.ok).length; LAUNCH.sel.clear(); LAUNCH.apps = null; return n === r.length ? `Closed ${n} app${n > 1 ? 's' : ''}` : `Closed ${n} of ${r.length} apps (some refused)`; });
  if (o.dns) await step('Clearing DNS cache', async () => must(await near.netFlush()));
  if (o.windows) await step('Optimizing Windows', async () => { must(await near.winApply()); OPT.scan = null; return 'Windows optimized'; });
}
async function boostOpen(pid) {
  if (LAUNCH.busy) return;
  const p = [...LAUNCH.running, ...LAUNCH.others].find(x => x.pid === pid), o = lopts();
  LAUNCH.busy = true; LAUNCH.log = [];
  await sharedBoost(o);
  if (o.priority) await step(`Raising priority of ${p.name}`, async () => { must(await near.gameBoost(pid)); return `${p.name} set to High priority`; });
  if (!LAUNCH.log.length) toast('Every boost step is off. Turn one on first.');
  await loadRunning(); LAUNCH.busy = false; drawLaunch();
}
async function launchGame(game, boost) {
  if (LAUNCH.busy || !game) return;
  const o = lopts(); LAUNCH.busy = true; LAUNCH.log = [];
  await loadRunning();
  const running = LAUNCH.running.some(x => x.gameId === game.id);
  if (boost) {
    await sharedBoost(o);
    if (game.fortnite && o.optimizer) await step('Applying Fortnite graphics profile', async () => { if (running) throw new Error('Fortnite is already running'); must(await near.optApply(o.profile, {})); OPT.scan = null; return `Fortnite set to ${o.profile[0].toUpperCase() + o.profile.slice(1)}`; });
    if (game.fortnite && o.macros) await step('Starting macros', async () => { const ids = P.PRESETS.filter(p => S.cfg.presets[p.id].selected).map(p => p.id); if (!ids.length) return 'No presets ticked in Fortnite'; S.live = await near.startPresets([...new Set([...S.live, ...ids])]); return `${ids.length} preset${ids.length > 1 ? 's' : ''} live · ${label(S.cfg.toggleKey || 'F9')} pauses`; });
  }
  const started = await step(`Starting ${game.name}`, async () => { if (running) return `${game.name} is already running`; must(await near.gameLaunch(game.id)); return `${game.name} start requested`; });
  LAUNCH.busy = false; drawLaunch();
  if (!started || !boost || !o.priority) return;
  await step(`Waiting for ${game.name} to raise its priority`, async () => { const r = must(await near.gameBoostWhenRunning(game.id)); if (r === 'timeout') throw new Error('its window was not found within 4 minutes. Use Boost an open game'); return r === 'replaced' ? `Stopped waiting for ${game.name}` : `${game.name} set to High priority`; });
  await loadRunning(); drawLaunch();
}

// ================= APPEARANCE =================
const APP_DEFAULT = { mode: 'default', color: '#0b0b14', image: null, dim: 45, stars: true };
const SWATCHES = ['#050505', '#0b0b14', '#120a1f', '#0a1424', '#0b1a16', '#1a0b0b', '#1c1c1c', '#24143a'];
function appearance() { return Object.assign({}, APP_DEFAULT, S.cfg.appearance || {}); }
function applyAppearance() {
  const a = appearance(), b = document.body;
  b.style.background = '';
  if (a.mode === 'color') b.style.background = a.color;
  if (a.mode === 'image' && a.image) b.style.background = `linear-gradient(rgba(0,0,0,${a.dim / 100}), rgba(0,0,0,${a.dim / 100})), url("${a.image}") center / cover no-repeat fixed`;
  document.getElementById('stars').style.display = a.stars ? '' : 'none'; window.NearStars();
  b.classList.toggle('custom-bg', a.mode !== 'default');
}
// shrink uploads so the settings file stays small
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(), rd = new FileReader();
    rd.onload = () => { img.src = rd.result; };
    rd.onerror = () => rej(new Error('Could not read that image'));
    img.onload = () => {
      const k = Math.min(1, 1920 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', .86));
    };
    img.onerror = () => rej(new Error('Could not read that image'));
    rd.readAsDataURL(file);
  });
}
function openAppearance() {
  document.querySelector('.modal-bg')?.remove();
  const bg = h(`<div class="modal-bg"></div>`); document.body.append(bg);
  const set = async (patch) => { await save({ appearance: Object.assign(appearance(), patch) }); applyAppearance(); draw(); };
  function draw() {
    const a = appearance();
    bg.innerHTML = `<div class="card modal pad" style="width:460px">
      <div class="row between"><h2>Appearance</h2><button class="icon-btn" data-x>${I('x')}</button></div>
      <div class="note" style="margin-top:4px">Choose the background behind the menus.</div>
      <div class="seg" style="margin-top:16px" id="ap-mode">${[['default', 'Default'], ['color', 'Color'], ['image', 'Image']].map(([k, l]) => `<button data-m="${k}" class="${a.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${a.mode === 'color' ? `<div class="lbl" style="margin-top:18px">Color</div>
        <div class="swatches">${SWATCHES.map(c => `<button class="sw ${a.color === c ? 'on' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}
          <label class="sw custom" title="Pick any color">${I('plus')}<input type="color" id="ap-color" value="${a.color}"></label></div>` : ''}
      ${a.mode === 'image' ? `<div class="lbl" style="margin-top:18px">Image</div>
        <div class="ap-prev">${a.image ? '' : '<span class="note">No image yet</span>'}</div>
        <div class="row" style="margin-top:10px"><button class="btn" id="ap-up">${I('plus')}${a.image ? 'Change image' : 'Upload image'}</button>${a.image ? `<button class="icon-btn" id="ap-rm" title="Remove image">${I('trash')}</button>` : ''}</div>
        <div class="slider-box" style="margin-top:16px"><div class="head"><div class="lbl">Darken</div><span id="ap-dv">${a.dim}%</span></div><input type="range" min="0" max="90" value="${a.dim}" id="ap-dim"></div>` : ''}
      <div class="optrow" style="margin-top:10px"><div class="t"><b>Falling stars</b><span class="note">Show the star animation on top of the background.</span></div><button class="toggle ${a.stars ? 'on' : ''}" role="switch" aria-checked="${!!a.stars}" id="ap-stars"></button></div>
      <div class="row" style="margin-top:8px"><button class="btn" id="ap-reset">${I('revert')}Reset</button><div class="spacer"></div><button class="btn primary" data-x>Done</button></div></div>`;
    if (a.mode === 'image' && a.image) { const pv = bg.querySelector('.ap-prev'); pv.style.backgroundImage = `url("${a.image}")`; }
    const dim = bg.querySelector('#ap-dim');
    if (dim) { const paint = () => dim.style.setProperty('--p', dim.value / 90 * 100 + '%'); paint(); dim.oninput = () => { paint(); bg.querySelector('#ap-dv').textContent = dim.value + '%'; S.cfg.appearance = Object.assign(appearance(), { dim: +dim.value }); applyAppearance(); }; dim.onchange = () => set({ dim: +dim.value }); }
    const col = bg.querySelector('#ap-color');
    if (col) { col.oninput = () => { document.body.style.background = col.value; }; col.onchange = () => set({ color: col.value }); }
  }
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('[data-x]')) return bg.remove();
    const m = e.target.closest('[data-m]'); if (m) { const patch = { mode: m.dataset.m }; await set(patch); if (m.dataset.m === 'image' && !appearance().image) bg.querySelector('#ap-up')?.click(); return; }
    const c = e.target.closest('[data-c]'); if (c) return set({ color: c.dataset.c });
    if (e.target.closest('#ap-stars')) return set({ stars: !appearance().stars });
    if (e.target.closest('#ap-rm')) return set({ image: null });
    if (e.target.closest('#ap-reset')) { await save({ appearance: { ...APP_DEFAULT } }); applyAppearance(); return draw(); }
    if (e.target.closest('#ap-up')) {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
      inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { await set({ mode: 'image', image: await shrinkImage(f) }); toast('Background updated'); } catch (err) { toast(err.message); } };
      inp.click();
    }
  });
  draw();
}

// ---------- router ----------
const VIEWS = { bindings: viewBindings, fortnite: viewFortnite, input: viewInput, speed: viewSpeed, mouse: viewMouse, optimizer: viewOptimizer, ping: viewPing, launch: viewLaunch };
function render() {
  const v = $('#view'); S.onStats = null;
  VIEWS[S.view](v);
  $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
  paintHot();
}
function go(view) { cancelCapture(); S_EDIT.on = false; S.view = view; render(); if (view === 'launch') loadGames(); }
function paintHot() { $$('#view [data-k]').forEach(el => el.classList.toggle('hot', S.hot.has(el.dataset.k))); }

// ---------- boot ----------
(async () => {
  $$('[data-icon]').forEach(el => { if (!el.innerHTML) el.innerHTML = I(el.dataset.icon); });
  wireFooterOnce($('#view'));
  $('#nav').onclick = (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.view); };
  $$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  $$('[data-win]').forEach(b => b.onclick = () => near.win(b.dataset.win));
  const usage = async () => { if (document.hidden) return; const u = await near.usage?.(); if (u) $('#usage').innerHTML = `<span>CPU <b>${u.cpu}%</b></span><span>RAM <b>${u.ram}%</b></span>`; };
  usage(); setInterval(usage, 2000);
  const st = await near.state(); S.cfg = st.cfg; S.live = st.live || [];
  near.onRuntime((r) => { const changed = r.live.join() !== S.live.join() || !!r.paused !== !!S.paused; S.paused = !!r.paused; S.live = r.live; S.running = r.running; S.cfg.macrosEnabled = r.macrosEnabled; if (changed && ['fortnite', 'bindings', 'mouse'].includes(S.view)) render(); });
  near.onToast(toast);
  near.onInput(({ name, down }) => { down ? S.hot.add(name) : S.hot.delete(name); paintHot(); });
  near.onStats((st) => { S.stats = st; S.samplingHist.push(st.sampling || 0); if (S.samplingHist.length > 120) S.samplingHist.shift(); S.onStats?.(st); });
  applyAppearance();
  $('#appearance-btn').onclick = openAppearance;
  render();
  window.NearWelcome({
    cfg: S.cfg,
    saveImage: (img) => save({ welcomeImage: img }),
    onStart: () => go(S.view)
  });
})();
