// The mood: a small glow, soft edges, a gentle vignette, and darkness that a struck match can push back.
import { T } from './kit.js?v=12251340';
const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', pass = (fs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
export function makePost(r) {
  const o = { type: T.HalfFloatType }, main = new T.WebGLRenderTarget(4, 4, { ...o, samples: 4 }), rt = () => new T.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }), a = rt(), b = rt(), c = rt(), d = rt(), e = rt(), f = rt(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; const V = () => ({ value: new T.Vector2() }), X = () => ({ value: null });
  const bright = pass('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;c=min(c*.25,vec3(4.));float l=dot(c,vec3(.3,.59,.11));gl_FragColor=vec4(c*smoothstep(.85,1.4,l),1.);}', { t: X(), p: V() });
  const blur = pass('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316;c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: X(), p: V() });
  const out = pass(`varying vec2 v;uniform sampler2D t,g,h,k;uniform vec2 foc,mp;uniform float vig,soft,dark,lit,asp;uniform vec3 tint;
void main(){vec2 q=(v-foc)*vec2(max(1.,asp*.8),max(1.,.62/asp));float e=smoothstep(.44,.95,length(q))*soft;vec3 c=texture2D(t,v).rgb;
c=mix(c,texture2D(k,v).rgb,e);
c+=texture2D(g,v).rgb*.26+texture2D(h,v).rgb*.36;float w=smoothstep(.34,.98,length(q))*vig;c=mix(c,c*tint,w);
if(dark>.001){float m=length((v-mp)*vec2(asp,1.));float gl=lit*(.62*exp(-m*m*9.)+.3*exp(-m*m*1.6));vec3 n=c*vec3(.06,.07,.13);c=mix(c,n+c*vec3(1.12,.8,.5)*gl,dark);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
float gr=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor.rgb+=(gr-.5)*.014;}`, { t: X(), g: X(), h: X(), k: X(), foc: { value: new T.Vector2(.5, .5) }, mp: V(), vig: { value: .8 }, soft: { value: 1 }, dark: { value: 0 }, lit: { value: 0 }, asp: { value: 1 }, tint: { value: new T.Color('#402050') } });
  const small = pass('varying vec2 v;uniform sampler2D t;uniform vec2 p;void main(){gl_FragColor=(texture2D(t,v+p)+texture2D(t,v-p)+texture2D(t,v+vec2(p.x,-p.y))+texture2D(t,v+vec2(-p.x,p.y)))*.25;}', { t: X(), p: V() });
  const draw = (m, to) => { quad.material = m; r.setRenderTarget(to); r.render(quad, cam); }, sm = (x, y, n) => { for (let i = 0; i < n; i++) { blur.uniforms.t.value = x.texture; blur.uniforms.p.value.set((1 + i) / x.width, 0); draw(blur, y); blur.uniforms.t.value = y.texture; blur.uniforms.p.value.set(0, (1 + i) / x.height); draw(blur, x); } };
  return { u: out.uniforms, size(w, h) { main.setSize(w, h); [a, b, e, f].forEach(q => q.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))); [c, d].forEach(q => q.setSize(Math.max(1, w >> 4), Math.max(1, h >> 4))); out.uniforms.asp.value = w / h; },
    warm(fn) { const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; r.setRenderTarget(main); fn(); r.setRenderTarget(null); r.toneMapping = tm; },
    render(fn) { const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; r.setRenderTarget(main); fn(); bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1 / main.width, 1 / main.height); draw(bright, a); sm(a, b, 1); small.uniforms.t.value = main.texture; small.uniforms.p.value.set(1 / main.width, 1 / main.height); draw(small, e); sm(e, f, 1); blur.uniforms.t.value = a.texture; blur.uniforms.p.value.set(1 / a.width, 0); draw(blur, c); sm(c, d, 2); r.toneMapping = tm; const u = out.uniforms; u.t.value = main.texture; u.g.value = a.texture; u.h.value = c.texture; u.k.value = e.texture; draw(out, null); } };
}
