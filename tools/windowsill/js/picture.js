// A paragraph as a picture. Takes some selected Markdown and paints it on a card, in front of the theme.
// An extra: nothing else needs this file. To take it out, remove it and every line that says "picture" in
// app.js, edit.js, context.js, starter.js, app.css and sw.js.
import { paintScene, SCENES } from './scenes.js';

const SHAPES = { Square: [1080, 1080], Portrait: [1080, 1350], Story: [1080, 1920], Wide: [1600, 900] };
const last = { shape: 'Square', title: true }, UI = 'Nunito,"Nunito Sans","Avenir Next","Segoe UI",Roboto,system-ui,sans-serif', MONO = 'ui-monospace,Menlo,Consolas,monospace';

// ---- Markdown to plain runs of styled text
const WORD = /[\p{L}\p{N}]/u;
function runs(s, st = {}) {
  const out = [], R = /\\([\\`*_{}[\]()#+\-.!~=|>])|(`+)([\s\S]+?)\2|!\[[^\]]*\]\([^)]*\)|!\[\[[^\]]*\]\]|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\[([^\]]+)\]\([^)]*\)|<\/?[a-z][^>]*>|(\*\*\*|\*\*|__|~~|==|\*|_)(?=\S)([\s\S]*?\S)\7/giu, add = (t, x) => t && out.push({ t, ...st, ...x }); let at = 0, m;
  while ((m = R.exec(s))) {
    if (m[7]?.[0] === '_' && (WORD.test(s[m.index - 1] || '') || WORD.test(s[R.lastIndex] || ''))) { add(s.slice(at, m.index + m[7].length)); at = R.lastIndex = m.index + m[7].length; continue; }
    add(s.slice(at, m.index)); at = R.lastIndex;
    if (m[1]) add(m[1]); else if (m[2]) add(m[3].trim(), { code: true }); else if (m[4]) out.push(...runs(m[5] || m[4].split('/').pop(), { ...st, link: true })); else if (m[6]) out.push(...runs(m[6], { ...st, link: true }));
    else if (m[7]) out.push(...runs(m[8], { ...st, ...{ '***': { b: true, i: true }, '**': { b: true }, __: { b: true }, '*': { i: true }, _: { i: true }, '~~': { s: true }, '==': { hl: true } }[m[7]] }));
  }
  add(s.slice(at)); return out;
}
export function blocks(md) {
  const out = []; let fence = '';
  for (let l of md.replace(/\r/g, '').replace(/%%[\s\S]*?%%/g, '').split('\n')) {
    const f = /^\s*(```+|~~~+)/.exec(l); if (fence ? f && f[1].startsWith(fence) : f) { fence = fence ? '' : f[1]; continue; } if (fence) { out.push({ k: 'code', runs: [{ t: l.replace(/\t/g, '  '), code: true }] }); continue; }
    if (!l.trim()) { if (out.length && out[out.length - 1].k !== 'gap') out.push({ k: 'gap' }); continue; } let quote = false, m; if ((m = /^\s*(?:>\s?)+/.exec(l))) { quote = true; l = l.slice(m[0].length); const c = /^\[!([\w-]+)\][+-]?\s*(.*)/.exec(l); if (c) l = `**${c[2] || c[1][0].toUpperCase() + c[1].slice(1)}**`; if (!l.trim()) continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push({ k: 'rule' }); continue; } if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l)) continue;
    if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { out.push({ k: 'head', n: m[1].length, quote, runs: runs(m[2], { b: true }) }); continue; }
    if ((m = /^(\s*)(?:([-*+])|(\d+[.)]))\s+(?:\[([ xX])\]\s+)?(.*)/.exec(l))) { const r = runs(m[5], m[4] && m[4] !== ' ' ? { s: true, dim: true } : {}); out.push({ k: 'item', in: Math.min(4, Math.floor(m[1].replace(/\t/g, '    ').length / 2 + .5) >> (m[1].includes('    ') || m[1].includes('\t') ? 1 : 0)), num: m[3], box: m[4], quote, runs: r }); continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) l = l.trim().slice(1, -1).split('|').map(x => x.trim()).filter(Boolean).join('   '); const r = runs(l.trim()); if (r.length) out.push({ k: 'text', quote, runs: r });
  }
  while (out.length && out[out.length - 1].k === 'gap') out.pop(); while (out[0]?.k === 'gap') out.shift(); return out;
}

// ---- laying it out
const fontOf = (r, px, fam) => `${r.i ? 'italic ' : ''}${r.b ? 700 : 400} ${r.code ? px * .86 : px}px ${r.code ? MONO : fam}`;
function lay(c, B, px, width, fam) {
  const L = []; let y = 0; const lh = px * 1.5;
  for (const b of B) {
    if (b.k === 'gap') { y += px * .62; continue; } if (b.k === 'rule') { L.push({ rule: true, y: y + lh * .4, h: lh * .8 }); y += lh * .8; continue; }
    const z = b.k === 'head' ? px * [1.42, 1.26, 1.14, 1.06, 1, 1][b.n - 1] : px, step = b.k === 'head' ? z * 1.28 : lh, left = (b.quote ? px * .9 : 0) + (b.k === 'item' ? px * 1.35 * (b.in + 1) : 0), room = width - left, q = b.quote && b.k === 'text' ? { i: true } : {}; let line = null, first = true;
    const open = () => { line = { y, h: step, left, w: 0, bits: [], quote: b.quote, px: z, mark: first && b.k === 'item' ? b : null }; L.push(line); y += step; first = false; }, w = (t, r) => { c.font = fontOf(r, z, fam); return c.measureText(t).width; }; open();
    const words = [[]]; let gap = null; for (const r0 of b.runs) { const r = { ...q, ...r0 }; for (const t of r.t.split(/(\s+)/)) if (t) { if (/^\s+$/.test(t)) { if (words[words.length - 1].length) { words[words.length - 1].after = { t: b.k === 'code' ? t : t.length > 2 ? '   ' : ' ', r }; words.push([]); } } else words[words.length - 1].push({ t, r }); } }
    for (const W of words) {
      if (!W.length) continue; for (const p of W) p.w = w(p.t, p.r); const total = W.reduce((a, p) => a + p.w, 0), gw = gap ? w(gap.t, gap.r) : 0;
      if (line.bits.length && line.w + gw + total > room) open(); else if (gap && line.bits.length) { line.bits.push({ t: gap.t, r: gap.r, w: gw }); line.w += gw; }
      for (const p of W) { if (line.w + p.w <= room + .5) { line.bits.push(p); line.w += p.w; continue; } let t = ''; for (const ch of p.t) { if (t && line.w + w(t + ch, p.r) > room) { line.bits.push({ t, r: p.r, w: w(t, p.r) }); open(); t = ''; } t += ch; } if (t) { const k = w(t, p.r); line.bits.push({ t, r: p.r, w: k }); line.w += k; } } // a word wider than the card
      gap = W.after || null;
    }
  }
  return { L, h: y };
}
function round(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

// Paints everything. Says whether all of the text fitted.
function paint(canvas, back, B, o) {
  const [W, H] = SHAPES[last.shape], c = canvas.getContext('2d'); canvas.width = W; canvas.height = H; c.drawImage(back, 0, 0);
  const cw = last.shape === 'Wide' ? 1080 : W - 236, pad = 74, tall = last.shape === 'Story' ? H - 560 : H - 170, name = last.title && o.title ? 66 : 0, room = tall - pad * 2 - name + 12; let px = 54, T; for (; ; px -= 2) { T = lay(c, B, px, cw - pad * 2, o.font); if (T.h <= room || px <= 24) break; }
  let fits = T.h <= room; if (!fits) { T.L = T.L.filter(l => l.y + l.h <= room); const l = T.L[T.L.length - 1]; if (l?.bits) { while (l.bits.length && l.w + px > cw - pad * 2 - l.left) l.w -= l.bits.pop().w; l.bits.push({ t: '…', r: {}, w: 0 }); } T.h = l ? l.y + l.h : 0; }
  const ch = T.h + pad * 2 + name - 12, x = (W - cw) / 2, y = (H - ch) / 2, u = o.ui; c.save(); c.shadowColor = 'rgba(25,12,35,.2)'; c.shadowBlur = 44; c.shadowOffsetY = 14; c.fillStyle = u.sheet; round(c, x, y, cw, ch, 46); c.fill(); c.restore();
  c.textBaseline = 'alphabetic'; const X = x + pad, Y = y + pad - 8;
  for (const l of T.L) {
    if (l.rule) { c.fillStyle = u.line; for (const k of [-1, 0, 1]) { c.beginPath(); c.arc(x + cw / 2 + k * px * .8, Y + l.y, px * .11, 0, 7); c.fill(); } continue; }
    const base = Y + l.y + l.h / 2 + l.px * .33; let at = X + l.left; if (l.quote) { c.fillStyle = u.accent; round(c, X, Y + l.y, 6, l.h + 1, 0); c.fill(); }
    if (l.mark) { const m = l.mark, mx = at - px * 1.35, my = Y + l.y + l.h / 2; if (m.num) { c.font = `700 ${px}px ${o.font}`; c.fillStyle = u.accent; c.fillText(m.num, mx, base); } else if (m.box != null) { const s = px * .72; c.lineWidth = px * .07; c.strokeStyle = c.fillStyle = u.accent; round(c, mx, my - s / 2, s, s, s * .28); if (m.box === ' ') c.stroke(); else { c.fill(); c.strokeStyle = u.sheet; c.lineCap = c.lineJoin = 'round'; c.lineWidth = px * .09; c.beginPath(); c.moveTo(mx + s * .26, my); c.lineTo(mx + s * .44, my + s * .18); c.lineTo(mx + s * .75, my - s * .18); c.stroke(); } } else { c.fillStyle = u.accent; c.beginPath(); c.arc(mx + px * .5, my + px * .03, px * .15, 0, 7); c.fill(); } }
    for (const { t, r, w } of l.bits) {
      if (r.hl) { c.fillStyle = u.mark; c.fillRect(at - .5, base - l.px * .82, w + 1, l.px * 1.12); } if (r.code && t.trim()) { c.fillStyle = u.soft; round(c, at - l.px * .1, base - l.px * .78, w + l.px * .2, l.px * 1.06, l.px * .16); c.fill(); }
      c.font = fontOf(r, l.px, o.font); c.fillStyle = r.dim ? u.muted : r.link ? u.accent : u.ink; c.fillText(t, at, base); if (r.s) c.fillRect(at, base - l.px * .27, w, Math.max(2, l.px * .05)); at += w;
    }
  }
  if (name) { c.font = `600 26px ${UI}`; c.fillStyle = u.muted; let t = o.title; const max = cw - pad * 2; if (c.measureText(t).width > max) { while (t && c.measureText(t + '…').width > max) t = t.slice(0, -1); t = t.trim() + '…'; } c.fillText(t, X, y + ch - pad + 14); }
  return fits;
}

// o: text, title, view, photo, ui, font, and the app's own el, btn, close, save, toast
export function openPicture(b, o) {
  const { el, btn } = o, B = blocks(o.text), canvas = el('canvas'), note = el('p', 'err', 'That’s more text than one picture can hold, so the end is cut off. Try a taller shape, or select less.'), backs = {}; b.classList.add('picture'); note.hidden = true; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Preview of the picture');
  const back = () => backs[last.shape] ??= (() => { const [w, h] = SHAPES[last.shape], c = document.createElement('canvas'); if (SCENES[o.view]) { paintScene(c, o.view, w, h, 1); return c; } c.width = w; c.height = h; const q = c.getContext('2d'); q.fillStyle = o.ui.soft; q.fillRect(0, 0, w, h); if (o.photo) { const k = Math.max(w / o.photo.naturalWidth, h / o.photo.naturalHeight), iw = o.photo.naturalWidth * k, ih = o.photo.naturalHeight * k; q.imageSmoothingQuality = 'high'; q.drawImage(o.photo, (w - iw) / 2, (h - ih) / 2, iw, ih); } return c; })();
  const draw = () => { note.hidden = paint(canvas, back(), B, o); }, blob = () => new Promise((ok, no) => canvas.toBlob(x => x ? ok(x) : no(new Error('empty')), 'image/png')), file = (o.title || 'Picture').replace(/[\\/:*?"<>|#^[\]]+/g, ' ').trim().slice(0, 60) + '.png';
  const chips = el('div', 'chips'), pick = Object.keys(SHAPES).map(n => { const c = btn('', n, () => { last.shape = n; pick.forEach(x => x.setAttribute('aria-pressed', x === c)); draw(); }); c.setAttribute('aria-pressed', n === last.shape); return c; }); chips.append(...pick);
  if (o.title) { const t = btn('', 'Note title', () => { last.title = !last.title; t.setAttribute('aria-pressed', last.title); draw(); }); t.setAttribute('aria-pressed', last.title); chips.append(el('i'), t); }
  const go = el('div', 'go'), phone = matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }), copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); o.close(); o.toast('Picture copied'); } catch { o.toast('This browser can’t copy pictures. Save it instead'); } }, save = async () => { if (await o.save(await blob(), file)) { o.close(); o.toast('Picture saved'); } };
  go.append(btn('btn', 'Cancel', o.close), btn('btn', 'Copy', copy)); if (phone) go.append(btn('btn', 'Save', save), btn('btn main', 'Share', async () => { try { await navigator.share({ files: [new File([await blob()], file, { type: 'image/png' })] }); o.close(); } catch (e) { if (e.name !== 'AbortError') save(); } })); else go.append(btn('btn main', 'Save', save));
  b.append(el('h2', '', 'Paragraph as a picture'), canvas, chips, note, go); [canvas.width, canvas.height] = SHAPES[last.shape];
  const F = o.font; Promise.all(['400', '700', 'italic 400', 'italic 700'].map(w => document.fonts.load(`${w} 40px ${F}`)).concat(document.fonts.load(`600 26px ${UI}`))).catch(() => {}).then(() => canvas.isConnected && draw());
}
