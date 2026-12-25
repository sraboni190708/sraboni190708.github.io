// Markdown to clean HTML: for tables, embedded notes, copying and printing.
import { marked, DOMPurify } from './vendor.js';

marked.use({ gfm: true, breaks: true, extensions: [
  { name: 'mark', level: 'inline', start: s => s.indexOf('=='), tokenizer(s) { const m = /^==(?=\S)([^=]+?)==/.exec(s); if (m) return { type: 'mark', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) }; }, renderer(t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>`; } },
  { name: 'wiki', level: 'inline', start: s => { const i = s.search(/!?\[\[/); return i < 0 ? undefined : i; }, tokenizer(s) { const m = /^(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/.exec(s); if (m) return { type: 'wiki', raw: m[0], embed: !!m[1], to: m[2], text: m[3] || m[2] }; }, renderer(t) { const e = x => x.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); return t.embed && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(t.to) ? `<img src="${e(t.to)}" alt="">` : `<a class="wiki" data-note="${e(t.to)}">${e(t.text)}</a>`; } },
] });

const CALL = /^\s*<p>\[!(\w+)\][+-]?[ \t]*([^\n<]*)(?:<br>|\n)?/;
export const stripFront = s => s.replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, '');
const clean = h => DOMPurify.sanitize(h, { ADD_ATTR: ['data-note', 'target'], FORBID_TAGS: ['style', 'form', 'iframe'], FORBID_ATTR: ['style'], ALLOWED_URI_REGEXP: /^(?:https?|mailto|tel|blob|data:image\/|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i });
export const inline = s => clean(marked.parseInline(s));
export function html(md, fileUrl) {
  const d = document.createElement('div'); d.innerHTML = clean(marked.parse(stripFront(md)));
  d.querySelectorAll('blockquote').forEach(b => { const m = CALL.exec(b.innerHTML); if (!m) return; b.className = 'callout'; b.dataset.kind = m[1].toLowerCase(); b.innerHTML = clean(b.innerHTML.replace(CALL, `<p class="callout-t"><strong>${m[2] || m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()}</strong></p><p>`)); });
  if (fileUrl) d.querySelectorAll('img').forEach(i => { const u = fileUrl(i.getAttribute('src')); if (u) i.src = u; });
  return d;
}
