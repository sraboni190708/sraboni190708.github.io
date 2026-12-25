// Quiet sounds made on the spot from filtered noise, so there is nothing to download.
let ctx, out, keysOut, soft = .5;
const rnd = (a, b) => a + Math.random() * (b - a);
function noise(sec = 6, brown = 0) { const b = ctx.createBuffer(2, ctx.sampleRate * sec, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w; } const f = Math.min(4000, d.length >> 2); for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[d.length - f + i] * (1 - t); } } const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = Math.max(0, sec - 4000 / ctx.sampleRate); return s; }
const filt = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
function lfo(param, f, depth) { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = f; o.connect(g).connect(param); o.start(); return o; }
const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n; };

// Brown noise with the edges taken off: long, wide, no thumps. `soft` sets how deep it sits.
const brownHz = () => 1500 * Math.pow(.085, soft);
const live = {};
const MAKE = {
  brown(bus) { const a = noise(21, 1), b = noise(17, 1), hp = filt('highpass', 28), l1 = filt('lowpass', brownHz(), .5), l2 = filt('lowpass', brownHz() * 1.4, .5), g = gain(.95), g2 = gain(.45); chain(a, hp, l1, l2, g, bus); chain(b, g2, hp); a.start(); b.start(); const parts = [a, b, lfo(g.gain, .037, .05)]; parts.tune = () => { l1.frequency.setTargetAtTime(brownHz(), ctx.currentTime, .15); l2.frequency.setTargetAtTime(brownHz() * 1.4, ctx.currentTime, .15); g.gain.setTargetAtTime(.75 + soft * .55, ctx.currentTime, .15); }; parts.tune(); return parts; },
  deep(bus) { const a = noise(13, 1), l = filt('lowpass', 210, .8), g = gain(.7); chain(a, l, g, bus); a.start(); let on = true; const go = () => { if (!on) return; let t = ctx.currentTime + .05; const n = 2 + (Math.random() * 5 | 0), p = ctx.createStereoPanner(); p.pan.value = rnd(-.7, .7); p.connect(bus); for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), v = gain(0), f = rnd(260, 620); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + .09); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.03, t + .02); v.gain.exponentialRampToValueAtTime(.0001, t + .11); chain(o, v, p); o.start(t); o.stop(t + .13); t += rnd(.06, .2); } setTimeout(go, rnd(2500, 8000)); }; setTimeout(go, 1200); return [a, lfo(l.frequency, .05, 70), lfo(g.gain, .08, .16), { stop() { on = false; } }]; },
  hum(bus) { const a = noise(11, 1); chain(a, filt('lowpass', 170), gain(.38), bus); a.start(); return [a, ...[55, 82.6, 110.3, 164.5].map((f, i) => { const o = ctx.createOscillator(), g = gain([.085, .05, .032, .014][i]); o.type = 'sine'; o.frequency.value = f; chain(o, g, bus); o.start(); const l = lfo(g.gain, .05 + i * .023, [.03, .02, .016, .008][i]); return { stop() { o.stop(); l.stop(); } }; })]; },
  rain(bus) { const a = noise(6), b = noise(7, 1), h = filt('highpass', 900), l = filt('lowpass', 6500), g = gain(.075); chain(a, h, l, g, bus); chain(b, filt('lowpass', 420), gain(.3), bus); a.start(); b.start(); const t = drip(bus, 1500, 3200, .02, 60, 260); return [a, b, t]; },
  waves(bus) { const a = noise(8), g = gain(.09), l = filt('lowpass', 900), b = noise(8, 1), g2 = gain(.22); chain(a, l, g, bus); chain(b, filt('lowpass', 260), g2, bus); a.start(); b.start(); return [a, b, lfo(g.gain, .085, .075), lfo(l.frequency, .085, 560), lfo(g2.gain, .061, .1)]; },
  wind(bus) { const a = noise(8, 1), f = filt('bandpass', 380, .55), g = gain(.42); chain(a, f, g, bus); a.start(); return [a, lfo(f.frequency, .07, 170), lfo(g.gain, .11, .2), lfo(g.gain, .043, .12)]; },
  fire(bus) { const a = noise(7, 1), g = gain(.34); chain(a, filt('lowpass', 300), g, bus); a.start(); return [a, lfo(g.gain, .3, .07), crackle(bus)]; },
  crickets(bus) {
    const a = noise(7, 1), dry = gain(1.25), wet = gain(.95), room = ctx.createConvolver(), srcs = []; let on = true;
    chain(a, filt('lowpass', 320), gain(.11), bus); a.start(); room.buffer = leaves(); chain(dry, filt('lowpass', 8500), bus); chain(room, filt('lowpass', 5200), wet, bus);
    // a few close by, and a whole field of them further off; two loops of different lengths, so it never quite repeats
    const near = [{ f: 4380, n: 4, rate: 29, per: .39, pan: -.55, v: .05 }, { f: 4690, n: 3, rate: 31, per: .47, pan: .62, v: .026 }, { f: 3080, n: 8, rate: 43, per: .68, pan: .2, v: .022 }];
    const far = Array.from({ length: 15 }, (_, i) => i % 6 ? { f: rnd(4000, 4950), n: 3 + (Math.random() * 2 | 0), rate: rnd(27, 32), per: rnd(.34, .56), pan: rnd(-.95, .95), v: rnd(.0025, .0075) } : { f: rnd(2950, 3650), n: 0, rate: rnd(44, 54), per: 0, pan: rnd(-.9, .9), v: rnd(.0012, .0024) });
    const put = (sec, list, d, w) => chorus(sec, list, () => on).then(b => { if (!b || !on) return; const s = ctx.createBufferSource(), g = gain(0); s.buffer = b; s.loop = true; g.gain.setTargetAtTime(1, ctx.currentTime, .6); s.connect(g); if (d) g.connect(dry); const send = gain(w); g.connect(send).connect(room); s.start(); srcs.push(s); });
    put(31, near, 1, .5); put(19, far, 1, 1);
    return [a, { stop() { on = false; srcs.forEach(s => s.stop()); } }];
  },
  birds(bus) { const a = noise(8, 1), f = filt('bandpass', 420, .5); chain(a, f, gain(.24), bus); a.start(); let on = true; const go = () => { if (!on) return; const p = ctx.createStereoPanner(); p.pan.value = rnd(-.8, .8); p.connect(bus); let t = ctx.currentTime + .05; const base = rnd(2300, 3900), n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = gain(0), d = rnd(.06, .14); o.frequency.setValueAtTime(base * rnd(.92, 1.1), t); o.frequency.exponentialRampToValueAtTime(base * rnd(1.05, 1.35), t + d * .5); o.frequency.exponentialRampToValueAtTime(base * rnd(.85, 1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.022, t + d * .3); g.gain.linearRampToValueAtTime(0, t + d); chain(o, g, p); o.start(t); o.stop(t + d + .02); t += d + rnd(.03, .16); } setTimeout(go, rnd(1800, 6500)); }; setTimeout(go, 900); return [a, lfo(f.frequency, .06, 140), { stop() { on = false; } }]; },
};
// A cricket is a wing scraped over a comb: quick rounded pulses that sag a little in pitch, a few to a chirp, on a steady beat.
// n pulses per chirp, `rate` pulses a second, one chirp every `per` seconds; n: 0 is one long trill.
async function chorus(sec, list, on) {
  const sr = ctx.sampleRate, N = Math.round(sec * sr), buf = ctx.createBuffer(2, N, sr), L = buf.getChannelData(0), R = buf.getChannelData(1);
  let since = performance.now(); const breathe = async () => { if (performance.now() - since > 8) { await new Promise(z => setTimeout(z)); since = performance.now(); } }; // never holds up the typing
  for (const c of list) {
    if (!on()) return null; const l = Math.cos((c.pan + 1) * Math.PI / 4) * c.v, r = Math.sin((c.pan + 1) * Math.PI / 4) * c.v, lag = Math.round(c.pan * .0003 * sr);
    const pulse = (t, amp, len) => { const n = Math.round(len * sr), at = Math.round(t * sr), f = c.f * rnd(.996, 1.004); let ph = rnd(0, 6.28), rough = 0; for (let i = 0; i < n; i++) { const x = i / n, e = Math.sin(Math.PI * Math.pow(x, .72)); ph += 6.28318 * f * (1.012 - .03 * x) / sr; rough += (Math.random() * 2 - 1 - rough) * .22; const y = (Math.sin(ph) + .07 * Math.sin(2 * ph) + .02 * Math.sin(3 * ph)) * e * e * amp * (1 + rough * .5), p = (at + i) % N; L[(p + Math.max(0, lag)) % N] += y * l; R[(p + Math.max(0, -lag)) % N] += y * r; } };
    const gap = 1 / c.rate, swell = rnd(0, 6.28);
    if (!c.n) { const n = Math.round(sec * c.rate); for (let i = 0; i < n; i++) { const t = i * sec / n; await breathe(); pulse(t, .55 + .45 * Math.sin(6.28318 * 2 * t / sec + swell), gap * .62); } }
    else { const n = Math.round(sec / c.per), step = sec / n; let left = 0, sung = 0; for (let i = 0; i < n; i++) { if (left <= 0) { left = 12 + Math.random() * 22 | 0; sung = 0; i += Math.round(rnd(1.2, 3.6) / step); if (i >= n) break; } left--; await breathe(); const t = i * step + rnd(-.012, .012) + .02, warm = Math.min(1, .45 + sung++ * .2) * rnd(.88, 1); for (let k = 0; k < c.n; k++) { const grouped = c.n > 6 && k > 1 ? (k > 4 ? .014 : .007) : 0; pulse(t + k * gap + grouped, warm * (.5 + .5 * Math.min(1, (k + 1) / 3)), gap * .6); } } }
  }
  return on() ? buf : null;
}
// open air with grass and leaves in it: a short soft scatter, not a hall
function leaves() { const n = Math.round(ctx.sampleRate * .42), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 6.5) * Math.min(1, i / 300); } return b; }
function drip(bus, lo, hi, v, a, b) { let on = true; const go = () => { if (!on) return; const o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner(), t = ctx.currentTime + .02; p.pan.value = rnd(-.9, .9); o.frequency.setValueAtTime(rnd(lo, hi), t); o.frequency.exponentialRampToValueAtTime(lo * .6, t + .05); g.gain.setValueAtTime(rnd(.2, 1) * v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .06); chain(o, g, p, bus); o.start(t); o.stop(t + .08); setTimeout(go, rnd(a, b)); }; go(); return { stop() { on = false; } }; }
function crackle(bus) { let on = true; const go = () => { if (!on) return; const s = noise(.05), g = gain(0), t = ctx.currentTime + .02; g.gain.setValueAtTime(rnd(.03, .2), t); g.gain.exponentialRampToValueAtTime(.0001, t + rnd(.008, .04)); s.loop = false; chain(s, filt('bandpass', rnd(900, 4200), 1.4), g, bus); s.start(t); setTimeout(go, Math.random() < .3 ? rnd(20, 80) : rnd(120, 900)); }; go(); return { stop() { on = false; } }; }

