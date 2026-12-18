// Motore audio condiviso: AudioContext, bus di mixaggio, suoni sintetizzati e transport (scheduler)
import { settings } from './settings.js';
import { midiToFreq } from './theory.js';

let ctx = null;
let master = null;
let noiseBuf = null;
export const bus = {};           // click, drums, bass, tone
let openHatGain = null;          // per il "choke" dell'hi-hat aperto

export function getCtx() { return ctx; }
export function getMaster() { return master; }

export function setAudioSession(type) {
  // Safari 16.4+: 'playback' suona anche con l'interruttore silenzioso attivo
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* non supportato */ }
}

export async function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;

    master = ctx.createGain();
    master.gain.value = settings.get('volume');
    master.connect(comp);
    comp.connect(ctx.destination);

    for (const name of ['click', 'drums', 'bass', 'tone', 'pad']) {
      bus[name] = ctx.createGain();
      bus[name].connect(master);
    }
    bus.drums.gain.value = 0.8;
    bus.bass.gain.value = 0.9;
    bus.pad.gain.value = 0.35;

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Sblocco audio per iOS: un buffer silenzioso dentro il gesto dell'utente
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);

    settings.onChange((k, v) => { if (k === 'volume' && master) master.gain.value = v; });
  }
  if (ctx.state !== 'running') {
    try { await ctx.resume(); } catch (e) { /* ignora */ }
  }
  return ctx;
}

// ---------- utilità ----------
function env(g, t, peak, attack, decay) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function noise(t, dur) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur);
  return src;
}

// ---------- click del metronomo ----------
// level: 2 = accento, 1 = battito, 0 = suddivisione
export function click(t, level = 1, sound = settings.get('clickSound')) {
  const out = bus.click;
  if (sound === 'wood') {
    const f = [620, 820, 1150][level];
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.01);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = f * 1.2; bp.Q.value = 3;
    const g = ctx.createGain();
    env(g, t, [0.5, 0.9, 1.2][level], 0.001, 0.06);
    o.connect(bp).connect(g).connect(out);
    o.start(t); o.stop(t + 0.1);
  } else if (sound === 'hat') {
    const n = noise(t, 0.1);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = level === 2 ? 5000 : 8000;
    const g = ctx.createGain();
    env(g, t, [0.25, 0.5, 0.9][level], 0.001, level === 2 ? 0.08 : 0.04);
    n.connect(hp).connect(g).connect(out);
  } else {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = [990, 1320, 1760][level];
    const g = ctx.createGain();
    env(g, t, [0.3, 0.6, 0.9][level], 0.001, 0.05);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 0.08);
  }
}

// ---------- batteria sintetizzata ----------
export const drums = {
  kick(t, v = 1) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    const g = ctx.createGain();
    env(g, t, 1.1 * v, 0.002, 0.42);
    o.connect(g).connect(bus.drums);
    o.start(t); o.stop(t + 0.5);
    // attacco "beater"
    const n = noise(t, 0.02);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    const g2 = ctx.createGain(); env(g2, t, 0.25 * v, 0.001, 0.015);
    n.connect(lp).connect(g2).connect(bus.drums);
  },
  snare(t, v = 1) {
    const n = noise(t, 0.25);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    const g = ctx.createGain(); env(g, t, 0.7 * v, 0.001, 0.18);
    n.connect(hp).connect(g).connect(bus.drums);
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const g2 = ctx.createGain(); env(g2, t, 0.55 * v, 0.001, 0.09);
    o.connect(g2).connect(bus.drums);
    o.start(t); o.stop(t + 0.15);
  },
  hat(t, v = 1) {
    if (openHatGain) { // choke dell'hi-hat aperto
      openHatGain.gain.cancelScheduledValues(t);
      openHatGain.gain.setTargetAtTime(0.0001, t, 0.01);
      openHatGain = null;
    }
    const n = noise(t, 0.08);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    const g = ctx.createGain(); env(g, t, 0.32 * v, 0.001, 0.045);
    n.connect(hp).connect(g).connect(bus.drums);
  },
  openhat(t, v = 1) {
    const n = noise(t, 0.45);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain(); env(g, t, 0.3 * v, 0.002, 0.35);
    n.connect(hp).connect(g).connect(bus.drums);
    openHatGain = g;
  },
  ride(t, v = 1) {
    const n = noise(t, 0.7);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6500; bp.Q.value = 0.8;
    const g = ctx.createGain(); env(g, t, 0.22 * v, 0.002, 0.6);
    n.connect(bp).connect(g).connect(bus.drums);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 3150;
    const g2 = ctx.createGain(); env(g2, t, 0.035 * v, 0.001, 0.5);
    o.connect(g2).connect(bus.drums); o.start(t); o.stop(t + 0.6);
  },
  rim(t, v = 1) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 1700;
    const g = ctx.createGain(); env(g, t, 0.45 * v, 0.001, 0.035);
    o.connect(g).connect(bus.drums); o.start(t); o.stop(t + 0.06);
    const n = noise(t, 0.03);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500;
    const g2 = ctx.createGain(); env(g2, t, 0.3 * v, 0.001, 0.02);
    n.connect(bp).connect(g2).connect(bus.drums);
  },
  clap(t, v = 1) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.011, 0.022].forEach((d) => {
      g.gain.setValueAtTime(0.6 * v, t + d);
      g.gain.exponentialRampToValueAtTime(0.05, t + d + 0.009);
    });
    g.gain.setValueAtTime(0.5 * v, t + 0.033);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    noise(t, 0.25).connect(bp).connect(g).connect(bus.drums);
  },
  tom(t, v = 1, pitch = 110) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(pitch * 1.4, t);
    o.frequency.exponentialRampToValueAtTime(pitch, t + 0.08);
    const g = ctx.createGain(); env(g, t, 0.8 * v, 0.002, 0.3);
    o.connect(g).connect(bus.drums); o.start(t); o.stop(t + 0.4);
  },
};

