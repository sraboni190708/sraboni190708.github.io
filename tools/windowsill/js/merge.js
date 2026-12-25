// Blends two versions of one note that grew from the same text. Changes in different places
// both go in. Where both sides wrote in the same place, both stay, one after the other,
// as ordinary paragraphs. No markers, no second file.

// Myers' line diff: [[a0, a1, b0, b1], …], each meaning a[a0..a1) became b[b0..b1)
export function diff(a, b) {
  let s = 0, x = a.length, y = b.length; while (s < x && s < y && a[s] === b[s]) s++; while (x > s && y > s && a[x - 1] === b[y - 1]) { x--; y--; }
  const N = x - s, M = y - s; if (!N && !M) return []; if (!N || !M) return [[s, x, s, y]];
  const max = Math.min(N + M, 4000), off = max + 1, V = new Int32Array(2 * max + 3), trail = []; let d = 0, done = false;
  for (; d <= max && !done; d++) { trail.push(V.slice(off - d - 1, off + d + 2)); for (let k = -d; k <= d; k += 2) { let i = k === -d || (k !== d && V[off + k - 1] < V[off + k + 1]) ? V[off + k + 1] : V[off + k - 1] + 1; while (i < N && i - k < M && a[s + i] === b[s + i - k]) i++; V[off + k] = i; if (i >= N && i - k >= M) { done = true; break; } } }
  if (!done) return [[s, x, s, y]]; // nothing in common worth finding
  const steps = []; let i = N, j = M; for (d--; d > 0; d--) { const T = trail[d], at = k => T[k + d + 1], k = i - j, up = k === -d || (k !== d && at(k - 1) < at(k + 1)), pk = up ? k + 1 : k - 1, pi = at(pk), pj = pi - pk; const mi = up ? pi : pi + 1, mj = up ? pj + 1 : pj; i = pi; j = pj; steps.push([pi, mi, pj, mj]); }
  const out = []; for (const [p, q, r, t] of steps.reverse()) { const l = out[out.length - 1]; if (l && l[1] === s + p && l[3] === s + r) { l[1] = s + q; l[3] = s + t; } else out.push([s + p, s + q, s + r, s + t]); } return out;
}

const blank = l => !l.trim(), row = l => /^\s*([-*+]|\d+[.)])\s|^\s*[|>]/.test(l), squash = L => L.join(' ').replace(/\s+/g, ' ').trim();
// Puts two pieces from different people next to each other. List items and table rows sit together; paragraphs get a gap.
function join(A, B) { if (!A.length) return B; if (!B.length) return A; const a = A[A.length - 1], b = B[0]; return blank(a) || blank(b) || (row(a) && row(b)) ? [...A, ...B] : [...A, '', ...B]; }
const trimEnd = L => { let n = L.length; while (n && blank(L[n - 1])) n--; return L.slice(0, n); }, trimStart = L => { let n = 0; while (n < L.length && blank(L[n])) n++; return L.slice(n); };
// Both wrote here. Lines they share appear once; if one version already holds the other, the fuller one stays.
function both(T, M) {
  const out = []; let t = 0; const H = diff(T, M);
  for (const [a, b, c, d] of H) { out.push(...T.slice(t, a)); const x = T.slice(a, b), y = M.slice(c, d), p = squash(x), q = squash(y); t = b; if (!q) out.push(...(p ? x : y.length > x.length ? y : x)); else if (!p) out.push(...y); else if (p.includes(q)) out.push(...x); else if (q.includes(p)) out.push(...y); else out.push(...join(trimEnd(x), [...(blank(y[0]) ? [''] : []), ...trimStart(y)])); }
  out.push(...T.slice(t)); return out;
}

function lines(base, mine, theirs) {
  const A = diff(base, mine), B = diff(base, theirs), out = []; let i = 0, j = 0, at = 0, last = null; // last: [side, end in base, was it new text]
  const put = (side, L, from, to) => { const fresh = from === to || base.slice(from, to).every(blank); if (last && L.length && last[0] !== side && last[1] === from && (fresh || last[2])) { const all = join(out.splice(0), L); out.push(...all); } else out.push(...L); last = L.length ? [side, to, fresh] : null; };
  while (i < A.length || j < B.length) {
    const a = A[i], b = B[j], clash = a && b && ((a[0] < b[1] && b[0] < a[1]) || (a[0] === b[0] && (a[0] === a[1]) === (b[0] === b[1])) || (a[0] === a[1] && a[0] > b[0] && a[0] < b[1]) || (b[0] === b[1] && b[0] > a[0] && b[0] < a[1]));
    if (!clash) { const mine_ = !b || (a && (a[0] < b[0] || (a[0] === b[0] && a[0] === a[1]))), h = mine_ ? a : b; if (h[0] > at) { out.push(...base.slice(at, h[0])); last = null; } put(mine_ ? 'm' : 't', (mine_ ? mine : theirs).slice(h[2], h[3]), h[0], h[1]); at = h[1]; mine_ ? i++ : j++; continue; }
    const lo = Math.min(a[0], b[0]); let hi = Math.max(a[1], b[1]); const i0 = i, j0 = j; i++; j++;
    for (let more = true; more;) { more = false; while (A[i] && A[i][0] < hi) { hi = Math.max(hi, A[i++][1]); more = true; } while (B[j] && B[j][0] < hi) { hi = Math.max(hi, B[j++][1]); more = true; } }
    const side = (H, L, p, q) => { const f = H[p], l = H[q - 1]; return L.slice(f[2] - (f[0] - lo), l[3] + (hi - l[1])); }; const M = side(A, mine, i0, i), T = side(B, theirs, j0, j);
    out.push(...base.slice(at, lo), ...(M.length && T.length ? both(T, M) : M.length ? M : T)); at = hi; last = null; // an edit beats a deletion
  }
  out.push(...base.slice(at)); return out;
}