export const SOUNDS = { brown: 'Brown noise', rain: 'Rain', waves: 'Waves', wind: 'Soft wind', fire: 'Fireplace', crickets: 'Crickets', birds: 'Birdsong', deep: 'Under water', hum: 'Starship hum' };
function ready() { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const c = ctx.createDynamicsCompressor(); c.threshold.value = -9; c.ratio.value = 6; c.connect(ctx.destination); out = gain(.6); out.connect(c); keysOut = gain(.5); keysOut.connect(c); } if (ctx.state === 'suspended') ctx.resume(); }
// Give it the levels you want ({ rain: .4, brown: .7 }); it fades each layer to match.
export function mix(levels, master = .6) {
  ready(); out.gain.setTargetAtTime(master, ctx.currentTime, .1);
  for (const k in MAKE) { const v = (levels[k] || 0) * TRIM[k], t = ctx.currentTime; if (v && !live[k]) { const bus = gain(0); bus.connect(out); live[k] = { bus, parts: MAKE[k](bus) }; } if (!live[k]) continue; live[k].bus.gain.setTargetAtTime(v, t, v ? .5 : .25); if (!v) { const d = live[k]; delete live[k]; setTimeout(() => { d.parts.forEach(p => { try { p.stop(); } catch { } }); d.bus.disconnect(); }, 1600); } }
}
// evens out how loud each one feels
const TRIM = { brown: .8, rain: 1.9, waves: 1.9, wind: 1.7, fire: 1.9, crickets: 1.9, birds: 2.1, deep: 1.1, hum: 1.2 };
export const silence = () => { if (ctx) mix({}, .6); };
export function softness(v) { soft = v; live.brown?.parts.tune(); }

