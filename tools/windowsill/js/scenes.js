// The views outside the window. Each one is painted once onto a canvas, then a few
// small things (snow, rain, glints) move on a second canvas above it.
// `ui` holds the page colours that go with the view.

const TAU = Math.PI * 2;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`; };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;

function grad(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, col]) => g.addColorStop(p, col)); return g; }
function sky(c, w, h, stops) { c.fillStyle = grad(c, 0, 0, 0, h, stops); c.fillRect(0, 0, w, h); }
function glow(c, x, y, r, col, a = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(.4, rgba(col, a * .38)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

// Smooth 1D noise for ridgelines.
function ridge(r, n = 64) { const v = Array.from({ length: n + 3 }, r); return t => { const x = ((t % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return lerp(v[i], v[i + 1], k); }; }
function range(c, w, h, r, { base, amp, freq = 3, rough = .35, fill, seedShift = 0 }) {
  const a = ridge(r), b = ridge(r), d = ridge(r);
  const y = x => { const t = x / Math.max(w, 900) * freq / 64 + seedShift; return base - amp * (a(t) + b(t * 2.7) * rough + d(t * 7.3) * rough * .3); };
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w + 4; x += 3) c.lineTo(x, y(x));
  c.lineTo(w, h); c.closePath(); c.fillStyle = fill; c.fill();
  return y;
}

// A cumulus cloud: a pile of puffs with a flat base, painted shadow first, then body, then light.
function cloud(c, r, x, y, s, { shade, body, light, dir = -1 }) {
  const puffs = [], n = 9 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1, k = 1 - t * t; puffs.push([x + t * s, y - k * s * (.12 + r() * .22), s * (.13 + k * .2 + r() * .06)]); }
  for (let i = 0; i < 7; i++) { const t = (r() * 2 - 1) * .55; puffs.push([x + t * s, y - s * (.28 + r() * .26) * (1 - Math.abs(t)), s * (.14 + r() * .13)]); }
  const o = document.createElement('canvas'), pad = s * .6, W = s * 2 + pad * 2, H = s * 1.5 + pad;
  o.width = Math.max(2, Math.ceil(W)); o.height = Math.max(2, Math.ceil(H));
  const q = o.getContext('2d'); q.translate(-(x - s - pad), -(y - s * 1.25));
  const blob = (dx, dy, k, col) => { q.fillStyle = col; q.beginPath(); for (const [px, py, pr] of puffs) { q.moveTo(px + dx + pr * k, py + dy); q.arc(px + dx, py + dy, pr * k, 0, TAU); } q.fill(); };
  blob(0, 0, 1, shade);
  q.globalCompositeOperation = 'source-atop';
  q.filter = `blur(${Math.max(1, s * .022)}px)`;
  blob(dir * s * .03, -s * .05, .9, body);
  blob(dir * s * .07, -s * .11, .66, light);
  q.filter = 'none';
  // flatten and fade the base into the air
  q.globalCompositeOperation = 'destination-out';
  q.fillStyle = grad(q, 0, y - s * .1, 0, y + s * .22, [[0, 'rgba(0,0,0,0)'], [.75, 'rgba(0,0,0,.92)'], [1, '#000']]);
  q.fillRect(x - s - pad, y - s * .1, W, s);
  c.drawImage(o, x - s - pad, y - s * 1.25);
}
function pine(c, x, y, s, col, snow) {
  c.fillStyle = col; c.fillRect(x - s * .03, y - s * .12, s * .06, s * .14);
  for (let i = 0; i < 4; i++) {
    const top = y - s * (1 - i * .16), bot = y - s * (.62 - i * .185), hw = s * (.13 + i * .062);
    c.fillStyle = col; c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x + hw * .35, lerp(top, bot, .7), x + hw, bot); c.quadraticCurveTo(x, bot + s * .045, x - hw, bot); c.quadraticCurveTo(x - hw * .35, lerp(top, bot, .7), x, top); c.fill();
    if (snow) { c.fillStyle = snow; c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x - hw * .35, lerp(top, bot, .7), x - hw, bot); c.quadraticCurveTo(x - hw * .55, bot - s * .02, x - hw * .32, bot - s * .012); c.quadraticCurveTo(x - hw * .2, lerp(top, bot, .6), x, top); c.fill(); }
  }
}
function soft(c, w, h, k, paint) { let o = document.createElement('canvas'); o.width = Math.ceil(w / k); o.height = Math.ceil(h / k); let q = o.getContext('2d'); q.scale(1 / k, 1 / k); paint(q); for (const m of [k / 2.2, k / 4.5]) { const n = document.createElement('canvas'); n.width = Math.ceil(w / m); n.height = Math.ceil(h / m); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, n.width, n.height); o = n; } c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(o, 0, 0, w, h); c.restore(); }
function stars(c, w, h, r, n, col) { for (let i = 0; i < n; i++) { const s = r() ** 3; disc(c, r() * w, r() ** 1.3 * h, .5 + s * 1.3, rgba(col, .25 + s * .75)); } }
function grain(c, w, h, r, a) { c.save(); c.globalAlpha = a; for (let i = 0; i < w * h / 900; i++) { c.fillStyle = r() > .5 ? '#fff' : '#000'; c.fillRect(r() * w, r() * h, 1.2, 1.2); } c.restore(); }

// ---------------------------------------------------------------- the views

export const SCENES = {
  strawberry: {
    name: 'Strawberry sky', sound: 'wind', dark: false,
    ui: { sheet: '#fffafa', ink: '#46263a', muted: '#94707f', line: '#f3dbe0', soft: '#fdeaee', accent: '#c9356a', mark: '#ffd3dd', chrome: '#5b2947', veil: 'rgba(255,240,243,.72)' },
    paint(c, w, h) {
      const r = rng(11), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#e98fb4'], [.28, '#f7acb9'], [.55, '#ffcdbb'], [.8, '#ffe6cd'], [1, '#fff1dd']]);
      const sx = w * (w < 700 ? .74 : .915), sy = h * (w < 700 ? .27 : .24); // on wide screens the page covers the middle, so the good parts sit at the sides
      glow(c, sx, sy, u * .5, '#fff3cf', .95); disc(c, sx, sy, u * .034, '#fffbe9');
      c.save(); c.globalAlpha = .5; for (let i = 0; i < 9; i++) { c.fillStyle = grad(c, 0, 0, w, 0, [[0, 'rgba(255,255,255,0)'], [.5, 'rgba(255,245,240,.7)'], [1, 'rgba(255,255,255,0)']]); c.beginPath(); c.ellipse(r() * w, h * (.05 + r() * .3), u * (.18 + r() * .2), 2 + r() * 5, -.03, 0, TAU); c.fill(); } c.restore();
      const far = { shade: '#ee9fb6', body: '#fbc3c6', light: '#ffe0d5', dir: 1 }, near = { shade: '#e583a6', body: '#fab3c1', light: '#fff0e8', dir: 1 };
      for (let i = 0; i < 7; i++) cloud(c, r, w * (i / 6), h * (.45 + r() * .06), u * (.09 + r() * .06), far);
      cloud(c, r, w * (w < 700 ? .13 : .1), h * (w < 700 ? .33 : .43), u * (w < 700 ? .19 : .16), near); cloud(c, r, w * .93, h * .47, u * .2, near); cloud(c, r, w * .5, h * .2, u * .085, far);
      for (let i = 0; i < 9; i++) cloud(c, r, w * ((i * 5 % 9) / 8) + (r() - .5) * 60, h * (.6 + r() * .07), u * (.1 + r() * .06), { shade: '#ee9db8', body: '#fbb8c5', light: '#ffdeda', dir: .4 });
      for (let i = 0; i < 11; i++) cloud(c, r, w * ((i * 4 % 11) / 10) + (r() - .5) * 60, h * (.74 + r() * .06), u * (.11 + r() * .07), { shade: '#e58db0', body: '#f7a9c0', light: '#ffd0d6', dir: .4 });
      for (let i = 0; i < 11; i++) cloud(c, r, w * ((i * 4 % 11) / 10) + (r() - .5) * 60, h * (.9 + r() * .05), u * (.13 + r() * .07), { shade: '#dc82ab', body: '#f09dbb', light: '#ffc1d0', dir: .4 });
      c.fillStyle = grad(c, 0, h * .8, 0, h, [[0, 'rgba(236,156,187,0)'], [1, 'rgba(236,150,184,.95)']]); c.fillRect(0, h * .8, w, h * .2);
      // a small balloon, far off
      const bx = w * (w < 700 ? .2 : .125), by = h * (w < 700 ? .13 : .155), b = u * .02 + 6;
      c.fillStyle = '#c9356a'; c.beginPath(); c.moveTo(bx - b * .28, by + b * 1.18); c.bezierCurveTo(bx - b * 1.35, by + b * .2, bx - b * .95, by - b, bx, by - b); c.bezierCurveTo(bx + b * .95, by - b, bx + b * 1.35, by + b * .2, bx + b * .28, by + b * 1.18); c.fill();
      c.fillStyle = '#fff0e8'; c.beginPath(); c.moveTo(bx - b * .1, by + b * 1.18); c.bezierCurveTo(bx - b * .55, by + b * .1, bx - b * .4, by - b * .85, bx, by - b); c.bezierCurveTo(bx + b * .4, by - b * .85, bx + b * .55, by + b * .1, bx + b * .1, by + b * 1.18); c.fill();
      c.strokeStyle = '#7d2a50'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx - b * .24, by + b * 1.2); c.lineTo(bx - b * .17, by + b * 1.55); c.moveTo(bx + b * .24, by + b * 1.2); c.lineTo(bx + b * .17, by + b * 1.55); c.stroke(); c.fillStyle = '#7d2a50'; c.fillRect(bx - b * .2, by + b * 1.55, b * .4, b * .3);
    },
    move: { kind: 'motes', n: 16, col: '#fffaf0' },
  },

  moonlake: {
    name: 'Moon lake', sound: 'crickets', dark: true,
    ui: { sheet: '#1c1f47', ink: '#e9e6fa', muted: '#a5a3cf', line: '#34376a', soft: '#282b5a', accent: '#f0b4d4', mark: '#5a4588', chrome: '#f1ecff', veil: 'rgba(24,26,64,.66)' },
    paint(c, w, h) {
      const r = rng(5), u = Math.min(w, 1500), H = h * .56;
      sky(c, w, h, [[0, '#11143a'], [.24, '#2b2d69'], [.42, '#6a5a9c'], [.56, '#c993b8']]);
      stars(c, w, H * .75, r, Math.round(w * h / 5200), '#ffffff');
      const mx = w * (w < 700 ? .7 : .115), my = h * (w < 700 ? .17 : .22), mr = u * .042 + 8; glow(c, mx, my, mr * 7, '#ffe9f3', .6); disc(c, mx, my, mr, '#fff6ee');
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.clip(); c.globalAlpha = .55;[[-.3, -.2, .3], [.25, .25, .22], [.35, -.35, .14], [-.15, .45, .16]].forEach(([a, b, s]) => disc(c, mx + a * mr, my + b * mr, s * mr, '#f0d8e2')); c.restore();
      for (let i = 0; i < 5; i++) cloud(c, r, w * (.05 + i * .24), H - h * .06 + r() * 14, u * (.08 + r() * .05), { shade: '#8d6fa8', body: '#b286b4', light: '#e6b3cb', dir: 1 });
      range(c, w, H, r, { base: H + 10, amp: h * .13, freq: 7, fill: grad(c, 0, H - h * .17, 0, H, [[0, '#5d5594'], [1, '#8d73a9']]) });
      range(c, w, H, r, { base: H + 8, amp: h * .075, freq: 12, fill: '#3c3b78' });
      for (let x = -10; x < w + 20; x += 7 + r() * 9) pine(c, x, H + 4, u * .018 + r() * u * .022, '#232558');
      // the lake is the sky again, darker and broken into strokes
      c.save(); c.translate(0, H * 2); c.scale(1, -1); c.drawImage(c.canvas, 0, 0, c.canvas.width, c.canvas.height * (H / h), 0, 0, w, H); c.restore();
      c.fillStyle = grad(c, 0, H, 0, h, [[0, 'rgba(48,40,104,.35)'], [.5, 'rgba(24,26,72,.72)'], [1, 'rgba(14,16,48,.94)']]); c.fillRect(0, H, w, h - H);
      for (let i = 0; i < 260; i++) { const t = r() ** 1.5, y = H + 4 + t * (h - H), l = lerp(14, 110, t) * (.4 + r()); c.fillStyle = r() > .5 ? rgba('#c9a4d4', .16 * (1 - t) + .04) : rgba('#10123a', .25); c.fillRect(r() * w - l / 2, y, l, lerp(.8, 2.6, t)); }
      for (let i = 0; i < 90; i++) { const t = r(), y = H + 3 + t * (h - H) * .95, l = lerp(6, mr * 1.7, t) * (.3 + r() * .8); c.fillStyle = rgba('#fff0ee', lerp(.75, .2, t)); c.beginPath(); c.ellipse(mx + (r() - .5) * lerp(mr, mr * 2.4, t), y, l, lerp(.8, 2, t), 0, 0, TAU); c.fill(); }
      // a rowing boat with its lamp on
      const bx = w * (w < 700 ? .24 : .1), by = H + h * .2, b = u * .035 + 12;
      glow(c, bx + b * .55, by - b * .5, b * 2, '#ffc9a8', .75); c.fillStyle = 'rgba(8,10,36,.5)'; c.beginPath(); c.ellipse(bx, by + b * .2, b * 1.25, b * .1, 0, 0, TAU); c.fill();
      c.fillStyle = '#0f1138'; c.beginPath(); c.moveTo(bx - b * 1.1, by - b * .16); c.quadraticCurveTo(bx, by + b * .06, bx + b * 1.1, by - b * .2); c.quadraticCurveTo(bx + b * .75, by + b * .24, bx, by + b * .24); c.quadraticCurveTo(bx - b * .8, by + b * .24, bx - b * 1.1, by - b * .16); c.fill();
      c.strokeStyle = '#0f1138'; c.lineWidth = Math.max(1.4, b * .05); c.beginPath(); c.moveTo(bx + b * .55, by); c.lineTo(bx + b * .55, by - b * .62); c.stroke(); c.fillStyle = '#ffe6c4'; c.fillRect(bx + b * .47, by - b * .62, b * .16, b * .22);
    },
    move: { kind: 'twinkle', n: 34, col: '#ffffff', top: .36 },
  },

  rain: {
    name: 'Rainy window', sound: 'rain', dark: true,
    ui: { sheet: '#1e2f36', ink: '#e4eeee', muted: '#98b0b3', line: '#344a52', soft: '#293d45', accent: '#ffb59a', mark: '#74503f', chrome: '#eef6f5', veil: 'rgba(24,40,46,.66)' },
    paint(c, w, h) {
      const r = rng(23), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#24414c'], [.4, '#3c6069'], [.62, '#6c7f7c'], [1, '#1b2f37']]);
      // the street outside, out of focus
      soft(c, w, h, 11, c => {
      for (let i = 0; i < 16; i++) { const bw = w * (.05 + r() * .07), bh = h * (.22 + r() * .36), x = w * i / 15 - bw / 2; c.fillStyle = mix('#1d3540', '#3a5a62', r()); c.fillRect(x, h * .74 - bh, bw, h); for (let k = 0; k < bh * bw / 900; k++) { if (r() > .55) continue; c.fillStyle = rgba(r() > .3 ? '#ffd2a0' : '#bfe6df', .35 + r() * .5); c.fillRect(x + r() * bw * .85, h * .74 - bh + r() * bh, 5 + r() * 5, 7 + r() * 6); } }
      c.fillStyle = grad(c, 0, h * .72, 0, h, [[0, '#23393f'], [1, '#15262c']]); c.fillRect(0, h * .72, w, h * .3);
      for (let i = 0; i < 40; i++) { const x = r() * w; c.fillStyle = rgba(['#ffb27d', '#ff8f7a', '#ffd9a0', '#9fe0d4'][i % 4], .16); c.fillRect(x, h * .72, 6 + r() * 14, h * (.08 + r() * .2)); }
      });
      c.save(); c.globalCompositeOperation = 'screen';
      c.filter = 'blur(1.6px)';
      for (let i = 0; i < 84; i++) { const near = r() ** 1.6, R = u * (.005 + near * .024) + 4, x = r() * w, y = h * (.71 + (r() + r() - 1) * (.1 + near * .2)), col = ['#ff9a4d', '#ff6f52', '#ffc463', '#59c9b6', '#ff7f97', '#ffb15a'][Math.floor(r() * 6)], a = lerp(.75, .3, near); glow(c, x, y, R * 2.6, col, a * .35); const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, rgba(col, a * .8)); g.addColorStop(.85, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); }
      c.filter = 'none';
      c.restore();
      c.fillStyle = 'rgba(190,220,220,.07)'; c.fillRect(0, 0, w, h);
      // drops resting on the glass, each with the light upside down in it
      const drop = (x, y, s) => { c.fillStyle = 'rgba(10,24,30,.42)'; c.beginPath(); c.ellipse(x, y + s * .12, s * .95, s * 1.12, 0, 0, TAU); c.fill(); c.fillStyle = grad(c, 0, y - s, 0, y + s, [[0, 'rgba(28,52,60,.85)'], [.55, 'rgba(120,156,158,.7)'], [1, 'rgba(236,246,242,.92)']]); c.beginPath(); c.ellipse(x, y, s * .86, s, 0, 0, TAU); c.fill(); if (s > 2) disc(c, x - s * .3, y - s * .42, s * .2, 'rgba(255,255,255,.9)'); };
      for (let i = 0; i < w * h / 1100; i++) drop(r() * w, r() * h, .8 + r() ** 5 * 8);
      for (let i = 0; i < w / 46; i++) { const x = r() * w, y = r() * h, l = 40 + r() * 190, s = 2.4 + r() * 2.6; c.strokeStyle = grad(c, 0, y - l, 0, y, [[0, 'rgba(220,238,236,0)'], [1, 'rgba(220,238,236,.32)']]); c.lineWidth = s * 1.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y - l); c.bezierCurveTo(x + 5, y - l * .6, x - 5, y - l * .3, x, y); c.stroke(); drop(x, y, s + 1.6); }
    },
    move: { kind: 'rain', n: 60, col: '#dff0ee' },
  },

  matcha: {
    name: 'Matcha hills', sound: 'birds', dark: false,
    ui: { sheet: '#fcfef6', ink: '#24351f', muted: '#6f8264', line: '#dfe9cf', soft: '#eef5e0', accent: '#4a7a1f', mark: '#e2f0a8', chrome: '#1f3d22', veil: 'rgba(246,251,234,.74)' },
    paint(c, w, h) {
      const r = rng(9), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#a9dbe0'], [.3, '#d5eedd'], [.5, '#fbf7d6']]);
      glow(c, w * .24, h * .2, u * .4, '#fffbe0', .95);
      for (let i = 0; i < 4; i++) cloud(c, r, w * (.12 + i * .28), h * (.14 + r() * .1), u * (.07 + r() * .07), { shade: '#c4e0dc', body: '#eef8ee', light: '#ffffff' });
      const layers = [['#bcdcc6', '#d3e8c9', .36, .12, 6], ['#93c5a0', '#b9dba4', .43, .1, 7], ['#69aa72', '#9acb7c', .53, .1, 6]];
      for (const [a, b, y, amp, f] of layers) { range(c, w, h, r, { base: h * y + h * .06, amp: h * amp, freq: f, rough: .2, fill: grad(c, 0, h * (y - amp), 0, h * (y + .12), [[0, a], [1, b]]) }); c.fillStyle = grad(c, 0, h * y, 0, h * (y + .1), [[0, 'rgba(252,252,226,0)'], [1, 'rgba(252,252,226,.55)']]); c.fillRect(0, h * y, w, h * .1); }
      // tea rows wrapped around three near hills
      const hill = (cx, cy, rx, ry, a, b, lines) => {
        c.save(); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI, TAU); c.lineTo(cx + rx, h + 5); c.lineTo(cx - rx, h + 5); c.closePath(); c.fillStyle = grad(c, cx - rx, 0, cx + rx, 0, [[0, a], [1, b]]); c.fill(); c.clip();
        for (let i = 0; i < lines; i++) { const t = i / lines, yy = cy - ry + (h - cy + ry) * (t ** 1.25) + 8, th = lerp(4, 19, t) * (u / 1300 + .25);
          c.strokeStyle = rgba('#1f5a2c', .5); c.lineWidth = th; c.beginPath(); c.ellipse(cx, yy + ry * .95 + th * .35, rx * 1.12, ry * .95, 0, Math.PI, TAU); c.stroke();
          c.strokeStyle = mix('#5fa03c', '#8cc44b', r() * .5 + .3); c.lineWidth = th * .72; c.beginPath(); c.ellipse(cx, yy + ry * .95, rx * 1.12, ry * .95, 0, Math.PI, TAU); c.stroke();
          c.strokeStyle = grad(c, cx - rx, 0, cx + rx, 0, [[0, 'rgba(226,245,150,.75)'], [.7, 'rgba(226,245,150,.12)'], [1, 'rgba(226,245,150,0)']]); c.lineWidth = th * .2; c.beginPath(); c.ellipse(cx, yy + ry * .95 - th * .22, rx * 1.12, ry * .95, 0, Math.PI, TAU); c.stroke(); }
        c.restore();
      };
      hill(w * .62, h * .72, Math.max(w * .5, 380), h * .2, '#7fbb55', '#4f943f', 9);
      hill(w * .02, h * .82, Math.max(w * .42, 330), h * .27, '#86c052', '#3f8a3c', 11);
      hill(w * 1.02, h * .88, Math.max(w * .4, 320), h * .3, '#74b34a', '#35803a', 11);
      // a hut with a tiled roof
      const x = w * (w < 700 ? .8 : .86), y = h * .575, s = u * .03 + 8; c.fillStyle = '#fff8e6'; c.fillRect(x - s * .7, y - s * .5, s * 1.4, s * .75); c.fillStyle = '#e3d8b8'; c.fillRect(x + s * .2, y - s * .5, s * .5, s * .75); c.fillStyle = '#7a5134'; c.fillRect(x - s * .2, y - s * .25, s * .3, s * .5);
      c.fillStyle = '#d9694f'; c.beginPath(); c.moveTo(x - s * 1.05, y - s * .42); c.quadraticCurveTo(x - s * .55, y - s * .62, x - s * .42, y - s * 1.08); c.lineTo(x + s * .42, y - s * 1.08); c.quadraticCurveTo(x + s * .55, y - s * .62, x + s * 1.05, y - s * .42); c.closePath(); c.fill(); c.fillStyle = 'rgba(120,40,30,.3)'; c.beginPath(); c.moveTo(x + s * .1, y - s * 1.08); c.lineTo(x + s * .42, y - s * 1.08); c.quadraticCurveTo(x + s * .55, y - s * .62, x + s * 1.05, y - s * .42); c.lineTo(x + s * .25, y - s * .42); c.fill();
    },
    move: { kind: 'motes', n: 18, col: '#ffffe2' },
  },

  snow: {
    name: 'First snow', sound: 'fire', dark: false,
    ui: { sheet: '#fbfaff', ink: '#2b2a52', muted: '#77769f', line: '#e0def2', soft: '#efedfb', accent: '#5b4bc0', mark: '#ddd4ff', chrome: '#ffffff', veil: 'rgba(66,62,124,.5)' },
    paint(c, w, h) {
      const r = rng(31), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#4a4a94'], [.28, '#7f78bd'], [.5, '#c5a9d6'], [.66, '#f2ccd9']]);
      stars(c, w, h * .3, r, Math.round(w / 9), '#ffffff');
      for (let i = 0; i < 6; i++) cloud(c, r, w * i / 5, h * (.4 + r() * .05), u * (.1 + r() * .06), { shade: '#a894cb', body: '#cbb0d9', light: '#f0cede', dir: 1 });
      const y1 = range(c, w, h, r, { base: h * .56, amp: h * .24, freq: 9, rough: .55, fill: grad(c, 0, h * .26, 0, h * .56, [[0, '#e9e2f7'], [1, '#b9add9']]) });
      c.save(); c.beginPath(); c.moveTo(0, h * .6); for (let x = 0; x <= w; x += 3) c.lineTo(x, y1(x)); c.lineTo(w, h * .6); c.clip(); c.fillStyle = 'rgba(126,114,182,.34)'; for (let x = 20; x < w; x += 6) { if (y1(x) < y1(x - 9) && y1(x) < y1(x + 9)) { const y = y1(x); c.beginPath(); c.moveTo(x, y - 2); c.lineTo(x + 20, y + h * .05); c.lineTo(x + 6, y + h * .075); c.lineTo(x + 34, y + h * .14); c.lineTo(x + 22, y + h * .2); c.lineTo(x + h * .24, y + h * .3); c.lineTo(x + h * .2, y + h * .1); c.fill(); } } c.restore();
      c.fillStyle = grad(c, 0, h * .4, 0, h * .6, [[0, 'rgba(222,205,232,0)'], [1, 'rgba(232,214,236,.9)']]); c.fillRect(0, h * .4, w, h * .2);
      for (let x = -10; x < w + 20; x += 10 + r() * 14) pine(c, x, h * .6 + r() * 8, u * .035 + r() * u * .035, mix('#7a73b4', '#645da0', r()), 'rgba(238,232,250,.75)');
      range(c, w, h, r, { base: h * .64, amp: h * .06, freq: 3, rough: .1, fill: grad(c, 0, h * .58, 0, h * .8, [[0, '#f6f1fd'], [1, '#cfc7ea']]) });
      // the cabin, someone is home
      const x = w * (w < 700 ? .22 : .115), y = h * .66, s = u * .055 + 14;
      glow(c, x, y - s * .25, s * 3.2, '#ffc58e', .6);
      c.fillStyle = '#5a3f63'; c.fillRect(x - s * .8, y - s * .7, s * 1.6, s * .85); c.fillStyle = '#48325a'; for (let i = 0; i < 5; i++) c.fillRect(x - s * .8, y - s * .7 + i * s * .17, s * 1.6, s * .03);
      c.fillStyle = '#ffd08a'; c.fillRect(x - s * .58, y - s * .48, s * .42, s * .36); c.fillRect(x + s * .3, y - s * .48, s * .34, s * .36); c.fillStyle = '#fff0c2'; c.fillRect(x - s * .54, y - s * .44, s * .16, s * .13); c.strokeStyle = '#48325a'; c.lineWidth = s * .035; c.beginPath(); c.moveTo(x - s * .37, y - s * .48); c.lineTo(x - s * .37, y - s * .12); c.moveTo(x + s * .47, y - s * .48); c.lineTo(x + s * .47, y - s * .12); c.stroke(); c.fillStyle = '#7c3b52'; c.fillRect(x - s * .06, y - s * .5, s * .26, s * .65);
      c.fillStyle = '#7a5a80'; c.fillRect(x + s * .4, y - s * 1.42, s * .2, s * .5); c.fillStyle = '#fff'; c.fillRect(x + s * .37, y - s * 1.47, s * .26, s * .09);
      c.fillStyle = '#fdfbff'; c.beginPath(); c.moveTo(x - s * 1.06, y - s * .62); c.quadraticCurveTo(x - s * .5, y - s * .95, x, y - s * 1.38); c.quadraticCurveTo(x + s * .5, y - s * .95, x + s * 1.06, y - s * .62); c.quadraticCurveTo(x + s * .8, y - s * .56, x + s * .55, y - s * .66); c.quadraticCurveTo(x, y - s * .56, x - s * .5, y - s * .66); c.quadraticCurveTo(x - s * .8, y - s * .55, x - s * 1.06, y - s * .62); c.fill(); c.fillStyle = 'rgba(170,155,214,.45)'; c.beginPath(); c.moveTo(x, y - s * 1.38); c.quadraticCurveTo(x + s * .5, y - s * .95, x + s * 1.06, y - s * .62); c.quadraticCurveTo(x + s * .6, y - s * .8, x + s * .1, y - s * 1.1); c.fill();
      for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(240,230,250,${.32 - i * .045})`; disc(c, x + s * .5 + Math.sin(i) * s * .14 + i * s * .1, y - s * (1.62 + i * .24), s * (.1 + i * .05), c.fillStyle); }
      range(c, w, h, r, { base: h * .82, amp: h * .12, freq: 2, rough: .1, fill: grad(c, 0, h * .7, 0, h, [[0, '#ffffff'], [.5, '#e4def5'], [1, '#b9b0de']]) });
      for (const [px, py, ps] of [[.93, .8, .3], [.84, .84, .22], [1, .9, .4], [.02, .93, .36], [.12, .96, .24]]) pine(c, w * px, h * py, u * ps * .8, '#574f95', '#fbf8ff');
    },
    move: { kind: 'snow', n: 90, col: '#ffffff' },
  },

  sea: {
    name: 'Sea glass', sound: 'waves', dark: false,
    ui: { sheet: '#ffffff', ink: '#0f3743', muted: '#5d8590', line: '#d3e9ea', soft: '#e6f5f4', accent: '#0a7685', mark: '#ffe3a6', chrome: '#0b3d4a', veil: 'rgba(236,250,249,.74)' },
    paint(c, w, h) {
      const r = rng(17), u = Math.min(w, 1500), H = h * .47;
      sky(c, w, H, [[0, '#4fb3d4'], [.55, '#9adbe2'], [1, '#e4f7ea']]);
      cloud(c, r, w * .82, H - h * .02, u * .25, { shade: '#a7d8e2', body: '#eefafa', light: '#ffffff', dir: -1 }); cloud(c, r, w * .12, H - h * .015, u * .17, { shade: '#a7d8e2', body: '#eefafa', light: '#ffffff', dir: -1 }); cloud(c, r, w * .45, h * .17, u * .075, { shade: '#a9dbe4', body: '#eefafa', light: '#ffffff' });
      for (let i = 0; i < 6; i++) cloud(c, r, w * i / 5, H, u * (.05 + r() * .05), { shade: '#b9e2e4', body: '#f0fbf8', light: '#fff' });
      c.fillStyle = grad(c, 0, H, 0, h * .86, [[0, '#1f8fae'], [.35, '#35b3bf'], [.75, '#83dbce'], [1, '#c9f0dc']]); c.fillRect(0, H, w, h - H);
      for (let i = 0; i < 420; i++) { const t = r() ** 1.4, y = H + 2 + t * h * .36, l = lerp(8, 80, t) * (.3 + r()); c.fillStyle = r() > .45 ? `rgba(255,255,255,${.1 + r() * .22})` : 'rgba(8,104,130,.16)'; c.beginPath(); c.ellipse(r() * w, y, l, lerp(.6, 2.2, t), 0, 0, TAU); c.fill(); }
      // sand and the last of a wave
      const line = (base, amp, k) => { const a = ridge(rng(k)); return x => base + Math.sin(x / u * 5 + k) * amp + a(x / u * .05) * amp; };
      const under = (f, fill) => { c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 4; x += 4) c.lineTo(x, f(x)); c.lineTo(w, h); c.fillStyle = fill; c.fill(); };
      const f = line(h * .845, h * .016, 3); under(x => f(x) - h * .03, 'rgba(214,246,232,.75)'); under(x => f(x) - 7, '#ffffff'); under(f, grad(c, 0, h * .82, 0, h, [[0, '#dcc79a'], [.22, '#f3e2b8'], [1, '#fbeecb']]));
      for (let i = 0; i < w * .5; i++) { const x = r() * w, y = f(x) + 8 + r() * (h - f(x)); c.fillStyle = r() > .5 ? 'rgba(180,142,84,.35)' : 'rgba(255,255,255,.7)'; c.fillRect(x, y, 1.6, 1.2); }
      // a sailing boat
      const x = w * (w < 700 ? .72 : .9), y = H + h * .1, s = u * .038 + 13; c.fillStyle = 'rgba(8,90,112,.25)'; c.beginPath(); c.ellipse(x, y + s * .3, s * 1.1, s * .1, 0, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x + s * .05, y - s * 1.75); c.quadraticCurveTo(x + s * .95, y - s * .8, x + s * .85, y - s * .16); c.lineTo(x + s * .05, y - s * .16); c.fill(); c.fillStyle = '#ff8a73'; c.beginPath(); c.moveTo(x - s * .06, y - s * 1.45); c.quadraticCurveTo(x - s * .4, y - s * .6, x - s * .75, y - s * .16); c.lineTo(x - s * .06, y - s * .16); c.fill();
      c.strokeStyle = '#7b4c34'; c.lineWidth = s * .05; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s * 1.85); c.stroke(); c.fillStyle = '#0d5468'; c.beginPath(); c.moveTo(x - s, y - s * .06); c.lineTo(x + s * 1.08, y - s * .06); c.quadraticCurveTo(x + s * .8, y + s * .28, x + s * .4, y + s * .28); c.lineTo(x - s * .55, y + s * .28); c.quadraticCurveTo(x - s * .9, y + s * .2, x - s, y - s * .06); c.fill();
      // sea glass on the sand
      const cols = ['#4fb8a8', '#7fd4c3', '#ff9c86', '#5aa9c9', '#f6d37a', '#9fd6b0']; for (let i = 0; i < 16; i++) { const gx = (i % 2 ? w * (.78 + r() * .2) : w * (.02 + r() * .2)), gy = h * (.89 + r() * .09), g = u * (.006 + r() * .006) + 3; c.fillStyle = 'rgba(150,112,60,.3)'; c.beginPath(); c.ellipse(gx + 2, gy + g * .55, g, g * .5, 0, 0, TAU); c.fill(); c.fillStyle = rgba(cols[i % 6], .88); c.beginPath(); c.ellipse(gx, gy, g, g * .66, r() * 3, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(gx - g * .3, gy - g * .22, g * .35, g * .14, -.4, 0, TAU); c.fill(); }
    },
    move: { kind: 'glints', n: 40, col: '#ffffff', top: .49, bottom: .8 },
  },

  jelly: {
    name: 'Jellyfish hour', sound: 'deep', dark: true,
    ui: { sheet: '#0d2438', ink: '#e3f3f6', muted: '#8db4c4', line: '#1f3f57', soft: '#163249', accent: '#ff9ec7', mark: '#7a3a6d', chrome: '#e6f7fa', veil: 'rgba(10,38,60,.66)' },
    paint(c, w, h) {
      const r = rng(41), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#1c7f95'], [.22, '#125a7c'], [.55, '#0c3459'], [1, '#081a38']]);
      c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 11; i++) { const x = w * (.1 + r() * .9), sw = 30 + r() * 110, l = h * (.45 + r() * .5); c.fillStyle = grad(c, 0, 0, 0, l, [[0, 'rgba(150,240,235,.2)'], [1, 'rgba(120,220,230,0)']]); c.beginPath(); c.moveTo(x, -5); c.lineTo(x + sw, -5); c.lineTo(x + sw * 1.5 - l * .32, l); c.lineTo(x - sw * .6 - l * .32, l); c.fill(); } c.restore();
      // a whale going somewhere, far off
      const wx = w * (w < 700 ? .72 : .8), wy = h * .15, k = u * .085 + 18; c.save(); c.globalAlpha = .55; c.fillStyle = '#0d4a6d'; c.beginPath(); c.moveTo(wx - k * 1.3, wy + k * .05); c.bezierCurveTo(wx - k * 1.2, wy - k * .42, wx - k * .2, wy - k * .48, wx + k * .55, wy - k * .1); c.quadraticCurveTo(wx + k * .95, wy + k * .02, wx + k * 1.2, wy - k * .22); c.quadraticCurveTo(wx + k * 1.42, wy - k * .42, wx + k * 1.68, wy - k * .36); c.quadraticCurveTo(wx + k * 1.5, wy - k * .16, wx + k * 1.38, wy - k * .06); c.quadraticCurveTo(wx + k * 1.6, wy + k * .06, wx + k * 1.7, wy + k * .2); c.quadraticCurveTo(wx + k * 1.4, wy + k * .18, wx + k * 1.2, wy + k * .02); c.bezierCurveTo(wx + k * .7, wy + k * .28, wx - k * .5, wy + k * .5, wx - k * 1.05, wy + k * .28); c.quadraticCurveTo(wx - k * 1.28, wy + k * .2, wx - k * 1.3, wy + k * .05); c.fill(); c.beginPath(); c.moveTo(wx - k * .35, wy + k * .28); c.quadraticCurveTo(wx - k * .2, wy + k * .75, wx + k * .15, wy + k * .85); c.quadraticCurveTo(wx + k * .08, wy + k * .5, wx - k * .02, wy + k * .26); c.fill(); c.strokeStyle = 'rgba(140,210,220,.4)'; c.lineWidth = 1; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(wx - k * (1.18 - i * .03), wy + k * (.12 + i * .05)); c.quadraticCurveTo(wx - k * .8, wy + k * (.2 + i * .06), wx - k * .42, wy + k * (.17 + i * .055)); c.stroke(); } c.restore();
      const jelly = (x, y, s, a, b, al = 1) => {
        c.save(); c.globalAlpha = al; glow(c, x, y, s * 3, a, .42);
        for (let i = 0; i < 9; i++) { const t = i / 8 * 2 - 1, L = s * (2.3 + r() * 1.7), p = r() * TAU; c.strokeStyle = grad(c, 0, y, 0, y + L, [[0, rgba(b, .85)], [1, rgba(b, 0)]]); c.lineWidth = Math.max(.8, s * .028); c.beginPath(); c.moveTo(x + t * s * .78, y + s * .1); for (let q = 1; q <= 14; q++) { const v = q / 14; c.lineTo(x + t * s * (.78 - v * .22) + Math.sin(v * 6 + p) * s * .13 * v, y + s * .1 + L * v); } c.stroke(); }
        for (let i = 0; i < 4; i++) { const t = (i - 1.5) * .3, L = s * (1.5 + r() * .6); c.fillStyle = grad(c, 0, y, 0, y + L, [[0, rgba('#fff0f8', .75)], [1, rgba(a, 0)]]); c.beginPath(); c.moveTo(x + t * s - s * .11, y); for (let q = 0; q <= 12; q++) { const v = q / 12; c.lineTo(x + t * s - s * .11 * (1 - v) + Math.sin(v * 9 + i) * s * .1, y + L * v); } for (let q = 12; q >= 0; q--) { const v = q / 12; c.lineTo(x + t * s + s * .12 * (1 - v * .7) + Math.sin(v * 9 + i + .5) * s * .1, y + L * v); } c.fill(); }
        const g = c.createRadialGradient(x - s * .25, y - s * .45, s * .05, x, y - s * .2, s * 1.15); g.addColorStop(0, '#fff6fb'); g.addColorStop(.3, a); g.addColorStop(1, rgba(b, .82)); c.fillStyle = g; c.beginPath(); c.moveTo(x - s, y + s * .06); c.bezierCurveTo(x - s * 1.06, y - s * 1.15, x + s * 1.06, y - s * 1.15, x + s, y + s * .06); for (let i = 0; i < 6; i++) { const x0 = x + s - i * s / 3; c.quadraticCurveTo(x0 - s / 6, y + s * .24, x0 - s / 3, y + s * .06); } c.fill();
        c.fillStyle = 'rgba(255,255,255,.35)'; for (const [dx, dy, q] of [[-.3, -.4, .13], [.1, -.5, .09], [.38, -.3, .1], [0, -.2, .08]]) { c.beginPath(); c.ellipse(x + dx * s, y + dy * s, q * s, q * s * .8, 0, 0, TAU); c.fill(); } c.restore();
      };
      const J = w < 700 ? [[.24, .15, .055], [.56, .1, .024], [.86, .3, .05], [.12, .62, .05]] : [[.13, .3, .052], [.38, .13, .02], [.55, .17, .032], [.905, .5, .06], [.055, .72, .036], [.965, .22, .02], [.2, .06, .014], [.85, .88, .03]];
      J.forEach(([x, y, k], i) => jelly(w * x, h * y, u * k + 9, ['#ff9ec7', '#c9a4ff', '#8fe3ea', '#ffb7a6'][i % 4], ['#d65c9d', '#7a63d8', '#3f9fc4', '#e0728b'][i % 4], k < .03 ? .65 : 1));
      for (let i = 0; i < w / 12; i++) disc(c, r() * w, r() * h, .5 + r() * 1.5, rgba('#c9fbf5', .12 + r() * .4));
      range(c, w, h, r, { base: h * .97, amp: h * .08, freq: 5, fill: '#06142e' }); for (let i = 0; i < 22; i++) { const x = r() < .5 ? r() * w * .2 : w * (.8 + r() * .2), H = h * (.08 + r() * .2), p = r() * 6; c.strokeStyle = r() > .5 ? '#0b3150' : '#0a2745'; c.lineWidth = 4 + r() * 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, h + 5); for (let q = 1; q <= 10; q++) c.lineTo(x + Math.sin(q * .6 + p) * 9 * q / 10, h + 5 - H * q / 10); c.stroke(); }
    },
    move: { kind: 'motes', n: 34, col: '#c4fbf4' },
  },

  planet: {
    name: 'Far orbit', sound: 'hum', dark: true,
    ui: { sheet: '#251b2e', ink: '#f6eae6', muted: '#b9a2ae', line: '#433349', soft: '#33263d', accent: '#ffa585', mark: '#8a3f58', chrome: '#fbeee9', veil: 'rgba(40,26,50,.68)' },
    paint(c, w, h) {
      const r = rng(63), u = Math.min(w, 1500);
      sky(c, w, h, [[0, '#120d22'], [.45, '#2d1b3f'], [.8, '#6d2f55'], [1, '#c25860']]); c.fillStyle = grad(c, 0, h * .5, 0, h, [[0, 'rgba(190,84,96,0)'], [1, 'rgba(226,120,104,.75)']]); c.fillRect(0, h * .5, w, h * .5);
      c.save(); c.globalCompositeOperation = 'screen'; for (let i = 0; i < 26; i++) { const t = i / 25; glow(c, w * (t * 1.1 - .05), h * (.42 - t * .4) + (r() - .5) * h * .16, u * (.07 + r() * .13), ['#7a3f8c', '#b0486e', '#4a3f9a'][i % 3], .2); } c.restore();
      stars(c, w, h, r, Math.round(w * h / 1700), '#fff3ea'); for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h * .5; glow(c, x, y, 12, '#ffd9c4', .6); disc(c, x, y, 1.5, '#fff'); }
      const px = w * (w < 700 ? .66 : .1), py = h * (w < 700 ? .13 : .27), R = u * (w < 700 ? .078 : .06) + 22, tilt = -.36;
      const ring = half => { c.save(); c.translate(px, py); c.rotate(tilt); c.beginPath(); c.rect(-R * 3, half ? 0 : -R * 3, R * 6, R * 3); c.clip(); for (const [k, lw, col] of [[1.45, .1, 'rgba(255,205,178,.55)'], [1.62, .16, 'rgba(255,226,205,.85)'], [1.83, .13, 'rgba(240,160,150,.7)'], [2.02, .06, 'rgba(255,214,196,.5)']]) { c.strokeStyle = col; c.lineWidth = R * lw * .42; c.beginPath(); c.ellipse(0, 0, R * k, R * k * .25, 0, 0, TAU); c.stroke(); } c.restore(); };
      glow(c, px, py, R * 3, '#ff9f8a', .42); ring(false);
      c.save(); c.beginPath(); c.arc(px, py, R, 0, TAU); c.clip(); c.translate(px, py); c.rotate(tilt); const B = ['#ffd3b0', '#ffb693', '#f58f80', '#ffc7a0', '#e87683', '#ffb08c', '#d9617c', '#f39a86', '#c95078']; B.forEach((b, i) => { c.fillStyle = b; c.beginPath(); c.ellipse(0, -R * 1.1 + i * R * .255 + R * .3, R * 1.4, R * .33, 0, 0, TAU); c.fill(); c.fillRect(-R * 1.5, -R * 1.1 + i * R * .255 + R * .3, R * 3, R); }); c.fillStyle = 'rgba(255,240,226,.5)'; c.beginPath(); c.ellipse(-R * .25, R * .28, R * .2, R * .09, 0, 0, TAU); c.fill(); c.rotate(-tilt); const g = c.createRadialGradient(-R * .55, -R * .5, R * .3, 0, 0, R * 1.25); g.addColorStop(0, 'rgba(255,240,225,.3)'); g.addColorStop(.45, 'rgba(70,18,60,0)'); g.addColorStop(1, 'rgba(38,12,46,.88)'); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); c.restore(); ring(true);
      const m = (x, y, s, a, b) => { disc(c, x, y, s, a); c.save(); c.beginPath(); c.arc(x, y, s, 0, TAU); c.clip(); disc(c, x + s * .45, y + s * .3, s, b); c.restore(); }; m(w * (w < 700 ? .2 : .5), h * .09, u * .011 + 4, '#ffe9dc', '#a9708a'); m(w * .9, h * .42, u * .016 + 4, '#d9c2ff', '#6b4a94');
      // a small moon you are standing on, with a tent and a telescope
      const gy = h * .79, gr = Math.max(w * 1.5, 1300); c.fillStyle = grad(c, 0, gy, 0, h, [[0, '#8f4a72'], [.3, '#5c2f5c'], [1, '#2a173c']]); c.beginPath(); c.arc(w * .4, gy + gr, gr, 0, TAU); c.fill(); const top = x => gy + gr - Math.sqrt(gr * gr - (x - w * .4) ** 2);
      for (let i = 0; i < 26; i++) { const x = r() * w, y = top(x) + 14 + r() * h * .2, s = 5 + r() * 30 * (y - gy) / (h * .2) + 3; c.fillStyle = 'rgba(38,16,50,.45)'; c.beginPath(); c.ellipse(x, y, s, s * .27, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,178,160,.42)'; c.lineWidth = 1.3; c.beginPath(); c.ellipse(x, y + s * .05, s, s * .27, 0, .15, Math.PI - .15); c.stroke(); }
      const tx = w * (w < 700 ? .22 : .105), ty = top(tx) + 6, s = u * .042 + 14; glow(c, tx, ty - s * .4, s * 2.3, '#ffc58f', .65); c.fillStyle = '#ffb983'; c.beginPath(); c.moveTo(tx - s * 1.1, ty); c.quadraticCurveTo(tx - s * .35, ty - s * .5, tx, ty - s * 1.15); c.quadraticCurveTo(tx + s * .35, ty - s * .5, tx + s * 1.1, ty); c.fill(); c.fillStyle = '#e07a66'; c.beginPath(); c.moveTo(tx, ty - s * 1.15); c.quadraticCurveTo(tx + s * .35, ty - s * .5, tx + s * 1.1, ty); c.lineTo(tx + s * .35, ty); c.fill(); c.fillStyle = '#fff0c4'; c.beginPath(); c.moveTo(tx, ty - s * .72); c.quadraticCurveTo(tx - s * .1, ty - s * .3, tx - s * .32, ty); c.lineTo(tx + s * .3, ty); c.quadraticCurveTo(tx + s * .1, ty - s * .3, tx, ty - s * .72); c.fill(); const qx = w * (w < 700 ? .5 : .925), qy = top(qx) + 5; c.strokeStyle = '#1f1030'; c.lineWidth = s * .06; c.beginPath(); c.moveTo(qx, qy - s * .7); c.lineTo(qx - s * .3, qy); c.moveTo(qx, qy - s * .7); c.lineTo(qx + s * .3, qy); c.moveTo(qx, qy - s * .7); c.lineTo(qx, qy); c.stroke(); c.save(); c.translate(qx, qy - s * .74); c.rotate(-2.5); c.fillStyle = '#1f1030'; c.fillRect(-s * .35, -s * .09, s * 1.05, s * .18); c.fillStyle = '#ffb9a0'; c.fillRect(s * .64, -s * .12, s * .1, s * .24); c.restore();
    },
    move: { kind: 'twinkle', n: 40, col: '#fff1e6', top: .7 },
  },

  lantern: {
    name: 'Lantern night', sound: 'crickets', dark: true,
    ui: { sheet: '#2b1f1d', ink: '#fbeee0', muted: '#c2a694', line: '#4b3630', soft: '#3a2a26', accent: '#ffb458', mark: '#8a3c25', chrome: '#fff1e0', veil: 'rgba(44,28,30,.68)' },
    paint(c, w, h) {
      const r = rng(88), u = Math.min(w, 1500), H = h * .7;
      sky(c, w, H, [[0, '#1b1735'], [.4, '#43284f'], [.72, '#93445a'], [1, '#e48a5e']]); stars(c, w, h * .35, r, Math.round(w / 8), '#fff0dc');
      for (let i = 0; i < 5; i++) cloud(c, r, w * i / 4, h * (.5 + r() * .06), u * (.1 + r() * .06), { shade: '#7c3c56', body: '#a9515c', light: '#d97a62', dir: .5 });
      range(c, w, H, r, { base: H, amp: h * .2, freq: 6, fill: '#4a2745' }); range(c, w, H, r, { base: H, amp: h * .1, freq: 9, fill: '#341c36' });
      // rooftops along the river
      for (let x = -30; x < w + 30;) { const bw = u * .045 + r() * u * .035, bh = h * (.035 + r() * .05), y = H; c.fillStyle = '#23131f'; c.fillRect(x, y - bh, bw, bh + 4); c.beginPath(); c.moveTo(x - bw * .16, y - bh); c.quadraticCurveTo(x + bw * .2, y - bh - bw * .08, x + bw * .3, y - bh - bw * .3); c.lineTo(x + bw * .7, y - bh - bw * .3); c.quadraticCurveTo(x + bw * .8, y - bh - bw * .08, x + bw * 1.16, y - bh); c.fill(); for (let k = 0; k < 4; k++) if (r() > .3) { c.fillStyle = rgba('#ffc46b', .6 + r() * .4); c.fillRect(x + bw * (.13 + k * .2), y - bh * .68, bw * .11, bh * .32); } x += bw * (1.05 + r() * .4); }
      c.save(); c.translate(0, H * 2); c.scale(1, -1); c.drawImage(c.canvas, 0, 0, c.canvas.width, c.canvas.height * (H / h), 0, 0, w, H); c.restore(); c.fillStyle = grad(c, 0, H, 0, h, [[0, 'rgba(60,28,48,.45)'], [1, 'rgba(24,14,34,.9)']]); c.fillRect(0, H, w, h - H);
      for (let i = 0; i < 170; i++) { const t = r(), y = H + 3 + t * (h - H), l = lerp(6, 60, t) * (.4 + r()); c.fillStyle = r() > .6 ? `rgba(255,190,110,${.28 * (1 - t * .6)})` : 'rgba(20,10,28,.3)'; c.fillRect(r() * w - l / 2, y, l, lerp(.8, 2.4, t)); }
      const lamp = (x, y, s, a = 1) => { c.save(); c.globalAlpha = a; glow(c, x, y, s * 3.6, '#ff9d4a', .55); const g = c.createLinearGradient(0, y - s, 0, y + s); g.addColorStop(0, '#e8683c'); g.addColorStop(.55, '#ffab54'); g.addColorStop(1, '#fff0b8'); c.fillStyle = g; c.beginPath(); c.moveTo(x - s * .52, y + s * .95); c.quadraticCurveTo(x - s * .98, y - s * .1, x - s * .62, y - s * .78); c.quadraticCurveTo(x, y - s * 1.22, x + s * .62, y - s * .78); c.quadraticCurveTo(x + s * .98, y - s * .1, x + s * .52, y + s * .95); c.closePath(); c.fill(); c.strokeStyle = 'rgba(150,52,30,.4)'; c.lineWidth = Math.max(.6, s * .05); c.beginPath(); c.moveTo(x - s * .22, y - s); c.quadraticCurveTo(x - s * .4, y, x - s * .2, y + s * .95); c.moveTo(x + s * .22, y - s); c.quadraticCurveTo(x + s * .4, y, x + s * .2, y + s * .95); c.stroke(); c.fillStyle = '#7a2c1d'; c.fillRect(x - s * .52, y + s * .9, s * 1.04, s * .1); c.fillStyle = '#fffbe0'; c.beginPath(); c.ellipse(x, y + s * .7, s * .17, s * .2, 0, 0, TAU); c.fill(); c.restore(); };
      for (let i = 0; i < 46; i++) lamp(r() * w, h * (.03 + r() * .52), 2 + r() * 4, .8); for (let i = 0; i < 16; i++) lamp(r() * w, h * (.05 + r() * .5), u * .007 + 4 + r() * 5);
      (w < 700 ? [[.17, .13, .05], [.8, .2, .06], [.5, .07, .032]] : [[.1, .22, .034], [.215, .1, .02], [.44, .15, .023], [.63, .09, .018], [.78, .2, .03], [.93, .12, .022], [.935, .46, .036], [.06, .5, .026]]).forEach(([x, y, k]) => lamp(w * x, h * y, u * k + 7));
      for (const [x, y, k] of [[.05, .9, 1.1], [.16, .82, .6], [.9, .86, .9], [.975, .95, 1.2]]) { const X = w * x, Y = h * y, s = (u * .016 + 6) * k; glow(c, X, Y, s * 3.4, '#ffab5e', .6); c.fillStyle = '#ffcf84'; c.beginPath(); c.moveTo(X - s, Y - s * .9); c.lineTo(X + s, Y - s * .9); c.lineTo(X + s * .8, Y + s * .3); c.lineTo(X - s * .8, Y + s * .3); c.fill(); c.fillStyle = '#fff6cf'; c.fillRect(X - s * .2, Y - s * .6, s * .4, s * .7); c.fillStyle = '#4b2130'; c.beginPath(); c.ellipse(X, Y + s * .36, s * 1.25, s * .22, 0, 0, TAU); c.fill(); }
    },
    move: { kind: 'embers', n: 26, col: '#ffcf8a' },
  },
};

