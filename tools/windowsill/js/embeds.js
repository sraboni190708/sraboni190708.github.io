// Turns a link into something you can watch, hear or look at inside a note.
const YT = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/;
export const isImageUrl = u => /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?.*)?(#.*)?$/i.test(u) || /^data:image\//.test(u);
const isAudio = u => /\.(mp3|wav|ogg|m4a|flac)(\?.*)?$/i.test(u), isVideo = u => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(u);

export function embedOf(raw) {
  let u; try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const h = u.hostname.replace(/^www\.|^m\./, ''), yt = raw.match(YT);
  if (yt) { const t = (u.searchParams.get('t') || u.searchParams.get('start') || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?$/); const s = t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0; return { kind: 'youtube', name: 'YouTube', ratio: /\/shorts\//.test(raw) ? 9 / 16 : 16 / 9, src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0${s ? '&start=' + s : ''}`, poster: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` }; }
  let m;
  if (h === 'open.spotify.com' && (m = u.pathname.match(/\/(track|album|playlist|episode|show|artist)\/(\w+)/))) return { kind: 'frame', name: 'Spotify', height: m[1] === 'track' || m[1] === 'episode' ? 152 : 352, src: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  if (h === 'music.apple.com') return { kind: 'frame', name: 'Apple Music', height: u.searchParams.get('i') ? 175 : 450, src: 'https://embed.music.apple.com' + u.pathname + u.search };
  if (h === 'soundcloud.com') return { kind: 'frame', name: 'SoundCloud', height: 166, src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(raw)}&visual=false` };
  if ((h === 'vimeo.com' || h === 'player.vimeo.com') && (m = u.pathname.match(/(\d{6,})/))) return { kind: 'frame', name: 'Vimeo', ratio: 16 / 9, src: `https://player.vimeo.com/video/${m[1]}` };
  if (h === 'loom.com' && (m = u.pathname.match(/\/(?:share|embed)\/(\w+)/))) return { kind: 'frame', name: 'Loom', ratio: 16 / 10, src: `https://www.loom.com/embed/${m[1]}` };
  if (h === 'figma.com') return { kind: 'frame', name: 'Figma', ratio: 16 / 10, src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(raw)}` };
  if (h === 'codepen.io' && (m = u.pathname.match(/^\/([^/]+)\/(?:pen|full)\/(\w+)/))) return { kind: 'frame', name: 'CodePen', height: 420, src: `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result` };
  if (h === 'docs.google.com' && /\/(document|spreadsheets|presentation|forms)\//.test(u.pathname)) return { kind: 'frame', name: 'Google ' + ({ document: 'Doc', spreadsheets: 'Sheet', presentation: 'Slides', forms: 'Form' })[u.pathname.split('/')[1]], ratio: 4 / 3, src: raw.replace(/\/(edit|view).*$/, u.pathname.includes('/forms/') ? '/viewform?embedded=true' : '/preview') };
  if (h === 'pinterest.com' && (m = u.pathname.match(/\/pin\/(\d+)/))) return { kind: 'frame', name: 'Pinterest', height: 560, width: 345, src: `https://assets.pinterest.com/ext/embed.html?id=${m[1]}` };
  if (isAudio(raw)) return { kind: 'audio', name: 'Audio', src: raw };
  if (isVideo(raw)) return { kind: 'video', name: 'Video', src: raw };
  if (isImageUrl(raw)) return { kind: 'image', name: 'Image', src: raw };
  return { kind: 'card', name: h, src: raw };
}
// Links worth embedding straight away when pasted onto an empty line.
export const autoEmbeds = u => { const e = embedOf(u); return !!e && e.kind !== 'card'; };

const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function linkCard(url, note) {
  const u = new URL(url), a = el('a', 'card'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  const host = u.hostname.replace(/^www\./, ''); const path = decodeURIComponent(u.pathname).replace(/\/$/, '').split('/').pop().replace(/[-_]+/g, ' ').replace(/\.\w+$/, '');
  a.append(el('span', 'card-l', host[0].toUpperCase())); const t = el('span', 'card-t'); t.append(el('b', '', note || path || host), el('small', '', host)); a.append(t); return a;
}

export function embedDom(url, alt) {
  const e = embedOf(url); if (!e) return el('span', 'missing', 'This link can’t be shown');
  const label = alt && !/^\d+$/.test(alt) ? alt : '';
  if (e.kind === 'card') return linkCard(url, label);
  if (e.kind === 'audio' || e.kind === 'video') { const m = el(e.kind, 'media'); m.controls = true; m.preload = 'metadata'; m.src = e.src; return m; }
  if (e.kind === 'image') { const i = el('img'); i.src = e.src; i.alt = label; return i; }
  const box = el('div', 'frame'); if (e.ratio) box.style.aspectRatio = e.ratio; if (e.ratio < 1) box.style.maxWidth = '300px'; if (e.height) box.style.height = e.height + 'px'; if (e.width) box.style.maxWidth = e.width + 'px';
  const load = () => {
    const f = el('iframe'); f.src = e.src; f.title = label || e.name; f.loading = 'lazy'; f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation');
    // Where outside players are blocked (a preview, say), fall back to a link
    const no = v => { if (/frame-src|child-src|default-src/.test(v.effectiveDirective || v.violatedDirective) && box.contains(f)) { removeEventListener('securitypolicyviolation', no, true); box.replaceWith(linkCard(url, label || 'Open in ' + e.name)); } };
    addEventListener('securitypolicyviolation', no, true); setTimeout(() => removeEventListener('securitypolicyviolation', no, true), 8000);
    box.replaceChildren(f);
  };
  if (e.kind === 'youtube') { const b = el('button', 'poster'); b.type = 'button'; b.setAttribute('aria-label', 'Play video'); b.style.backgroundImage = `url("${e.poster}")`; b.append(el('span', 'play')); if (label) b.append(el('em', '', label)); b.onclick = load; box.append(b); }
  else load();
  return box;
}