// The properties at the top must stay valid: one value per name. Lists are pooled. When both sides changed a single
// value, `mine` stays in the property and the other one is handed back in `extra`, to become a line of text below.
const front = s => { const m = /^---\n([\s\S]*?)\n?---(?=\n|$)/.exec(s); return m ? [m[1], s.slice(m[0].length)] : [null, s]; };
function props(base, mine, theirs, extra) {
  const parse = s => { const m = new Map(); let k = ''; for (const l of (s || '').split('\n')) { const x = /^([^\s:#-][^:]*):/.exec(l); if (x) { k = x[1].trim(); m.set(k, [l]); } else if (k) m.get(k).push(l); else if (l.trim()) m.set('\0' + l, [l]); } return m; }, B = parse(base), M = parse(mine), T = parse(theirs), out = [];
  const list = L => { const v = L[0].slice(L[0].indexOf(':') + 1).trim(), r = L.slice(1).filter(x => /^\s*-\s/.test(x)).map(x => x.replace(/^\s*-\s+/, '')); return r.length ? r : v.replace(/^\[|\]$/g, '').split(',').map(x => x.trim()).filter(Boolean); }, says = L => (L[0].slice(L[0].indexOf(':') + 1) + L.slice(1).join('')).trim(), many = L => /^[^:]*:\s*\[.*\]\s*$/.test(L[0]) || (/:\s*$/.test(L[0]) && L.slice(1).some(x => /^\s*-\s/.test(x))), eq = (a, b) => (a || []).join('\n') === (b || []).join('\n');
  for (const k of new Set([...T.keys(), ...M.keys()])) { const b = B.get(k), m = M.get(k), t = T.get(k); if (eq(m, t)) out.push(...m); else if (eq(m, b)) { if (t) out.push(...t); } else if (eq(t, b)) { if (m) out.push(...m); } else if (!m || !t) out.push(...(m || t)); else if (/^(tags?|aliases)$/i.test(k) || (many(m) && many(t))) { const all = [...new Set([...list(t), ...list(m)])]; out.push(...(m.length > 1 ? [m[0], ...all.map(x => '  - ' + x)] : [`${k}: [${all.join(', ')}]`])); } else if (!says(m)) out.push(...t); else { out.push(...m); if (says(t)) extra.push(trimEnd(t).join('\n')); } }
  return out.join('\n');
}

// base may be null when nobody knows the older text (the same note was started in two places)
export function merge(base, mine, theirs) {
  if (mine === theirs || theirs === base) return mine; if (mine === base) return theirs;
  const [bf, bb] = front(base ?? ''), [mf, mb] = front(mine), [tf, tb] = front(theirs); let head = '', B = bb, M = mb, T = tb; const extra = [];
  if (mf !== null || tf !== null) { const p = mf === null && bf !== null && tf === bf ? null : tf === null && bf !== null && mf === bf ? null : props(bf, mf, tf, extra); head = p === null ? '' : `---\n${p}${p ? '\n' : ''}---`; } else { B = base ?? ''; }
  const s = x => x.split('\n'); const out = (base == null ? both(s(T), s(M)) : lines(s(B), s(M), s(T))).join('\n'); return extra.length ? `${head}\n\n${extra.join('\n\n')}\n\n${out.replace(/^\n+/, '')}` : head + out;
}

// Small edits that turn a into b, so a cursor elsewhere in the note stays put
export function edits(a, b) {
  const A = a.split('\n'), B = b.split('\n'), pos = [0]; for (const l of A) pos.push(pos[pos.length - 1] + l.length + 1); const end = a.length;
  return diff(A, B).map(([x, y, p, q]) => { const mid = B.slice(p, q).join('\n'); if (y < A.length) return { from: pos[x], to: pos[y], insert: q > p ? mid + '\n' : '' }; return { from: x ? Math.min(pos[x] - 1, end) : 0, to: end, insert: q > p ? (x ? '\n' : '') + mid : '' }; });
}
