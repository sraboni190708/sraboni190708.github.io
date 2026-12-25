// Where notes are kept. Normally in this browser (IndexedDB). When a folder is open
// (see "a folder on the computer" below), notes are its files and edits go straight to them.
// Settings always stay in the browser.
import { GUIDE } from './starter.js';
import { zipSync, unzipSync, strToU8, strFromU8 } from './vendor.js';

const DB = 'windowsill', open = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore('notes', { keyPath: 'id' }); q.result.createObjectStore('files', { keyPath: 'name' }); q.result.createObjectStore('kv'); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked')); });
const wrap = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
let db = null;
const st = (n, m = 'readonly') => db.transaction(n, m).objectStore(n);

export const notes = new Map(), files = new Map();
export let persistent = true;
const urls = new Map();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function load() {
  try { db ??= await open(); for (const n of await wrap(st('notes').getAll())) notes.set(n.id, n); for (const f of await wrap(st('files').getAll())) files.set(f.name, f); }
  catch (e) { console.warn('Storage is unavailable', e); db = null; persistent = false; }
}
export const kv = { get: async k => db ? wrap(st('kv').get(k)).catch(() => undefined) : undefined, set: async (k, v) => { if (db) await wrap(st('kv', 'readwrite').put(v, k)).catch(e => console.warn(e)); } };
// The welcome note is kept beside the notes, not among them: never a file in a folder, never sent to GitHub.
const blankGuide = () => ({ id: 'guide', guide: true, folder: '', created: 0, updated: 0, ...GUIDE });
export const guideEdited = n => n.body !== GUIDE.body || n.title !== GUIDE.title || !!n.folder;
export async function addGuide(on, again) { if (!on) return void notes.delete('guide'); if (notes.has('guide') && !again) return notes.get('guide'); const g = await kv.get('guide'), n = blankGuide(); if (g && typeof g.body === 'string' && g.body.trim().length > 200) Object.assign(n, g); notes.set('guide', n); return n; }
const saveGuide = n => { notes.set('guide', n); return kv.set('guide', guideEdited(n) || n.pinned ? { title: n.title, folder: n.folder, body: n.body, updated: n.updated, pinned: n.pinned } : null); };
export const own = () => live().filter(n => !n.guide || guideEdited(n));
export async function saveNote(n) { if (n.guide) return saveGuide(n); notes.set(n.id, n); if (repo) return repo.save(n); if (disk) return diskJob(() => saveDisk(n)); if (db) await wrap(st('notes', 'readwrite').put(n)); }
export async function dropNote(id) { const n = notes.get(id); if (n?.guide) { notes.delete(id); return; } if (repo) return n && repo.drop(n); notes.delete(id); if (disk) return n?.path && diskJob(() => removeFile(n.path)); if (db) await wrap(st('notes', 'readwrite').delete(id)); }
export async function readNote(id) { if (id === 'guide') return addGuide(true, true); if (repo) return repo.read(id); if (disk) return notes.get(id); if (db) { const n = await wrap(st('notes').get(id)); n ? notes.set(id, n) : notes.delete(id); return n; } }
export async function askToKeep() { try { return await navigator.storage?.persist?.(); } catch { return false; } }

