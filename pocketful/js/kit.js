// Building blocks: soft materials, rounded shapes, characters, hats, snacks.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { T };

export const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const cache = new Map(), memo = (k, f) => cache.get(k) || (cache.set(k, f()), cache.get(k));

// Every surface gets a soft light edge, which is what makes the shapes read as illustrated plush.
const rim = m => {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rimF = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);
      outgoingLight += rimF * .42 * (diffuseColor.rgb * .8 + vec3(.16,.13,.26));
      #include <opaque_fragment>`);
  };
  return m;
};
export const mat = (c, o = {}) => memo('m' + c + JSON.stringify(o), () => rim(new T.MeshStandardMaterial({ color: c, roughness: .72, metalness: 0, ...o })));
export const glow = (c, i = 1.6) => memo('g' + c + i, () => new T.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: i, roughness: 1 }));
export const glass = (c = '#cfe6ff', o = .22) => memo('gl' + c + o, () => new T.MeshStandardMaterial({ color: c, roughness: .08, transparent: true, opacity: o, depthWrite: false }));
export const gold = () => mat('#f0b44c', { metalness: .55, roughness: .32 });

const mesh = (g, m, p, r, s) => {
  const o = new T.Mesh(g, typeof m === 'string' ? mat(m) : m);
  if (p) o.position.set(...p); if (r) o.rotation.set(...r); if (s) typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s);
  o.castShadow = o.receiveShadow = !(o.material.transparent || o.material.emissiveIntensity > 1.01 && o.material.color.getHex() === 0);
  return o;
};
export const M = mesh;
export const box = (w, h, d, m, p, r, k = .08) => mesh(memo(`b${w},${h},${d},${k}`, () => new RoundedBoxGeometry(w, h, d, 4, Math.min(k, w / 2.01, h / 2.01, d / 2.01))), m, p, r);
export const sph = (r, m, p, s, rot) => mesh(memo('s' + r, () => new T.SphereGeometry(r, ...(r < .1 ? [14, 10] : r < .3 ? [22, 16] : [32, 24]))), m, p, rot, s);
export const cap = (r, h, m, p, rot, s) => mesh(memo(`c${r},${h}`, () => new T.CapsuleGeometry(r, h, 8, 20)), m, p, rot, s);
export const cyl = (a, b, h, m, p, rot, n = 32) => mesh(memo(`y${a},${b},${h},${n}`, () => new T.CylinderGeometry(a, b, h, n)), m, p, rot);
export const cone = (r, h, m, p, rot, n = 28) => mesh(memo(`k${r},${h},${n}`, () => new T.ConeGeometry(r, h, n)), m, p, rot);
export const tor = (r, t, m, p, rot, arc = Math.PI * 2) => mesh(memo(`t${r},${t},${arc}`, () => new T.TorusGeometry(r, t, 12, 40, arc)), m, p, rot);
export const lathe = (pts, m, p, rot, s) => mesh(memo('l' + pts, () => new T.LatheGeometry(new T.SplineCurve((pts[0][1] > pts[pts.length - 1][1] && pts[0][0] === 0 ? [...pts].reverse() : pts).map(a => new T.Vector2(Math.max(0, a[0]), a[1]))).getPoints(36), 40)), m, p, rot, s);
export const shape = (draw, d, m, p, rot, bevel = .04) => { const s = new T.Shape(); draw(s); return mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 }), m, p, rot); };
export const tube = (pts, r, m, closed = false) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a => new T.Vector3(...a)), closed), 48, r, 10, closed), m);
export const grp = (...c) => { const g = new T.Group(); c.flat().forEach(o => o && g.add(o)); return g; };
export const at = (o, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); return o; };

export const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.redraw = f => { x.clearRect(0, 0, w, h); f(x, w, h); t.needsUpdate = true; }; return t;
};
const haloTex = memo('halo', () => canvasTex(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.42)'); g.addColorStop(.6, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }));
export const halo = (c, s, p, o = .6) => { const h = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false })); h.scale.setScalar(s); h.position.set(...p); return h; };
export const pool = (c, w, d, p, o = .5) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: haloTex, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(...p); return m; };
export const plane = (w, h, m, p, rot) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); if (p) o.position.set(...p); if (rot) o.rotation.set(...rot); return o; };
export const texMat = (t, o = {}) => new T.MeshBasicMaterial({ map: t, transparent: true, ...o });

