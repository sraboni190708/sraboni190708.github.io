// The writing surface: keys, the "/" menu, the floating toolbar, pasting and dropping.
import { EditorState, EditorView, EditorSelection, Prec, keymap, drawSelection, dropCursor, placeholder, history, historyKeymap, defaultKeymap, indentMore, indentLess, autocompletion, acceptCompletion, completionStatus, startCompletion, closeBrackets, closeBracketsKeymap, search, searchKeymap, markdown, markdownLanguage, markdownKeymap, insertNewlineContinueMarkupCommand, indentUnit, LanguageDescription, javascriptLanguage, jsxLanguage, typescriptLanguage, cssLanguage, htmlLanguage, pythonLanguage, syntaxTree, TurndownService, gfm } from './vendor.js';
import { finder, toMatch, openFind, closeFind } from './replace.js';
import { livePreview, extraSyntax, frontRange, picking } from './live.js';
import { autoEmbeds } from './embeds.js';
import { shift, back, leave, recount, itemAt, spaced, leftAt } from './lists.js';

export const P = { // icon paths, 24px grid, stroked
  text: 'M5 6h14M12 6v13', h1: 'M4 5v14M12 5v14M4 12h8M17 10l3-2v11', h2: 'M4 5v14M11 5v14M4 12h7M15.500 10.500a2.500 2.500 0 1 1 4.500 1.500l-4.500 7H21', h3: 'M4 5v14M11 5v14M4 12h7M15.500 9H20l-3 4a3 3 0 1 1-2 5', list: 'M9 6h11M9 12h11M9 18h11M4.500 6v.1M4.500 12v.1M4.500 18v.1', num: 'M10 6h10M10 12h10M10 18h10M4 5l1.500-1v5M4 14.500a1.300 1.300 0 1 1 2.200 1L4 18.500h2.700', todo: 'M4 5h6v6H4zM4 15.500l2 2 4-4M14 8h6M14 17h6', quote: 'M5 17c3-1 4-3 4-6V7H4v5h4M15 17c3-1 4-3 4-6V7h-5v5h4', callout: 'M4 5h16v11H11l-4 4v-4H4zM12 8.500v3M12 13.500v.1', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', table: 'M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14', line: 'M4 12h16', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9v.1', embed: 'M4 5h16v14H4zM10 9l5 3-5 3z', note: 'M6 3h8l4 4v14H6zM14 3v4h4', date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', time: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7.500V12l3 2', props: 'M4 7h4M12 7h8M4 12h4M12 12h8M4 17h4M12 17h8', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', hl: 'M4 20h7M8 16l-2-2 9-10 5 4-9 9zM8 16l-2 2', tag: 'M4 4h8l8 8-8 8-8-8zM8 8v.1',
};
export const icon = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[d] || d}"/></svg>`;

