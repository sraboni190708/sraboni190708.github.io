// The whole workspace as one long code to copy and paste: a zip inside a zip (the outer one squeezes
// all notes together), written in plain letters, with a check at the end so a cut-off code is noticed.
import { zipSync, unzipSync } from './vendor.js';
const HEAD = 'WINDOWSILL1-', TAIL = '-END';
const sum = u => { let a = 1, b = 0; for (let i = 0; i < u.length;) { const n = Math.min(i + 3800, u.length); for (; i < n; i++) { a += u[i]; b += a; } a %= 65521; b %= 65521; } return (((b << 16) | a) >>> 0).toString(36); };
export function toCode(zip) { const u = zipSync({ w: [zip, { level: 9 }] }); let s = ''; for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 32766))); return HEAD + s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '.' + sum(u) + TAIL; }
// Returns the zip inside. Throws 'none' if there is no code in the text, 'cut' if part of it is missing.
export function fromCode(text) {
  const t = text.replace(/[\s\u200B-\u200D\u2060\uFEFF>]+/g, ''), i = t.indexOf(HEAD); if (i < 0) throw new Error('none'); const m = /^([\w-]+)\.([0-9a-z]+)-END/.exec(t.slice(i + HEAD.length)); if (!m) throw new Error('cut');
  try { const b = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), u = Uint8Array.from(b, c => c.charCodeAt(0)); if (sum(u) !== m[2]) throw 0; return unzipSync(u).w; } catch { throw new Error('cut'); }
}
