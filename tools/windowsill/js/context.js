// The right-click menu on the page. Shift + right click still gives the browser's own, which knows about spelling.
import { syntaxTree } from './vendor.js';
import { gaps } from './lists.js';
import { BLOCKS, blockAt, setBlock, toggle, isOn, insertText } from './edit.js';

// Clipboard actions keep the page focused, so the browser's own cut and copy do the work.
const cut = (v, how) => { v.focus?.(); document.execCommand(how); };
export async function pasteInto(view, app, plain) {
  view.focus(); try {
    const dt = new DataTransfer(); if (!plain && navigator.clipboard.read) { for (const it of await navigator.clipboard.read()) for (const t of it.types) { const b = await it.getType(t); if (t.startsWith('text/')) dt.setData(t, await b.text()); else if (t.startsWith('image/') && !it.types.includes('text/plain')) dt.items.add(new File([b], 'picture.' + t.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg'), { type: t })); } } else dt.setData('text/plain', await navigator.clipboard.readText());
    if (plain) return void insertText(view, dt.getData('text/plain').replace(/\r\n?/g, '\n')); view.contentDOM.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch { app.toast('Your browser wants the keys for this one. Press ' + app.key('mod', 'V')); }
}

// Plain text boxes: the title, properties, the find box and the ones in dialogs
export const isField = t => (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|url|email|password)$/.test(t.type))) && !t.disabled;
export function fieldMenu(t, app) {
  if (document.activeElement !== t) t.focus(); const some = t.selectionStart !== t.selectionEnd && t.type !== 'password', put = async () => { try { const s = await navigator.clipboard.readText(); t.focus(); document.execCommand('insertText', false, t.tagName === 'INPUT' ? s.replace(/\s*\n\s*/g, ' ') : s); } catch { app.toast('Your browser wants the keys for this one. Press ' + app.key('mod', 'V')); } };
  return [some && !t.readOnly && ['cut', 'Cut', () => cut(t, 'cut'), app.key('mod', 'X')], some && ['copy', 'Copy', () => cut(t, 'copy'), app.key('mod', 'C')], !t.readOnly && ['paste', 'Paste', put, app.key('mod', 'V')], t.value && ['all', 'Select all', () => { t.focus(); t.select(); }, app.key('mod', 'A')]];
}

export function pageMenu(e, view, app) {
  const cell = e.target.closest?.('.cell');
  if (cell) { // inside a table: the table's own buttons, plus the clipboard
    if (document.activeElement !== cell) cell.focus(); const bar = cell.closest('.cm-table')?.querySelectorAll('.tbar button') || [], ics = ['rowadd', 'coladd', 'x', 'x', 'pen'], some = !getSelection().isCollapsed;
    return [some && ['cut', 'Cut', () => cut(cell, 'cut'), app.key('mod', 'X')], some && ['copy', 'Copy', () => cut(cell, 'copy'), app.key('mod', 'C')], ['paste', 'Paste', async () => { cell.focus(); try { document.execCommand('insertText', false, (await navigator.clipboard.readText()).replace(/\s*\n\s*/g, ' ')); } catch { app.toast('Press ' + app.key('mod', 'V') + ' to paste'); } }, app.key('mod', 'V')], '-', ...[...bar].map((b, i) => [ics[i] || 'pen', b.textContent, () => b.click()])];
  }
  const { state } = view, block = e.target.closest?.('.cm-embed'), pos = block ? view.posAtDOM(block) : view.posAtCoords({ x: e.clientX, y: e.clientY }, false); let r = state.selection.main;
  if (block || r.empty || pos < r.from || pos > r.to) { if (!block) view.dispatch({ selection: { anchor: pos } }); r = view.state.selection.main; } if (!block) view.focus();
  const s = view.state, clip = some => [some && ['cut', 'Cut', () => cut(view, 'cut'), app.key('mod', 'X')], some && ['copy', 'Copy', () => cut(view, 'copy'), app.key('mod', 'C')], ['paste', 'Paste', () => pasteInto(view, app), app.key('mod', 'V')], ['paste', 'Paste as plain text', () => pasteInto(view, app, true)]];
  if (block) { const l = s.doc.lineAt(pos), src = /\((\S+?)\)|\[\[([^\]|]+)/.exec(l.text), url = /^https?:/.test(src?.[1] || '') ? src[1] : ''; return [url && ['link', 'Open the link', () => open(url, '_blank', 'noopener')], url && ['copy', 'Copy the link', () => navigator.clipboard.writeText(url).then(() => app.toast('Link copied'))], ['pen', 'Edit as text', () => { view.dispatch({ selection: { anchor: l.to } }); view.focus(); }], '-', ['trash', 'Remove it', () => { const next = l.number < s.doc.lines ? 1 : 0; view.dispatch({ changes: { from: l.from, to: l.to + next }, userEvent: 'delete' }); view.focus(); }]]; }
  const gap = p => { const G = gaps(s, p); return G.length > 0 && ['M4 4.500h16M4 19.500h16M12 7.500v3M9.800 8.600L12 10.800l2.200-2.200M12 16.500v-3M9.800 15.400L12 13.200l2.200 2.200', 'Close the gaps', () => { view.dispatch({ changes: G, userEvent: 'delete' }); view.focus(); }]; };
  const turn = { ic: 'turn', name: 'Turn into', sub: () => BLOCKS.map(([i, n]) => [i, n, () => setBlock(view, i), '', blockAt(view.state) === i]) };
  if (!r.empty) {
    const text = s.sliceDoc(r.from, r.to), one = text.trim().replace(/\s+/g, ' ');
    return [{ row: [['<b>B</b>', 'Bold', '**'], ['<i>i</i>', 'Italic', '*'], ['<s>S</s>', 'Strikethrough', '~~'], [app.svg('hl'), 'Highlight', '=='], [app.svg('code'), 'Code', '`']].map(([h, n, m]) => [h, n, () => toggle(m)(view), isOn(s, m)]).concat([[app.svg('link'), 'Link', () => app.askLink()]]) }, '-', ...clip(true), '-', turn, gap(r.from) || gap(r.to), app.picture() && ['M4 5h16v14H4zM4 16l4.500-4.500 3.500 3.500 2.500-2.500L20 17M15.500 9v.1', 'Turn it into a picture', app.makePicture], !/\n/.test(text.trim()) && one.length < 60 && ['find', `Find “${one.length > 18 ? one.slice(0, 17).trim() + '…' : one}”`, () => app.find()], ['note', 'Move it to a new note', () => app.extract()]];
  }
  const a = e.target.closest?.('[data-href],[data-note],[data-tag]'), out = [];
  if (a?.dataset.href) { let h = a.dataset.href; if (/^www\./i.test(h)) h = 'https://' + h; if (/^(https?|mailto):/i.test(h)) out.push(['link', 'Open the link', () => open(h, '_blank', 'noopener')], ['copy', 'Copy the link', () => navigator.clipboard.writeText(h).then(() => app.toast('Link copied'))], '-'); }
  else if (a?.dataset.note) out.push(['note', 'Open “' + (a.dataset.note.length > 20 ? a.dataset.note.slice(0, 19) + '…' : a.dataset.note) + '”', () => app.follow(a.dataset.note)], '-'); else if (a?.dataset.tag) out.push(['tag', 'See everything tagged ' + a.dataset.tag, () => app.tagged(a.dataset.tag)], '-');
  const l = s.doc.lineAt(r.head), box = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])\]/.exec(l.text); if (box) out.push(['todo', box[2] === ' ' ? 'Check it off' : 'Uncheck it', () => { view.dispatch({ changes: { from: l.from + box[1].length, to: l.from + box[1].length + 1, insert: box[2] === ' ' ? 'x' : ' ' } }); }], '-');
  let code = false; for (let n = syntaxTree(s).resolveInner(r.head, -1); n; n = n.parent) if (/Code/.test(n.name)) code = true;
  return [...out, ...clip(false), '-', !code && { ic: 'plus', name: 'Insert', sub: () => app.inserts.map(x => [x.ic, x.label, () => { view.focus(); x.apply(view, null, r.head, r.head); }, x.hint?.()]) }, !code && turn, !code && gap(r.head), '-', ['all', 'Select all', () => { view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }); view.focus(); }, app.key('mod', 'A')], ['find', 'Find and replace', () => app.find(true), app.key('mod', 'F')]];
}