/* ---------------- characters ---------------- */
export const KINDS = ['cat', 'bunny', 'bear', 'frog', 'duck', 'fox', 'mushroom', 'ghost'];
export const COLORS = { cat: ['#8d7bd8', '#f4a259', '#4c4668', '#f5e3d0'], bunny: ['#fbd3dc', '#f7f0e6', '#b9a6e8', '#9ad0d8'], bear: ['#c98a5e', '#f1d9b5', '#7d8fd0', '#e8859a'], frog: ['#7cc47f', '#58b7a6', '#f2c14e', '#e58fb0'], duck: ['#ffd45e', '#fdf3df', '#8fc7e8', '#f59d8c'], fox: ['#ee8147', '#b8c0dc', '#d65a6e', '#6f7bc4'], mushroom: ['#e4566b', '#7a6ad8', '#f0a63c', '#58b0a0'], ghost: ['#f4f1ff', '#cfe3ff', '#ffd9ea', '#c9f0dc'] };
export const HATS = ['none', 'headphones', 'beanie', 'beret', 'party', 'cowboy', 'crown', 'witch', 'bow', 'sprout', 'glasses'];
const BODY = [[0, 0], [.34, .01], [.5, .13], [.53, .36], [.485, .66], [.45, .9], [.33, 1.14], [.16, 1.235], [0, 1.25]];
const shade = (c, l) => '#' + new T.Color(c).offsetHSL(0, 0, l).getHexString();

export function hat(h) {
  const g = new T.Group(); g.position.y = 1.18;
  if (h === 'headphones') g.add(tor(.47, .05, '#3a3556', [0, -.36, 0], null, Math.PI), ...[-1, 1].map(s => grp(cyl(.17, .17, .14, '#ff8fa3', [s * .5, -.38, 0], [0, 0, Math.PI / 2]), cyl(.12, .12, .17, '#fff1d6', [s * .52, -.38, 0], [0, 0, Math.PI / 2]))));
  if (h === 'beanie') g.add(lathe([[.4, -.2], [.41, -.02], [.3, .2], [0, .3]], '#e4566b'), tor(.4, .075, '#fff1d6', [0, -.19, 0], [Math.PI / 2, 0, 0]), sph(.12, '#fff1d6', [0, .34, 0]));
  if (h === 'beret') g.add(sph(.42, '#d8465c', [.08, .02, 0], [1, .32, 1], [0, 0, -.18]), cap(.025, .06, '#d8465c', [.12, .17, 0]));
  if (h === 'party') { g.add(cone(.26, .56, '#6bc5d2', [0, .24, 0]), sph(.08, '#ffd45e', [0, .54, 0])); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = .04 + i * .055; g.add(sph(.035, i % 2 ? '#ff8fa3' : '#fff1d6', [Math.cos(a) * (.255 - y * .46), y, Math.sin(a) * (.255 - y * .46)])); } }
  if (h === 'cowboy') g.add(cyl(.6, .6, .05, '#a8683c', [0, -.06, 0], [.04, 0, 0]), lathe([[.36, -.05], [.33, .22], [.24, .32], [0, .26]], '#a8683c'), tor(.35, .035, '#5a3322', [0, .02, 0], [Math.PI / 2, 0, 0]));
  if (h === 'crown') { g.add(cyl(.31, .28, .14, gold(), [0, .0, 0])); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.add(cone(.08, .2, gold(), [Math.cos(a) * .27, .15, Math.sin(a) * .27]), sph(.04, i % 2 ? '#e4566b' : '#6bc5d2', [Math.cos(a) * .27, .27, Math.sin(a) * .27])); } }
  if (h === 'witch') g.add(cyl(.62, .62, .05, '#4a3b7c', [0, -.08, 0]), (() => { const q = grp(cone(.38, .82, '#4a3b7c', [0, .37, 0]), tor(.352, .048, '#f0b44c', [0, .045, 0], [Math.PI / 2, 0, 0])); q.position.y = -.07; q.rotation.z = -.12; return q; })());
  if (h === 'bow') g.add(...[-1, 1].map(s => sph(.16, '#ff7d97', [s * .15 + .16, .02, .12], [1, .72, .5], [0, 0, s * .4])), sph(.075, '#e4566b', [.16, .02, .17]));
  if (h === 'sprout') g.add(cap(.022, .16, '#5fa463', [0, .12, 0]), ...[-1, 1].map(s => sph(.12, '#8ed08a', [s * .11, .23, 0], [1, .35, .6], [0, 0, s * .45])));
  if (h === 'glasses') g.add(...[-1, 1].map(s => grp(box(.28, .2, .05, '#fff8ea', [s * .17, -.31, .47], [-.06, s * .22, 0], .05), box(.2, .125, .06, s < 0 ? glow('#e2495f', .7) : glow('#3fa7d6', .7), [s * .17, -.31, .475], [-.06, s * .22, 0], .04))), box(.1, .04, .04, '#fff8ea', [0, -.29, .49], null, .02));
  return g;
}

