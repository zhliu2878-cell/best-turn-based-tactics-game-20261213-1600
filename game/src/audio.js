// Ember Banner — synthesized sound. Every effect is built from oscillators
// and filtered noise at play time; the game ships no audio files.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  const ac = audio(); if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.14, freq = 1200, delay = 0 } = {}) {
  const ac = audio(); if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'bandpass';
  filter.frequency.value = freq; filter.Q.value = 0.9;
  const amp = ac.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: 'triangle', gain: 0.1 }),
  move:   () => noise(0.09, { gain: 0.05, freq: 500 }),
  cancel: () => tone(330, 0.09, { type: 'triangle', gain: 0.09, slide: -120 }),
  sword:  () => { noise(0.14, { gain: 0.16, freq: 2600 }); tone(190, 0.12, { type: 'square', gain: 0.06, slide: -90 }); },
  spear:  () => { noise(0.11, { gain: 0.14, freq: 1900 }); tone(240, 0.1, { type: 'square', gain: 0.05, slide: -110 }); },
  bow:    () => { tone(880, 0.16, { type: 'sawtooth', gain: 0.05, slide: -520 }); noise(0.08, { gain: 0.06, freq: 3400, delay: 0.1 }); },
  ember:  () => { noise(0.34, { gain: 0.18, freq: 700 }); tone(140, 0.3, { type: 'sawtooth', gain: 0.08, slide: 160 }); },
  hex:    () => { tone(520, 0.3, { type: 'sine', gain: 0.12, slide: -320 }); tone(780, 0.24, { type: 'sine', gain: 0.07, slide: -420, delay: 0.05 }); },
  light:  () => { tone(990, 0.22, { gain: 0.1 }); tone(1480, 0.3, { gain: 0.07, delay: 0.07 }); },
  mend:   () => [523, 659, 784].forEach((f, i) => tone(f, 0.24, { type: 'triangle', gain: 0.11, delay: i * 0.09 })),
  hurt:   () => tone(150, 0.14, { type: 'square', gain: 0.09, slide: -60 }),
  miss:   () => noise(0.12, { gain: 0.07, freq: 3000 }),
  death:  () => { tone(220, 0.5, { type: 'triangle', gain: 0.14, slide: -150 }); noise(0.3, { gain: 0.08, freq: 400 }); },
  turn:   () => { tone(392, 0.14, { type: 'triangle', gain: 0.12 }); tone(587, 0.2, { type: 'triangle', gain: 0.12, delay: 0.12 }); },
  enemyTurn: () => { tone(311, 0.16, { type: 'triangle', gain: 0.12 }); tone(233, 0.24, { type: 'triangle', gain: 0.12, delay: 0.13 }); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.14, delay: i * 0.16 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.2 })),
  click:  () => tone(520, 0.06, { type: 'triangle', gain: 0.09 }),
};

export function weaponSfx(weapon) {
  const map = { sword: 'sword', axe: 'sword', dagger: 'spear', spear: 'spear',
                lance: 'spear', bow: 'bow', ember: 'ember', hex: 'hex', light: 'light' };
  (sfx[map[weapon]] || sfx.sword)();
}
