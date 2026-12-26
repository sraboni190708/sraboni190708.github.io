// Live preview: the text stays plain Markdown, the symbols step aside until you reach them.
import { EditorState, StateField, StateEffect, EditorView, ViewPlugin, Decoration, WidgetType, syntaxTree, ensureSyntaxTree, HighlightStyle, syntaxHighlighting, tags as t, EditorSelection, Prec, keymap } from './vendor.js';
import { embedDom, isImageUrl } from './embeds.js';
import { inline, html } from './render.js';

// ---------------------------------------------------------------- extra Markdown: ==mark==, [[note]], #tag
const punct = /[\s!-/:-@[-`{-~\u2000-\u206f]/;
const markDelim = { resolve: 'Highlight', mark: 'HighlightMark' };
export const extraSyntax = {
  defineNodes: ['Highlight', 'HighlightMark', 'WikiLink', 'WikiEmbed', 'WikiMark', 'Hashtag'],
  // plain words right under a table are not another row of it
  parseBlock: [{ name: 'TableEnd', endLeaf: (cx, line, leaf) => !line.text.includes('|') && /^[^\n]*\|[^\n]*\n\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*(\n|$)/.test(leaf.content) }],
  parseInline: [
    { name: 'Highlight', after: 'Emphasis', parse(cx, next, pos) { if (next !== 61 || cx.char(pos + 1) !== 61 || cx.char(pos + 2) === 61) return -1; const a = cx.slice(pos - 1, pos), b = cx.slice(pos + 2, pos + 3), sa = !a || /\s/.test(a), sb = !b || /\s/.test(b), pa = punct.test(a), pb = punct.test(b); return cx.addDelimiter(markDelim, pos, pos + 2, !sb && (!pb || sa || pa), !sa && (!pa || sb || pb)); } },
    { name: 'Wiki', before: 'Link', parse(cx, next, pos) { const em = next === 33; if (!em && next !== 91) return -1; const s = cx.slice(pos, Math.min(cx.end, pos + 300)), m = /^!?\[\[([^\][\n]+)\]\]/.exec(s); if (!m) return -1; const o = em ? 3 : 2, end = pos + m[0].length; return cx.addElement(cx.elt(em ? 'WikiEmbed' : 'WikiLink', pos, end, [cx.elt('WikiMark', pos, pos + o), cx.elt('WikiMark', end - 2, end)])); } },
    { name: 'Hashtag', before: 'Emphasis', parse(cx, next, pos) { if (next !== 35 || (pos > cx.offset && !/[\s(,;]/.test(cx.slice(pos - 1, pos)))) return -1; const m = /^#([\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/u.exec(cx.slice(pos, Math.min(cx.end, pos + 80))); return m ? cx.addElement(cx.elt('Hashtag', pos, pos + m[0].length)) : -1; } },
  ],
};

// ---------------------------------------------------------------- hooks the app fills in
export const host = { fileUrl: () => null, hasFile: () => false, findNote: () => null, openNote() {}, openTag() {}, showProps: true, focusMode: '', toast() {} };
export const refresh = StateEffect.define();
const setFocus = StateEffect.define();
const focused = StateField.define({ create: () => false, update: (v, tr) => { for (const e of tr.effects) if (e.is(setFocus)) v = e.value; return v; } });
const FRONT = /^---[ \t]*\n(?:[\s\S]*?\n)?---[ \t]*(?=\n|$)/;
export function frontRange(doc) { if (doc.lines < 2 || !/^---[ \t]*$/.test(doc.line(1).text)) return null; const m = FRONT.exec(doc.sliceString(0, Math.min(doc.length, 20000))); return m ? { from: 0, to: m[0].length } : null; }
// Where the symbols are showing. While someone is still picking words this stays as it was, so nothing moves under the pointer.
const hold = StateEffect.define(), NONE = [];
const seen = StateField.define({
  create: () => ({ held: false, at: NONE }),
  update(v, tr) {
    let held = v.held; for (const e of tr.effects) if (e.is(hold)) held = e.value; if (tr.docChanged) held = false;
    let at = v.at; if (!held) { const now = tr.state.field(focused) ? tr.state.selection.ranges : NONE; if (now.length !== at.length || now.some((r, i) => r.from !== at[i].from || r.to !== at[i].to)) at = now; }
    return held === v.held && at === v.at ? v : { held, at };
  },
});
export const picking = state => !!state.field(seen, false)?.held;
export const shownMoved = u => u.startState.field(seen, false) !== u.state.field(seen, false);
const showing = state => state.field(seen).at;
const touches = (state, from, to) => showing(state).some(r => r.from <= to && r.to >= from);

let finger = false; // the last press was a finger or pen, so the phone's own handles may still be moving
const PRESS = 450, LIFT = 350; // long enough for a second click, or for the handles to come to rest
const patience = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view; this.down = false; this.timer = 0; this.on = [];
    const w = (n, f) => { addEventListener(n, f, true); this.on.push([n, f]); };
    w('mouseup', e => { if (this.down && !e.button) this.up(e.detail); }); w('dragend', () => this.down && this.up(3)); w('mousemove', e => { if (this.down && !finger && !(e.buttons & 1)) this.up(3); });
    const lift = e => { if (finger && this.down && !e.touches.length) { this.down = false; this.wait(LIFT); } }; w('touchend', lift); w('touchcancel', lift);
  }
  // a note opened while the page already had the cursor never hears that it is focused
  wake() { if (this.view.hasFocus && !this.view.state.field(focused)) this.view.dispatch({ effects: setFocus.of(true) }); }
  press() { clearTimeout(this.timer); this.down = true; this.t = performance.now(); this.set(true); this.wake(); }
  // a drag or a third click is finished; after one or two clicks another may follow
  up(clicks) { this.down = false; const done = clicks > 2 || (clicks < 2 && !this.view.state.selection.main.empty); this.wait(done ? 0 : Math.max(0, PRESS - (performance.now() - this.t))); }
  wait(ms) { clearTimeout(this.timer); if (ms) this.timer = setTimeout(() => this.set(false), ms); else this.set(false); }
  set(v) { if (picking(this.view.state) !== v) this.view.dispatch({ effects: hold.of(v) }); }
  update(u) { if (finger && !this.down && u.selectionSet && picking(u.state)) this.wait(LIFT); }
  destroy() { clearTimeout(this.timer); this.on.forEach(([n, f]) => removeEventListener(n, f, true)); }
}, { eventObservers: {
  pointerdown(e) { finger = e.pointerType !== 'mouse'; },
  touchstart() { finger = true; this.press(); },
  mousedown(e) { if (!finger && !e.button) this.press(); },
  keydown(e) { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) { finger = false; if (!this.down) this.wait(0); this.wake(); } },
} });
const handles = EditorState.transactionExtender.of(tr => finger && tr.selection && !tr.docChanged && !tr.selection.main.empty && tr.isUserEvent('select') ? { effects: hold.of(true) } : null);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

// ---------------------------------------------------------------- small widgets
class Bullet extends WidgetType { constructor(d) { super(); this.d = d; } eq(o) { return o.d === this.d; } toDOM() { return el('span', 'cm-bullet b' + this.d % 3); } ignoreEvent() { return false; } }
class Check extends WidgetType {
  constructor(on) { super(); this.on = on; } eq(o) { return o.on === this.on; }
  toDOM(view) { const w = el('span', 'cm-check'), b = el('input'); b.type = 'checkbox'; b.checked = this.on; b.setAttribute('aria-label', 'Done'); b.tabIndex = -1; w.append(b); w.onmousedown = e => e.preventDefault(); w.onclick = e => { e.preventDefault(); const l = view.state.doc.lineAt(view.posAtDOM(w)), m = /\[([ xX])\]/.exec(l.text); if (m) view.dispatch({ changes: { from: l.from + m.index + 1, to: l.from + m.index + 2, insert: m[1] === ' ' ? 'x' : ' ' }, userEvent: 'input' }); }; return w; }
  updateDOM(d) { d.firstChild.checked = this.on; return true; } ignoreEvent() { return true; }
}
class Rule extends WidgetType { eq() { return true; } toDOM() { return el('span', 'cm-hr'); } ignoreEvent() { return false; } }
class Lang extends WidgetType { constructor(l, from) { super(); this.l = l; this.from = from; } eq(o) { return o.l === this.l; } toDOM(view) { const w = el('span', 'cm-lang'); w.append(el('span', '', this.l || 'code')); const b = el('button', '', 'Copy'); b.type = 'button'; b.onmousedown = e => e.preventDefault(); b.onclick = () => { let n = syntaxTree(view.state).resolveInner(view.posAtDOM(w) + 1, 1); while (n && n.name !== 'FencedCode') n = n.parent; if (!n) return; const a = view.state.doc.lineAt(n.from), z = view.state.doc.lineAt(n.to); navigator.clipboard.writeText(view.state.sliceDoc(a.to + 1, Math.max(a.to + 1, z.from - 1))).then(() => host.toast('Code copied'), () => host.toast('Your browser blocked copying')); }; w.append(b); return w; } ignoreEvent() { return true; } }
class Callout extends WidgetType { constructor(k) { super(); this.k = k; } eq(o) { return o.k === this.k; } toDOM() { const w = el('span', 'cm-cicon'); w.innerHTML = svg(ICON[this.k] || ICON.note); return w; } ignoreEvent() { return false; } }
const ICON = { note: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', tip: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c.8.8 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0 0 12 3z', idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c.8.8 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0 0 12 3z', warning: 'M12 4l9 16H3zM12 10v5M12 17.500v.2', quote: 'M5 17c3-1 4-3 4-6V7H4v5h4M15 17c3-1 4-3 4-6V7h-5v5h4', love: 'M12 20S4 15 4 9.500A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.500C20 15 12 20 12 20z', todo: 'M4 12l5 5L20 6' };
class InlineImg extends WidgetType { constructor(src, alt) { super(); this.src = src; this.alt = alt; this.url = host.fileUrl(src) || (host.hasFile(src) ? '' : src); } eq(o) { return o.url === this.url && o.alt === this.alt; } toDOM() { const i = el('img', 'cm-inimg'); if (this.url) i.src = this.url; i.alt = this.alt; return i; } ignoreEvent() { return false; } }

// ---------------------------------------------------------------- embeds on a line of their own
const IMG_LINE = /^\s*!\[([^\]\n]*)\]\(\s*<?([^)>\n]+?)>?(?:\s+"[^"\n]*")?\s*\)\s*$/, WIKI_LINE = /^\s*!\[\[([^\]\n]+)\]\]\s*$/;
class Embed extends WidgetType {
  constructor(src, alt, wiki, ver) { super(); Object.assign(this, { src, alt, wiki, ver }); }
  eq(o) { return o.src === this.src && o.alt === this.alt && o.wiki === this.wiki && o.ver === this.ver; }
  get estimatedHeight() { return 260; }
  toDOM(view) {
    const box = el('div', 'cm-embed'), here = () => view.state.doc.lineAt(view.posAtDOM(box)), url = host.fileUrl(this.src), http = /^https?:/i.test(this.src);
    const pic = isImageUrl(this.src);
    if (pic) {
      const f = el('figure'), i = el('img'), parts = this.alt.split('|'), w = +(parts[parts.length - 1].match(/^\d+$/)?.[0] || 0), cap = parts.filter(p => !/^\d+$/.test(p)).join('|');
      i.alt = cap; if (!url && host.hasFile(this.src)) { f.className = 'soon'; f.append(i); box.append(f); return box; } i.src = url || this.src; if (w) f.style.width = w + 'px'; i.onload = () => view.requestMeasure(); i.onerror = () => { f.replaceChildren(el('span', 'missing', `“${this.src}” isn’t here. Import the picture, or paste it again.`)); view.requestMeasure(); };
      const g = el('span', 'grip'); g.title = 'Drag to resize';
      g.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId); const x = e.clientX, w0 = f.offsetWidth; let nw = w0; g.onpointermove = m => { nw = Math.max(80, Math.min(box.clientWidth, Math.round(w0 + (m.clientX - x) * 2))); f.style.width = nw + 'px'; }; g.onpointerup = () => { g.onpointermove = g.onpointerup = null; if (nw === w0) return; const l = here(), full = nw >= box.clientWidth - 6; const nt = this.wiki ? `![[${this.src}${full ? '' : '|' + nw}]]` : `![${cap}${full ? '' : (cap ? '|' : '') + nw}](${this.src})`; view.dispatch({ changes: { from: l.from, to: l.to, insert: nt } }); }; };
      f.append(i, g); if (cap && !this.wiki) f.append(el('figcaption', '', cap)); box.append(f);
      i.onclick = () => { const l = here(); view.dispatch({ selection: { anchor: l.to } }); view.focus(); };
    } else if (http) { try { box.append(embedDom(this.src, this.alt)); } catch { box.append(el('span', 'missing', 'This link can’t be shown')); } }
    else if (url) { const v = /\.(mp4|webm|mov)$/i.test(this.src), p = /\.pdf$/i.test(this.src); const m = el(p ? 'iframe' : v ? 'video' : 'audio', p ? 'pdf' : 'media'); if (!p) m.controls = true; else m.title = this.src; m.src = url; box.append(m); }
    else { const n = host.findNote(this.src); if (n) { const c = el('div', 'notecard'), h = el('button', 'notecard-t', n.title); h.type = 'button'; h.onclick = () => host.openNote(n.id); const b = html(n.body, host.fileUrl); b.className = 'rendered'; b.querySelectorAll('a.wiki').forEach(a => a.onclick = () => host.openNote(null, a.dataset.note)); c.append(h, b); box.append(c); } else box.append(el('span', 'missing', `No note called “${this.src}” yet`)); }
    if (!pic) { const b = el('button', 'cm-edit'); b.type = 'button'; b.title = 'Edit the link'; b.setAttribute('aria-label', 'Edit the link'); b.innerHTML = svg('M4 20l1-5L16 4l4 4L9 19z'); b.onclick = () => { const l = here(); view.dispatch({ selection: { anchor: l.to } }); view.focus(); }; box.append(b); }
    return box;
  }
  ignoreEvent() { return true; }
}

// Cells and properties hold on to their words until you leave them. This hands them over early, with the cursor staying put.
export const settle = view => { const a = document.activeElement; if (a?.commit && view.dom.contains(a)) a.commit(); };
// Only ever write over the text we were drawn from, so nothing can land in a note that was opened meanwhile
const mine = (view, r, src) => r.to <= view.state.doc.length && view.state.sliceDoc(r.from, r.to).trim() === src.trim();

// ---------------------------------------------------------------- tables you can type into
export function parseTable(src) {
  const cells = l => { const s = l.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1'); const o = []; let c = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && s[i + 1] === '|') { c += '|'; i++; } else if (s[i] === '|') { o.push(c.trim()); c = ''; } else c += s[i]; } o.push(c.trim()); return o; };
  const L = src.split('\n'), head = cells(L[0]), al = cells(L[1] || '').map(c => /^:-*:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : /^:/.test(c) ? 'left' : ''); const fit = r => head.map((_, i) => r[i] ?? '');
  return { al: head.map((_, i) => al[i] || ''), rows: [head, ...L.slice(2).filter(x => x.trim()).map(cells).map(fit)] };
}
export function tableText({ al, rows }) {
  const e = rows.map(r => r.map(c => c.replace(/\n/g, ' ').replace(/\|/g, '\\|'))), W = rows[0].map((_, i) => Math.max(3, ...e.map(r => r[i].length)));
  const line = r => '| ' + r.map((c, i) => c.padEnd(W[i])).join(' | ') + ' |'; const rule = '| ' + W.map((w, i) => al[i] === 'center' ? ':' + '-'.repeat(w - 2) + ':' : al[i] === 'right' ? '-'.repeat(w - 1) + ':' : al[i] === 'left' ? ':' + '-'.repeat(w - 1) : '-'.repeat(w)).join(' | ') + ' |';
  return [line(e[0]), rule, ...e.slice(1).map(line)].join('\n');
}
class Table extends WidgetType {
  constructor(src) { super(); this.src = src; } eq(o) { return o.src === this.src; }
  get estimatedHeight() { return this.src.split('\n').length * 40; }
  toDOM(view) { const box = el('div', 'cm-table'); this.fill(box, view); return box; }
  updateDOM(dom, view) { if (dom._src === this.src) return true; this.fill(dom, view); return true; }
  fill(box, view) {
    const T = parseTable(this.src); box._src = this.src; const sc = el('div', 'scroll'), tb = el('table');
    const range = () => { let n = syntaxTree(view.state).resolveInner(view.posAtDOM(box), 1); while (n && n.name !== 'Table') n = n.parent; if (n) return n; const p = view.posAtDOM(box); return { from: p, to: p + box._src.length }; };
    const write = redraw => { const s = tableText(T); if (s === box._src && !redraw) return; const r = range(); if (!mine(view, r, box._src)) return; if (!redraw) box._src = s; view.dispatch({ changes: { from: r.from, to: r.to, insert: s }, userEvent: 'input' }); };
    const cellAt = (r, c) => box.querySelector(`[data-r="${r}"][data-c="${c}"]`);
    T.rows.forEach((row, r) => { const tr = el('tr'); row.forEach((v, c) => {
      const d = el(r ? 'td' : 'th'); if (T.al[c]) d.style.textAlign = T.al[c]; const s = el('div', 'cell'); s.contentEditable = 'plaintext-only'; if (s.contentEditable !== 'plaintext-only') s.contentEditable = 'true'; s.dataset.r = r; s.dataset.c = c; s.innerHTML = inline(v);
      s.onfocus = () => { s.textContent = T.rows[r][c]; box.dataset.at = r + ',' + c; const g = getSelection(); g.selectAllChildren(s); g.collapseToEnd(); };
      s.commit = () => { T.rows[r][c] = s.textContent.trim(); write(); };
      s.onblur = () => { T.rows[r][c] = s.textContent.trim(); s.innerHTML = inline(T.rows[r][c]); write(); };
      s.onkeydown = e => { e.stopPropagation(); const go = (a, b) => { e.preventDefault(); const n = cellAt(a, b); if (n) n.focus(); }; if (e.key === 'Tab') { const i = r * row.length + c + (e.shiftKey ? -1 : 1); if (i >= T.rows.length * row.length) { e.preventDefault(); s.blur(); add('row', T.rows.length - 1); setTimeout(() => cellAt(T.rows.length - 1, 0)?.focus()); } else go(Math.floor(i / row.length), i % row.length); } else if (e.key === 'Enter' && !e.isComposing) { if (r + 1 < T.rows.length) go(r + 1, c); else { e.preventDefault(); s.blur(); view.focus(); const D = view.state.doc, l = D.lineAt(range().to), b = k => l.number + k <= D.lines ? D.line(l.number + k).text.trim() : null; if (b(1) || b(1) === null || b(2) || b(2) === null) view.dispatch({ changes: { from: l.to, insert: '\n' + (b(1) ? '\n' : b(1) === null ? '\n' : '') }, selection: { anchor: l.to + 2 }, userEvent: 'input' }); else view.dispatch({ selection: { anchor: D.line(l.number + 2).from } }); } } else if (e.key === 'ArrowDown' && r + 1 < T.rows.length) go(r + 1, c); else if (e.key === 'ArrowUp' && r) go(r - 1, c); else if (e.key === 'Escape') { s.blur(); view.focus(); } };
      s.oninput = e => e.stopPropagation(); s.onpaste = e => { e.preventDefault(); e.stopPropagation(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' ')); };
      d.append(s); tr.append(d); }); tb.append(tr); });
    sc.append(tb); const bar = el('div', 'tbar');
    const add = (k, at) => { if (k === 'row') T.rows.splice(at + 1, 0, T.rows[0].map(() => '')); else { T.rows.forEach(r => r.splice(at + 1, 0, '')); T.al.splice(at + 1, 0, ''); } write(true); };
    const at = () => (box.dataset.at || '').split(',').map(Number);
    [['Add row', () => add('row', T.rows.length - 1)], ['Add column', () => add('col', T.rows[0].length - 1)], ['Remove row', () => { const [r] = at(); if (r > 0 && T.rows.length > 2) { T.rows.splice(r, 1); box.dataset.at = ''; write(true); } else host.toast('Click a cell below the heading row first'); }], ['Remove column', () => { const c = at()[1]; if (c >= 0 && T.rows[0].length > 1) { T.rows.forEach(r => r.splice(c, 1)); T.al.splice(c, 1); box.dataset.at = ''; write(true); } else host.toast('Click a cell in the column first'); }], ['Edit as text', () => { const r = range(); view.dispatch({ selection: { anchor: r.from } }); view.focus(); }]].forEach(([n, f]) => { const b = el('button', '', n); b.type = 'button'; b.onmousedown = e => e.preventDefault(); b.onclick = () => { document.activeElement?.closest?.('.cell')?.blur(); f(); }; bar.append(b); });
    box.replaceChildren(sc, bar);
  }
  ignoreEvent() { return true; }
}

// ---------------------------------------------------------------- properties (frontmatter)
export function parseFront(text) {
  const out = []; let cur = null;
  for (const l of text.split('\n').slice(1, -1)) { const li = /^\s*-\s+(.*)$/.exec(l), kv = /^([^\s:#][^:]*):\s?(.*)$/.exec(l); if (kv) { cur = { k: kv[1].trim(), v: kv[2].trim(), list: false }; if (/^\[.*\]$/.test(cur.v)) { cur.list = true; cur.v = cur.v.slice(1, -1).split(',').map(s => unq(s)).filter(Boolean).join(', '); } else cur.v = unq(cur.v); out.push(cur); } else if (li && cur) { cur.list = true; cur.v = (cur.v ? cur.v + ', ' : '') + unq(li[1]); } else if (l.trim() && !/^\s*#/.test(l)) return null; }
  return out;
}
const unq = s => { s = s.trim(); return /^(".*"|'.*')$/.test(s) ? s.slice(1, -1) : s; };
const quote = v => /^[\s\-?:,[\]{}#&*!|>'"%@`]|: |\s#|^$/.test(v) && v ? JSON.stringify(v) : v;
export const frontText = P => '---\n' + P.map(p => `${p.k}: ${p.list || /^(tags|aliases)$/i.test(p.k) ? '[' + p.v.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean).map(quote).join(', ') + ']' : quote(p.v)}`).join('\n') + (P.length ? '\n' : '') + '---';
class Props extends WidgetType {
  constructor(src) { super(); this.src = src; } eq(o) { return o.src === this.src; }
  toDOM(view) { const b = el('div', 'cm-props'); this.fill(b, view); return b; }
  updateDOM(d, view) { if (d._src !== this.src) this.fill(d, view); return true; }
  fill(box, view) {
    box._src = this.src; const P = parseFront(this.src);
    const write = redraw => { const s = frontText(P.filter(p => p.k)); if (s === box._src) return; const r = frontRange(view.state.doc); if (!r || !mine(view, r, box._src)) return; if (!redraw) box._src = s; view.dispatch({ changes: { from: r.from, to: r.to, insert: s }, userEvent: 'input' }); };
    const rows = P.map(p => {
      const row = el('div', 'prop'), k = el('input', 'pk'), isTags = /^tags?$/i.test(p.k), v = el('div', 'pv'), i = el('input', 'pi'); k.value = p.k; k.setAttribute('aria-label', 'Property name'); k.onchange = () => { p.k = k.value.replace(/[:\n]/g, '').trim(); write(true); };
      i.value = p.v; i.placeholder = 'Empty'; i.setAttribute('aria-label', p.k); if (/^(date|created|due|deadline|published)$/i.test(p.k) && /^(\d{4}-\d\d-\d\d)?$/.test(p.v)) i.type = 'date';
      const pills = () => { v.querySelector('.pills')?.remove(); if ((p.list || isTags) && p.v) { const s = el('span', 'pills'); p.v.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean).forEach(x => { const t = el('button', isTags ? 'tag' : 'tag plain', x); t.type = 'button'; t.onclick = e => { e.stopPropagation(); isTags ? host.openTag(x) : i.focus(); }; s.append(t); }); s.onclick = () => i.focus(); v.prepend(s); v.classList.add('has'); } else v.classList.remove('has'); };
      i.onchange = () => { p.v = i.value.trim(); write(); pills(); }; i.commit = () => { p.v = i.value.trim(); write(); }; k.commit = () => k.onchange(); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { i.blur(); view.focus(); } }; k.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); i.focus(); } }; v.append(i); pills();
      const x = el('button', 'px'); x.type = 'button'; x.innerHTML = svg('M6 6l12 12M18 6L6 18'); x.setAttribute('aria-label', 'Remove ' + p.k); x.onclick = () => { P.splice(P.indexOf(p), 1); if (!P.length) { const r = frontRange(view.state.doc); view.dispatch({ changes: { from: 0, to: Math.min(view.state.doc.length, r.to + 1) } }); } else write(true); };
      row.append(k, v, x); return row;
    });
    const add = el('button', 'padd', 'Add property'); add.type = 'button'; add.onclick = () => { let n = 'property', i = 2; while (P.some(p => p.k === n)) n = 'property ' + i++; P.push({ k: n, v: '', list: false }); write(true); setTimeout(() => { const q = [...box.querySelectorAll('.pk')].pop(); q?.focus(); q?.select(); }); };
    box.replaceChildren(...rows, add);
  }
  ignoreEvent() { return true; }
}

