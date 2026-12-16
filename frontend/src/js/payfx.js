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
  ping(kind, n = 0) {
    if (kind === 'hit') { const f = 700 + Math.min(n, 10) * 40; this.tone(f, 0, 0.09); this.tone(f * 1.5, 0.07, 0.14); }
    else if (kind === 'miss') { this.tone(190, 0, 0.32, 'sawtooth', 0.07, 70); this.tone(95, 0.05, 0.3, 'square', 0.04, 50); }
    else if (kind === 'combo') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.07, 0.16, 'triangle', 0.07));
    else if (kind === 'done') [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, i * 0.09, 0.22, 'triangle', 0.07));
    else if (kind === 'partial') [392, 330, 262].forEach((f, i) => this.tone(f, i * 0.12, 0.25, 'triangle', 0.07));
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
    this.burst(av, ['#fbbf24', '#34d399', '#ED80E9', '#D3D3FF', '#9400D3'], 14, 50);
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
    while (box.children.length >= 3) box.firstElementChild.remove();
    const t = document.createElement('div');
    t.className = 'fx-toast ' + kind;
    t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
    t.innerHTML = `<span class="fx-toast-ic">${UI.icon(kind === 'bad' ? 'x' : 'check')}</span>
      <div><b>${UI.esc(title)}</b><div>${UI.esc(msg)}</div></div><i class="fx-toast-bar"></i>`;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('leaving'); setTimeout(() => t.remove(), 350); }, 5200);
  },
};
