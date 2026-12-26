// Lists that behave: Tab and Shift+Tab move an item with everything under it, numbers always count up from 1
// inside each level, and leaving a list really leaves it (no invisible spaces left behind).
import { syntaxTree, StateField, StateEffect } from './vendor.js';
const ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+|$)(\[[ xX]\](?:[ \t]+|$))?/;
const colOf = ws => { let c = 0; for (const x of ws) c = x === '\t' ? c - c % 4 + 4 : c + 1; return c; }, num = m => /\d/.test(m);
const parse = text => { const m = ITEM.exec(text); return m ? { ws: m[1], col: colOf(m[1]), mark: m[2], gap: m[3] || ' ', task: !!m[4], head: m[0].length } : null; };
export const itemAt = (state, pos) => { const l = state.doc.lineAt(pos), it = parse(l.text); if (!it) return null; for (let n = syntaxTree(state).resolveInner(l.from + it.ws.length, 1); n; n = n.parent) if (/Code|Table|HTML/.test(n.name)) return null; return it; };

// Markdown sees two lists with only an empty line between them as one. People don't, so remember where someone left a list:
// whatever starts on that line is a list of its own.
const left = StateEffect.define();
export const leftAt = StateField.define({ create: () => -1, update(v, tr) { if (v >= 0 && tr.docChanged) v = tr.changes.mapPos(v, -1); for (const e of tr.effects) if (e.is(left)) v = e.value; return v; } });
const bare = t => t.replace(/^(?:[ \t]*>[ \t]?)+/, ''), empty = t => !bare(t).trim();
// Does line n begin a new list, even though another one sits just above it?
function fresh(state, n) { const D = state.doc; if (n < 2 || !empty(D.line(n - 1).text)) return false; if (n < 3 || empty(D.line(n - 2).text) || D.line(n).from === state.field(leftAt, false)) return true; const it = parse(bare(D.line(n).text)); if (!it || it.col || !/^1[.)]/.test(it.mark)) return false; for (let k = n - 2; k > 0 && n - k < 60; k--) { const p = parse(bare(D.line(k).text)); if (p && !p.col) return !/^1[.)]/.test(p.mark); } return true; } // a list that says 1. every time is still one list
// Should the next item have an empty line before it? Only when its own list is spaced that way.
export function spaced(state, pos) {
  const D = state.doc, at = n => bare(D.line(n).text), end = t => t.trim() && !/^[ \t]/.test(t) && !parse(t); let n = D.lineAt(pos).number, me = parse(at(n)); const in_ = colOf(/^[ \t]*/.exec(at(n))[0]);
  while (!me && n > 1) { const p = parse(at(--n)); if (p && p.col < in_) me = p; else if (end(at(n))) return false; } if (!me) return false;
  if (!fresh(state, n)) for (let k = n - 1; k > 0 && n - k < 400; k--) { const p = parse(at(k)); if (p && p.col === me.col) return empty(D.line(n - 1).text); if ((p && p.col < me.col) || end(at(k))) break; if (fresh(state, k)) break; }
  for (let k = n + 1; k <= D.lines && k - n < 400; k++) { const p = parse(at(k)); if (fresh(state, k) && !empty(D.line(k).text) && (!p || p.col <= me.col)) return false; if (p && p.col === me.col) return empty(D.line(k - 1).text); if ((p && p.col < me.col) || end(at(k))) return false; } return false;
}

// The empty lines between the items of the list at `pos`, as changes that take them out. None when it isn't a gappy list.
export function gaps(state, pos) {
  const D = state.doc, at = n => bare(D.line(n).text), end = t => t.trim() && !/^[ \t]/.test(t) && !parse(t), n = D.lineAt(pos).number; if (end(at(n))) return [];
  let s = n, e = n; while (s > 1 && n - s < 2000 && !end(at(s - 1)) && !(at(s).trim() && fresh(state, s))) s--; while (e < D.lines && e - n < 2000 && !end(at(e + 1)) && !(at(e + 1).trim() && fresh(state, e + 1))) e++;
  while (s <= e && !parse(at(s))) s++; while (e > s && !at(e).trim()) e--; if (n < s || n > e) return [];
  const out = []; for (let k = s + 2; k <= e; k++) if (parse(at(k)) && !at(k - 1).trim()) out.push({ from: D.line(k - 1).from, to: D.line(k).from }); return out;
}

