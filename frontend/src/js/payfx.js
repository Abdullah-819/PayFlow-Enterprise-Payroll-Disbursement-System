// Visual and audio effects for the Payroll Run page (hit / miss feedback).
const PayFX = {
  reduced: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches,
  sound: localStorage.getItem('payflow.sound') !== 'off',
  _ctx: null,

  setSound(on) { this.sound = on; localStorage.setItem('payflow.sound', on ? 'on' : 'off'); },

  // ---- sound (tiny WebAudio blips, no files) ----
  tone(freq, start, dur, type = 'sine', vol = 0.06, slideTo = null) {
    if (!this.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._ctx = this._ctx || new AC();
      const c = this._ctx;
      if (c.state === 'suspended') c.resume();
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch { /* audio is optional */ }
  },
  pack: localStorage.getItem('payflow.pack') || 'clips',
  // real audio clips (frontend/sounds). part=true plays only the first moment so rapid failures don't pile up.
  _clips: {},
  clip(name, { vol = 1, max = 0, gap = 0 } = {}) {
    if (!this.sound) return;
    try {
      const now = performance.now(), c = this._clips[name] = this._clips[name] || { a: new Audio('sounds/' + name + '.mp3'), last: 0, t: 0 };
      if (gap && now - c.last < gap) return;
      c.last = now; clearTimeout(c.t);
      c.a.volume = vol; c.a.currentTime = 0;
      c.a.play().catch(() => {});
      if (max) c.t = setTimeout(() => c.a.pause(), max);
    } catch { /* audio is optional */ }
  },
  setPack(id) { this.pack = id; localStorage.setItem('payflow.pack', id); },
  noise(start, dur, vol = 0.08, from = 3000, to = 300) { // filtered white noise: booms, scratches, whooshes
    if (!this.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this._ctx = this._ctx || new AC(); const c = this._ctx;
      if (c.state === 'suspended') c.resume();
      const len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + start;
      src.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(c.destination); src.start(t);
    } catch { /* audio is optional */ }
  },
  // Sound packs. The meme-style ones are synthesised in the browser (no audio files, no downloads).
  PACKS: {
    clips: { name: 'Your clips', note: 'Chicken scream on failure (full at the end), vine boom on success' },
    classic: { name: 'Classic blips', note: 'The original soft chimes' },
    meme: { name: 'Meme classics', note: 'Sad trombone, vine boom, airhorn, record scratch' },
    cartoon: { name: 'Cartoon chaos', note: 'Boing, slide whistle, bonk, wobbly "oh no"' },
    arcade: { name: '8-bit arcade', note: 'Coin pickups and game-over jingles' },
    duck: { name: 'Quack squad', note: 'Quacks, honks and squeaks' },
  },
  ping(kind, n = 0) {
    const T = (f, st, d, ty, v, sl) => this.tone(f, st, d, ty, v, sl), p = this.pack;
    if (p === 'clips') {
      if (kind === 'hit') this.clip('vine-boom', { vol: .35, gap: 700 });
      else if (kind === 'combo') this.clip('vine-boom', { vol: .6, gap: 700 });
      else if (kind === 'done') this.clip('vine-boom', { vol: 1 });
      else if (kind === 'miss') this.clip('chicken-scream', { vol: .8, max: 700, gap: 500 });
      else if (kind === 'partial') this.clip('chicken-scream', { vol: 1 }); // the finale: play it in full
    } else if (p === 'meme') {
      if (kind === 'hit') { T(1200, 0, .07, 'square', .05); T(1800, .06, .12, 'square', .05); }
      else if (kind === 'miss') { this.noise(0, .45, .25, 400, 50); T(65, 0, .5, 'sine', .3, 38); } // vine boom
      else if (kind === 'partial') { [293, 277, 261, 246].forEach((f, i) => T(f, i * .26, i === 3 ? .9 : .25, 'sawtooth', .07, i === 3 ? f * .8 : null)); } // sad trombone
      else if (kind === 'combo') { for (let i = 0; i < 3; i++) { T(880, i * .12, .1, 'sawtooth', .06, 1400); T(660, i * .12, .1, 'square', .04, 1100); } }
      else if (kind === 'done') { for (let i = 0; i < 4; i++) { T(554, i * .18, .16, 'sawtooth', .07); T(698, i * .18, .16, 'sawtooth', .06); T(831, i * .18, .16, 'sawtooth', .05); } } // airhorn
    } else if (p === 'cartoon') {
      if (kind === 'hit') T(300, 0, .22, 'sine', .12, 900); // boing
      else if (kind === 'miss') { T(900, 0, .6, 'sine', .1, 120); T(120, .65, .15, 'square', .12, 60); this.noise(.65, .1, .15, 800, 100); } // whistle down, bonk
      else if (kind === 'partial') { T(500, 0, .2, 'sine', .1, 400); T(400, .2, .2, 'sine', .1, 300); T(300, .4, .5, 'sine', .1, 150); } // wobbly oh no
      else if (kind === 'combo') T(300, 0, .5, 'sine', .1, 1500); // slide whistle up
      else if (kind === 'done') { [392, 523, 659, 784].forEach((f, i) => T(f, i * .09, .12, 'triangle', .1)); T(200, .45, .3, 'sine', .12, 700); T(1568, .75, .3, 'triangle', .08); }
    } else if (p === 'arcade') {
      if (kind === 'hit') { T(988, 0, .07, 'square', .05); T(1319, .07, .2, 'square', .05); } // coin
      else if (kind === 'miss') [494, 466, 440, 415].forEach((f, i) => T(f, i * .08, .1, 'square', .06));
      else if (kind === 'partial') [392, 330, 262, 196, 131].forEach((f, i) => T(f, i * .13, .13, 'square', .06));
      else if (kind === 'combo') [523, 659, 784, 1047, 1319].forEach((f, i) => T(f, i * .05, .06, 'square', .05));
      else if (kind === 'done') [523, 523, 523, 415, 466, 523, 466, 523].forEach((f, i) => T(f, i * .11, .1, 'square', .06)); // level clear
    } else if (p === 'duck') {
      const quack = (st, f = 520) => { T(f, st, .14, 'sawtooth', .09, f * .6); T(f * 1.5, st, .14, 'square', .03, f * .9); };
      if (kind === 'hit') T(1500, 0, .09, 'sine', .08, 2200); // squeak
      else if (kind === 'miss') { quack(0); quack(.2, 430); } // quack quack
      else if (kind === 'partial') { quack(0, 600); quack(.2, 450); quack(.4, 300); }
      else if (kind === 'combo') { T(400, 0, .18, 'sawtooth', .1, 300); T(600, .2, .2, 'sawtooth', .1, 450); } // honk honk
      else if (kind === 'done') { [0, .15, .3, .45].forEach((st, i) => quack(st, 450 + i * 80)); T(1568, .65, .25, 'triangle', .07); }
    } else {
      if (kind === 'hit') { const f = 700 + Math.min(n, 10) * 40; T(f, 0, 0.09); T(f * 1.5, 0.07, 0.14); }
      else if (kind === 'miss') { T(190, 0, 0.32, 'sawtooth', 0.07, 70); T(95, 0.05, 0.3, 'square', 0.04, 50); }
      else if (kind === 'combo') [523, 659, 784, 1047].forEach((f, i) => T(f, i * 0.07, 0.16, 'triangle', 0.07));
      else if (kind === 'done') [523, 659, 784, 1047, 1319].forEach((f, i) => T(f, i * 0.09, 0.22, 'triangle', 0.07));
      else if (kind === 'partial') [392, 330, 262].forEach((f, i) => T(f, i * 0.12, 0.25, 'triangle', 0.07));
    }
  },

  // ---- helpers ----
  _el(tag, cls, css) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (css) e.style.cssText = css;
    document.body.appendChild(e);
    return e;
  },
  _center(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
  },
  restart(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); },

  burst(el, colors, count = 12, dist = 46) {
    if (this.reduced || !el || !el.isConnected) return;
    const { x, y } = this._center(el);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5, d = dist * (0.6 + Math.random() * 0.7);
      const p = this._el('i', 'fx-spark', `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`);
      setTimeout(() => p.remove(), 800);
    }
  },
  float(el, text, kind) {
    if (this.reduced || !el || !el.isConnected) return;
    const { x, y, r } = this._center(el);
    const f = this._el('div', 'fx-float ' + kind, `left:${x}px;top:${r.top - 4}px`);
    f.textContent = text;
    setTimeout(() => f.remove(), 1300);
  },

  // ---- hit: ring pulse, sparkles, floating amount ----
  hit(av, amountText) {
    if (!av) return;
    av.classList.remove('broken', 'crack-in');
    this.restart(av, 'hit-ring');
    this.burst(av, ['#fbbf24', '#34d399', '#964734', '#AFDDE5', '#0FA4AF'], 14, 50);
    this.float(av, amountText, 'ok');
  },

  // ---- miss: the avatar shatters into shards, then stays cracked ----
  miss(av) {
    if (!av) return;
    if (this.reduced) { av.classList.add('broken'); return; }
    const { r } = this._center(av);
    const shards = [
      '0 0,60% 0,45% 45%,0 55%', '60% 0,100% 0,100% 60%,45% 45%',
      '45% 45%,100% 60%,100% 100%,55% 100%', '45% 45%,55% 100%,0 100%,0 55%',
    ];
    const bg = getComputedStyle(av).backgroundColor, txt = av.textContent;
    av.style.visibility = 'hidden';
    shards.forEach((poly, i) => {
      const s = this._el('span', 'av fx-shard', `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background:${bg};clip-path:polygon(${poly});--tx:${(i % 2 ? 1 : -1) * (14 + Math.random() * 22)}px;--ty:${50 + Math.random() * 60}px;--rot:${(Math.random() - 0.5) * 220}deg;animation-delay:${i * 25}ms`);
      s.textContent = txt;
      setTimeout(() => s.remove(), 1000);
    });
    this.burst(av, ['#dc2626', '#f87171', '#fecaca', '#7f1d1d'], 12, 42);
    this.float(av, 'FAILED', 'bad');
    setTimeout(() => {
      if (!av.isConnected) return;
      av.style.visibility = '';
      av.classList.add('broken');
      this.restart(av, 'crack-in');
    }, 520);
  },

  // ---- retry succeeded: the cracks close up ----
  heal(av) {
    if (!av) return;
    av.classList.remove('broken', 'crack-in');
    this.restart(av, 'healed');
  },

  shake(el) { this.restart(el, 'shake'); },

  // ---- toasts ----
  toast(title, msg, kind = 'bad') {
    let box = document.getElementById('fx-toasts');
    if (!box) { box = this._el('div'); box.id = 'fx-toasts'; }
    while (box.children.length >= 2) box.firstElementChild.remove();
    const t = document.createElement('div');
    t.className = 'fx-toast ' + kind;
    t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
    t.innerHTML = `<span class="fx-toast-ic">${UI.icon(kind === 'bad' ? 'x' : 'check')}</span>
      <div><b>${UI.esc(title)}</b><div>${UI.esc(msg)}</div></div><i class="fx-toast-bar"></i>`;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('leaving'); setTimeout(() => t.remove(), 350); }, 5200);
  },
};
