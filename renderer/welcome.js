// Falling-star background + "Welcome back" start screen
(() => {
  // ---------- stars ----------
  const cv = document.getElementById('stars'), g = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, dots = [], drift = [], meteors = [], last = performance.now(), nextMeteor = 0;
  function size() {
    dpr = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    dots = Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.1 + .2, p: Math.random() * 6.28, s: .6 + Math.random() * 1.6 }));
    drift = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + .4, v: 8 + Math.random() * 22, a: .15 + Math.random() * .35 }));
  }
  function meteor() {
    const ang = (200 + Math.random() * 25) * Math.PI / 180; // down-left
    meteors.push({ x: W * (.2 + Math.random() * .9), y: -20 - Math.random() * H * .3, vx: Math.cos(ang), vy: -Math.sin(ang), sp: 420 + Math.random() * 520, len: 90 + Math.random() * 140, life: 0, max: 1.1 + Math.random() * .9 });
  }
  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (const d of dots) { const a = .25 + .55 * (.5 + .5 * Math.sin(d.p + t / 1000 * d.s)); g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 6.28); g.fill(); }
    for (const d of drift) { d.y += d.v * dt; d.x -= d.v * .25 * dt; if (d.y > H + 4) { d.y = -4; d.x = Math.random() * W * 1.2; } g.fillStyle = `rgba(255,255,255,${d.a})`; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 6.28); g.fill(); }
    const busy = document.body.classList.contains('locked');
    if (t > nextMeteor) { meteor(); nextMeteor = t + (busy ? 500 + Math.random() * 900 : 1800 + Math.random() * 3200); }
    meteors = meteors.filter(m => (m.life += dt) < m.max);
    for (const m of meteors) {
      m.x += m.vx * m.sp * dt; m.y += m.vy * m.sp * dt;
      const fade = Math.min(1, m.life * 4) * Math.max(0, 1 - m.life / m.max);
      const tx = m.x - m.vx * m.len, ty = m.y - m.vy * m.len;
      const gr = g.createLinearGradient(m.x, m.y, tx, ty);
      gr.addColorStop(0, `rgba(255,255,255,${.95 * fade})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = gr; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(tx, ty); g.stroke();
      g.fillStyle = `rgba(255,255,255,${fade})`; g.shadowColor = '#fff'; g.shadowBlur = 8; g.beginPath(); g.arc(m.x, m.y, 1.6, 0, 6.28); g.fill(); g.shadowBlur = 0;
    }
    if (!still) requestAnimationFrame(frame);
  }
  addEventListener('resize', size); size();
  requestAnimationFrame(frame);

  // ---------- start screen ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const _fmt = (d) => `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${d.getFullYear()} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const emblem = `<svg viewBox="0 0 400 400" class="emblem"><defs><radialGradient id="eg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <circle cx="200" cy="200" r="200" fill="url(#eg)"/><circle cx="200" cy="200" r="150" fill="none" stroke="#fff" stroke-opacity=".07"/><circle cx="200" cy="200" r="118" fill="none" stroke="#fff" stroke-opacity=".12" stroke-dasharray="2 7"/>
    <g transform="translate(110 110) scale(5.6)"><path d="M5 27V5h4.5l13 15.5V5H27v22h-4.5L9.5 11.5V27z" fill="#f2f2f2"/><path d="M22.5 5H27L9.5 27H5z" fill="#f2f2f2" opacity=".5"/></g></svg>`;

  window.NearWelcome = function show({ cfg, onStart, saveImage }) {
    const root = document.getElementById('welcome');
    document.body.classList.add('locked'); root.classList.add('show');
    const draw = () => {
      const img = cfg.welcomeImage;
      root.innerHTML = `<div class="wl-left">${img ? `<img class="wl-pic" alt="" draggable="false">` : emblem}
          <div class="wl-pictools"><button class="btn sm ghost" id="wl-pick">${ICONS.plus}${img ? 'Change picture' : 'Add picture'}</button>${img ? `<button class="icon-btn" id="wl-clear" title="Remove picture">${ICONS.trash}</button>` : ''}</div></div>
        <div class="wl-right"><div class="wordmark wl-mark">NEAR</div><div class="card pad wl-card">
          <div class="row between"><h2 style="font-size:26px">Welcome back</h2><span class="pill"><span style="width:11px;height:11px">${ICONS.check}</span>READY</span></div>
          <div class="note" style="margin:6px 0 18px">Your macros and settings are loaded.</div>
          <button class="btn primary wide" id="wl-start" style="height:42px">${ICONS.arrow}Start</button></div></div>`;
      if (img) root.querySelector('.wl-pic').src = img;
      root.querySelector('#wl-start').onclick = () => { root.classList.remove('show'); document.body.classList.remove('locked'); setTimeout(() => { root.innerHTML = ''; }, 400); onStart(); };
      root.querySelector('#wl-pick').onclick = () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
        inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = async () => { cfg.welcomeImage = rd.result; await saveImage(rd.result); draw(); }; rd.readAsDataURL(f); };
        inp.click();
      };
      const cl = root.querySelector('#wl-clear'); if (cl) cl.onclick = async () => { cfg.welcomeImage = null; await saveImage(null); draw(); };
      root.querySelector('#wl-start').focus();
    };
    draw();
  };
})();
