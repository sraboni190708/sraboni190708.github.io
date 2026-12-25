// Talks to GitHub's API from the browser. Only this file knows the key.
const API = 'https://api.github.com';
export class GitError extends Error { constructor(kind, msg, until) { super(msg || kind); this.kind = kind; this.until = until; } }

// github.com/you/notes, a .git address, or just you/notes
export function parseRepo(s) {
  s = s.trim().replace(/^git@github\.com:/i, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/[?#].*$/, ''); const m = /^([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/(.+?))?\/*$/.exec(s) || /^([\w-]+)\/([\w.-]+?)(?:\.git)?\/(?:blob|commits?|issues|pulls?|settings|actions)\b/.exec(s); if (!m || /^\.+$/.test(m[2])) return null; let branch = m[3]; try { branch = branch && decodeURIComponent(branch); } catch { } return { owner: m[1], repo: m[2], branch };
}
export const keyPage = r => 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: ('Windowsill ' + (r?.repo || '')).trim().slice(0, 40), description: 'Lets Windowsill read and save my notes in this repository', ...(r ? { target_name: r.owner } : {}), expires_in: 366, contents: 'write' });

const enc = new TextEncoder(), hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
// The name Git gives this exact content
export async function shaOf(data) { const b = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data), h = enc.encode(`blob ${b.length}\0`), a = new Uint8Array(h.length + b.length); a.set(h); a.set(b, h.length); return hexOf(await crypto.subtle.digest('SHA-1', a)); }
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
export async function pool(list, k, f) { let i = 0; await Promise.all(Array.from({ length: Math.min(k, list.length) }, async () => { while (i < list.length) await f(list[i++]); })); }

export function github({ owner, repo, branch }, key) {
  const at = `/repos/${owner}/${repo}`;
  async function call(path, { method = 'GET', body, raw, okay = [] } = {}) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 60000);
    try {
      r = await fetch(API + path, { method, cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal, headers: { Authorization: 'Bearer ' + key, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      if (r.ok) return raw ? await r.arrayBuffer() : await r.json();
    } catch (e) { throw new GitError('offline', String(e)); } finally { clearTimeout(t); }
    const j = await r.json().catch(() => ({})), m = j.message || ''; if (okay.includes(r.status)) return { status: r.status, message: m };
    if (r.status === 401) throw new GitError('key', m); if ((r.status === 403 || r.status === 429) && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after') || /rate limit/i.test(m))) throw new GitError('limit', m, r.headers.get('retry-after') ? Date.now() + r.headers.get('retry-after') * 1000 : (+r.headers.get('x-ratelimit-reset') || 0) * 1000);
    if (/protected|rule violations|repository rule/i.test(m)) throw new GitError('protected', m); if (r.status === 403) throw new GitError('readonly', m); if (r.status === 409 && /empty/i.test(m)) throw new GitError('empty', m); if (r.status === 404) throw new GitError('missing', m); throw new GitError(r.status >= 500 ? 'offline' : 'other', `${r.status} ${m}`);
  }
  const ref = b => b.split('/').map(encodeURIComponent).join('/');
  return {
    about: () => call(at),
    // A key can look fine and still not be allowed to save. Storing a loose scrap finds out without touching any file.
    canSave: () => call(at + '/git/blobs', { method: 'POST', body: { content: 'windowsill', encoding: 'utf-8' } }),
    head: async () => { const r = await call(`${at}/git/ref/heads/${ref(branch)}`).catch(e => { if (e.kind === 'missing') throw new GitError('branch'); throw e; }); return r.object.sha; },
    treeOf: async c => (await call(`${at}/git/commits/${c}`)).tree.sha,
    async files(tree) {
      const r = await call(`${at}/git/trees/${tree}?recursive=1`); if (!r.truncated) return r.tree; const out = []; // a very big repository comes folder by folder
      const walk = async (sha, p) => { const t = await call(`${at}/git/trees/${sha}`); out.push(...t.tree.map(x => ({ ...x, path: p + x.path }))); await pool(t.tree.filter(x => x.type === 'tree' && !/^(\.|node_modules$)/.test(x.path)), 6, x => walk(x.sha, p + x.path + '/')); }; await walk(tree, ''); return out;
    },
    blob: sha => call(`${at}/git/blobs/${sha}`, { raw: true }),
    // Many notes in one go. Anything that doesn't match its fingerprint is fetched again on its own.
    async texts(shas, tell) {
      const got = new Map(), one = async s => { got.set(s, new TextDecoder('utf-8', { ignoreBOM: true }).decode(await this.blob(s))); tell?.(got.size, shas.length); }; let rest = shas;
      if (shas.length > 12) { const packs = []; for (let i = 0; i < shas.length; i += 60) packs.push(shas.slice(i, i + 60)); rest = []; await pool(packs, 4, async p => { let r = null; try { r = await call('/graphql', { method: 'POST', body: { query: `query($o:String!,$r:String!){repository(owner:$o,name:$r){${p.map((s, i) => `b${i}:object(oid:"${s}"){...on Blob{text isTruncated}}`).join('')}}}`, variables: { o: owner, r: repo } } }); } catch (e) { if (e.kind === 'key' || e.kind === 'limit') throw e; } const d = r?.data?.repository; await Promise.all(p.map(async (s, i) => { const x = d?.['b' + i]; if (typeof x?.text === 'string' && !x.isTruncated && await shaOf(x.text) === s) got.set(s, x.text); else rest.push(s); })); tell?.(got.size, shas.length); }); }
      await pool(rest, 8, one); return got;
    },
    async addBlob(buf) { return (await call(at + '/git/blobs', { method: 'POST', body: { content: b64(buf), encoding: 'base64' } })).sha; },
    // One commit for everything. False when someone else saved first.
    async commit(entries, base, parent, message) {
      let tree = base; for (let i = 0, size = 0, pack = []; i < entries.length; i++) { pack.push(entries[i]); size += entries[i].content?.length || 100; if (i === entries.length - 1 || pack.length >= 200 || size > 4e6) { tree = (await call(at + '/git/trees', { method: 'POST', body: { base_tree: tree, tree: pack } })).sha; pack = []; size = 0; } }
      const c = await call(at + '/git/commits', { method: 'POST', body: { message, tree, parents: [parent] } }); return { sha: c.sha, tree };
    },
    async move(to) { const r = await call(`${at}/git/refs/heads/${ref(branch)}`, { method: 'PATCH', body: { sha: to, force: false }, okay: [409, 422] }); if (r.object) return true; if (/fast.?forward|reference/i.test(r.message)) return false; throw new GitError(/protected|rule/i.test(r.message) ? 'protected' : 'other', r.message); },
  };
}