// ---------------------------------------------------------------- whole-line things (need a state field)
function blocks(state) {
  const deco = [], doc = state.doc, f = frontRange(doc), ver = state.field(version); let gone = [];
  if (f) { const P = parseFront(doc.sliceString(0, f.to)); if (P && !touches(state, 0, f.to)) deco.push(Decoration.replace(host.showProps ? { widget: new Props(doc.sliceString(0, f.to)), block: true } : { widget: new Nothing(), block: true }).range(0, f.to)); }
  const tree = ensureSyntaxTree(state, doc.length, 40) || syntaxTree(state), min = f ? f.to : -1;
  tree.iterate({ enter(n) {
    if (n.name === 'Document') return; if (n.from < min) return false;
    if (n.name === 'Table') { const a = doc.lineAt(n.from); if (a.from === n.from && !touches(state, n.from, n.to)) deco.push(Decoration.replace({ widget: new Table(doc.sliceString(n.from, n.to)), block: true }).range(n.from, n.to)); return false; }
    if (n.name === 'Paragraph') { for (let l = doc.lineAt(n.from); ; l = doc.line(l.number + 1)) { if (l.length < 2000 && l.text.includes('![')) { const m = IMG_LINE.exec(l.text), w = !m && WIKI_LINE.exec(l.text); if (m || w) { const [s, a] = m ? [m[2], m[1]] : [w[1].split('|')[0].trim(), w[1].split('|')[1] || '']; const wd = new Embed(s, a, !!w, ver); if (!touches(state, l.from, l.to)) { gone.push(l.from); deco.push(Decoration.line({ class: 'cm-gone' }).range(l.from), Decoration.replace({}).range(l.from, l.to)); } deco.push(Decoration.widget({ widget: wd, block: true, side: 1 }).range(l.to)); } } if (l.to >= n.to || l.number >= doc.lines) break; } return false; }
    return false;
  } });
  return Decoration.set(deco, true);
}
class Nothing extends WidgetType { eq() { return true; } toDOM() { return el('div', 'cm-nothing'); } }
const version = StateField.define({ create: () => 0, update: (v, tr) => tr.effects.some(e => e.is(refresh)) ? v + 1 : v });
const blockField = StateField.define({
  create: s => blocks(s),
  update(v, tr) { if (tr.docChanged || showing(tr.state) !== showing(tr.startState) || tr.effects.some(e => e.is(refresh)) || syntaxTree(tr.state) !== syntaxTree(tr.startState)) return blocks(tr.state); return v; },
  provide: f => [EditorView.decorations.from(f)],
});