// ---- names and folders
const bad = /[\\/:*?"<>|#^[\]]+/g;
export const cleanTitle = s => s.replace(bad, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
export const cleanFolder = s => live().some(n => n.folder === s || n.folder.startsWith(s + '/')) ? s : s.split('/').map(x => cleanTitle(x)).filter(x => x && !/^\.+$/.test(x)).join('/');
export const live = () => [...notes.values()].filter(n => !n.trashed);
export function freeTitle(title, folder, not) { const taken = new Set(live().filter(n => n.id !== not && n.folder === folder).map(n => n.title.toLowerCase())); let t = title || 'Untitled', i = 2; while (taken.has(t.toLowerCase())) t = `${title || 'Untitled'} ${i++}`; return t; }
export const pathOf = n => (n.folder ? n.folder + '/' : '') + (n.title || 'Untitled');
export function find(name) { const k = name.replace(/#.*$/, '').replace(/\.md$/i, '').trim().toLowerCase(), l = live(); return l.find(n => pathOf(n).toLowerCase() === k) || l.find(n => n.title.toLowerCase() === k.split('/').pop()); }

// ---- pictures and other files
export async function addFile(blob, name) {
  const ext = (name && /\.\w+$/.exec(name)?.[0]) || '.' + (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/\+.*/, '');
  const d = new Date(), p = x => String(x).padStart(2, '0'); let base = (name || '').replace(/\.\w+$/, '').replace(/[^\p{L}\p{N}_ -]+/gu, ' ').trim().replace(/\s+/g, '-');
  if (!base || /^image$/i.test(base)) base = `picture-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  let n = base + ext.toLowerCase(), i = 2; while (files.has(n)) n = `${base}-${i++}${ext.toLowerCase()}`;
  await putFile(n, blob); return n;
}
async function putFile(name, blob) { const f = { name, blob }; files.set(name, f); if (urls.has(name)) { URL.revokeObjectURL(urls.get(name)); urls.delete(name); } const p = place(); if (p) f.path = (p.att ? p.att + '/' : '') + name; if (repo) return repo.putFile(f); if (disk) { return diskJob(() => writeFile(f.path, blob)); } if (db) await wrap(st('files', 'readwrite').put(f)); }
export function fileUrl(src) {
  if (!src || /^(https?|data|blob):/i.test(src)) return null; let k; try { k = decodeURIComponent(src); } catch { k = src; } const f = fileFor(k); if (!f?.blob) return null; const u = f.path || f.name; if (!urls.has(u)) urls.set(u, URL.createObjectURL(f.blob)); return urls.get(u);
}
// Pictures are looked up by name. When a folder holds two with one name, the path decides.
function fileFor(k) { const b = k.split('/').pop(), f = files.get(b); if (!f?.twins) return f; const t = '/' + k.replace(/^(\.\.?\/)+/, ''); return [f, ...f.twins].find(x => ('/' + x.path).endsWith(t)) || f; }
export const hasFile = src => { if (!src || /^(https?|data|blob):/i.test(src)) return false; try { return !!fileFor(decodeURIComponent(src)); } catch { return !!fileFor(src); } };
export async function blobOf(f) { if (!f.blob && repo) f.blob = await repo.fetchBlob(f); if (!f.blob && f.handle) { const x = await f.handle.getFile(), t = TYPES[extOf(f.name)]; f.blob = t && x.type !== t ? x.slice(0, x.size, t) : x; } return f.blob; }
// In a folder, pictures are read when a note needs them. True when something new was read.
export async function warm(body) { if (!place()) return false; let got = false; await Promise.all([...body.matchAll(/!\[\[([^\]|\n]+)|!\[[^\]\n]*\]\(\s*<?([^)>\n]+?)>?(?:\s+"[^"\n]*")?\s*\)/g)].map(async m => { const s = (m[1] || m[2]).trim(); if (/^(https?|data|blob):/i.test(s)) return; let k = s; try { k = decodeURIComponent(s); } catch { } const f = fileFor(k); if (f && !f.blob) try { await blobOf(f); got = true; } catch { } })); return got; }
export function linkTo(name, note) { const f = files.get(name); if (!place() || !f?.path) return name; const a = (note?.folder || '').split('/').filter(Boolean), b = f.path.split('/'); while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); } return '../'.repeat(a.length) + b.join('/'); }

// ---------------------------------------------------------------- a folder on the computer
export const canFolder = 'showDirectoryPicker' in window;
export let disk = null, busy = 0; // disk: { id, name, handle, att }
// A GitHub repository instead (js/repo.js looks after it)
export let repo = null; export const place = () => disk || repo; export function usePlace(r) { wipe(); repo = r; }
let job = Promise.resolve(), onClash = () => {};
export const whenClash = f => { onClash = f; };
// One write at a time, in order
function diskJob(f) { busy++; const p = job.then(f); job = p.catch(() => {}).finally(() => { busy--; }); return p; }
export const MD = /\.(md|markdown)$/i, SKIP = /^(\.|node_modules$)/, typeOf = p => TYPES[extOf(p)]; const same = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase(); export const split = p => { const i = p.lastIndexOf('/'); return [i < 0 ? '' : p.slice(0, i), p.slice(i + 1)]; };
async function dirAt(path, create) { let d = disk.handle; for (const x of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(x, { create }); return d; }
async function stat(path) { const [d, n] = split(path); try { return await (await (await dirAt(d)).getFileHandle(n)).getFile(); } catch (e) { if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') return null; throw e; } }
async function writeFile(path, data) { const [d, n] = split(path), h = await (await dirAt(d, true)).getFileHandle(n, { create: true }), w = await h.createWritable(); try { await w.write(data); await w.close(); } catch (e) { try { await w.abort(); } catch { } throw e; } return h.getFile(); }
async function removeFile(path) { const [d, n] = split(path); try { await (await dirAt(d)).removeEntry(n); } catch (e) { if (e.name !== 'NotFoundError') throw e; } }
// Line endings and byte marks go back exactly as they were found
function take(n, raw, f) { n.bom = raw.startsWith('\uFEFF'); n.crlf = /\r\n/.test(raw); n.body = n.base = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); n.mtime = f.lastModified; n.size = f.size; n.updated = f.lastModified; n.created ??= f.lastModified; return n; }
const fromFile = async (path, f) => { const [folder, name] = split(path), ext = /\.(\w+)$/.exec(name)[1]; return take({ id: 'f:' + path, path, folder, title: name.slice(0, -ext.length - 1), ext }, await f.text(), f); };

async function saveDisk(n) {
  if (!n.path && !n.trashed && !n.body && /^Untitled( \d+)?$/.test(n.title)) return; // nothing worth a file yet
  const ext = n.ext || 'md', body = n.body, now = n.path ? await stat(n.path) : null;
  // Did another app change this file since we read it? Keep that version as well.
  if (now && (now.lastModified !== n.mtime || now.size !== n.size)) { const raw = await now.text(), text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); if (text !== n.base && text !== body) { if (body === n.base) { take(n, raw, now); onClash(n, null); } else { const o = { id: 'f:' + uid(), folder: n.folder, title: freeTitle(n.title + ' (other version)', n.folder), ext }; o.path = pathOf(o) + '.' + ext; const f = await writeFile(o.path, raw); take(o, raw, f); notes.set(o.id, o); onClash(n, o); } } }
  let want = (n.trashed ? '.trash/' + n.title : pathOf(n)) + '.' + ext;
  if (n.path !== want && !(n.path && same(n.path, want))) for (let i = 2; await stat(want); i++) { const t = n.title.replace(/ \d+$/, '') + ' ' + i; if (n.trashed) want = `.trash/${t}.${ext}`; else { n.title = t; want = pathOf(n) + '.' + ext; } }
  if (now && n.path === want && n.body === n.base) return;
  const data = (n.bom ? '\uFEFF' : '') + (n.crlf ? n.body.replace(/\n/g, '\r\n') : n.body), old = n.path, wrote = n.body;
  if (old && old !== want && same(old, want)) { const tmp = want + '.windowsill-tmp'; await writeFile(tmp, data); await removeFile(old); const f = await writeFile(want, data); await removeFile(tmp); Object.assign(n, { path: want, base: wrote, mtime: f.lastModified, size: f.size }); return; } // only the capitals changed
  const f = await writeFile(want, data); Object.assign(n, { path: want, base: wrote, mtime: f.lastModified, size: f.size }); if (old && old !== want) await removeFile(old);
}

// Reads the folder. After the first time, only what changed. Returns what is new or different.
async function walk(tell) {
  const md = [], other = []; const go = async (d, p) => { const subs = []; for await (const [name, h] of d.entries()) { if (SKIP.test(name)) continue; if (h.kind === 'directory') subs.push(go(h, p + name + '/')); else if (MD.test(name)) md.push([p + name, h]); else if (TYPES[extOf(name)]) other.push([p + name, h]); } await Promise.all(subs); }; await go(disk.handle, '');
  const known = new Map([...notes.values()].filter(n => n.path).map(n => [n.path, n])), seen = new Set(), changed = [], fresh = []; let done = 0;
  for (let i = 0; i < md.length; i += 48) { await Promise.all(md.slice(i, i + 48).map(async ([p, h]) => { seen.add(p); let f; try { f = await h.getFile(); } catch { return; } const n = known.get(p); if (!n) { const x = await fromFile(p, f); if (notes.has(x.id)) x.id = 'f:' + uid(); notes.set(x.id, x); fresh.push(x); } else if ((f.lastModified !== n.mtime || f.size !== n.size) && n.body === n.base) { const was = n.body; take(n, await f.text(), f); if (n.body !== was) changed.push(n); } })); done += 48; tell?.(Math.min(done, md.length), md.length); }
  const gone = [...known.values()].filter(n => !n.trashed && !seen.has(n.path) && n.body === n.base); gone.forEach(n => notes.delete(n.id));
  const old = new Map([...files.values()].flatMap(f => [f, ...(f.twins || [])]).map(f => [f.path, f])); indexFiles(other.map(([p, h]) => old.get(p) || { name: p.split('/').pop(), path: p, handle: h }));
  return { fresh, changed, gone };
}
export function indexFiles(L) { files.clear(); for (const f of L) { delete f.twins; const a = files.get(f.name); if (a) (a.twins ??= []).push(f); else files.set(f.name, f); } }
const wipe = () => { notes.clear(); files.clear(); urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); };
const json = async p => { try { return JSON.parse(await (await stat(p)).text()); } catch { return null; } };
export async function openDisk({ id, name, handle }, tell) {
  await job; const before = disk; if (repo) { repo = null; wipe(); } const keptN = [...notes], keptF = [...files]; disk = { id, name, handle, att: 'attachments' }; wipe();
  try { await walk(tell); } catch (e) { disk = before; notes.clear(); files.clear(); keptN.forEach(([k, v]) => notes.set(k, v)); keptF.forEach(([k, v]) => files.set(k, v)); throw e; }
  // Follow the habits of an Obsidian vault, if this is one
  const app = await json('.obsidian/app.json'), day = await json('.obsidian/daily-notes.json'), a = app?.attachmentFolderPath; if (typeof a === 'string') disk.att = a === '/' ? '' : a.startsWith('./') ? 'attachments' : a.replace(/^\/+|\/+$/g, ''); return { daily: day && typeof day === 'object' ? day : null };
}
export async function closeDisk() { await job; disk = null; repo = null; wipe(); await load(); }
// Looks again for changes made by other apps
export const rescan = () => disk ? diskJob(() => walk()) : null;
export async function browserNotes() { return db ? wrap(st('notes').getAll()) : []; }
export async function browserFiles() { return db ? wrap(st('files').getAll()) : []; }

// ---- in and out
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf' };
const extOf = p => (/\.(\w+)$/.exec(p)?.[1] || '').toLowerCase();

export const SETUP = 'windowsill-setup.json';
export async function zipAll(setup, { pictures = true, plain } = {}) {
  const out = {}, used = new Set(); if (setup) out[SETUP] = strToU8(setup);
  for (const n of own()) { let p = pathOf(n), i = 2; while (used.has(p.toLowerCase())) p = `${pathOf(n)} ${i++}`; used.add(p.toLowerCase()); out[p + '.' + (n.ext || 'md')] = [strToU8(n.body), { ...(plain ? { level: 0 } : {}), mtime: new Date(Math.max(n.updated || 0, 315619200000)) }]; }
  if (setup && plain) out[SETUP] = [out[SETUP], { level: 0 }];
  if (pictures) for (const f of [...files.values()].flatMap(f => [f, ...(f.twins || [])])) out[f.path || 'attachments/' + f.name] = [new Uint8Array(await (await blobOf(f)).arrayBuffer()), { level: 0 }];
  const z = zipSync(out); return plain ? z : new Blob([z], { type: 'application/zip' });
}

// Takes files from a picker, a folder, a drop or a zip. Never overwrites: a clash keeps both.
export async function importFiles(list) {
  const items = [];
  for (const f of list) {
    const path = f._path || f.webkitRelativePath || f.name;
    if (extOf(f.name) === 'zip') { const z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: e => !e.name.endsWith('/') }); const names = Object.keys(z).filter(k => !/(^|\/)(__MACOSX|\.)/.test(k)); for (const k of names) items.push({ path: k, bytes: z[k] }); }
    else if (!/(^|\/)\./.test(path)) items.push({ path, file: f });
  }
  const res = { added: [], same: 0, files: 0, skipped: 0, setup: null, at: new Map() }; // `at`: where each imported file ended up
  const sf = items.find(i => i.path.split('/').pop() === SETUP) || items.find(i => extOf(i.path) === 'json' && items.length === 1); if (sf) { items.splice(items.indexOf(sf), 1); try { const j = JSON.parse(sf.bytes ? strFromU8(sf.bytes) : await sf.file.text()); if (j?.app === 'windowsill') res.setup = j; else res.skipped++; } catch { res.skipped++; } }
  // Untouched welcome notes make room for the real ones
  if (res.setup && items.length && live().every(n => n.starter || n.guide)) for (const n of live()) if (!n.guide) await dropNote(n.id);
  for (const it of items) {
    const ext = extOf(it.path), parts = it.path.split('/'), name = parts.pop();
    if (/^(md|markdown|txt)$/.test(ext)) {
      const body = (it.bytes ? strFromU8(it.bytes) : await it.file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const folder = cleanFolder(parts.join('/')), title = cleanTitle(name.replace(/\.\w+$/, '')) || 'Untitled';
      const twin = live().find(n => n.folder === folder && n.title.toLowerCase() === title.toLowerCase()); const was = (folder ? folder + '/' : '') + title; if (twin && twin.body === body) { res.same++; res.at.set(was, twin.id); continue; }
      const t = it.file?.lastModified || Date.now(), n = { id: uid(), title: freeTitle(title, folder), folder, body, created: t, updated: t }; const m = res.setup?.notes?.[was]; if (m && typeof m === 'object') { if (m.created > 0) n.created = +m.created; if (m.updated > 0) n.updated = +m.updated; if (m.pinned === true) n.pinned = true; } await saveNote(n); res.added.push(n); res.at.set(was, n.id);
    } else if (TYPES[ext]) {
      const blob = it.bytes ? new Blob([it.bytes], { type: TYPES[ext] }) : new Blob([it.file], { type: TYPES[ext] }); const had = files.get(name);
      if (!had) { await putFile(name, blob); res.files++; } else if ((await blobOf(had)).size !== blob.size) { const nn = await addFile(blob, name); it.renamed = [name, nn]; res.files++; }
    } else res.skipped++;
  }
  // A picture that had to be renamed is renamed inside the notes that came with it
  const ren = items.filter(i => i.renamed).map(i => i.renamed); if (ren.length) for (const n of res.added) { let b = n.body; for (const [a, z] of ren) b = b.split(a).join(z).split(encodeURI(a)).join(encodeURI(z)); if (b !== n.body) { n.body = b; await saveNote(n); } }
  return res;
}