// ---- the keyboard. Each key is made fresh, so no two are quite the same.
export const KEYS = { creamy: 'Creamy', typewriter: 'Typewriter', drops: 'Raindrops', bubbles: 'Bubbles', kalimba: 'Kalimba', pencil: 'Pencil' };
let short, walk = 4; const hiss = () => { if (!short) { short = ctx.createBuffer(1, ctx.sampleRate * .4, ctx.sampleRate); const d = short.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = short; return s; };
function tick(t, f, q, v, len, type = 'bandpass') { const s = hiss(), g = gain(0); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); chain(s, filt(type, f, q), g, keysOut); s.start(t, Math.random() * .2); s.stop(t + len + .01); }
function tone(t, f, to, v, len, type = 'sine') { const o = ctx.createOscillator(), g = gain(0); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len * .8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + len); chain(o, g, keysOut); o.start(t); o.stop(t + len + .02); }
const TAP = {
  creamy(t, k) { const p = (k === 'space' ? .72 : k === 'enter' ? .8 : 1) * rnd(.93, 1.08); tick(t, 1250 * p, 1.1, .34, .035); tone(t, 205 * p, 128 * p, .34, .075); tick(t + .055 + rnd(0, .02), 2100 * p, 1.4, .06, .02); },
  typewriter(t, k) { if (k === 'enter') { tone(t + .05, 2093, 0, .11, 1.1); tone(t + .05, 4190, 0, .035, .7); } const p = rnd(.92, 1.1) * (k === 'space' ? .7 : 1); tick(t, 2900 * p, .8, .62, .026); tick(t + .004, 720 * p, 2.2, .5, .05); tone(t, 172 * p, 90, .16, .05, 'triangle'); tick(t + .06, 4200, 2, .07, .018); },
  drops(t, k) { const f = rnd(700, 1500) * (k === 'space' ? .6 : 1); tone(t, f, f * 1.65, .17, .09); if (k === 'enter') { tone(t + .08, f * .7, f * 1.3, .12, .12); tone(t + .17, f * 1.1, f * 1.8, .08, .1); } },
  bubbles(t, k) { const f = rnd(240, 430) * (k === 'enter' ? .7 : 1); tone(t, f, f * 2.5, .26, .07); tone(t + .025, f * 1.7, f * 3.3, .07, .05); },
  kalimba(t, k) { const S = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880]; if (k === 'enter') { for (const i of [0, 2, 5]) { tone(t + i * .012, S[i], 0, .13, 1.3); } return; } walk = Math.max(0, Math.min(9, walk + [-2, -1, -1, 1, 1, 2][Math.random() * 6 | 0])); const f = k === 'space' ? S[walk] / 2 : S[walk]; tone(t, f, 0, .2, .85); tone(t, f * 5.4, 0, .02, .09); },
  pencil(t, k) { const p = rnd(.8, 1.25); tick(t, 3300 * p, .9, .2, k === 'space' ? .03 : .075); tick(t + .02, 5200 * p, 1.2, .09, .05); if (k === 'enter') tick(t + .07, 2400, .7, .2, .13); },
};
export function key(kind, which, v) { ready(); keysOut.gain.value = v * 3.4; TAP[kind]?.(ctx.currentTime + .002, which); }
// Three soft bells, for the end of a focus session
export function chime(v = .5) { ready(); keysOut.gain.value = v * 1.4; const t = ctx.currentTime + .05; [523.25, 659.25, 783.99].forEach((f, i) => { tone(t + i * .34, f, 0, .3, 2.4); tone(t + i * .34, f * 2.01, 0, .06, 1.2); }); }
