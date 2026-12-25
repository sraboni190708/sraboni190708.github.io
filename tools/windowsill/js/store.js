// Everything is kept in this browser: notes, pictures and settings, in IndexedDB.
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
  try { db = await open(); for (const n of await wrap(st('notes').getAll())) notes.set(n.id, n); for (const f of await wrap(st('files').getAll())) files.set(f.name, f); }
  catch (e) { console.warn('Storage is unavailable', e); db = null; persistent = false; }
}
export const kv = { get: async k => db ? wrap(st('kv').get(k)).catch(() => undefined) : undefined, set: async (k, v) => { if (db) await wrap(st('kv', 'readwrite').put(v, k)).catch(e => console.warn(e)); } };
export async function saveNote(n) { notes.set(n.id, n); if (db) await wrap(st('notes', 'readwrite').put(n)); }
export async function dropNote(id) { notes.delete(id); if (db) await wrap(st('notes', 'readwrite').delete(id)); }
export async function readNote(id) { if (db) { const n = await wrap(st('notes').get(id)); n ? notes.set(id, n) : notes.delete(id); return n; } }
export async function askToKeep() { try { return await navigator.storage?.persist?.(); } catch { return false; } }

// ---- names and folders
const bad = /[\\/:*?"<>|#^[\]]+/g;
export const cleanTitle = s => s.replace(bad, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
export const cleanFolder = s => s.split('/').map(x => cleanTitle(x)).filter(x => x && !/^\.+$/.test(x)).join('/');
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
async function putFile(name, blob) { const f = { name, blob }; files.set(name, f); if (urls.has(name)) { URL.revokeObjectURL(urls.get(name)); urls.delete(name); } if (db) await wrap(st('files', 'readwrite').put(f)); }
export function fileUrl(src) {
  if (!src || /^(https?|data|blob):/i.test(src)) return null; let k; try { k = decodeURIComponent(src); } catch { k = src; } k = k.split('/').pop();
  const f = files.get(k); if (!f) return null; if (!urls.has(k)) urls.set(k, URL.createObjectURL(f.blob)); return urls.get(k);
}

// ---- in and out
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf' };
const extOf = p => (/\.(\w+)$/.exec(p)?.[1] || '').toLowerCase();

export const SETUP = 'windowsill-setup.json';
export async function zipAll(setup) {
  const out = {}, used = new Set(); if (setup) out[SETUP] = strToU8(setup);
  for (const n of live()) { let p = pathOf(n), i = 2; while (used.has(p.toLowerCase())) p = `${pathOf(n)} ${i++}`; used.add(p.toLowerCase()); out[p + '.md'] = [strToU8(n.body), { mtime: new Date(Math.max(n.updated || 0, 315619200000)) }]; }
  for (const f of files.values()) out['attachments/' + f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(out)], { type: 'application/zip' });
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
  if (res.setup && items.length && live().every(n => n.starter)) for (const n of live()) await dropNote(n.id);
  for (const it of items) {
    const ext = extOf(it.path), parts = it.path.split('/'), name = parts.pop();
    if (/^(md|markdown|txt)$/.test(ext)) {
      const body = (it.bytes ? strFromU8(it.bytes) : await it.file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const folder = cleanFolder(parts.join('/')), title = cleanTitle(name.replace(/\.\w+$/, '')) || 'Untitled';
      const twin = live().find(n => n.folder === folder && n.title.toLowerCase() === title.toLowerCase()); const was = (folder ? folder + '/' : '') + title; if (twin && twin.body === body) { res.same++; res.at.set(was, twin.id); continue; }
      const t = it.file?.lastModified || Date.now(), n = { id: uid(), title: freeTitle(title, folder), folder, body, created: t, updated: t }; const m = res.setup?.notes?.[was]; if (m && typeof m === 'object') { if (m.created > 0) n.created = +m.created; if (m.updated > 0) n.updated = +m.updated; if (m.pinned === true) n.pinned = true; } await saveNote(n); res.added.push(n); res.at.set(was, n.id);
    } else if (TYPES[ext]) {
      const blob = it.bytes ? new Blob([it.bytes], { type: TYPES[ext] }) : new Blob([it.file], { type: TYPES[ext] }); const had = files.get(name);
      if (!had) { await putFile(name, blob); res.files++; } else if (had.blob.size !== blob.size) { const nn = await addFile(blob, name); it.renamed = [name, nn]; res.files++; }
    } else res.skipped++;
  }
  // A picture that had to be renamed is renamed inside the notes that came with it
  const ren = items.filter(i => i.renamed).map(i => i.renamed); if (ren.length) for (const n of res.added) { let b = n.body; for (const [a, z] of ren) b = b.split(a).join(z).split(encodeURI(a)).join(encodeURI(z)); if (b !== n.body) { n.body = b; await saveNote(n); } }
  return res;
}
