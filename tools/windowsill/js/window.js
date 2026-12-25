// The window itself: a frame around the view, on screens wide enough to have one.
// It is one sheet of material with openings cut out, so the weather stays outside.
// Each theme has its own; WINDOWS lists the shapes people can swap in.
export const WINDOWS = { theme: 'The theme’s own', panes: 'Panes', arch: 'Arched', lattice: 'Lattice', hatch: 'Porthole', '': 'No window' };
const FRAME = {
  strawberry: { shape: 'arch', c: '#fff1ee', lo: '#dba3b2', hi: '#ffffff' }, moonlake: { shape: 'panes', c: '#262a63', lo: '#10123a', hi: '#4d5199', wood: 1 }, rain: { shape: 'panes', c: '#1b2a31', lo: '#0b1418', hi: '#46606a' },
  matcha: { shape: 'lattice', c: '#e9d5a8', lo: '#a98a52', hi: '#fbeecb', wood: 1 }, snow: { shape: 'panes', c: '#5a5098', lo: '#332c66', hi: '#8c82cc', wood: 1, snow: 1, bar: .33 }, sea: { shape: 'panes', c: '#fbfeff', lo: '#a5cbd6', hi: '#ffffff' },
  jelly: { shape: 'hatch', c: '#11415c', lo: '#062235', hi: '#3f86a3', rivets: '#d9b27c' }, planet: { shape: 'hatch', c: '#3b2a49', lo: '#1a1024', hi: '#75587f', rivets: '#c99aa0' }, lantern: { shape: 'lattice', c: '#43211f', lo: '#200d0e', hi: '#7d4334', wood: 1 },
};
export const SILL = 34;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

// page: how wide the note is. The bars stand right beside it, so both side panes stay clear.
function openings(w, h, page, shape, at = .64) {
  const top = 60, bottom = h - SILL, side = 22, bar = 16, l = Math.round((w - page) / 2), r = w - l, out = [];
  const add = (x, X, middle) => {
    const W = X - x; if (W < 40) return; const o = p => out.push(p), H = bottom - top;
    if (shape === 'hatch') { o({ x, y: top, w: W, h: H, r: middle ? 26 : Math.min(84, W * .3), rim: !middle || W > w * .8 }); return; }
    if (shape === 'lattice') { // thin bars that keep to the edges and leave the middle open
      const t = 6, a = middle ? 0 : Math.min(38, W * .16), b = 40, xs = a ? [x, x + a, X - a, X] : [x, X], ys = [top, top + b, bottom - b, bottom];
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < 3; j++) o({ x: xs[i] + (i ? t / 2 : 0), X: 0, y: ys[j] + (j ? t / 2 : 0), w: xs[i + 1] - xs[i] - (i ? t / 2 : 0) - (i < xs.length - 2 ? t / 2 : 0), h: ys[j + 1] - ys[j] - (j ? t / 2 : 0) - (j < 2 ? t / 2 : 0), r: 2 }); return;
    }
    const cut = Math.round(top + H * at), arch = shape === 'arch' ? (middle ? 22 : Math.min(W * .5, 120)) : 0; if (middle) return o({ x, y: top, w: W, h: H, r: 4, arch });
    o({ x, y: top, w: W, h: cut - top - 6, r: 4, arch }); o({ x, y: cut + 6, w: W, h: bottom - cut - 6, r: 4 });
  };
  if (l - bar - side > 96) { add(side, l - bar); add(l, r, true); add(r + bar, w - side); } else add(side, w - side, true); return out;
}
function trace(c, o) { if (o.arch) { c.moveTo(o.x, o.y + o.h); c.lineTo(o.x, o.y + o.arch); c.ellipse(o.x + o.w / 2, o.y + o.arch, o.w / 2, o.arch, 0, Math.PI, Math.PI * 2); c.lineTo(o.x + o.w, o.y + o.h); c.closePath(); } else c.roundRect(o.x, o.y, o.w, o.h, o.r); }

