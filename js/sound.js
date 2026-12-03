// Tiny synthesized sound effects (no audio files).
let ctx = null;
let muted = (() => { try { return localStorage.getItem('sp:muted') === '1'; } catch { return false; } })();

export const isMuted = () => muted;
export function setMuted(m) { muted = m; try { localStorage.setItem('sp:muted', m ? '1' : '0'); } catch { /* ignore */ } }

function ac() {
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => ac(), { once: true, capture: true }));

function tone(freq, dur, { type = 'sine', vol = .12, slide = 0, delay = 0 } = {}) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = .25) {
  const a = ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 900;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start();
}

export function sfx(name, arg) {
  if (muted) return;
  switch (name) {
    case 'pick': tone(660, .08, { type: 'triangle' }); break;
    case 'start': [523, 659, 784, 1047].forEach((f, i) => tone(f, .15, { type: 'triangle', delay: i * .08 })); break;
    case 'topic': tone(392, .18, { type: 'triangle' }); tone(587, .25, { type: 'triangle', delay: .12 }); break;
    case 'yourturn': tone(880, .1, { type: 'square', vol: .05 }); tone(1175, .12, { type: 'square', vol: .05, delay: .09 }); break;
    case 'ok': {
      const base = [523, 587, 659, 784, 988][arg || 0];
      tone(base, .12, { type: 'triangle' });
      tone(base * 1.5, .18, { type: 'triangle', delay: .07 });
      if (arg >= 3) tone(base * 2, .3, { type: 'sine', delay: .15, vol: .1 });
      break;
    }
    case 'bonus': [784, 988, 1319].forEach((f, i) => tone(f, .16, { type: 'sine', delay: .25 + i * .07 })); break;
    case 'bad': tone(220, .14, { type: 'sawtooth', vol: .06, slide: -60 }); break;
    case 'tick': tone(1000 + (arg || 0) * 600, .04, { type: 'square', vol: .03 }); break;
    case 'boom': noise(.9, .35); tone(160, .6, { type: 'sawtooth', vol: .1, slide: -120 }); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .25, { type: 'triangle', delay: i * .1 })); break;
  }
}