// Small drawings that come with a theme, used for dividers and bullets (24px grid).
export const DETAIL = {
  strawberry: 'M7 18a5 5 0 0 1-.6-9.960 6.500 6.500 0 0 1 12.300 1.500A4.300 4.300 0 0 1 18 18z', moonlake: 'M15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3z', rain: 'M12 2.500c4 5 6.500 8.200 6.500 11.800a6.500 6.500 0 0 1-13 0C5.500 10.700 8 7.500 12 2.500z', matcha: 'M4 20C3 10 9 4 21 3c0 11-5 17-14 15.500L5 21z', snow: 'M11 2h2v5l3-2 1 1.700-4 2.700v1l1 .6 4-2.200.3-3.600 2 .2-.3 2.400 2.500-1.200.8 1.800-4 1.800L16 12l3.300 1.800 4 1.800-.8 1.800-2.500-1.200.3 2.400-2 .2-.3-3.600-4-2.200-1 .6v1l4 2.700-1 1.700-3-2v5h-2v-5l-3 2-1-1.700 4-2.700v-1l-1-.6-4 2.200-.3 3.600-2-.2.3-2.400-2.500 1.200-.8-1.800 4-1.800L8 12 4.700 10.200l-4-1.800.8-1.800L4 7.800l-.3-2.400 2-.2L6 8.800 10 11l1-.6v-1L7 6.700 8 5l3 2z', sea: 'M12 3c5.500 0 9.500 4.500 9.500 10l-6 5.500V21h-7v-2.500l-6-5.500C2.500 7.500 6.500 3 12 3z', jelly: 'M3 12a9 9 0 0 1 18 0c0 1-1 1.500-1.800 1V20h-1.600v-6.500l-2.300.5v7.500h-1.600V14l-3.400 0v7.500H8.700V14l-2.300-.5V20H4.800v-7C4 13.500 3 13 3 12z', planet: 'M12 6a6 6 0 0 1 5.500 3.600C21 9 23 9.200 23.200 10c.4 1.300-4 4-10 5.900S1.500 18 1 16.700c-.2-.8 1.400-2 4.900-3.600A6 6 0 0 1 12 6zM6 15.300l12-3.800A6 6 0 0 1 6 15.300z', lantern: 'M8 3h8c3.500 3 3.500 10 0 16H8C4.500 13 4.500 6 8 3zM9.500 20.500h5V22h-5z',
};

