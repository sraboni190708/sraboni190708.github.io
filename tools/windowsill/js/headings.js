// The headings of a note, as small dashes in the page's left margin. Rest on them and they open into a list.
const clean = s => s.replace(/\s+#+\s*$/, '').replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\*\*|__|~~|==|`|(^|\s)[*_](?=\S)|(\S)[*_](?=\s|$)/g, '$1$2').replace(/\\([^\w\s])/g, '$1').trim();
export function headingsIn(text) {
  const out = []; let at = 0, fence = '', front = /^---\r?\n[\s\S]*?\n---(?=\r?\n|$)/.exec(text)?.[0].length || 0;
  for (const l of text.split('\n')) { const f = /^\s{0,3}(```+|~~~+)/.exec(l); if (at >= front) { if (fence) { if (f && f[1].startsWith(fence)) fence = ''; } else if (f) fence = f[1]; else { const m = /^ {0,3}(#{1,6})[ \t]+(\S.*)/.exec(l), t = m && clean(m[2]); if (t) out.push({ n: m[1].length, t, at }); } } at += l.length + 1; }
  const L = [...new Set(out.map(h => h.n))].sort(); out.forEach(h => h.in = L.indexOf(h.n)); return out; // indents follow the sizes this note really uses
}

// o: view, scroller, sheet, and on(), which says whether the dashes are wanted
export function headings({ view, scroller, sheet, on }) {
  const nav = document.createElement('nav'), marks = document.createElement('button'), list = document.createElement('div'); nav.id = 'heads'; nav.hidden = true; nav.setAttribute('aria-label', 'Headings'); marks.type = 'button'; marks.className = 'hx'; marks.setAttribute('aria-label', 'Headings in this note'); marks.setAttribute('aria-expanded', 'false'); list.className = 'hl'; list.hidden = true; nav.append(marks, list); document.body.append(nav);
  let L = [], now = -1, picked = null, open = false, wait = 0, raf = 0, late = 0, going = 0, touched = false; const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const place = () => {
    raf = 0; const s = sheet.getBoundingClientRect(), c = scroller.getBoundingClientRect(), wide = innerWidth > 720 && s.width > 420; nav.hidden = !on() || L.length < 2 || !wide || c.height < 260; if (nav.hidden) return show(false);
    const h = marks.offsetHeight, mid = (c.top + Math.min(c.bottom, innerHeight)) / 2, y = Math.max(mid, Math.max(s.top, c.top) + 34 + h / 2); nav.style.left = s.left + 'px'; nav.style.top = y + 'px'; list.style.setProperty('--up', Math.min(0, innerHeight - 14 - y - list.offsetHeight / 2) + 'px');
    // where the reader is: the last heading that has passed the upper part of the page
    let k = -1; if (picked && Math.abs(scroller.scrollTop - picked.y) < 3) k = L.findIndex(x => x.at === picked.at); if (k < 0) { const end = scroller.scrollTop > 8 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 3, p = view().lineBlockAtHeight((end ? c.bottom - 40 : c.top + 120) - view().documentTop).from; for (let i = 0; i < L.length && L[i].at <= p; i++) k = i; }
    if (k !== now) { now = k; [marks, list].forEach(b => [...b.children].forEach((e, i) => { e.classList.toggle('on', i === k); if (b === list) i === k ? e.setAttribute('aria-current', 'true') : e.removeAttribute('aria-current'); })); if (!open) keepIn(marks); }
  };
  const soon = () => { raf ||= requestAnimationFrame(place); }, keepIn = b => { const e = b.children[now]; if (e) b.scrollTop = e.offsetTop - b.clientHeight / 2; };
  function show(v) { clearTimeout(wait); if (v === open) return; open = v; marks.setAttribute('aria-expanded', v); nav.classList.toggle('open', v); clearTimeout(late); if (v) { list.hidden = false; list.classList.remove('leaving'); place(); keepIn(list); } else if (calm()) list.hidden = true; else { list.classList.add('leaving'); late = setTimeout(() => { list.hidden = true; list.classList.remove('leaving'); }, 130); } }
  const read = () => {
    const N = headingsIn(view().state.doc.toString()), same = N.length === L.length && N.every((h, i) => h.t === L[i].t && h.in === L[i].in); L = N; if (!same) {
      now = -2; marks.style.setProperty('--gap', Math.max(4, Math.min(11, scroller.clientHeight * .5 / Math.max(1, L.length) - 3)) + 'px'); marks.replaceChildren(...L.map(h => { const i = document.createElement('i'); i.style.width = [22, 14, 9][Math.min(2, h.in)] + 'px'; return i; }));
      list.replaceChildren(...L.map((h, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = h.t; b.title = h.t; b.style.setProperty('--in', Math.min(4, h.in)); b.onclick = () => { go(L[i].at); if (touched) show(false); }; return b; }));
    } place();
  };
  // Lines further down haven't been measured yet, so aim, look again, and correct
  function go(at) {
    clearTimeout(going); picked = null; let n = 0, was = -1; const target = () => { const v = view(); return Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scroller.scrollTop + v.documentTop + v.lineBlockAt(Math.min(at, v.state.doc.length)).top - scroller.getBoundingClientRect().top - 26)); };
    const step = () => { const y = scroller.scrollTop; if (Math.abs(y - was) > .5) { was = y; going = setTimeout(step, 70); return; } const t = target(); if (Math.abs(t - y) > 2 && n++ < 6) { was = -1; scroller.scrollTo({ top: t, behavior: n > 1 || calm() ? 'auto' : 'smooth' }); going = setTimeout(step, 90); return; } picked = { at, y }; soon(); }; step(); if (n === 0) step();
  }
  scroller.addEventListener('wheel', () => clearTimeout(going), { passive: true }); scroller.addEventListener('touchstart', () => clearTimeout(going), { passive: true });
  nav.addEventListener('pointerenter', e => { touched = e.pointerType !== 'mouse'; if (touched || e.buttons) return; /* a drag passing by is selecting text */ clearTimeout(wait); wait = setTimeout(() => show(true), 70); }); nav.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clearTimeout(wait); wait = setTimeout(() => show(false), 180); });
  marks.onclick = e => { if (touched || !e.detail) { show(!open); if (open && !e.detail) (list.children[Math.max(0, now)] || list.firstChild).focus({ preventScroll: true }); } else show(true); };
  nav.addEventListener('keydown', e => { const B = [...list.children], i = B.indexOf(document.activeElement); if (e.key === 'Escape' && open) { e.stopPropagation(); show(false); marks.focus(); } else if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); B[(i + (e.key === 'ArrowDown' ? 1 : -1) + B.length) % B.length].focus(); } }); nav.addEventListener('focusout', e => { if (open && !nav.contains(e.relatedTarget) && !nav.matches(':hover')) show(false); }); nav.addEventListener('mousedown', e => e.preventDefault());
  addEventListener('pointerdown', e => { if (open && !nav.contains(e.target)) show(false); }, true); scroller.addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); const ro = new ResizeObserver(soon); ro.observe(sheet); ro.observe(scroller);
  let t = 0; return { now: () => { picked = null; show(false); read(); }, soon: () => { clearTimeout(t); t = setTimeout(read, 220); }, place: soon, list: () => headingsIn(view().state.doc.toString()), go };
}