// ---------------------------------------------------------------- formatting
const NODE = { '**': 'StrongEmphasis', '*': 'Emphasis', '~~': 'Strikethrough', '==': 'Highlight', '`': 'InlineCode' };
function wrapNode(state, from, to, mark) { let n = syntaxTree(state).resolveInner(from, 1); const m = syntaxTree(state).resolveInner(to, -1); for (let k of [n, m]) for (; k; k = k.parent) if (k.name === NODE[mark] && k.from <= from && k.to >= to) return k; return null; }
export const isOn = (state, mark) => { const r = state.selection.main; return !!wrapNode(state, r.from, r.to, mark); };
export const toggle = mark => view => {
  const { state } = view, len = mark.length;
  view.dispatch(state.changeByRange(r => {
    const n = wrapNode(state, r.from, r.to, mark);
    if (n) return { changes: [{ from: n.from, to: n.from + len }, { from: n.to - len, to: n.to }], range: EditorSelection.range(Math.max(n.from, r.anchor - len), Math.max(n.from, Math.min(r.head - len, n.to - 2 * len))) };
    if (r.empty) return { changes: { from: r.from, insert: mark + mark }, range: EditorSelection.cursor(r.from + len) };
    const changes = []; let shift = 0, a = null, b = null;
    for (let l = state.doc.lineAt(r.from); ; l = state.doc.line(l.number + 1)) { let f = Math.max(l.from, r.from), t = Math.min(l.to, r.to); const pre = f === l.from ? BLOCK.exec(l.text)[0].length : 0; f = Math.max(f, l.from + pre); const s = state.sliceDoc(f, Math.max(f, t)), lead = s.length - s.trimStart().length, tail = s.length - s.trimEnd().length; if (s.trim()) { f += lead; t -= tail; changes.push({ from: f, insert: mark }, { from: t, insert: mark }); a ??= f + shift + len; shift += len; b = t + shift; shift += len; } if (l.to >= r.to) break; }
    return changes.length ? { changes, range: EditorSelection.range(a, b) } : { range: r };
  }), { userEvent: 'input', scrollIntoView: true });
  view.focus(); return true;
};
const BLOCK = /^\s*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|>\s?(?:\[!\w+\][+-]?\s*)?)?/;
export const BLOCKS = [['text', 'Text', ''], ['h1', 'Heading 1', '# '], ['h2', 'Heading 2', '## '], ['h3', 'Heading 3', '### '], ['list', 'Bulleted list', '- '], ['num', 'Numbered list', '1. '], ['todo', 'To-do list', '- [ ] '], ['quote', 'Quote', '> '], ['callout', 'Callout', '> [!note] '], ['code', 'Code', '```']];
export function blockAt(state) { const l = state.doc.lineAt(state.selection.main.from).text; let m; if ((m = /^(#{1,3})\s/.exec(l))) return 'h' + m[1].length; if (/^\s*[-*+]\s+\[[ xX]\]/.test(l)) return 'todo'; if (/^\s*[-*+]\s/.test(l)) return 'list'; if (/^\s*\d+[.)]\s/.test(l)) return 'num'; if (/^>\s?\[!/.test(l)) return 'callout'; if (/^>/.test(l)) return 'quote'; let n = syntaxTree(state).resolveInner(state.selection.main.from, 1); for (; n; n = n.parent) if (n.name === 'FencedCode') return 'code'; return 'text'; }
export function setBlock(view, id) {
  const { state } = view, r = state.selection.main, a = state.doc.lineAt(r.from), z = state.doc.lineAt(r.to), pre = BLOCKS.find(b => b[0] === id)[2];
  if (id === 'code') { view.dispatch({ changes: [{ from: a.from, insert: '```\n' }, { from: z.to, insert: '\n```' }], selection: { anchor: r.anchor + 4, head: r.head + 4 } }); view.focus(); return; }
  const ch = []; let n = 1;
  for (let i = a.number; i <= z.number; i++) { const l = state.doc.line(i); if (!l.text.trim() && a.number !== z.number) continue; const m = BLOCK.exec(l.text)[0], ind = /^\s*/.exec(m)[0], keep = /^(list|num|todo)$/.test(id) ? ind : ''; const p = id === 'num' ? `${n++}. ` : id === 'callout' && i > a.number ? '> ' : pre; ch.push({ from: l.from, to: l.from + m.length, insert: keep + p }); }
  const cs = state.changes(ch); view.dispatch({ changes: cs, selection: { anchor: cs.mapPos(r.anchor, 1), head: cs.mapPos(r.head, 1) }, userEvent: 'input' }); view.focus();
}
// Put a block on its own line, with room around it
export function insertBlock(view, text, cursor) {
  const { state } = view, r = state.selection.main, l = state.doc.lineAt(r.head), empty = !l.text.trim(), from = empty ? l.from : l.to; const next = l.number < state.doc.lines ? state.doc.line(l.number + 1).text : null;
  const pre = empty ? (l.number > 1 && state.doc.line(l.number - 1).text.trim() && !/^#/.test(state.doc.line(l.number - 1).text) ? '\n' : '') : '\n\n', post = next === null ? '\n\n' : next.trim() ? '\n' : '';
  view.dispatch({ changes: { from, to: empty ? l.to : from, insert: pre + text + post }, selection: { anchor: from + pre.length + (cursor ?? text.length + (post ? 1 : 0)) }, scrollIntoView: true, userEvent: 'input' }); view.focus();
}
export function insertText(view, s, sel) { const r = view.state.selection.main; view.dispatch({ changes: { from: r.from, to: r.to, insert: s }, selection: { anchor: r.from + (sel ?? s.length) }, scrollIntoView: true, userEvent: 'input' }); view.focus(); }
export function addProps(view) { const f = frontRange(view.state.doc), d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); if (!f) { view.dispatch({ changes: { from: 0, insert: `---\ntags: []\ndate: ${day}\n---\n${view.state.doc.line(1).text.trim() ? '\n' : ''}` }, scrollIntoView: true }); view.contentDOM.blur(); } setTimeout(() => view.dom.querySelector('.cm-props .pi')?.focus(), 30); }

// What /date and /time write, worked out at the moment they're used
const two = x => String(x).padStart(2, '0'), STAMP = { date: (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: (d = new Date()) => `${two(d.getHours())}:${two(d.getMinutes())}`, words: (d = new Date()) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) };

// A space after /time or /date writes it at once. Undo brings back what was typed, and it's then left alone
const inCode = (st, at) => { for (let n = syntaxTree(st).resolveInner(at, -1); n; n = n.parent) if (/Code/.test(n.name)) return true; return false; };
const stampAt = st => { const r = st.selection.main; if (!r.empty || st.selection.ranges.length > 1) return null; const l = st.doc.lineAt(r.head), m = /(?:^|\s)\/(time|date) $/i.exec(l.text.slice(0, r.head - l.from)); return m && !inCode(st, r.head - 1) ? { from: r.head - m[1].length - 2, to: r.head - 1, insert: STAMP[m[1].toLowerCase()]() } : null; };
const stamps = EditorView.updateListener.of(u => {
  if (!u.docChanged || !u.transactions.some(t => t.isUserEvent('input.type')) || !stampAt(u.state)) return; const v = u.view, doc = u.state.doc;
  queueMicrotask(() => { const c = v.state.doc === doc && stampAt(v.state); if (c) v.dispatch({ changes: c, userEvent: 'complete' }); });
});

// ---------------------------------------------------------------- menus while typing
export function writing(app) {
  const SLASH = [
    ...BLOCKS.filter(b => b[0] !== 'text' && b[0] !== 'code').map(([i, n]) => [i, n, v => setBlock(v, i), i === 'todo' ? 'task checkbox' : '']),
    ['image', 'Picture', () => app.pickPicture(), 'image photo upload'], ['embed', 'Embed a link', () => app.askEmbed(), 'youtube spotify video music'],
    ['table', 'Table', v => { insertBlock(v, '|     |     |     |\n| --- | --- | --- |\n|     |     |     |\n|     |     |     |'); setTimeout(() => { const t = [...v.dom.querySelectorAll('.cm-table')]; const p = v.state.selection.main.head; const near = t.filter(x => v.posAtDOM(x) < p).pop(); near?.querySelector('.cell')?.focus(); }, 60); }, ''],
    ['code', 'Code block', v => insertBlock(v, '```\n\n```', 4), ''], ['line', 'Divider', v => insertBlock(v, '---'), 'rule separator'], ['note', 'Link to a note', v => { insertText(v, '[[]]', 2); startCompletion(v); }, 'wikilink'],
    ['date', 'Date', v => insertText(v, STAMP.date()), 'today now', () => STAMP.date()], ['time', 'Time', v => insertText(v, STAMP.time()), 'now clock hour', () => STAMP.time()], ['date', 'Date in words', v => insertText(v, STAMP.words()), 'today long', () => STAMP.words()], ['props', 'Properties', v => addProps(v), 'frontmatter yaml metadata tags'],
  ].map(([ic, label, run, more, hint]) => ({ label, displayLabel: label, ic, more, hint, apply: (v, c, from, to) => { v.dispatch({ changes: { from, to } }); run(v); } }));
  const slash = cx => { const m = cx.matchBefore(/(?:^|\s)\/[\p{L} ]{0,18}$/u); if (!m) return null; const at = m.text.indexOf('/'), q = m.text.slice(at + 1).toLowerCase(); if (inCode(cx.state, cx.pos)) return null; const rank = s => { const l = s.label.toLowerCase(); return l === q ? 0 : l.startsWith(q) ? 1 : l.includes(q) ? 2 : 3; }, mine = app.templates().map(t => ({ label: t.title, displayLabel: t.title, ic: 'note', more: 'template', hint: () => 'Template', apply: (v, c, from, to) => { v.dispatch({ changes: { from, to } }); let b = t.text().replace(/\r\n/g, '\n').trimEnd(); const bare = !v.state.doc.toString().trim(), f = frontRange(v.state.toText(b)); if (f && !bare) b = b.slice(f.to).replace(/^\n+/, ''); if (bare) { v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: b + '\n' }, selection: { anchor: b.length }, userEvent: 'input' }); v.focus(); } else insertBlock(v, b); } })), hit = [...SLASH, ...mine].filter(s => (s.label + ' ' + s.more).toLowerCase().includes(q)), opt = (q ? hit.sort((a, b) => rank(a) - rank(b)) : hit).map(s => s.hint ? { ...s, detail: s.hint() } : s); return opt.length ? { from: m.from + at, options: opt, filter: false } : null; };
  const wiki = cx => { const m = cx.matchBefore(/!?\[\[[^\]\n]*$/); if (!m) return null; const at = m.text.indexOf('[[') + 2, q = m.text.slice(at).toLowerCase(); const list = app.noteNames().filter(n => n.title.toLowerCase().includes(q)).slice(0, 30); const put = t => (v, c, from, to) => { const close = v.state.sliceDoc(to, to + 2) === ']]'; v.dispatch({ changes: { from, to: close ? to + 2 : to, insert: t + ']]' }, selection: { anchor: from + t.length + 2 }, userEvent: 'input.complete' }); }; const o = list.map(n => ({ label: n.title, ic: 'note', detail: n.folder, apply: put(n.title) })); const raw = m.text.slice(at).trim(); if (raw && !list.some(n => n.title.toLowerCase() === q.trim())) o.push({ label: raw, displayLabel: `New note “${raw}”`, ic: 'note', apply: put(raw) }); return { from: m.from + at, options: o, filter: false }; };
  const tag = cx => { const m = cx.matchBefore(/(?:^|[\s(])#[\p{L}\p{N}_/-]+$/u); if (!m) return null; const at = m.text.indexOf('#') + 1, q = m.text.slice(at).toLowerCase(); const o = app.tagNames().filter(t => t.toLowerCase().includes(q) && t.toLowerCase() !== q).slice(0, 20).map(t => ({ label: t, ic: 'tag' })); return o.length ? { from: m.from + at, options: o, filter: false } : null; };

  const td = new TurndownService({ headingStyle: 'atx', hr: '---', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' }); td.use(gfm); td.addRule('li', { filter: 'li', replacement: (c, n, o) => { c = c.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n(?=.)/g, '\n    '); const p = n.parentNode, i = [...p.children].indexOf(n); const pre = p.nodeName === 'OL' ? `${(+p.getAttribute('start') || 1) + i}. ` : '- '; return pre + c.replace(/^\[([ x])\]\s+/, '[$1] ') + (n.nextSibling && !/\n$/.test(c) ? '\n' : ''); } });
  td.addRule('docsB', { filter: n => n.nodeName === 'B' && /font-weight:\s*normal/.test(n.getAttribute('style') || ''), replacement: c => c });
  td.addRule('spans', { filter: n => n.nodeName === 'SPAN' && /font-weight:\s*(bold|[6-9]00)|font-style:\s*italic/.test(n.getAttribute('style') || '') && !!n.textContent.trim() && !n.closest('h1,h2,h3,h4,h5,h6'), replacement: (c, n) => { const s = n.getAttribute('style'), [, a, x, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(c), i = /font-style:\s*italic/.test(s) ? '*' : '', b = /font-weight:\s*(bold|[6-9]00)/.test(s) ? '**' : ''; return a + b + i + x + i + b + z; } });

  const paste = (e, view) => {
    const d = e.clipboardData; if (!d) return false; const imgs = [...d.files]; const text = d.getData('text/plain'), rich = d.getData('text/html');
    if (imgs.length && !text) { e.preventDefault(); app.addFiles(imgs); return true; }
    const r = view.state.selection.main, url = /^\s*(https?:\/\/\S+)\s*$/.exec(text)?.[1];
    if (url && !r.empty && !/\n/.test(view.state.sliceDoc(r.from, r.to))) { e.preventDefault(); const s = view.state.sliceDoc(r.from, r.to); insertText(view, `[${s}](${url})`); return true; }
    if (url && autoEmbeds(url) && !view.state.doc.lineAt(r.head).text.trim()) { e.preventDefault(); insertBlock(view, `![](${url})`); return true; }
    if (rich && !url && !app.plainPaste && /<(h\d|p|li|table|strong|b|em|i|a|blockquote|pre|span)\b/i.test(rich) && !/data-pm-slice|vscode|class="cm-/.test(rich)) { let n = syntaxTree(view.state).resolveInner(r.head, -1), code = false; for (; n; n = n.parent) if (/Code/.test(n.name)) code = true; if (code) return false; const doc = new DOMParser().parseFromString(rich, 'text/html'); doc.querySelectorAll('style,script,meta,title').forEach(x => x.remove()); const md = td.turndown(doc.body).replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); if (md) { e.preventDefault(); insertText(view, md); return true; } }
    return false;
  };
  const wrapKeys = EditorView.inputHandler.of((view, from, to, text) => { if (!/^[*_~=`]$/.test(text) || from === to || /\n/.test(view.state.sliceDoc(from, to))) return false; const s = view.state.sliceDoc(from, to), m = text === '~' || text === '=' ? text + text : text; view.dispatch({ changes: { from, to, insert: m + s + m }, selection: { anchor: from + m.length, head: from + m.length + s.length }, userEvent: 'input' }); return true; });

  const lang = (name, alias, l) => LanguageDescription.of({ name, alias, support: l });
  const L = [['javascript', ['js', 'jsx', 'node', 'json'], jsxLanguage], ['typescript', ['ts', 'tsx'], typescriptLanguage], ['css', ['scss'], cssLanguage], ['html', ['xml', 'svg'], htmlLanguage], ['python', ['py'], pythonLanguage]];
  app.inserts = SLASH.slice(BLOCKS.length - 2);
  const codeLanguages = info => { const k = info.trim().split(/\s/)[0].toLowerCase(); const f = L.find(l => l[0] === k || l[1].includes(k)); return f ? f[2] : null; };

  // The library spaces a new item by looking at the first two in the document's idea of the list. Go by the list you can see.
  const carry = insertNewlineContinueMarkupCommand({ nonTightLists: false }), NEXT = /^\n((?:[ \t>]*\n)?)(?=([ \t>]*)(?:[-*+]|\d{1,9}[.)])[ \t])/, more = v => carry({ state: v.state, dispatch: tr => {
    if (v.state.selection.ranges.length > 1) return v.dispatch(tr); const at = v.state.selection.main.head, want = spaced(v.state, at); let by = 0, same = true; const ch = [];
    tr.changes.iterChanges((from, to, a, b, t) => { let s = t.toString(); const m = to === at && NEXT.exec(s); if (m) { const now = '\n' + (want ? (/^(?:[ \t]*>)+/.exec(m[2])?.[0] || '') + '\n' : '') + s.slice(m[0].length); by = now.length - s.length; same = now === s; s = now; } ch.push({ from, to, insert: s }); });
    v.dispatch(!same ? { changes: ch, selection: { anchor: tr.newSelection.main.head + by }, scrollIntoView: true, userEvent: 'input' } : tr);
  } });
  // Markdown takes a line that touches a table as one more row, so words typed there get a line of space first
  const apart = EditorState.transactionFilter.of(tr => { if (!tr.docChanged || !tr.isUserEvent('input')) return tr; const D = tr.startState.doc; let at = -1; tr.changes.iterChanges((a, b, c, d, ins) => { const l = D.lineAt(a); if (at < 0 && a === b && !l.text.trim() && l.number > 1 && ins.lines === 1 && /[^\s|]/.test(ins.toString()[0] || ' ') && D.line(l.number - 1).text.includes('|')) { for (let n = syntaxTree(tr.startState).resolveInner(D.line(l.number - 1).from, 1); n; n = n.parent) if (n.name === 'Table') at = l.from; } }); return at < 0 ? tr : [tr, { changes: { from: at, insert: '\n' }, sequential: true }]; });

  return [
    apart, stamps, history({ minDepth: 400 }), drawSelection({ cursorBlinkRate: 1100 }), dropCursor(), EditorView.lineWrapping, indentUnit.of('    '), EditorState.allowMultipleSelections.of(true),
    markdown({ base: markdownLanguage, codeLanguages, extensions: [extraSyntax], addKeymap: false, completeHTMLTags: false }),
    markdownLanguage.data.of({ closeBrackets: { brackets: ['(', '[', '{', '"'] } }), closeBrackets(), wrapKeys,
    autocompletion({ override: [slash, wiki, tag], icons: false, defaultKeymap: true, maxRenderedOptions: 40, activateOnTypingDelay: 40, addToOptions: [{ render: c => { const s = document.createElement('span'); s.className = 'oi'; s.innerHTML = icon(c.ic); return s; }, position: 10 }] }),
    search({ top: true, createPanel: finder(app), scrollToMatch: toMatch }), placeholder('Start writing, or press / for ideas'), livePreview, leftAt,
    EditorView.contentAttributes.of({ 'aria-label': 'Note', autocorrect: 'on', autocapitalize: 'sentences' }),
    EditorView.domEventHandlers({ paste, drop(e) { if (e.dataTransfer?.files.length) { e.preventDefault(); return true; } return false; } }),
    Prec.high(keymap.of([
      { key: 'Enter', run: v => completionStatus(v.state) !== 'active' && (leave(v) || (itemAt(v.state, v.state.selection.main.head) && more(v) && (recount(v), true))) }, { key: 'Backspace', run: back },
      { key: 'Mod-b', run: toggle('**') }, { key: 'Mod-i', run: toggle('*') }, { key: 'Mod-Shift-x', run: toggle('~~') }, { key: 'Mod-Shift-h', run: toggle('==') }, { key: 'Mod-e', run: toggle('`') },
      { key: 'Mod-k', run: v => { if (v.state.selection.main.empty) return false; app.askLink(); return true; } },
      { key: 'Mod-Enter', run: v => { const l = v.state.doc.lineAt(v.state.selection.main.head), m = /^(\s*[-*+]\s+\[)([ xX])\]/.exec(l.text); if (!m) { setBlock(v, 'todo'); return true; } v.dispatch({ changes: { from: l.from + m[1].length, to: l.from + m[1].length + 1, insert: m[2] === ' ' ? 'x' : ' ' } }); return true; } },
      ...['text', 'h1', 'h2', 'h3'].map((b, i) => ({ key: 'Mod-Alt-' + i, run: v => { setBlock(v, b); return true; } })),
      { key: 'Tab', run: v => completionStatus(v.state) === 'active' ? acceptCompletion(v) : shift(v, 1) || (v.state.selection.main.empty ? (insertText(v, '    '), true) : indentMore(v)), shift: v => shift(v, -1) || indentLess(v) },
      { key: 'ArrowUp', run: v => { const r = v.state.selection.main; if (!r.empty || completionStatus(v.state) === 'active') return false; const top = v.state.doc.lineAt(r.head).number === 1 && v.coordsAtPos(r.head)?.top - v.coordsAtPos(0)?.top < 4; if (top) { app.focusTitle(); return true; } return false; } },
    ])),
    keymap.of([...closeBracketsKeymap, { key: 'Enter', run: more }, ...markdownKeymap, { key: 'Mod-f', run: v => (openFind(v), true), scope: 'editor search-panel' }, { key: 'Escape', run: closeFind, scope: 'editor search-panel' }, ...searchKeymap.filter(k => !/^(Mod-d|Mod-Alt-g|Mod-f|Escape)$/.test(k.key)), ...historyKeymap, ...defaultKeymap.filter(k => !/^(Mod-Enter|Alt-l|Mod-i|Mod-Alt-\\)$/.test(k.key))]),
  ];
}

// ---------------------------------------------------------------- the floating toolbar
export function floatingBar(app) {
  const bar = document.createElement('div'); bar.id = 'fmt'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Format'); bar.hidden = true; document.body.append(bar);
  const touch = matchMedia('(pointer:coarse)').matches, items = [['**', 'Bold', '<b>B</b>'], ['*', 'Italic', '<i>i</i>'], ['~~', 'Strikethrough', '<s>S</s>'], ['==', 'Highlight', icon('hl')], ['`', 'Code', icon('code')]];
  bar.innerHTML = `<button type="button" class="kind" aria-haspopup="menu" aria-expanded="false" aria-label="Turn into"><span class="ki"></span><span class="kt"></span>${icon('M7 10l5 5 5-5')}</button><i class="sep"></i>${items.map(([m, n, h]) => `<button type="button" data-m="${m}" title="${n}" aria-label="${n}">${h}</button>`).join('')}<i class="sep"></i><button type="button" class="ln" title="Link" aria-label="Link">${icon('link')}</button><button type="button" class="pic" title="Turn it into a picture" aria-label="Turn it into a picture" hidden>${icon('M4 5h16v14H4zM4 16l4.500-4.500 3.500 3.500 2.500-2.500L20 17M15.500 9v.1')}</button><div class="kinds" role="menu" hidden>${BLOCKS.map(([i, n]) => `<button type="button" role="menuitem" data-b="${i}">${icon(i)}${n}</button>`).join('')}</div>`;
  const kind = bar.querySelector('.kind'), kinds = bar.querySelector('.kinds'); let view = null, down = false, raf = 0;
  bar.addEventListener('mousedown', e => e.preventDefault()); bar.addEventListener('pointerdown', e => { if (touch) e.preventDefault(); });
  const showKinds = on => { kinds.hidden = !on; kind.setAttribute('aria-expanded', on); if (on) { const r = bar.getBoundingClientRect(), vv = window.visualViewport, below = (vv ? vv.offsetTop + vv.height : innerHeight) - r.bottom - 14, above = r.top - 14, need = kinds.scrollHeight + 4, up = below < need && above > below; kinds.classList.toggle('up', up); kinds.style.maxHeight = Math.max(120, up ? above : below) + 'px'; } };
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !view) return; if (b === kind) return showKinds(kinds.hidden); if (b.dataset.b) { showKinds(false); setBlock(view, b.dataset.b); } else if (b.dataset.m) toggle(b.dataset.m)(view); else if (b.classList.contains('ln')) app.askLink(); else if (b.classList.contains('pic')) app.makePicture(); });
  const hideBar = () => { if (!bar.hidden) { bar.hidden = true; showKinds(false); } };
  const place = () => {
    raf = 0; const v = view; if (!v || down || picking(v.state) || !v.hasFocus || document.querySelector('.pop.menu:not(.leaving),.shade:not(.leaving)')) return hideBar(); const r = v.state.selection.main; if (r.empty || !v.state.sliceDoc(r.from, r.to).trim()) return hideBar();
    const f = frontRange(v.state.doc); if (f && r.from < f.to) return hideBar();
    const a = v.coordsAtPos(r.from, 1), z = v.coordsAtPos(r.to, -1); if (!a || !z) return hideBar(); const box = app.scroller.getBoundingClientRect(); if (z.bottom < box.top || a.top > box.bottom) return hideBar();
    bar.hidden = false; bar.querySelector('.pic').hidden = !app.picture();
    const cur = blockAt(v.state); kind.querySelector('.kt').textContent = BLOCKS.find(b => b[0] === cur)[1]; if (kind.dataset.k !== cur) { kind.dataset.k = cur; kind.querySelector('.ki').innerHTML = icon(cur); } kinds.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.b === cur)); bar.querySelectorAll('[data-m]').forEach(b => { const on = isOn(v.state, b.dataset.m); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const w = bar.offsetWidth, h = bar.offsetHeight, one = Math.abs(a.top - z.top) < 8, mid = one ? (a.left + z.right) / 2 : a.left + w / 2 - 12;
    const vv = window.visualViewport, bot = vv ? vv.offsetTop + vv.height : innerHeight; let top = touch ? z.bottom + 14 : a.top - h - 9; if (!touch && top < box.top + 4) top = z.bottom + 9; if (touch && top + h > bot - 8) top = Math.max(box.top, a.top - h - 50);
    bar.style.left = Math.max(8, Math.min(innerWidth - w - 8, mid - w / 2)) + 'px'; bar.style.top = Math.min(bot - h - 8, top) + 'px';
  };
  const soon = () => { raf ||= requestAnimationFrame(place); };
  addEventListener('pointerdown', e => { if (!bar.contains(e.target)) { down = !touch; hideBar(); } }, true); addEventListener('pointerup', () => { down = false; soon(); }, true); addEventListener('pointercancel', () => { down = false; soon(); }, true);
  app.scroller.addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); addEventListener('keydown', e => { if (e.key === 'Escape' && !bar.hidden) { if (!kinds.hidden) showKinds(false); else bar.hidden = true; } });
  return { attach(v) { view = v; }, update: soon, hide: hideBar };
}