export function buddy({ kind = 'cat', color, hat: hh = 'none' } = {}) {
  const c = color || COLORS[kind]?.[0] || '#6b4a78', d = shade(c, -.1), l = shade(c, .13), pale = '#fff3e2', b = new T.Group(), head = new T.Group(), g = grp(b); b.add(head);
  const cream = kind === 'mushroom' ? '#fbe8d0' : c;
  b.add(lathe(BODY, kind === 'ghost' ? mat(c, { emissive: c, emissiveIntensity: .16 }) : cream));
  let ey = .86, ez = .425, ex = .17;
  if (!['ghost', 'mushroom', 'firefly'].includes(kind)) b.add(sph(.36, kind === 'cat' && c === '#4c4668' ? '#6d668c' : l, [0, .34, .2], [1, .95, .98]));
  const ears = [];
  for (const s of [-1, 1]) {
    if (kind === 'cat' || kind === 'fox') { const e = grp(cone(.17, kind === 'fox' ? .4 : .32, c, [0, .12, 0], null, 24), cone(.1, kind === 'fox' ? .26 : .2, '#ffb3c0', [0, .1, .075], [.06, 0, 0], 24)); e.position.set(s * .27, 1.1, 0); e.rotation.z = -s * .28; ears.push(e); }
    if (kind === 'bunny') { const e = grp(cap(.105, .46, c, [0, .3, 0]), cap(.055, .36, '#ffb3c0', [0, .3, .066])); e.position.set(s * .17, 1.12, 0); e.rotation.z = -s * .16; ears.push(e); }
    if (kind === 'bear') { const e = grp(sph(.155, c, [0, 0, 0], [1, 1, .7]), sph(.09, '#ffc9b0', [0, 0, .08], [1, 1, .6])); e.position.set(s * .32, 1.12, 0); ears.push(e); }
    if (kind === 'frog') { const e = grp(sph(.18, c)); e.position.set(s * .23, 1.13, .1); ears.push(e); }
    if (kind === 'firefly') { const e = grp(tube([[0, 0, 0], [s * .08, .2, .02], [s * .2, .33, .06]], .02, '#3b2745'), sph(.055, glow('#ffe58a', 2), [s * .2, .34, .06])); e.position.set(s * .1, 1.2, .05); ears.push(e); }
  }
  ears.forEach(e => head.add(e));
  if (kind === 'frog') { ey = 1.17; ez = .25; ex = .23; }
  if (kind === 'fox') head.add(...[-1, 1].map(s => sph(.2, pale, [s * .2, .7, .3], [1, .8, .62])), sph(.055, '#3a2a3c', [0, .77, .47]));
  if (kind === 'bear') head.add(sph(.15, '#ffe5cb', [0, .74, .4], [1.1, .8, .6]), sph(.05, '#4a2f33', [0, .79, .5], [1.2, .8, .8]));
  if (kind === 'duck') head.add(sph(.15, '#f2853f', [0, .74, .46], [1.15, .42, .9]), tube([[0, 1.2, 0], [.03, 1.36, -.02], [.12, 1.4, 0]], .035, c));
  if (kind === 'cat') head.add(sph(.032, '#ff8fa3', [0, .785, .465], [1.3, .85, .7]));
  if (kind === 'bunny') head.add(sph(.032, '#e8738b', [0, .785, .465], [1.3, .85, .7]));
  if (kind === 'mushroom') { head.add(lathe([[0, .52], [.36, .46], [.64, .2], [.7, .02], [.58, -.05], [.3, 0], [0, .02]], c, [0, .98, 0])); [[0, .43, .3, .12], [.42, .25, .34, .1], [-.42, .26, .3, .11], [.2, .3, -.44, .12], [-.36, .3, -.34, .1], [.52, .2, -.12, .09]].forEach(q => head.add(sph(q[3], '#fff6e6', [q[0], .98 + q[1], q[2]], [1, .55, 1]))); ey = .72; }
  // face
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = grp(sph(.078, mat('#231a33', { roughness: .18 }), null, [.92, 1.12, .55]), sph(.026, glow('#ffffff', 1), [.022, .034, .037]), sph(.012, glow('#ffffff', .8), [-.022, -.024, .042])); e.position.set(s * ex, ey, ez); e.rotation.y = s * .3; eyes.push(e); head.add(e);
    head.add(sph(.075, mat('#ff8fa3', { transparent: false, roughness: .9 }), [s * .3, (kind === 'frog' ? .88 : ey) - .13, kind === 'mushroom' ? .33 : .335], [1, .62, .3], [0, s * .72, 0]));
  }
  if (kind !== 'duck') { const wide = kind === 'frog'; const mo = tor(wide ? .13 : .042, .013, '#3a2238', [0, wide ? .87 : ey - .125, wide ? .462 : kind === 'mushroom' ? .492 : .478], [wide ? -.1 : 0, 0, Math.PI], Math.PI); if (kind === 'bear') mo.position.set(0, .725, .49); if (kind === 'fox') mo.position.set(0, .7, .455); head.add(mo); }
  const arms = [-1, 1].map(s => { const a = grp(cap(.09, .17, kind === 'mushroom' ? cream : c, [0, -.13, 0])); a.position.set(s * .47, .62, .06); a.rotation.z = s * .5; b.add(a); return a; });
  if (kind !== 'ghost') [-1, 1].forEach(s => b.add(sph(.14, kind === 'duck' ? '#f2853f' : d, [s * .22, .055, .2], [1, .6, 1.3])));
  else for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.add(sph(.145, mat(c, { emissive: c, emissiveIntensity: .16 }), [Math.cos(a) * .37, .05, Math.sin(a) * .37])); }
  let tail;
  if (kind === 'cat') { tail = tube([[0, .2, -.42], [.1, .24, -.72], [.36, .42, -.8], [.42, .7, -.72]], .065, c); b.add(tail); }
  if (kind === 'fox') { tail = grp(sph(.2, c, [.05, .28, -.66], [.8, .8, 1.5], [-.5, .2, 0]), sph(.14, pale, [.09, .46, -.9], [.8, .8, 1.1], [-.6, .2, 0])); b.add(tail); }
  if (kind === 'bunny' || kind === 'bear') { tail = sph(.13, kind === 'bunny' ? pale : c, [0, .26, -.52]); b.add(tail); }
  let wings, bulb;
  if (kind === 'firefly') {
    bulb = sph(.48, glow('#ffd860', 1.15), [0, .3, 0], [1.17, .72, 1.16]); b.add(bulb, halo('#ffd860', 2.6, [0, .3, .1], .5));
    b.add(sph(.4, '#d8465c', [0, .68, 0], [1.14, .4, 1.08]), ...[0, 1].map(i => sph(.032, gold(), [0, .74 - i * .11, .445 + i * .02])));
    wings = [-1, 1].map(s => { const w = grp(sph(.36, glass('#dff2ff', .5), [s * .34, .1, 0], [1, .52, .1], [0, 0, s * .5])); w.position.set(s * .26, .78, -.32); b.add(w); return w; });
    head.add(cyl(.27, .3, .2, '#d8465c', [0, 1.27, 0]), tor(.295, .032, gold(), [0, 1.2, 0], [Math.PI / 2, 0, 0]), sph(.05, gold(), [0, 1.29, .28]));
  }
  if (hh !== 'none') { const H = hat(hh); if (kind === 'mushroom' && !['glasses', 'headphones'].includes(hh)) H.position.y = 1.5; if (kind === 'mushroom' && hh === 'glasses') H.position.y = 1.03; if (kind === 'frog' && hh !== 'glasses' && hh !== 'headphones') { H.position.y = 1.24; H.scale.setScalar(.72); H.position.z = -.08; } if (kind === 'frog' && hh === 'glasses') { H.position.set(0, 1.48, -.17); } if (['cat', 'fox', 'bear'].includes(kind) && ['beanie', 'cowboy', 'witch', 'beret'].includes(hh)) { ears.forEach(e => { e.position.y -= .14; e.position.x *= 1.35; e.rotation.z *= 2; }); } if (kind === 'bunny' && ['cowboy', 'witch', 'beanie', 'beret'].includes(hh)) ears.forEach(e => { e.position.y -= .16; e.position.x *= 2.1; e.rotation.z *= 6; }); head.add(H); }
  const ph = rnd() * 9; let bl = 2 + rnd() * 3;
  g.userData = { b, head, tail, arms, eyes, ears, wings, bulb, kind, tick(t) {
    const q = t + ph, br = Math.sin(q * 1.9) * .014; b.scale.set(1 - br, 1 + br, 1 - br); head.rotation.z = Math.sin(q * .7) * .03;
    if (q > bl) { const k = q - bl; eyes.forEach(e => e.scale.y = k < .16 ? Math.max(.08, Math.abs(k - .08) / .08) : 1); if (k > .16) bl = q + 1.8 + (Math.sin(q * 77) + 1) * 2.4; }
    ears.forEach((e, i) => e.rotation.x = Math.sin(q * 1.3 + i) * .03); if (wings) wings.forEach((w, i) => w.rotation.y = Math.sin(t * 26) * .35 * (i ? 1 : -1)); if (bulb) bulb.material.emissiveIntensity = 1.12 + Math.sin(t * 2.4) * .16;
  } };
  return g;
}