// Colours for a photo of your own: light or dark page, accent taken from the photo.
export function photoUI(img) {
  const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 40, 40);
  const d = x.getImageData(0, 0, 40, 40).data; let L = 0, best = [0, 0, 0, 0]; const bins = {};
  for (let i = 0; i < d.length; i += 4) { const [r, g, b] = [d[i], d[i + 1], d[i + 2]]; L += .299 * r + .587 * g + .114 * b; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0; let hue = 0; if (mx !== mn) { hue = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; } const k = Math.round(hue * 4); (bins[k] ??= 0); bins[k] += s * s; if (bins[k] > best[0]) best = [bins[k], hue * 60]; }
  L /= 1600; const hue = Math.round(best[1]), dark = L < 118, H = (s, l) => `hsl(${hue} ${s}% ${l}%)`;
  return { dark, ui: dark ? { sheet: H(24, 15), ink: H(30, 93), muted: H(16, 70), line: H(20, 27), soft: H(22, 21), accent: H(75, 80), mark: H(35, 34), chrome: '#ffffff', veil: 'rgba(20,20,26,.6)' } : { sheet: H(60, 99), ink: H(35, 17), muted: H(14, 43), line: H(30, 89), soft: H(45, 95), accent: H(62, 34), mark: H(80, 86), chrome: H(40, 16), veil: 'rgba(255,255,255,.72)' } };
}