// The run of lines around `pos` that belong to one list
function block(state, a, b) {
  const D = state.doc, stop = t => t.trim() && !/^[ \t]/.test(t) && !parse(t); let s = a, e = b; while (s > 1 && a - s < 600 && !stop(D.line(s - 1).text) && !fresh(state, s)) s--; while (e < D.lines && e - b < 600 && !stop(D.line(e + 1).text) && !(D.line(e + 1).text.trim() && fresh(state, e + 1))) e++;
  return { s, L: Array.from({ length: e - s + 1 }, (_, i) => { const text = D.line(s + i).text; return { text, it: parse(text), blank: !text.trim(), col: colOf(/^[ \t]*/.exec(text)[0]) }; }) };
}
function count(L) {
  const st = []; for (const x of L) { const i = x.it; if (!i) { if (!x.blank && !x.col) st.length = 0; continue; } while (st.length && st[st.length - 1].col > i.col) st.pop(); let t = st[st.length - 1]; const same = t && t.col === i.col; if (!same) st.push(t = { col: i.col }); if (num(i.mark)) { const n = same && t.n != null ? t.n + 1 : st.length > 1 || (same && t.n == null) ? 1 : parseInt(i.mark, 10); t.n = n; i.mark = n + i.mark.slice(-1); } else t.n = null; }
}
// Writes back only the starts of lines that changed, so the cursor and the text stay put
function write(view, { s, L }, extra) {
  const D = view.state.doc, ch = []; L.forEach((x, k) => { const l = D.line(s + k), was = parse(l.text), a = was ? was.ws + was.mark : /^[ \t]*/.exec(l.text)[0], b = x.it ? x.it.ws + x.it.mark : x.ws ?? a; if (a !== b) ch.push({ from: l.from, to: l.from + a.length, insert: b }); });
  if (extra) ch.push(...extra); if (!ch.length) return true; const cs = view.state.changes(ch), r = view.state.selection.main; view.dispatch({ changes: cs, selection: { anchor: cs.mapPos(r.anchor, 1), head: cs.mapPos(r.head, 1) }, scrollIntoView: true, userEvent: 'input.indent' }); return true;
}
export function shift(view, dir) {
  const { state } = view, r = state.selection.main, a = state.doc.lineAt(r.from).number, b = state.doc.lineAt(r.to).number; if (!itemAt(state, r.from)) return false;
  const B = block(state, a, b), L = B.L, i = a - B.s, me = L[i].it, cur = me.col; let to = null, like = null;
  if (dir > 0) { let kid = null; for (let k = i - 1; k >= 0; k--) { const p = L[k].it; if (!p) continue; if (p.col > cur) { if (!kid || p.col < kid.col) kid = p; continue; } if (p.col === cur) { const tabs = /\t/.test(p.ws) || L.some(x => /^\t/.test(x.text)), two = !num(p.mark) && L.some(x => x.it && !num(x.it.mark) && x.it.col === 2); to = kid ? kid.col : cur + (tabs ? 4 : two ? 2 : Math.max(4, p.mark.length + 1)); like = kid; } break; } if (to === null) return true; } // nothing above to go under
  else { if (!cur) return true; for (let k = i - 1; k >= 0 && !like; k--) if (L[k].it && L[k].it.col < cur) like = L[k].it; to = like ? like.col : 0; }
  let end = b - B.s; while (end + 1 < L.length && (L[end + 1].blank || L[end + 1].col > cur)) end++; while (end > b - B.s && L[end].blank) end--;
  const tab = L.some(x => /^\t/.test(x.text)), ws = c => tab ? '\t'.repeat(c >> 2) + ' '.repeat(c % 4) : ' '.repeat(c); for (let k = i; k <= end; k++) { const x = L[k]; if (x.blank) continue; const c = Math.max(0, x.col + to - cur); if (x.it) { x.it.ws = ws(c); x.it.col = c; } else x.ws = ws(c); }
  if (like && !me.task && num(like.mark) !== num(me.mark)) me.mark = num(like.mark) ? '1' + like.mark.slice(-1) : like.mark; // joins the kind of list it lands in
  count(L); return write(view, B);
}
// Backspace right after the marker: one step out, then plain text
export function back(view) {
  const { state } = view, r = state.selection.main; if (!r.empty) return false; const l = state.doc.lineAt(r.head); if (r.head === l.to && l.length && !l.text.trim()) { view.dispatch({ changes: { from: l.from, to: l.to }, userEvent: 'delete.backward' }); return true; }
  const it = itemAt(state, r.head); if (!it || r.head !== l.from + it.head) return false; if (it.col) return shift(view, -1);
  view.dispatch({ changes: { from: l.from, to: l.from + it.head }, effects: left.of(l.from), userEvent: 'delete.backward' }); const n = view.state.doc.lineAt(view.state.selection.main.head).number; if (n < view.state.doc.lines && parse(view.state.doc.line(n + 1).text)) { const B = block(view.state, n + 1, n + 1); count(B.L); write(view, B); } return true;
}
// Enter on an empty item: one step out, then out of the list with a line of space after it
export function leave(view) {
  const { state } = view, r = state.selection.main; if (!r.empty) return false; const l = state.doc.lineAt(r.head), it = itemAt(state, r.head); if (!it || r.head !== l.to || it.head !== l.length) return false; if (it.col) return shift(view, -1);
  const gap = l.number > 1 && state.doc.line(l.number - 1).text.trim() ? '\n' : ''; view.dispatch({ changes: { from: l.from, to: l.to, insert: gap }, selection: { anchor: l.from + gap.length }, effects: left.of(l.from + gap.length), scrollIntoView: true, userEvent: 'input' }); return true;
}
// After a new item appears, the ones below it count on
export function recount(view) { const p = view.state.selection.main.head; if (!itemAt(view.state, p)) return; const n = view.state.doc.lineAt(p).number, B = block(view.state, n, n); if (B.L.some(x => x.it && num(x.it.mark))) { count(B.L); write(view, B); } }
