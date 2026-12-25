// A GitHub repository as the place notes live. A full copy stays in this browser, so writing works offline.
// Every sync goes: fetch what's there now, blend it in, then save ours on top as one commit.
import * as S from './store.js';
import { github, shaOf, pool, GitError } from './github.js';
import { merge } from './merge.js';
export { GitError };

const wrap = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const openDb = id => new Promise((ok, no) => { const q = indexedDB.open('windowsill-repo-' + id, 1); q.onupgradeneeded = () => { for (const s of ['notes', 'marks']) q.result.createObjectStore(s, { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'path' }); q.result.createObjectStore('kv'); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked')); });
export const forget = id => new Promise(r => { const q = indexedDB.deleteDatabase('windowsill-repo-' + id); q.onsuccess = q.onerror = q.onblocked = () => r(); });

// marks: what GitHub had for each note when we last looked { id, path, sha, base, mode, crlf, bom }
let db = null, api = null, marks = new Map(), state = null, busy = null, hooks = {}; const blobs = new Map();
const NEW = () => ({ head: '', tree: '', files: {}, gone: {}, sent: {}, rev: 0, synced: 0, was: [], att: '', daily: null });
const tx = (stores, f) => new Promise((ok, no) => { const t = db.transaction(stores, 'readwrite'); f(n => t.objectStore(n)); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('storage')); });
const keepState = s => { state.rev++; s('kv').put(state, 'state'); };
const decode = raw => ({ bom: raw.startsWith('\uFEFF'), crlf: /\r\n/.test(raw), body: raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') });
const encode = (body, m) => (m?.bom ? '\uFEFF' : '') + (m?.crlf ? body.replace(/\n/g, '\r\n') : body);
const wantOf = n => S.pathOf(n) + '.' + (n.ext || 'md'), low = s => s.normalize('NFC').toLowerCase(), nothing = n => !n.body && /^Untitled( \d+)?$/.test(n.title);
const place = (n, path) => { const [folder, name] = S.split(path), ext = /\.(\w+)$/.exec(name)[1]; Object.assign(n, { folder, title: name.slice(0, -ext.length - 1), ext }); };

async function read() { state = { ...NEW(), ...await wrap(db.transaction('kv').objectStore('kv').get('state')) }; marks = new Map((await wrap(db.transaction('marks').objectStore('marks').getAll())).map(m => [m.id, m])); }
const mine = () => [...S.notes.values()].filter(n => !n.guide); // everything but the welcome note, which stays in the browser
const share = () => { for (const [id, m] of marks) { const n = S.notes.get(id); if (n && n.body === m.base) m.base = n.body; } };
const listFiles = () => { const L = Object.entries(state.files).filter(([p]) => !S.MD.test(p)).map(([path, [sha]]) => ({ name: path.split('/').pop(), path, sha, blob: blobs.get(path)?.sha === sha ? blobs.get(path).blob : undefined })); for (const b of blobs.values()) if (b.fresh && !state.files[b.path]) L.push({ name: b.path.split('/').pop(), path: b.path, blob: b.blob }); S.indexFiles(L); };

export async function openRepo(cfg, key, h, tell) {
  const next = await openDb(cfg.id), before = [db, api, marks, state]; db = next; api = github(cfg, key); hooks = h; await read();
  try { if (!state.head) { S.usePlace(handle(cfg)); await sync(tell); } else { S.usePlace(handle(cfg)); for (const n of await wrap(db.transaction('notes').objectStore('notes').getAll())) S.notes.set(n.id, n); blobs.clear(); for (const b of await wrap(db.transaction('files').objectStore('files').getAll())) blobs.set(b.path, b); share(); listFiles(); for (const n of mine()) if (n.trashed && Date.now() - n.trashed > 30 * 864e5) await drop(n); } }
  catch (e) { next.close();[db, api, marks, state] = before; throw e; }
  return { daily: state.daily };
}
const handle = cfg => ({ id: cfg.id, name: cfg.repo, get att() { return state.att; }, save, drop, read: async id => { const n = await wrap(db.transaction('notes').objectStore('notes').get(id)); n ? S.notes.set(id, n) : S.notes.delete(id); return n; }, putFile, fetchBlob });
export function closeRepo() { busy = null; hooks = {}; db?.close(); db = api = state = null; marks = new Map(); blobs.clear(); }
export function newKey(cfg, key) { api = github(cfg, key); }

const save = n => tx(['notes'], s => s('notes').put(n));
async function drop(n) { const m = marks.get(n.id); S.notes.delete(n.id); marks.delete(n.id); if (m) state.gone[m.path] = m.sha; await tx(['notes', 'marks', 'kv'], s => { s('notes').delete(n.id); s('marks').delete(n.id); if (m) keepState(s); }); }
async function putFile(f) { const b = { path: f.path, blob: f.blob, fresh: true }; blobs.set(f.path, b); await tx(['files'], s => s('files').put(b)); }
async function fetchBlob(f) { const [sha] = state.files[f.path] || []; if (!sha) return; const blob = new Blob([await api.blob(sha)], { type: S.typeOf(f.name) }), b = { path: f.path, sha, blob }; blobs.set(f.path, b); tx(['files'], s => s('files').put(b)).catch(() => {}); return blob; }

export const synced = () => state?.synced || 0, syncing = () => !!busy;
// How many notes and files GitHub doesn't have yet
export function unsent() { if (!state) return 0; let k = Object.keys(state.gone).length; for (const n of mine()) { const m = marks.get(n.id); if (n.trashed ? m : m ? m.base !== n.body || m.path !== wantOf(n) : !nothing(n)) k++; } for (const b of blobs.values()) if (b.fresh) k++; return k; }

export function sync(tell) { if (busy) return busy; const id = db.name, go = () => run(tell), p = (async () => navigator.locks ? navigator.locks.request('sync-' + id, go) : go())().finally(() => { if (busy === p) busy = null; }); return busy = p; }
async function run(tell) {
  const me = db; if (!me) throw new GitError('closed');
  const rev = (await wrap(db.transaction('kv').objectStore('kv').get('state')))?.rev ?? 0; if (rev !== state.rev) { hooks.flush?.(); await read(); for (const n of await wrap(db.transaction('notes').objectStore('notes').getAll())) { const o = S.notes.get(n.id); if (o) { if (!n.trashed) delete o.trashed; Object.assign(o, n); } else S.notes.set(n.id, n); } share(); hooks.applied?.({ got: [], gone: [], blended: [] }, []); } // another window has synced since
  const done = { got: [], gone: [], blended: [], sent: 0 };
  for (let round = 0; round < 6; round++) {
    let head = await api.head(); still(me); if (head !== state.head && state.was.some(([h, t]) => h === head && Date.now() - t < 120000)) head = state.head; // GitHub can be a moment behind itself
    if (head !== state.head) await pull(head, done, tell);
    const plan = await planned(); still(me); if (!plan.entries.length) { state.synced = Date.now(); await tx(['kv'], keepState); return done; }
    tell?.(0, 0, 'Saving to GitHub'); if (await push(plan)) { done.sent += plan.count; state.synced = Date.now(); await tx(['kv'], keepState); return done; }
    await new Promise(r => setTimeout(r, 300 + Math.random() * 900 * (round + 1))); // someone else saved first, so look again
  }
  throw new GitError('busy');
}

const still = me => { if (db !== me) throw new GitError('closed'); };
// ---------------------------------------------------------------- fetch and blend
async function pull(head, done, tell) {
  const me = db;
  const tree = await api.treeOf(head), now = {}, hidden = {}; for (const f of await api.files(tree)) { if (f.type !== 'blob' || f.mode === '120000') continue; if (/^\.obsidian\/(app|daily-notes)\.json$/.test(f.path)) hidden[f.path] = f.sha; if (f.path.split('/').some(x => S.SKIP.test(x))) continue; if (S.MD.test(f.path) || S.typeOf(f.path)) now[f.path] = [f.sha, f.mode]; }
  const byPath = new Map([...marks.values()].map(m => [m.path, m])), need = new Set(); for (const p in now) if (S.MD.test(p)) { const [sha] = now[p]; if (byPath.get(p)?.sha !== sha && state.sent[p]?.sha !== sha && state.gone[p] !== sha) need.add(sha); }
  const texts = await api.texts([...need], tell); if (!state.head) for (const k in hidden) try { const j = JSON.parse(new TextDecoder().decode(await api.blob(hidden[k]))); if (/app/.test(k)) { const a = j.attachmentFolderPath; if (typeof a === 'string') state.att = a === '/' ? '' : a.startsWith('./') ? 'attachments' : a.replace(/^\/+|\/+$/g, ''); else state.att = 'attachments'; } else state.daily = j; } catch { } if (!state.head && !hidden['.obsidian/app.json']) state.att = 'attachments';

  // From here to the saving nothing waits, so no keystroke can slip in between
  await hooks.still?.(); still(me); hooks.flush?.(); const wrote = new Set(), cut = new Set(), marked = new Set(), T = Date.now(), first = !state.head, keepPics = [];
  const mark = (n, path, sha, base, x) => { const m = { id: n.id, path, sha, mode: now[path]?.[1] || '100644', bom: x?.bom, crlf: x?.crlf, base }; marks.set(n.id, m); byPath.set(path, m); marked.add(n.id); return m; };
  // What we sent last time but never heard back about
  for (const [p, s] of Object.entries(state.sent)) if (now[p]?.[0] === s.sha) { const n = S.notes.get(s.id), old = marks.get(s.id); if (old) byPath.delete(old.path); if (n) mark(n, p, s.sha, s.body, s); else state.gone[p] = s.sha; } state.sent = {};
  const lost = [...marks.values()].filter(m => !now[m.path]), fresh = new Map(mine().filter(n => !n.trashed && !marks.has(n.id) && !nothing(n)).map(n => [low(wantOf(n)), n]));
  for (const p in now) {
    if (!S.MD.test(p)) continue; const [sha] = now[p]; let m = byPath.get(p); if (m?.sha === sha) continue; if (m && !S.notes.has(m.id)) { marks.delete(m.id); marked.add(m.id); m = null; } if (state.gone[p] === sha) continue; delete state.gone[p];
    const mv = !m && lost.find(l => l.sha === sha && marks.get(l.id) === l); // moved or renamed on GitHub
    if (mv) { const n = S.notes.get(mv.id); if (n) { if (wantOf(n) === mv.path) { place(n, p); wrote.add(n.id); done.got.push(n); } mark(n, p, sha, mv.base, mv); continue; } }
    const x = decode(texts.get(sha) ?? ''); if (m) { const n = S.notes.get(m.id), was = n.body; if (n.trashed) { delete n.trashed; n.body = x.body; } else n.body = merge(m.base, was, x.body); if (n.body !== was) { n.updated = T; done.got.push(n); if (n.body !== x.body) done.blended.push(n); } mark(n, p, sha, x.body, x); wrote.add(n.id); continue; }
    const twin = fresh.get(low(p)); if (twin) { fresh.delete(low(p)); const was = twin.body; twin.body = merge(null, was, x.body); place(twin, p); mark(twin, p, sha, x.body, x); wrote.add(twin.id); if (twin.body !== was) { done.got.push(twin); done.blended.push(twin); } continue; }
    let id = S.uid(); while (S.notes.has(id)) id = S.uid(); const n = { id, body: x.body, created: first ? 0 : T, updated: first ? 0 : T }; place(n, p); S.notes.set(n.id, n); mark(n, p, sha, n.body, x); wrote.add(n.id); done.got.push(n);
  }
  for (const m of lost) { if (marks.get(m.id) !== m) continue; const n = S.notes.get(m.id); marks.delete(m.id); marked.add(m.id); if (n && !n.trashed && n.body === m.base && wantOf(n) === m.path) { S.notes.delete(n.id); cut.add(n.id); done.gone.push(n); } } // edited here since? then it goes back
  for (const p in state.gone) if (!now[p]) delete state.gone[p]; const drops = []; for (const b of [...blobs.values()]) if (b.fresh && now[b.path]) { if (b.sent === now[b.path][0]) { b.sha = b.sent; delete b.fresh; delete b.sent; keepPics.push(b); continue; } const old = b.path.split('/').pop(); let k = 2, to; do to = b.path.replace(/(\.\w+)$/, `-${k++}$1`); while (now[to] || blobs.has(to)); const nw = to.split('/').pop(); for (const n of mine()) if (n.body !== marks.get(n.id)?.base && !n.trashed) { const z = n.body.split(old).join(nw).split(encodeURI(old)).join(encodeURI(nw)); if (z !== n.body) { n.body = z; wrote.add(n.id); } } blobs.delete(b.path); drops.push(b.path); b.path = to; blobs.set(to, b); keepPics.push(b); } else if (!b.fresh && now[b.path]?.[0] !== b.sha) { blobs.delete(b.path); drops.push(b.path); }
  if (state.head) state.was = [[state.head, T], ...state.was].slice(0, 12); Object.assign(state, { head, tree, files: now });
  const saved = tx(['notes', 'marks', 'files', 'kv'], s => { for (const id of wrote) s('notes').put(S.notes.get(id)); for (const id of cut) s('notes').delete(id); for (const id of marked) marks.has(id) ? s('marks').put(marks.get(id)) : s('marks').delete(id); drops.forEach(p => s('files').delete(p)); keepPics.forEach(b => s('files').put(b)); keepState(s); });
  listFiles(); hooks.applied?.(done, [...wrote, ...cut]); await saved;
}

// ---------------------------------------------------------------- save ours
async function planned() {
  const out = new Map(), sent = {}, words = { Add: [], Update: [], Rename: [], Delete: [] }, own = new Map([...marks.values()].map(m => [low(m.path), m.id])), leaving = new Set(Object.keys(state.gone).map(low)), moved = [];
  for (const n of mine()) { const m = marks.get(n.id); if (m && (n.trashed || m.path !== wantOf(n))) leaving.add(low(m.path)); } const taken = new Set(Object.keys(state.files).map(low).filter(p => !leaving.has(p)));
  const del = p => { if (state.files[p] && !out.has(p)) out.set(p, { path: p, mode: '100644', type: 'blob', sha: null }); }; for (const p in state.gone) { del(p); words.Delete.push(p.split('/').pop().replace(S.MD, '')); }
  const L = mine().map(n => ({ n, m: marks.get(n.id) })), binned = []; for (const { n, m } of L) if (n.trashed && m) { del(m.path); binned.push(n.id); words.Delete.push(n.title); }
  for (const { n, m } of L) {
    if (n.trashed || (!m && nothing(n)) || (m && m.path === wantOf(n) && m.base === n.body)) continue; const same = m && low(m.path) === low(wantOf(n)); let i = 2; const t = n.title.replace(/ \d+$/, ''); while (!same && (taken.has(low(wantOf(n))) || (own.has(low(wantOf(n))) && own.get(low(wantOf(n))) !== n.id && !leaving.has(low(wantOf(n)))))) { n.title = `${t} ${i++}`; if (!moved.includes(n)) moved.push(n); }
    const p = wantOf(n), body = n.body, content = encode(body, m); taken.add(low(p)); if (m && m.path !== p) del(m.path); sent[p] = { id: n.id, body, bom: m?.bom, crlf: m?.crlf, sha: await shaOf(content) }; out.set(p, { path: p, mode: m?.mode || '100644', type: 'blob', content }); words[!m ? 'Add' : m.path !== p ? 'Rename' : 'Update'].push(n.title);
  }
  const pics = [...blobs.values()].filter(b => b.fresh); if (moved.length) { await tx(['notes'], s => moved.forEach(n => s('notes').put(n))); hooks.applied?.({ got: moved, gone: [], blended: [] }, moved.map(n => n.id)); }
  const all = Object.entries(words).flatMap(([w, l]) => l.map(t => [w, t])), count = all.length + pics.length, kinds = Object.keys(words).filter(w => words[w].length); let msg = count === 1 && all.length ? all.map(([w, t]) => `${w} ${t}`)[0] : all.length ? `${kinds.length === 1 ? kinds[0] : 'Update'} ${all.length} ${all.length === 1 ? 'note' : 'notes'}` : `Add ${pics.length} ${pics.length === 1 ? 'file' : 'files'}`; if (all.length > 1) msg += '\n\n' + all.slice(0, 100).map(([w, t]) => `${w} ${t}`).join('\n');
  return { entries: [...out.values(), ...pics.map(b => ({ pic: b }))], sent, binned, went: Object.keys(state.gone), count, msg: msg + '\n\nSaved from Windowsill' };
}
async function push({ entries, sent, binned, went, msg }) {
  const me = db, pics = entries.filter(e => e.pic).map(e => e.pic), rest = entries.filter(e => !e.pic); await pool(pics, 3, async b => { b.sent = await api.addBlob(await b.blob.arrayBuffer()); }); still(me); const all = [...rest, ...pics.map(b => ({ path: b.path, mode: '100644', type: 'blob', sha: b.sent }))];
  const c = await api.commit(all, state.tree, state.head, msg); still(me); state.sent = sent; await tx(['kv', 'files'], s => { pics.forEach(b => s('files').put(b)); keepState(s); }); // remembered first, in case the answer never arrives
  const moved = await api.move(c.sha); still(me); if (!moved) { state.sent = {}; return false; }
  const touched = [...binned]; binned.forEach(i => marks.delete(i)); went.forEach(p => delete state.gone[p]); for (const e of all) if (e.sha === null) delete state.files[e.path];
  for (const [p, x] of Object.entries(sent)) { const mode = rest.find(e => e.path === p).mode; state.files[p] = [x.sha, mode]; if (S.notes.has(x.id)) { marks.set(x.id, { id: x.id, path: p, sha: x.sha, base: x.body, mode, bom: x.bom, crlf: x.crlf }); touched.push(x.id); } else state.gone[p] = x.sha; }
  for (const b of pics) { state.files[b.path] = [b.sent, '100644']; b.sha = b.sent; delete b.fresh; delete b.sent; } state.was = [[state.head, Date.now()], ...state.was].slice(0, 12); Object.assign(state, { head: c.sha, tree: c.tree, sent: {} });
  await tx(['marks', 'files', 'kv'], s => { for (const id of touched) marks.has(id) ? s('marks').put(marks.get(id)) : s('marks').delete(id); pics.forEach(b => s('files').put(b)); keepState(s); }); share(); return true;
}