// ---------- basso sintetizzato ----------
export function bassNote(t, midi, dur, vel = 1, out = bus.bass) {
  const f = midiToFreq(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f;
  const g1 = ctx.createGain(); g1.gain.value = 0.55;
  const g2 = ctx.createGain(); g2.gain.value = 0.7;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 1.5;
  const top = Math.min(f * 16, 3200) * (0.55 + 0.45 * vel);
  lp.frequency.setValueAtTime(top, t);
  lp.frequency.setTargetAtTime(Math.max(f * 3.5, 180), t + 0.005, 0.09);

  const amp = ctx.createGain();
  const peak = 0.55 * vel;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  amp.gain.setTargetAtTime(peak * 0.55, t + 0.01, 0.25);
  amp.gain.setTargetAtTime(0.0001, t + dur, 0.035);

  o1.connect(g1).connect(lp);
  o2.connect(g2).connect(lp);
  lp.connect(amp).connect(out);
  const end = t + dur + 0.25;
  o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
}

// Suono "piano elettrico" per l'allenamento dell'orecchio (registro medio, chiaro anche dagli altoparlanti)
export function keyNote(t, midi, dur = 1.2, vel = 0.8, out = bus.tone) {
  const f = midiToFreq(midi);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(0.35 * vel, t + 0.005);
  amp.gain.setTargetAtTime(0.0001, t + 0.01, dur / 3);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(8000, f * 8), t);
  lp.frequency.setTargetAtTime(f * 2.5, t, 0.3);
  lp.connect(amp).connect(out);
  [[1, 'triangle', 0.8], [2, 'sine', 0.35], [3.01, 'sine', 0.12]].forEach(([mul, type, g]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mul;
    const gg = ctx.createGain(); gg.gain.value = g;
    o.connect(gg).connect(lp); o.start(t); o.stop(t + dur + 0.5);
  });
}

// Accordo "pad" morbido per accompagnare (usato nelle linee di basso)
export function padChord(t, midis, dur) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(0.22, t + 0.06);
  amp.gain.setTargetAtTime(0.12, t + 0.1, 0.4);
  amp.gain.setTargetAtTime(0.0001, t + dur - 0.05, 0.05);
  lp.connect(amp).connect(bus.pad);
  midis.forEach((m, i) => {
    const o = ctx.createOscillator();
    o.type = i % 2 ? 'triangle' : 'sawtooth';
    o.frequency.value = midiToFreq(m);
    o.detune.value = (i - 1.5) * 4;
    const g = ctx.createGain(); g.gain.value = o.type === 'sawtooth' ? 0.12 : 0.3;
    o.connect(g).connect(lp);
    o.start(t); o.stop(t + dur + 0.3);
  });
}