// ---------------------------------------------------------------- everything inside a line
const hide = Decoration.replace({}), M = c => Decoration.mark({ class: c }), L = (c, style) => Decoration.line({ class: c, attributes: style ? { style } : undefined });
const dim = M('cm-m'), CONTENT = { Emphasis: M('cm-em'), StrongEmphasis: M('cm-strong'), Strikethrough: M('cm-strike'), InlineCode: M('cm-code'), Highlight: M('cm-mark') };
const MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'CodeMark', 'HighlightMark', 'WikiMark', 'LinkMark']);

function inlineDeco(view) {
  const { state } = view, { doc } = state, out = [], atom = [], f = frontRange(doc), min = f ? f.to : -1, seen = new Set();
  const line = (pos, d) => { const l = doc.lineAt(pos).from, k = l + d.spec.class + (d.spec.attributes?.style || ''); if (!seen.has(k)) { seen.add(k); out.push(d.range(l)); } };
  const lines = (from, to, fn) => { let l = doc.lineAt(Math.max(from, view.viewport.from)); const end = Math.min(to, view.viewport.to); for (; ;) { fn(l); if (l.to >= end || l.number >= doc.lines) break; l = doc.line(l.number + 1); } };
  if (f && touches(state, 0, f.to)) lines(0, f.to, l => line(l.from, L('cm-yaml')));
  for (const { from, to } of view.visibleRanges) syntaxTree(state).iterate({ from, to, enter(n) {
    if (n.from < min && n.name !== 'Document') return false;
    const name = n.name, node = n.node;
    if (name.startsWith('ATXHeading')) { line(n.from, L('cm-h cm-h' + name.slice(-1))); return; }
    if (name.startsWith('SetextHeading')) { line(n.from, L('cm-h cm-h' + name.slice(-1))); return; }
    if (name === 'HeaderMark') { const l = doc.lineAt(n.from); if (node.parent.name.startsWith('Setext')) { out.push(dim.range(n.from, n.to)); return; } const lead = n.from === l.from || !l.text.slice(0, n.from - l.from).trim(); if (lead) { const e = Math.min(l.to, n.to + (/^\s*/.exec(doc.sliceString(n.to, l.to))[0].length)); if (touches(state, l.from, l.to)) out.push(dim.range(n.from, n.to)); else out.push(hide.range(l.from, e)); } return; }
    if (CONTENT[name]) { out.push(CONTENT[name].range(n.from, n.to)); return; }
    if (name === 'Table' || name === 'Image') { if (name === 'Image' && !IMG_LINE.test(doc.lineAt(n.from).text) && !touches(state, n.from, n.to)) { const m = /^!\[([^\]]*)\]\(\s*<?([^)>\s]+)/.exec(doc.sliceString(n.from, n.to)); if (m && isImageUrl(m[2])) { out.push(Decoration.replace({ widget: new InlineImg(m[2], m[1]) }).range(n.from, n.to)); return false; } } if (name === 'Table') lines(n.from, n.to, l => line(l.from, L('cm-tsrc'))); return; }
    if (name === 'WikiLink') { const s = doc.sliceString(n.from + 2, n.to - 2), bar = s.indexOf('|'), on = touches(state, n.from, n.to), to = (bar < 0 ? s : s.slice(0, bar)).trim(); out.push(Decoration.mark({ class: 'cm-wiki' + (host.findNote(to) ? '' : ' none'), attributes: { 'data-note': to } }).range(n.from + 2, n.to - 2)); if (bar >= 0 && !on) out.push(hide.range(n.from + 2, n.from + 3 + bar)); if (!on) out.push(hide.range(n.from, n.from + 2), hide.range(n.to - 2, n.to)); else out.push(dim.range(n.from, n.from + 2), dim.range(n.to - 2, n.to)); return false; }
    if (name === 'Hashtag') { out.push(Decoration.mark({ class: 'cm-tag', attributes: { 'data-tag': doc.sliceString(n.from + 1, n.to) } }).range(n.from, n.to)); return; }
    if (name === 'Link') { const u = node.getChild('URL'); if (!u) return; const marks = node.getChildren('LinkMark'), on = touches(state, n.from, n.to), href = doc.sliceString(u.from, u.to).replace(/^<|>$/g, ''); if (marks.length < 2) return; if (marks[1].from > marks[0].to) out.push(Decoration.mark({ class: 'cm-link', attributes: { 'data-href': href } }).range(marks[0].to, marks[1].from)); if (on) out.push(dim.range(marks[0].from, marks[0].to), dim.range(marks[1].from, n.to)); else out.push(hide.range(marks[0].from, marks[0].to), hide.range(marks[1].from, n.to)); node.cursor(); return; }
    if (name === 'URL') { const p = node.parent.name; if (p !== 'Link' && p !== 'Image') out.push(Decoration.mark({ class: 'cm-link', attributes: { 'data-href': doc.sliceString(n.from, n.to) } }).range(n.from, n.to)); return; }
    if (name === 'LinkMark') { const p = node.parent; if (p.name === 'Autolink') out.push((touches(state, p.from, p.to) ? dim : hide).range(n.from, n.to)); return; }
    if (name === 'CodeMark' && node.parent.name === 'FencedCode') return;
    if (MARKS.has(name) && name !== 'WikiMark') { const p = node.parent; out.push((touches(state, p.from, p.to) ? dim : hide).range(n.from, n.to)); return; }
    if (name === 'Escape') { if (!touches(state, n.from, n.to)) out.push(hide.range(n.from, n.from + 1)); return; }
    if (name === 'HorizontalRule') { const l = doc.lineAt(n.from); if (!touches(state, l.from, l.to)) out.push(Decoration.replace({ widget: new Rule() }).range(n.from, n.to)); else out.push(dim.range(n.from, n.to)); return; }
    if (name === 'FencedCode') { const a = doc.lineAt(n.from), z = doc.lineAt(n.to), on = touches(state, a.from, z.to), closed = z.number > a.number && /^\s*(`{3,}|~{3,})\s*$/.test(z.text); lines(a.from, z.to, l => { line(l.from, L('cm-cb')); if (l.number === a.number) line(l.from, L('cm-cb1')); if (l.number === z.number) line(l.from, L('cm-cb2')); }); const info = node.getChild('CodeInfo'); if (!on) { out.push(Decoration.replace({ widget: new Lang(info ? doc.sliceString(info.from, info.to) : '', a.from) }).range(a.from, a.to)); if (closed && z.length) out.push(hide.range(z.from, z.to)); } else { out.push(dim.range(a.from, Math.max(a.from + 1, a.to))); if (closed) out.push(dim.range(z.from, z.to)); } return; }
    if (name === 'Blockquote') { if (node.parent.name === 'Blockquote') return; const a = doc.lineAt(n.from), m = /^\s*>\s?\[!(\w+)\][+-]?\s*/.exec(a.text), z = doc.lineAt(n.to).number, k = m && m[1].toLowerCase(); lines(n.from, n.to, l => { line(l.from, L(m ? 'cm-call k-' + k : 'cm-bq')); if (l.number === a.number) line(l.from, L(m ? 'cm-call1' : 'cm-bq1')); if (l.number === z) line(l.from, L(m ? 'cm-call2' : 'cm-bq2')); }); if (m && !touches(state, a.from, a.to)) { const s = m[0].indexOf('['); out.push(Decoration.replace({ widget: new Callout(k) }).range(a.from + s, a.from + m[0].length)); if (m[0].length >= a.length) out.push(Decoration.widget({ widget: new Word(k), side: 1 }).range(a.to)); } return; }
    if (name === 'QuoteMark') { const l = doc.lineAt(n.from); if (touches(state, l.from, l.to)) out.push(dim.range(n.from, n.to)); else out.push(hide.range(n.from, Math.min(l.to, n.to + (doc.sliceString(n.to, n.to + 1) === ' ' ? 1 : 0)))); return; }
    if (name === 'ListMark') {
      const item = node.parent, l = doc.lineAt(n.from); let d = 0; for (let p = item.parent; p; p = p.parent) if (p.name === 'ListItem') d++;
      const pre = l.text.slice(0, n.from - l.from); if (pre.trim() && !/^[\s>]*$/.test(pre)) return;
      const num = item.parent.name === 'OrderedList', sp = /^\s*/.exec(doc.sliceString(n.to, l.to))[0].length, task = item.getChild('Task'), tm = task && task.getChild('TaskMarker');
      line(l.from, L('cm-li' + (tm && /x/i.test(doc.sliceString(tm.from, tm.to)) ? ' cm-done' : ''), `--d:${d}`));
      const ws = l.text.search(/\S/); if (ws > 0 && !pre.includes('>')) { out.push(hide.range(l.from, l.from + ws)); atom.push(hide.range(l.from, l.from + ws)); }
      if (num) out.push(M('cm-num').range(n.from, n.to + sp > n.to ? n.to + sp : n.to));
      else if (tm) { const e = tm.to + (doc.sliceString(tm.to, tm.to + 1) === ' ' ? 1 : 0); const dc = Decoration.replace({ widget: new Check(/x/i.test(doc.sliceString(tm.from, tm.to))) }).range(n.from, e); out.push(dc); atom.push(dc); }
      else if (sp) { const dc = Decoration.replace({ widget: new Bullet(d) }).range(n.from, n.to + 1); out.push(dc); atom.push(dc); }
      return;
    }
    if (name === 'ListItem') { let d = 0; for (let p = node.parent; p; p = p.parent) if (p.name === 'ListItem') d++; const first = doc.lineAt(n.from).number; for (let c = node.firstChild; c; c = c.nextSibling) if (c.name === 'Paragraph' || c.name === 'Task') lines(c.from, c.to, l => { if (l.number > first && l.text.trim() && /^\s/.test(l.text)) { line(l.from, L('cm-lic', `--d:${d}`)); const ws = l.text.search(/\S/); if (ws > 0) out.push(hide.range(l.from, l.from + ws)); } }); return; }
  } });
  for (const r of view.visibleRanges) lines(r.from, r.to, l => { if (!l.text.trim() && l.from >= min) line(l.from, L('cm-blank')); });
  if (host.focusMode && state.field(focused)) { const h = doc.lineAt(state.selection.main.head); let a = h.number, z = h.number; if (host.focusMode !== 'line') while (a > 1 && doc.line(a - 1).text.trim() && h.text.trim()) a--; if (host.focusMode !== 'line') while (z < doc.lines && doc.line(z + 1).text.trim() && h.text.trim()) z++; for (let i = a; i <= z; i++) out.push(L('cm-here').range(doc.line(i).from)); }
  return { deco: Decoration.set(out, true), atom: Decoration.set(atom, true) };
}
class Word extends WidgetType { constructor(k) { super(); this.k = k; } eq(o) { return o.k === this.k; } toDOM() { return el('span', '', this.k[0].toUpperCase() + this.k.slice(1)); } }

const inlinePlugin = ViewPlugin.fromClass(class {
  constructor(v) { Object.assign(this, inlineDeco(v)); this.tree = syntaxTree(v.state); }
  update(u) { if (u.docChanged || showing(u.state) !== showing(u.startState) || (host.focusMode && u.selectionSet) || u.viewportChanged || syntaxTree(u.state) !== this.tree || u.transactions.some(t => t.effects.some(e => e.is(refresh) || e.is(setFocus)))) { if (u.view.composing && !u.docChanged) return; Object.assign(this, inlineDeco(u.view)); this.tree = syntaxTree(u.state); } }
}, { decorations: p => p.deco, provide: p => EditorView.atomicRanges.of(v => v.plugin(p)?.atom || Decoration.none) });

const codeColors = syntaxHighlighting(HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.tagName], class: 'tk-k' }, { tag: [t.string, t.special(t.string), t.regexp, t.attributeValue], class: 'tk-s' }, { tag: [t.comment, t.lineComment, t.blockComment], class: 'tk-c' }, { tag: [t.number, t.bool, t.null, t.atom, t.color, t.unit], class: 'tk-n' }, { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName), t.className, t.attributeName, t.propertyName], class: 'tk-f' },
]));

const clicks = EditorView.domEventHandlers({
  mousedown(e, view) {
    if (e.button) return; const a = e.target.closest?.('[data-href],[data-note],[data-tag]'); if (!a || !view.contentDOM.contains(a)) return;
    const p = view.posAtDOM(a), editing = touches(view.state, p, p + a.textContent.length) && !(e.metaKey || e.ctrlKey); if (editing) return;
    e.preventDefault();
    if (a.dataset.note) host.openNote(null, a.dataset.note); else if (a.dataset.tag) host.openTag(a.dataset.tag);
    else { let h = a.dataset.href; if (/^www\./i.test(h)) h = 'https://' + h; if (/^(https?|mailto):/i.test(h)) window.open(h, '_blank', 'noopener'); }
    return true;
  },
});
// Backspace right after a picture or embed removes it in one go
const eatEmbed = Prec.high(keymap.of([{ key: 'Backspace', run(view) { const { state } = view, r = state.selection.main; if (!r.empty) return false; const l = state.doc.lineAt(r.head); if (r.head !== l.from || l.number === 1) return false; const p = state.doc.line(l.number - 1); if (!IMG_LINE.test(p.text) && !WIKI_LINE.test(p.text)) return false; view.dispatch({ selection: { anchor: p.from, head: p.to } }); return true; } }]));

export const livePreview = [focused, seen, handles, patience, version, EditorView.focusChangeEffect.of((_, f) => setFocus.of(f)), blockField, inlinePlugin, codeColors, clicks, eatEmbed];