/* ---------------- snacks: set(p) leaves the share p uneaten ---------------- */
export const SNACKS = ['popcorn', 'boba', 'donuts', 'dango', 'ramen', 'macarons'];
export function snack(kind) {
  const g = new T.Group(); let set = () => { };
  if (kind === 'popcorn') {
    const tx = memo('stripe', () => canvasTex(512, 64, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#fff4e0' : '#e4495f'; x.fillRect(i * 32, 0, 32, h); } }));
    const cup = M(new T.CylinderGeometry(.42, .31, .8, 40, 1, true), rim(new T.MeshStandardMaterial({ map: tx, roughness: .7, side: T.DoubleSide })), [0, .4, 0]); g.add(cup, cyl(.31, .31, .03, '#fff4e0', [0, .02, 0]), tor(.42, .028, '#fff4e0', [0, .8, 0], [Math.PI / 2, 0, 0]));
    const N = 90, geo = memo('kern', () => { const G = new T.SphereGeometry(.09, 20, 16), p = G.attributes.position; for (let i = 0; i < p.count; i++) { const v = new T.Vector3().fromBufferAttribute(p, i), n = 1 + .3 * Math.sin(v.x * 34 + 1) * Math.sin(v.y * 32) * Math.sin(v.z * 33 + 2) + .07 * Math.sin(v.x * 40 + v.z * 30); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); } G.computeVertexNormals(); return G; });
    const im = new T.InstancedMesh(geo, rim(new T.MeshStandardMaterial({ roughness: .85, emissive: '#ffdca0', emissiveIntensity: .13 })), N), o = new T.Object3D(); im.castShadow = true;
    const sp = Array.from({ length: N }, (_, i) => { const a = i * 2.39996, L = i / 30 | 0, r = Math.sqrt((i % 30) / 30) * [.23, .28, .37][L]; return [Math.cos(a) * r, .16 + L * .3 + (1 - r / .4) * (L === 2 ? .3 : .1), Math.sin(a) * r, a]; });
    sp.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(q[3], q[3] * 2, 0); o.scale.setScalar(.85 + (i % 5) * .08); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new T.Color(['#fff6df', '#ffe9b0', '#fffaf0', '#ffdf94'][i % 4])); }); g.add(im);
    set = p => { im.count = Math.round(p * N); };
  }
  if (kind === 'boba') {
    g.add(cyl(.33, .25, .8, glass('#ffffff', .24), [0, .4, 0]), lathe([[.35, .8], [.33, .9], [.2, 1], [0, 1.03]], glass('#ffffff', .35)), cyl(.045, .045, 1.25, '#ff8fa3', [.06, .78, 0], [0, 0, -.13]), tor(.34, .022, '#fff4e0', [0, .8, 0], [Math.PI / 2, 0, 0]));
    const tea = cyl(.3, .245, .7, '#d9a273', [0, .38, 0]); tea.geometry = tea.geometry.clone().translate(0, .35, 0); tea.position.y = .03; const pearls = grp(...Array.from({ length: 16 }, (_, i) => sph(.05, mat('#3a2230', { roughness: .25 }), [Math.cos(i * 2.4) * (.1 + i % 3 * .075), .08 + (i / 6 | 0) * .085, Math.sin(i * 2.4) * (.1 + i % 3 * .075)]))); const foam = cyl(.3, .3, .06, '#fbe6cc'); g.add(tea, pearls, foam, sph(.05, '#231a33', [-.09, .42, .27], .6), sph(.05, '#231a33', [.09, .42, .27], .6));
    set = p => { tea.scale.y = Math.max(.02, p); foam.position.y = .03 + .7 * Math.max(.02, p); foam.scale.setScalar(.84 + .14 * p); foam.visible = p > .02; pearls.children.forEach((c, i) => c.visible = i < Math.ceil(p * 26)); pearls.children.forEach(c => c.visible &&= true); };
  }
  if (kind === 'donuts') {
    g.add(cyl(.5, .42, .06, '#fff4e0', [0, .03, 0])); const cs = ['#ff9fb4', '#7a4a3a', '#a8dcd1', '#fff1d6', '#c5a6f0', '#ffd45e'], D = cs.map((c, i) => { const q = grp(tor(.22, .115, '#e2a45e', null, [Math.PI / 2, 0, 0]), M(memo('ic', () => new T.TorusGeometry(.22, .118, 12, 40)), c, [0, .025, 0], [Math.PI / 2, 0, 0], [1, 1, .82]), ...Array.from({ length: 9 }, (_, j) => cap(.012, .035, ['#fff', '#ffd45e', '#6bc5d2', '#e4566b'][j % 4], [Math.cos(j * .7) * (.18 + j % 3 * .04), .13, Math.sin(j * .7) * (.18 + j % 3 * .04)], [Math.PI / 2, 0, j]))); q.position.set([-.2, .2, 0, -.1, .1, 0][i], [.16, .16, .16, .37, .37, .58][i], [.1, .12, -.22, .06, -.04, .0][i]); q.rotation.set((i % 3 - 1) * .1, i, (i % 2 - .5) * .12); g.add(q); return q; });
    set = p => D.forEach((d, i) => { d.visible = i < Math.ceil(p * 6); });
  }
  if (kind === 'dango') {
    g.add(box(1, .07, .62, '#6b4a78', [0, .035, 0], null, .035)); const S = []; for (let k = 0; k < 3; k++) { const s = new T.Group(); s.add(cyl(.018, .018, .95, '#d9b27c', [0, 0, 0], [0, 0, Math.PI / 2], 8)); ['#ffb3c4', '#fff6e6', '#a9d99a'].forEach((c, i) => { const b = sph(.135, c, [-.26 + i * .25, 0, 0]); s.add(b); S.push(b); }); s.position.set(0, .21, -.18 + k * .19); s.rotation.y = .06 * (k - 1); g.add(s); }
    S.reverse(); set = p => S.forEach((b, i) => b.visible = i >= 9 - Math.ceil(p * 9));
  }
  if (kind === 'ramen') {
    g.add(lathe([[0, .03], [.2, .03], [.42, .2], [.52, .5], [.55, .52], [.5, .5], [.4, .24], [0, .1]], mat('#e4495f', { side: T.DoubleSide })), tor(.53, .02, '#fff4e0', [0, .51, 0], [Math.PI / 2, 0, 0]), ...[0, 1].map(i => cyl(.018, .014, 1.05, '#5a3322', [.34, .62, .08 + i * .07], [.1, 0, -1.05], 8)));
    const s = grp(cyl(.49, .49, .02, '#e8a657'), ...Array.from({ length: 7 }, (_, i) => tor(.1 + i * .045, .026, '#ffe6a6', [-.05, .03, .02], [Math.PI / 2 + .06 * (i % 3 - 1), 0, 0])), sph(.14, '#fffaf0', [.17, .05, .2], [1, .6, 1.2]), sph(.08, '#ffab3d', [.17, .105, .21], [1, .5, 1.1]), cyl(.12, .12, .03, '#ffc6d2', [-.24, .07, .18]), box(.02, .3, .24, '#2f4a3c', [-.16, .18, -.3], [.1, .3, 0], .01), ...Array.from({ length: 8 }, (_, i) => tor(.025, .012, '#7cc47f', [.06 + Math.sin(i * 5) * .24, .07, Math.cos(i * 3) * .2 - .06], [Math.PI / 2, 0, 0]))); g.add(s); const st = [0, 1, 2].map(i => halo('#ffffff', .5, [0, .9, 0], .1)); st.forEach(h => g.add(h));
    set = p => { s.position.y = .16 + .29 * p; const k = .62 + .36 * p; s.scale.set(k, 1, k); s.children.forEach((c, i) => c.visible = i === 0 ? p > .02 : i / s.children.length < p * 1.05); }; g.userData.tick = t => st.forEach((h, i) => { const u = (t * .22 + i / 3) % 1; h.position.set(Math.sin(u * 5 + i) * .1, .6 + u * .8, 0); h.material.opacity = .13 * Math.sin(u * Math.PI); });
  }
  if (kind === 'macarons') {
    g.add(cyl(.46, .3, .05, '#fff4e0', [0, .34, 0]), cyl(.06, .1, .32, '#fff4e0', [0, .17, 0]), cyl(.24, .26, .05, '#fff4e0', [0, .025, 0])); const cs = ['#ff9fb4', '#a8dcd1', '#ffd98c', '#c5a6f0', '#f7b79a', '#b9d98c', '#ffb3c4', '#9ac7ef'], D = cs.map((c, i) => { const q = grp(sph(.14, c, [0, .055, 0], [1, .5, 1]), sph(.14, c, [0, -.055, 0], [1, .5, 1]), cyl(.125, .125, .06, '#fff6e6')); const L = i < 5 ? 0 : i < 7 ? 1 : 2, a = i * 1.257; q.position.set(L === 0 ? Math.cos(a) * .27 : L === 1 ? (i - 5.5) * .27 : 0, .48 + L * .2, L === 0 ? Math.sin(a) * .27 : 0); g.add(q); return q; });
    set = p => D.forEach((d, i) => d.visible = i < Math.ceil(p * 8));
  }
  g.userData.set = p => { set(clamp(p)); }; g.userData.set(1); return g;
}