export function paintWindow(canvas, view, choice, page, w, h, dpr, own) {
  const c = canvas.getContext('2d'); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); c.scale(dpr, dpr);
  const m = FRAME[view] || (own && { shape: 'panes', c: own.sheet, lo: mix(own.sheet, '#000000', .35), hi: mix(own.sheet, '#ffffff', .3) }); if (!m || !c.roundRect) return false; const O = openings(w, h, page, choice === 'theme' ? m.shape : choice, m.bar);
  // the material, on its own sheet
  const s = document.createElement('canvas'); s.width = canvas.width; s.height = canvas.height; const q = s.getContext('2d'); q.scale(dpr, dpr); const g = q.createLinearGradient(0, 0, 0, h); g.addColorStop(0, mix(m.c, m.hi, .22)); g.addColorStop(.12, m.c); g.addColorStop(1, mix(m.c, m.lo, .1)); q.fillStyle = g; q.fillRect(0, 0, w, h);
  if (m.wood) { let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; q.lineWidth = 1; for (let i = 0; i < w / 9; i++) { const x = rnd() * w, y = rnd() * h, L = 60 + rnd() * 260, across = y < 60 || y > h - SILL; q.strokeStyle = rnd() > .5 ? m.lo : m.hi; q.globalAlpha = .07 + rnd() * .1; q.beginPath(); if (across) { q.moveTo(x, y); q.bezierCurveTo(x + L * .3, y + 2, x + L * .7, y - 2, x + L, y); } else { q.moveTo(x, y); q.bezierCurveTo(x + 2, y + L * .3, x - 2, y + L * .7, x, y + L); } q.stroke(); } q.globalAlpha = 1; }
  // edges: a dark step inside a lit one, light from above
  for (const [grow, col, a, dy] of [[4.5, m.lo, .55, 0], [2.5, m.hi, .9, 1.2]]) { q.strokeStyle = col; q.globalAlpha = a; q.lineWidth = grow * 2; q.save(); q.translate(0, dy); q.beginPath(); for (const o of O) { trace(q, o); } q.stroke(); q.restore(); } q.globalAlpha = 1;
  if (m.rivets && O.some(o => o.rim)) for (const o of O.filter(o => o.rim)) { const n = Math.max(3, Math.round(o.h / 110)); for (let i = 0; i <= n; i++) for (const x of [o.x - 11, o.x + o.w + 9]) { const y = o.y + o.r * .5 + (o.h - o.r) * i / n; q.fillStyle = 'rgba(0,0,0,.35)'; q.beginPath(); q.arc(x, y + 1.2, 3.6, 0, 7); q.fill(); q.fillStyle = m.rivets; q.beginPath(); q.arc(x, y, 3.2, 0, 7); q.fill(); q.fillStyle = 'rgba(255,255,255,.55)'; q.beginPath(); q.arc(x - .9, y - 1, 1.1, 0, 7); q.fill(); } }
  q.globalCompositeOperation = 'destination-out'; q.beginPath(); for (const o of O) trace(q, o); q.fillStyle = '#000'; q.fill(); q.globalCompositeOperation = 'source-over';
  // the sill you could rest a cup on
  const y = h - SILL; const sg = q.createLinearGradient(0, y, 0, h); sg.addColorStop(0, m.hi); sg.addColorStop(.32, mix(m.c, m.hi, .45)); sg.addColorStop(.36, mix(m.c, m.lo, .32)); sg.addColorStop(1, m.c); q.fillStyle = sg; q.fillRect(0, y, w, SILL);
  // glass first: a soft slant of light in the side panes
  c.save(); c.beginPath(); for (const o of O) trace(c, o); c.clip(); for (const o of O) if (o.w > 90 && o.w < page * .8 && o.h > 160) { const gl = c.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.w * .9); gl.addColorStop(.16, 'rgba(255,255,255,0)'); gl.addColorStop(.161, 'rgba(255,255,255,.1)'); gl.addColorStop(.3, 'rgba(255,255,255,.05)'); gl.addColorStop(.301, 'rgba(255,255,255,0)'); gl.addColorStop(.35, 'rgba(255,255,255,0)'); gl.addColorStop(.351, 'rgba(255,255,255,.07)'); gl.addColorStop(.39, 'rgba(255,255,255,.04)'); gl.addColorStop(.391, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(o.x, o.y, o.w, o.h); } c.restore();
  c.shadowColor = 'rgba(12,8,28,.42)'; c.shadowBlur = 16 * dpr; c.shadowOffsetY = 5 * dpr; c.drawImage(s, 0, 0, w, h); c.shadowColor = 'transparent';
  if (m.snow) { let k = 11; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; for (const o of O) { if (o.w > page * .8) continue; const b = o.y + o.h + 1; c.fillStyle = '#d3caec'; for (const [lift, col] of [[0, '#cfc6ea'], [-2.5, '#ffffff']]) { k = 11 + Math.round(o.x); c.fillStyle = col; c.beginPath(); c.moveTo(o.x, b); let x = o.x; while (x < o.x + o.w) { const W = Math.min(26 + rnd() * 44, o.x + o.w - x), H = 7 + rnd() * 9; c.quadraticCurveTo(x + W / 2, b - H * 1.7 + lift, x + W, b - 3 + lift); x += W; } c.lineTo(o.x + o.w, b); c.fill(); } } }
  return true;
}
export const frameColor = (view, own) => FRAME[view]?.c || own?.sheet;
