// Find and replace: the bar at the top of a note, and the matching that the whole-workspace version shares with it.
import { EditorView, SearchQuery, setSearchQuery, getSearchQuery, openSearchPanel, closeSearchPanel, findNext, findPrevious, runScopeHandlers } from './vendor.js';

// Patterns run in strict mode, where a harmless extra backslash like \_ or \" is an error. Drop those, keep the rest.
const calm = s => { let o = '', set = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\' && i + 1 < s.length) { const n = s[++i]; o += /[A-Za-z0-9^$\\.*+?()[\]{}|/]/.test(n) || /[^\x00-\x7f]/.test(n) || (set && n === '-') ? c + n : n; if (n === 'u' || n === 'p' || n === 'k') continue; } else { if (c === '[') set = true; else if (c === ']') set = false; o += c; } } return o; };
export const ask = ({ find, swap = '', exact, word, pattern }) => new SearchQuery({ search: pattern ? calm(find) : find, replace: swap, caseSensitive: !!exact, wholeWord: !!word, regexp: !!pattern, literal: !pattern });
export function wrong(o) { if (!o.pattern || !o.find) return ''; try { new RegExp(calm(o.find), 'gmu'); return ''; } catch (e) { return e.message.replace(/^Invalid regular expression: (\/.*\/\w*: )?/, ''); } }
// What a match turns into. In a pattern, $1, $& and $<name> bring back what was found, and \n and \t are a new line and a tab.
export function becomes(o, m) {
  if (!o.pattern) return o.swap || ''; const M = m.match;
  return (o.swap || '').replace(/\\([nrt\\])|\$([$&]|<([^>]*)>|\d{1,2})/g, (all, esc, d, name) => {
    if (esc) return { n: '\n', r: '\r', t: '\t', '\\': '\\' }[esc]; if (d === '$') return '$'; if (d === '&') return M[0]; if (name !== undefined) return M.groups ? M.groups[name] ?? '' : all;
    for (let l = d.length; l; l--) { const n = +d.slice(0, l); if (n > 0 && n < M.length) return (M[n] ?? '') + d.slice(l); } return all;
  });
}
export function matches(o, doc, most = Infinity) { const out = []; if (!o.find || wrong(o)) return out; const c = ask(o).getCursor(doc); for (let n = c.next(); !n.done && out.length < most; n = c.next()) out.push(n.value); return out; }
export const changesFor = (o, L) => L.map(m => ({ from: m.from, to: m.to, insert: becomes(o, m) }));

const last = { find: '', swap: '', exact: false, word: false, pattern: false, open: false }; let spot = null; export const query = () => ({ ...last });
export function openFind(view, replace) { const was = view.dom.querySelector('.finder'); if (was?.going) { clearTimeout(was.going); was.going = 0; was.inert = false; was.classList.remove('leaving'); } if (replace) last.open = true; view.focus(); openSearchPanel(view); const p = view.dom.querySelector('.finder'); p?.show?.(); }
// It fades first and goes after
export function closeFind(view) { const p = view.dom.querySelector('.finder'); if (!p) return false; view.focus(); if (p.going) return true; if (matchMedia('(prefers-reduced-motion:reduce)').matches) return closeSearchPanel(view); p.classList.add('leaving'); p.inert = true; p.going = setTimeout(() => p.isConnected && closeSearchPanel(view), 130); return true; }

export const finder = app => view => {
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; }, box = el('div', 'cm-search finder'), one = el('div', 'fr'), two = el('div', 'fr'), three = el('div', 'ff'), four = el('div', 'fr'), err = el('p', 'fe');
  const B = (c, h, name, on) => { const b = el('button', c, h); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.onmousedown = e => e.preventDefault(); b.onclick = on; return b; }, I = (ph, name) => { const i = el('input'); i.placeholder = ph; i.setAttribute('aria-label', name); i.spellcheck = false; i.autocapitalize = 'off'; i.setAttribute('autocorrect', 'off'); return i; };
  const f = I('Find', 'Find'), r = I('Replace with', 'Replace with'), n = el('span', 'fn'), field = el('div', 'fi'); f.setAttribute('main-field', 'true'); n.setAttribute('role', 'status'); field.append(f, n);
  const send = () => { last.find = f.value; last.swap = r.value; view.dispatch({ effects: setSearchQuery.of(ask(last)) }); };
  const tog = (k, h, name) => { const b = B('ft', h, name, () => { last[k] = !last[k]; b.setAttribute('aria-pressed', last[k]); send(); f.focus(); }); b.setAttribute('aria-pressed', last[k]); return b; };
  const fold = B('fb fx', `Replace${app.icon('down')}`, 'Show or hide replace', () => { last.open = !last.open; show(); (last.open ? r : f).focus(); }), show = () => { three.hidden = !last.open; fold.setAttribute('aria-expanded', last.open); wide.hidden = !app.wide(); };
  const go = back => { if (!wrong(last)) (back ? findPrevious : findNext)(view); };
  const swap = () => { const s = view.state.selection.main, m = matches(last, view.state).find(x => x.from === s.from && x.to === s.to); if (m) { const t = becomes(last, m); view.dispatch({ changes: { from: m.from, to: m.to, insert: t }, selection: { anchor: m.from + t.length }, userEvent: 'input.replace' }); } go(); };
  const all = () => { const L = matches(last, view.state); if (!L.length) return; view.dispatch({ changes: changesFor(last, L), userEvent: 'input.replace.all' }); app.toast(`Replaced ${L.length.toLocaleString()} ${L.length === 1 ? 'place' : 'places'}`, 'Undo', () => app.undo()); };
  const wide = B('fb', 'All notes…', 'Replace in all notes', () => app.replaceEverywhere({ ...last }));
  one.append(field, B('ft go', app.icon('up'), 'Previous', () => go(true)), B('ft go', app.icon('down'), 'Next', () => go()), B('ft shut', app.icon('x'), 'Close', () => closeFind(view)));
  const gap = el('i'); two.append(tog('exact', 'Aa', 'Match capitals'), tog('word', '<u>ab</u>', 'Whole words'), tog('pattern', '.*', 'Regular expression'), gap, fold); four.append(B('fb', 'Replace', 'Replace this one', swap), B('fb', 'Replace all', 'Replace all in this note', all), wide); three.append(r, four); box.append(one, err, two, three); box.show = show;
  // It floats over the page. Pick it up anywhere that isn't a button or a box to move it out of the way.
  const put = (x, y) => { const w = box.offsetWidth, h = box.offsetHeight; spot = [Math.max(8, Math.min(innerWidth - w - 8, x)), Math.max(8, Math.min(innerHeight - h - 8, y))]; box.style.left = spot[0] + 'px'; box.style.top = spot[1] + 'px'; box.style.right = 'auto'; };
  box.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,input') || innerWidth <= 560) return; e.preventDefault(); const b = box.getBoundingClientRect(), dx = e.clientX - b.left, dy = e.clientY - b.top; box.setPointerCapture(e.pointerId); box.classList.add('held'); const mv = m => put(m.clientX - dx, m.clientY - dy), up = () => { box.classList.remove('held'); box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); }; box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); });
  const refit = () => { if (innerWidth <= 560) { box.style.left = box.style.top = box.style.right = ''; } else if (spot) put(...spot); }; addEventListener('resize', refit);
  f.oninput = r.oninput = send; box.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (e.target === r) (e.ctrlKey || e.metaKey || e.altKey) ? all() : swap(); else if (e.target === f) go(e.shiftKey); else e.target.click?.(); } else if (runScopeHandlers(view, e, 'search-panel')) e.preventDefault(); e.stopPropagation(); };
  let t = 0; const count = () => {
    const w = wrong(last); err.textContent = w; err.hidden = !w; box.classList.toggle('bad', !!w); if (!last.find || w) { n.textContent = ''; return; } const L = matches(last, view.state, 5000), s = view.state.selection.main, k = L.findIndex(m => m.from === s.from && m.to === s.to); n.textContent = !L.length ? 'None' : (k >= 0 ? `${k + 1} of ` : '') + (L.length === 5000 ? '5000+' : L.length); four.classList.toggle('none', !L.length);
  }, soon = () => { clearTimeout(t); t = setTimeout(count, view.state.doc.length > 6e4 ? 160 : 0); };
  const q0 = getSearchQuery(view.state); if (q0.search && q0.search !== calm(last.find)) last.find = q0.search; f.value = last.find; r.value = last.swap; show();
  return { dom: box, top: true, mount() { refit(); f.select(); count(); setTimeout(() => box.isConnected && send()); }, update(u) { for (const x of u.transactions) for (const e of x.effects) if (e.is(setSearchQuery) && e.value.search !== (last.pattern ? calm(last.find) : last.find)) { last.find = f.value = e.value.search; if (document.activeElement !== f) setTimeout(send); } if (u.docChanged || u.selectionSet || u.transactions.some(x => x.effects.some(e => e.is(setSearchQuery)))) soon(); }, destroy() { clearTimeout(t); removeEventListener('resize', refit); } };
};
export const toMatch = r => EditorView.scrollIntoView(r, { y: 'center' });