// Nota di riferimento per l'accordatore (più lunga, ricca di armonici: si sente anche dagli altoparlanti del telefono)
export async function referenceTone(midi, dur = 2.5) {
  await ensureAudio();
  bassNote(ctx.currentTime + 0.02, midi, dur, 1, bus.tone);
}

// ---------- Transport: scheduler con lookahead ----------
// Un solo "proprietario" alla volta (metronomo, batteria, linee...): avviarne uno ferma gli altri.
function makeTimer(cb) {
  try {
    const code = 'let id=null;onmessage=e=>{clearInterval(id);if(e.data==="start")id=setInterval(()=>postMessage(0),25)}';
    const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    w.onmessage = cb;
    return { start: () => w.postMessage('start'), stop: () => w.postMessage('stop') };
  } catch (e) {
    let id = null;
    return { start: () => { clearInterval(id); id = setInterval(cb, 25); }, stop: () => clearInterval(id) };
  }
}

class Transport {
  constructor() {
    this.bpm = 100;
    this.spb = 4;          // step per battito
    this.swing = 0;        // 0 = dritto, 1 = terzinato pieno (sugli ottavi)
    this.running = false;
    this.owner = null;
    this.onStep = null;
    this.onStop = null;
    this.queue = [];
    this.sessionListeners = new Set();
    this.session = null;
    this.timer = makeTimer(() => this.tick());
    const loop = () => { this.drawVisuals(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  get beatDur() { return 60 / this.bpm; }

  // Ascolta le sessioni concluse (usato dal diario di pratica)
  onSession(fn) { this.sessionListeners.add(fn); }

  async start(owner, { onStep, onStop, spb = 4, swing = 0, label = owner }) {
    if (this.running) this.stop();
    await ensureAudio();
    setAudioSession('playback');
    this.owner = owner;
    this.onStep = onStep;
    this.onStop = onStop;
    this.spb = spb;
    this.swing = swing;
    this.step = 0;
    this.stepInBeat = 0;
    this.beatTime = ctx.currentTime + 0.08;
    this.running = true;
    this.session = { owner, label, started: Date.now(), maxBpm: this.bpm };
    this.tick();
    this.timer.start();
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.timer.stop();
    this.queue.length = 0;
    const cb = this.onStop;
    const sess = this.session;
    this.session = null;
    this.owner = null; this.onStep = null; this.onStop = null;
    if (cb) cb();
    if (sess) {
      const label = typeof sess.label === 'function' ? sess.label() : sess.label;
      const out = { module: sess.owner, label, seconds: (Date.now() - sess.started) / 1000, bpm: Math.round(sess.maxBpm) };
      this.sessionListeners.forEach((fn) => { try { fn(out); } catch (e) { console.error(e); } });
    }
  }

  // Posizione (0..1) di uno step dentro il battito, con swing sugli ottavi
  frac(i) {
    let x = i / this.spb;
    if (this.swing > 0 && (this.spb === 2 || this.spb === 4)) {
      const off = 0.5 + this.swing / 6; // 0.5 dritto -> 0.667 terzinato
      x = x < 0.5 ? x * (off / 0.5) : off + (x - 0.5) * ((1 - off) / 0.5);
    }
    return x;
  }

  tick() {
    if (!this.running) return;
    if (this.session && this.bpm > this.session.maxBpm) this.session.maxBpm = this.bpm;
    const until = ctx.currentTime + 0.12;
    for (;;) {
      const t = this.beatTime + this.frac(this.stepInBeat) * this.beatDur;
      if (t >= until) break;
      try { this.onStep(this.step, t); } catch (e) { console.error(e); }
      this.step++;
      this.stepInBeat++;
      if (this.stepInBeat >= this.spb) {
        this.stepInBeat = 0;
        this.beatTime += this.beatDur;
      }
    }
  }

  // Richiama fn quando l'audio programmato per il tempo t viene effettivamente ascoltato
  visual(t, fn) { this.queue.push({ t, fn }); }

  drawVisuals() {
    if (!ctx || !this.queue.length) return;
    const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
    while (this.queue.length && this.queue[0].t <= now) {
      const ev = this.queue.shift();
      try { ev.fn(); } catch (e) { console.error(e); }
    }
  }
}

export const transport = new Transport();
