// The gift travels inside the link. pack() turns a box into URL-safe text; unpack() rebuilds it. Nothing is ever sent to a server.
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VER = 1;
const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 3) { const n = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); s += A[n >> 18] + A[n >> 12 & 63] + (i + 1 < b.length ? A[n >> 6 & 63] : '') + (i + 2 < b.length ? A[n & 63] : ''); } return s; };
const un64 = s => { const o = []; for (let i = 0; i < s.length; i += 4) { const c = [0, 1, 2, 3].map(k => i + k < s.length ? A.indexOf(s[i + k]) : 0); if (c.includes(-1)) throw Error('bad'); const n = c[0] << 18 | c[1] << 12 | c[2] << 6 | c[3]; o.push(n >> 16 & 255); if (i + 2 < s.length) o.push(n >> 8 & 255); if (i + 3 < s.length) o.push(n & 255); } return o; };
const sum = b => { let x = 7, y = 1; for (const v of b) { x = (x + v) % 251; y = (y + x) % 251; } return [x, y]; };
export const LIMIT = { title: 20, sub: 30, to: 24, from: 24, note: 400, cap: 70, items: 8 };
const clip = (s, n) => [...String(s ?? '').replace(/\r/g, '')].slice(0, n).join('');
export function pack(g) {
  const b = [], str = s => { const u = new TextEncoder().encode(s); u.length > 127 ? b.push(128 | u.length >> 8, u.length & 255) : b.push(u.length); b.push(...u); };
  b.push(VER, g.art | g.style << 5, g.pal, g.font | g.lining << 4, g.wrap | g.table << 4, g.hand | g.paper << 4, g.items.length);
  g.items.forEach(i => { const x = Math.round((i.x + 1) * 127), z = Math.round((i.z + 1.6) * 79); b.push(i.k, x, z, (Math.round(i.r / (Math.PI * 2) * 32) % 32 + 32) % 32 | i.s << 5, i.c); });
  ['title', 'sub', 'to', 'from', 'note'].forEach(k => str(clip(g[k], LIMIT[k]))); g.items.forEach(i => str(clip(i.t, LIMIT.cap)));
  if (g.px) { const r = []; let i = 0; while (i < 256) { let n = 1; while (n < 16 && i + n < 256 && g.px[i + n] === g.px[i]) n++; r.push(g.px[i] << 4 | n - 1); i += n; } b.push(1, ...r); } else b.push(0); b.push(g.tune || 0);
  return b64([...sum(b), ...b]) + '.m';
}
export function unpack(s) {
  s = decodeURIComponent(String(s)).trim().replace(/^.*#/s, ''); const m = s.match(/^([\w-]+)\.m/); if (!m) throw Error('cut'); const all = un64(m[1]), b = all.slice(2), [x, y] = sum(b); if (x !== all[0] || y !== all[1]) throw Error('cut'); let p = 0; const n = () => b[p++] ?? 0; if (n() !== VER) throw Error('new');
  const str = () => { let l = n(); if (l > 127) l = (l & 127) << 8 | n(); const u = new Uint8Array(b.slice(p, p + l)); p += l; return new TextDecoder().decode(u); };
  let v = n(); const g = { art: v & 31, style: v >> 5, pal: n() }; v = n(); g.font = v & 15; g.lining = v >> 4; v = n(); g.wrap = v & 15; g.table = v >> 4; v = n(); g.hand = v & 15; g.paper = v >> 4; const c = Math.min(n(), LIMIT.items); g.items = Array.from({ length: c }, () => { const i = { k: n(), x: n() / 127 - 1, z: n() / 79 - 1.6 }; const q = n(); i.r = (q & 31) / 32 * Math.PI * 2; i.s = q >> 5; i.c = n(); return i; });
  ['title', 'sub', 'to', 'from', 'note'].forEach(k => g[k] = clip(str(), LIMIT[k])); g.items.forEach(i => i.t = clip(str(), LIMIT.cap)); g.px = null; if (n() === 1) { g.px = []; while (g.px.length < 256 && p < b.length) { const q = n(); for (let i = 0; i <= (q & 15); i++) g.px.push(q >> 4); } g.px.length = 256; g.px = [...g.px].map(q => q ?? 0); } g.tune = n(); return g;
}