/* ---------------- shared scenery ---------------- */
export const puff = (c, n = 6, s = 1) => grp(...Array.from({ length: n }, (_, i) => { const u = i / (n - 1), q = s * (.34 + Math.sin(u * Math.PI) * .52 + (i % 2) * .08); return sph(.5, c, [(u - .5) * 2.9 * s * n / 6, q * .5 - .2 * s, Math.cos(i * 5) * .12], q * 1.25); }));
export const tree = (c = '#3f7f74', h = 2) => grp(cyl(.09, .13, h * .6, '#6b4a4f', [0, h * .3, 0]), sph(.7, c, [0, h * .8, 0], [1, .95, 1]), sph(.5, shade(c, .05), [.42, h * .68, .16]), sph(.48, shade(c, -.03), [-.44, h * .7, .1]), sph(.4, shade(c, .08), [.05, h * 1.05, .2]));
export const plant = (c = '#5fae7d') => grp(lathe([[0, 0], [.2, 0], [.26, .3], [.28, .34], [0, .33]], '#f0a27c'), ...Array.from({ length: 9 }, (_, i) => { const a = i * 2.4; return sph(.24, i % 2 ? c : shade(c, -.06), [Math.cos(a) * .2, .62 + (i % 3) * .16, Math.sin(a) * .2], [.32, 1, .16], [Math.sin(a) * .5, -a, -Math.cos(a) * .55]); }));
export const lampPost = () => grp(cyl(.12, .16, .2, '#332d57', [0, .1, 0]), cyl(.05, .07, 3, '#332d57', [0, 1.6, 0]), sph(.24, glow('#ffd591', 2.1), [0, 3.28, 0]), cone(.32, .22, '#332d57', [0, 3.56, 0]), halo('#ffbe6b', 3.6, [0, 3.28, .1], .5));
export const bulbs = (pts, cs = ['#ffd591'], r = .06) => { const im = new T.InstancedMesh(memo('bb' + r, () => new T.SphereGeometry(r, 12, 10)), new T.MeshBasicMaterial({ toneMapped: false }), pts.length), o = new T.Object3D(); pts.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new T.Color(cs[i % cs.length])); }); im.userData.cs = cs; return im; };
export const garland = (a, b, sag = .5, n = 12, cs = ['#ffd591', '#ff9fb4', '#9fdfd4']) => { const f = u => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * sag, lerp(a[2], b[2], u)]; return grp(tube([0, .25, .5, .75, 1].map(f), .012, '#2b2750'), bulbs(Array.from({ length: n }, (_, i) => { const p = f((i + .5) / n); p[1] -= .08; return p; }), cs, .07)); };
export const curtain = (w, h, c, waves = 7, dep = .14) => { const G = new T.PlaneGeometry(w, h, waves * 10, 12), p = G.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin((x / w + .5) * waves * 6.283) * dep * (1.1 - .25 * (y / h + .5))); } G.computeVertexNormals(); const o = M(G, mat(c, { side: T.DoubleSide, roughness: .85 })); return o; };
export function skyDome(top, mid, low, r = 90) { return new T.Mesh(new T.SphereGeometry(r, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(top) }, b: { value: new T.Color(mid) }, c: { value: new T.Color(low) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;void main(){float h=clamp(p.y*3.2+.12,0.,1.);vec3 k=mix(c,b,smoothstep(0.,.4,h));k=mix(k,a,smoothstep(.3,1.,h));gl_FragColor=vec4(k,1.);}' })); }
export function stars(n = 260, r = 60, spread = 1.1, y0 = 3) { const p = [], s = []; for (let i = 0; i < n; i++) { const a = (rnd() - .5) * spread; p.push(Math.sin(a) * r, y0 + rnd() * 26, -Math.cos(a) * r); s.push(rnd()); } const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('s', new T.Float32BufferAttribute(s, 1)); const m = new T.Points(G, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'attribute float s;uniform float t,k;varying float v;void main(){v=.45+.55*sin(t*(.6+s*2.)+s*50.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=(1.6+s*s*4.2)*k;}', fragmentShader: 'varying float v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.95,.86,smoothstep(.5,.08,d)*v);}' })); m.userData.tick = t => m.material.uniforms.t.value = t; return m; }
export const moon = (r = 2.4, face = true) => { const g = grp(sph(1, glow('#ffe9c4', .95), null, r)); [[-.3, .35, .16], [.42, .12, .11], [-.1, -.5, .13], [.3, .6, .08], [-.62, -.12, .09]].forEach(q => { const n = new T.Vector3(q[0], q[1], Math.sqrt(Math.max(0, 1 - q[0] * q[0] - q[1] * q[1]))), o = sph(q[2] * r, glow('#f3cf9d', .85), n.clone().multiplyScalar(r * .985).toArray(), [1, 1, .14]); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n); g.add(o); }); g.add(halo('#ffd9a0', r * 5.4, [0, 0, -r], .34)); return g; };
// flat paper-cut skyline: the 2.5D backdrop layer
export function skyline(w, h, c, lit, seed = 1, dens = .4) { let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const t = canvasTex(2048, 512, (x, W, H) => { let X = 0; while (X < W) { const bw = 70 + R() * 130, bh = H * (.3 + R() * .6), y = H - bh; x.fillStyle = c; const k = R(); x.beginPath(); if (k < .25) { x.moveTo(X, H); x.lineTo(X, y); x.lineTo(X + bw / 2, y - 40); x.lineTo(X + bw, y); x.lineTo(X + bw, H); } else x.roundRect(X, y, bw, bh + 30, [k < .6 ? 18 : 4, k < .8 ? 18 : 4, 0, 0]); x.fill(); if (k > .7) { x.fillRect(X + bw * .3, y - 26, 16, 30); x.fillRect(X + bw * .3 + 5, y - 48, 4, 24); } for (let wy = y + 22; wy < H - 20; wy += 30) for (let wx = X + 14; wx < X + bw - 20; wx += 25) if (R() < dens) { x.fillStyle = lit[(R() * lit.length) | 0]; x.globalAlpha = .55 + R() * .45; x.beginPath(); x.roundRect(wx, wy, 12, 16, 3); x.fill(); x.globalAlpha = 1; x.fillStyle = c; } X += bw - 2; } }); return plane(w, h, new T.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false })); }
