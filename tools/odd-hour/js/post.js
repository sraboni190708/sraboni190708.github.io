// A small bloom made for this scene: one multisampled render, a quarter-size glow, one composite. Far cheaper than a full effect chain.
import { T } from './kit.js?v=12250846';
const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
export function makePost(r) {
  const o = { type: T.HalfFloatType }, main = new T.WebGLRenderTarget(4, 4, { ...o, samples: 4 }), rt = k => new T.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }), a = rt(), b = rt(), c = rt(), d = rt();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; const V = () => ({ value: new T.Vector2() }), X = () => ({ value: null });
  const bright = pass('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;c=min(c*.25,vec3(4.));float l=dot(c,vec3(.3,.59,.11));gl_FragColor=vec4(c*smoothstep(.72,1.2,l),1.);}', { t: X(), p: V() });
  const blur = pass('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316;c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: X(), p: V() });
  const out = pass('varying vec2 v;uniform sampler2D t,g,h;void main(){vec3 c=texture2D(t,v).rgb+texture2D(g,v).rgb*.3+texture2D(h,v).rgb*.36;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { t: X(), g: X(), h: X() });
  const draw = (m, to) => { quad.material = m; r.setRenderTarget(to); r.render(quad, cam); };
  const soft = (x, y, n = 1) => { for (let i = 0; i < n; i++) { blur.uniforms.t.value = x.texture; blur.uniforms.p.value.set((1 + i) / x.width, 0); draw(blur, y); blur.uniforms.t.value = y.texture; blur.uniforms.p.value.set(0, (1 + i) / x.height); draw(blur, x); } };
  return { size(w, h) { main.setSize(w, h); [a, b].forEach(q => q.setSize(w >> 2, h >> 2)); [c, d].forEach(q => q.setSize(w >> 4, h >> 4)); },
    render(scene, camera) { const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; r.setRenderTarget(main); r.render(scene, camera); const su = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1 / main.width, 1 / main.height); draw(bright, a); soft(a, b, 2); blur.uniforms.t.value = a.texture; blur.uniforms.p.value.set(1 / a.width, 0); draw(blur, c); soft(c, d, 3); r.toneMapping = tm; Object.assign(out.uniforms.t, { value: main.texture }); out.uniforms.g.value = a.texture; out.uniforms.h.value = c.texture; draw(out, null); r.shadowMap.autoUpdate = su; } };
}