export function paintScene(canvas, id, w, h, dpr = 1) {
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = SCENES[id]; if (!s) return; s.paint(c, w, h); grain(c, w, h, rng(2), .025);
}

// Colours of your own: every shade on the page follows from a page colour and an accent.
export function customUI(base, { sheet, accent }) {
  const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, m = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t)).toString(16).padStart(2, '0')).join('');
  const dark = lum(sheet) < .26, ink = m(dark ? '#ffffff' : '#101014', sheet, dark ? .06 : .08); let a = accent, n = 0; while (ratio(a, sheet) < 3.4 && n++ < 14) a = m(a, dark ? '#ffffff' : '#000000', .1); let mu = .42; while (ratio(m(ink, sheet, mu), sheet) < 4.3 && mu > .05) mu -= .04;
  return { dark, ui: { ...base, sheet, ink: m(ink, a, .1), muted: m(ink, sheet, mu), line: m(sheet, a, .17), soft: m(sheet, a, .08), accent: a, mark: m(sheet, a, dark ? .42 : .26) } };
}

// The moving layer. Returns a stop function.
export function animate(canvas, id, w, h) {
  const s = SCENES[id]; const c = canvas.getContext('2d'); canvas.width = w; canvas.height = h; if (!s) return () => {};
  const m = s.move, r = rng(77), P = Array.from({ length: Math.round(m.n * Math.min(1.3, .45 + w / 1500)) }, () => ({ x: r() * w, y: r() * h, s: r(), p: r() * TAU, v: r() }));
  let raf = 0, last = 0;
  const draw = now => {
    raf = requestAnimationFrame(draw); if (now - last < 32) return; const dt = Math.min(60, now - last) / 1000; last = now; const t = now / 1000;
    c.clearRect(0, 0, w, h);
    for (const p of P) {
      if (m.kind === 'snow') { p.y += (14 + p.s * 26) * dt; p.x += Math.sin(t * .5 + p.p) * 7 * dt; if (p.y > h + 5) { p.y = -5; p.x = Math.random() * w; } disc(c, p.x, p.y, 1 + p.s * 2.4, rgba(m.col, .4 + p.s * .5)); }
      else if (m.kind === 'rain') { p.y += (520 + p.s * 380) * dt; p.x -= 40 * dt; if (p.y > h + 30) { p.y = -30; p.x = Math.random() * (w + 60); } c.strokeStyle = rgba(m.col, .08 + p.s * .14); c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + 1.6, p.y - 20 - p.s * 18); c.stroke(); }
      else if (m.kind === 'twinkle') { const a = Math.sin(t * (.4 + p.v * .7) + p.p); if (a > 0) disc(c, p.x, p.y * m.top, .8 + p.s * 1.2, rgba(m.col, a * .85)); }
      else if (m.kind === 'glints') { const a = Math.sin(t * (.5 + p.v) + p.p) ** 3; if (a > 0) { c.fillStyle = rgba(m.col, a * .8); c.beginPath(); c.ellipse(p.x, h * lerp(m.top, m.bottom, p.y / h), 2 + p.s * 9, .8 + p.s, 0, 0, TAU); c.fill(); } }
      else if (m.kind === 'embers') { p.y -= (9 + p.s * 13) * dt; p.x += Math.sin(t * .4 + p.p) * 6 * dt; if (p.y < -8) { p.y = h * .72; p.x = Math.random() * w; } const a = .35 + .35 * Math.sin(t * 1.3 + p.p); glow(c, p.x, p.y, 6 + p.s * 9, m.col, a * .5); disc(c, p.x, p.y, .9 + p.s * 1.3, rgba('#fff2cf', a)); }
      else { p.x += (3 + p.v * 5) * dt; p.y -= (2 + p.s * 4) * dt; if (p.x > w + 6) p.x = -6; if (p.y < -6) p.y = h + 6; const a = .25 + .35 * Math.sin(t * .5 + p.p); if (a > 0) disc(c, p.x, p.y, 1 + p.s * 2, rgba(m.col, a)); }
    }
  };
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); c.clearRect(0, 0, w, h); };
}
