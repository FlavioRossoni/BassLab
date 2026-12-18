// Linee di basso: progressioni di accordi + stili di linea, con tablatura, batteria e accordi d'accompagnamento
import { settings } from './settings.js';
import { transport, bassNote, padChord, click, bus, ensureAudio } from './audio.js';
import { STYLES as DRUM_STYLES, clonePattern, playDrumStep } from './drums.js';
import { pcName, noteName, mod12, currentTuning, placeOnFretboard } from './theory.js';
import { el, options, bpmControl, keepAwake } from './util.js';

const ICON = '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M3 6h18M3 10h18M3 14h18M3 18h18"/><circle cx="8" cy="10" r="2.2" fill="currentColor"/><circle cx="15" cy="14" r="2.2" fill="currentColor"/></svg>';

// ---------- progressioni (gradi in semitoni dalla tonica, qualità dell'accordo) ----------
export const PROGRESSIONS = {
  blues12: { label: 'Blues 12 battute', minor: false, bars: [[0, '7'], [0, '7'], [0, '7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [0, '7'], [7, '7'], [5, '7'], [0, '7'], [7, '7']] },
  minorBlues: { label: 'Blues minore 12 battute', minor: true, bars: [[0, 'm7'], [0, 'm7'], [0, 'm7'], [0, 'm7'], [5, 'm7'], [5, 'm7'], [0, 'm7'], [0, 'm7'], [8, '7'], [7, '7'], [0, 'm7'], [7, '7']] },
  pop: { label: 'Pop I–V–vi–IV', minor: false, bars: [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']] },
  fifties: { label: "Anni '50 I–vi–IV–V", minor: false, bars: [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']] },
  rock: { label: 'Rock I–IV–V–IV', minor: false, bars: [[0, 'maj'], [5, 'maj'], [7, 'maj'], [5, 'maj']] },
  minorPop: { label: 'Minore i–VI–III–VII', minor: true, bars: [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']] },
  andalusian: { label: 'Andalusa i–VII–VI–V', minor: true, bars: [[0, 'min'], [10, 'maj'], [8, 'maj'], [7, 'maj']] },
  iiVI: { label: 'Jazz ii–V–I', minor: false, bars: [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7']] },
  iiVIminor: { label: 'Jazz ii–V–i minore', minor: true, bars: [[2, 'm7b5'], [7, '7'], [0, 'm7'], [0, 'm7']] },
  dorian: { label: 'Vamp funk i7–IV7', minor: true, bars: [[0, 'm7'], [5, '7']] },
  oneChord: { label: 'Un solo accordo (7)', minor: false, bars: [[0, '7']] },
};

const SUFFIX = { maj: '', min: 'm', 7: '7', m7: 'm7', maj7: 'maj7', m7b5: 'm7b5', dim: 'dim', sus4: 'sus4' };

function chordTones(q) {
  return {
    third: ['min', 'm7', 'm7b5', 'dim'].includes(q) ? 3 : q === 'sus4' ? 5 : 4,
    fifth: q === 'm7b5' || q === 'dim' ? 6 : 7,
    seventh: q === 'maj7' ? 11 : q === 'dim' ? 9 : 10,
    sixth: q === 'm7b5' || q === 'dim' ? 8 : 9,
  };
}

// ---------- stili di linea: [step, durata in step, nota, intensità] ----------
// Note: R fondamentale, 3/5/6/7 note dell'accordo, 8 ottava, 5- quinta sotto, A nota di avvicinamento al prossimo accordo
export const BASS_STYLES = {
  halves: { label: 'Semplice (minime)', drum: 'pop', bpm: 90, ev: [[0, 8, 'R', 1], [8, 8, '5', 0.9]] },
  roots8: { label: 'Ottavi sulla fondamentale', drum: 'rock', bpm: 110, ev: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 2, 'R', s % 4 ? 0.8 : 1]) },
  rockApproach: { label: 'Rock con avvicinamento', drum: 'rock', bpm: 110, ev: [[0, 2, 'R', 1], [2, 2, 'R', 0.8], [4, 2, 'R', 1], [6, 2, 'R', 0.8], [8, 2, 'R', 1], [10, 2, 'R', 0.8], [12, 2, '5', 0.9], [14, 2, 'A', 0.85]] },
  rootFifth: { label: 'Fondamentale–quinta (country)', drum: 'pop', bpm: 105, ev: [[0, 4, 'R', 1], [4, 4, '5-', 0.85], [8, 4, 'R', 1], [12, 4, '5', 0.85]] },
  octaves: { label: 'Ottave (disco)', drum: 'disco', bpm: 120, ev: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 2, s % 4 ? '8' : 'R', s % 4 ? 0.8 : 1]) },
  boogie: { label: 'Boogie blues', drum: 'shuffle', bpm: 95, ev: ['R', '3', '5', '6', '7', '6', '5', '3'].map((n, i) => [i * 2, 2, n, i % 2 ? 0.8 : 1]) },
  walking: { label: 'Walking bass (jazz)', drum: 'jazz', bpm: 110, walking: true },
  funk: { label: 'Funk in sedicesimi', drum: 'funk', bpm: 96, ev: [[0, 2, 'R', 1], [3, 1, 'R', 0.45], [4, 1, '8', 0.9], [6, 1, 'R', 0.45], [7, 1, '7', 0.8], [8, 2, 'R', 1], [10, 1, '5', 0.8], [11, 1, '7', 0.45], [12, 1, '8', 1], [14, 1, '5', 0.75], [15, 1, 'A', 0.7]] },
  soul: { label: 'Soul melodico', drum: 'soul', bpm: 100, ev: [[0, 3, 'R', 1], [3, 1, 'R', 0.6], [6, 2, '5', 0.8], [8, 2, '6', 0.9], [10, 2, '8', 0.9], [12, 2, '6', 0.8], [14, 2, '5', 0.8]] },
  reggae: { label: 'Reggae', drum: 'reggae', bpm: 76, ev: [[0, 3, 'R', 1], [4, 1, 'R', 0.5], [6, 2, '3', 0.8], [8, 3, '5', 0.9], [12, 2, '8', 0.8], [14, 2, '7', 0.7]] },
  bossa: { label: 'Bossa nova', drum: 'bossa', bpm: 130, ev: [[0, 3, 'R', 1], [3, 5, '5', 0.85], [8, 3, 'R', 1], [11, 5, '5', 0.85]] },
};

// ---------- giri e linee personalizzati (salvati sul dispositivo) ----------
const CKEY = 'basslab.custom.v1';
let custom = { progs: {}, styles: {} };
try { custom = { progs: {}, styles: {}, ...JSON.parse(localStorage.getItem(CKEY) || '{}') }; } catch (e) { /* vuoto */ }
function saveCustom() { try { localStorage.setItem(CKEY, JSON.stringify(custom)); } catch (e) { /* pieno */ } }
function registerCustom() {
  for (const k of Object.keys(PROGRESSIONS)) if (k.startsWith('cp_')) delete PROGRESSIONS[k];
  for (const k of Object.keys(BASS_STYLES)) if (k.startsWith('cs_')) delete BASS_STYLES[k];
  for (const [id, p] of Object.entries(custom.progs)) PROGRESSIONS['cp_' + id] = { ...p, label: '★ ' + p.label, custom: id };
  for (const [id, st] of Object.entries(custom.styles)) BASS_STYLES['cs_' + id] = { ...st, label: '★ ' + st.label, custom: id };
}
registerCustom();

// ---------- generazione delle note ----------
function rng(seed) { // mulberry32
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function interval(tok, ct) {
  return { R: 0, 3: ct.third, 5: ct.fifth, 6: ct.sixth, 7: ct.seventh, 8: 12, '5-': ct.fifth - 12, 2: 2, 4: 5 }[tok];
}

// porta una nota nel registro suonabile, vicino alla nota precedente se possibile
function fit(midi, lo, hi, prev) {
  while (midi < lo) midi += 12;
  while (midi > hi) midi -= 12;
  if (prev != null) {
    if (midi - prev > 7 && midi - 12 >= lo) midi -= 12;
    else if (prev - midi > 7 && midi + 12 <= hi) midi += 12;
  }
  return midi;
}

export function buildLine(keyPc, progKey, styleKey, seed = 1) {
  const prog = PROGRESSIONS[progKey];
  const style = BASS_STYLES[styleKey];
  const tuning = currentTuning().notes;
  const lowest = Math.min(...tuning);
  const lo = lowest;
  const hi = Math.max(...tuning) + 7;
  const base = lowest <= 28 ? 28 : lowest; // registro di partenza intorno al Mi grave
  const rand = rng(seed * 9973 + 17);
  const rootOf = (b) => base + mod12(keyPc + prog.bars[b % prog.bars.length][0] - base);

  const bars = [];
  let prevMidi = null;
  let prevFret = 3;
  prog.bars.forEach(([deg, q], b) => {
    const root = rootOf(b);
    const nextRoot = rootOf(b + 1);
    const ct = chordTones(q);
    let events;
    if (style.walking) {
      // battito 1: fondamentale; 2 e 3: note dell'accordo; 4: cromatismo o quinta verso il prossimo accordo
      const c2 = [ct.third, ct.fifth, 2][Math.floor(rand() * 3)];
      const c3opts = [ct.fifth, 12, ct.sixth, ct.third].filter((x) => x !== c2);
      const c3 = c3opts[Math.floor(rand() * c3opts.length)];
      const app = ['A', 'A', 'Af', 'A5'][Math.floor(rand() * 4)];
      events = [[0, 4, 0, 1], [4, 4, c2, 0.85], [8, 4, c3, 0.9], [12, 4, app, 0.85]];
    } else {
      events = style.ev.map(([s, len, tok, v]) => [s, len, tok === 'A' ? 'A' : interval(tok, ct), v]);
    }
    const notes = [];
    for (const [step, len, iv, vel] of events) {
      let midi;
      if (iv === 'A' || iv === 'Af' || iv === 'A5') {
        const target = fit(nextRoot, lo, hi, prevMidi);
        if (iv === 'A5') midi = target + 7 > hi ? target - 5 : target + 7;
        else {
          const below = iv === 'Af' ? target + 1 : target - 1;
          midi = below < lo ? target + 1 : below;
        }
        if (midi === prevMidi) midi = target + (midi < target ? 1 : -1) * 1;
      } else if (style.walking) {
        // walking: condotta delle voci, ogni nota vicina alla precedente
        midi = fit(root + iv, lo, hi, prevMidi);
      } else {
        // pattern: la fondamentale torna sempre nel registro grave, così la diteggiatura resta uguale
        midi = fit(root + iv, lo, hi, null);
      }
      midi = Math.max(lo, Math.min(hi, midi));
      const pos = placeOnFretboard(midi, tuning, prevFret) || { string: 0, fret: midi - tuning[0] };
      prevFret = pos.fret === 0 ? prevFret : pos.fret;
      prevMidi = midi;
      notes.push({ step, len, midi, vel, string: pos.string, fret: pos.fret });
    }
    const chordRootPc = mod12(keyPc + deg);
    bars.push({ chordPc: chordRootPc, q, notes, byStep: Object.fromEntries(notes.map((n) => [n.step, n])) });
  });
  return bars;
}

function useFlats(keyPc, minor) {
  return minor ? [2, 7, 0, 5, 10, 3].includes(keyPc) : [5, 10, 3, 8, 1].includes(keyPc);
}

// ---------- pagina ----------
let ui = {};
let state = { key: 4, prog: 'blues12', style: 'boogie', seed: 1, drumsOn: true, bassOn: true, padOn: false, countIn: true };
let line = [];
let bpm;
let drumPattern = clonePattern('shuffle');

function mount(root) {
  bpm = BASS_STYLES[state.style].bpm;
  ui.key = el('select', { 'aria-label': 'Tonalità' });
  ui.prog = el('select', { 'aria-label': 'Progressione' });
  ui.style = el('select', { 'aria-label': 'Stile della linea' });
  fillSelects();
  ui.key.addEventListener('change', () => { state.key = Number(ui.key.value); rebuild(); renderProgEditor(); });
  ui.prog.addEventListener('change', () => { state.prog = ui.prog.value; rebuild(); });
  ui.style.addEventListener('change', () => {
    state.style = ui.style.value;
    const s = BASS_STYLES[state.style];
    drumPattern = clonePattern(s.drum);
    ui.bpm.set(s.bpm);
    if (isMine()) transport.swing = DRUM_STYLES[s.drum].swing;
    rebuild();
  });

  ui.bpm = bpmControl({ value: bpm, min: 30, max: 260, onChange: (v) => { bpm = v; if (isMine()) transport.bpm = v; } });
  ui.play = el('button', { class: 'btn big primary', onclick: toggle }, '▶ Suona');
  ui.chart = el('div', { class: 'prog' });
  ui.tabs = el('div', { class: 'tabs' });
  ui.status = el('span', { class: 'hint' });

  const check = (k, label) => {
    const c = el('input', { type: 'checkbox', checked: state[k] });
    c.addEventListener('change', () => { state[k] = c.checked; });
    return el('label', { class: 'inline' }, c, label);
  };
  const vol = (name, value) => {
    const r = el('input', { type: 'range', min: 0, max: 1.5, step: 0.01, value });
    r.addEventListener('input', () => { if (bus[name]) bus[name].gain.value = Number(r.value); });
    ui['vol_' + name] = r;
    return r;
  };

  root.append(
    el('div', { class: 'card' },
      el('div', { class: 'grid2' },
        el('label', {}, 'Tonalità', ui.key),
        el('label', {}, 'Stile della linea', ui.style)),
      el('label', { style: 'margin-top:10px' }, 'Progressione di accordi', ui.prog)),
    el('div', { class: 'card' }, ui.bpm.root),
    ui.play,
    el('div', { class: 'card' },
      el('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:8px' },
        el('h3', { style: 'margin:0;flex:0 1 auto' }, 'Giro di accordi'), ui.status),
      ui.chart),
    el('div', { class: 'card' },
      el('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:8px' },
        el('h3', { style: 'margin:0;flex:0 1 auto' }, 'Tablatura'),
        el('button', { class: 'btn', style: 'flex:0 0 auto', onclick: () => { state.seed++; rebuild(); } }, '🎲 Nuova variante')),
      ui.tabs,
      el('p', { class: 'hint' }, 'Le righe sono le corde (la più acuta in alto), i numeri sono i tasti. La “Nuova variante” cambia le scelte del walking bass.')),
    el('div', { class: 'card' }, el('h3', {}, 'Mixer e opzioni'),
      check('bassOn', 'Basso (spegnilo per suonare tu la linea)'),
      check('drumsOn', 'Batteria'),
      check('padOn', 'Accordi di accompagnamento'),
      check('countIn', 'Conteggio iniziale (1 battuta)'),
      el('div', { class: 'grid2', style: 'margin-top:10px' },
        el('label', {}, 'Vol. basso', vol('bass', 0.9)),
        el('label', {}, 'Vol. batteria', vol('drums', 0.8)),
        el('label', {}, 'Vol. accordi', vol('pad', 0.35)))),
    buildProgEditor(),
    buildLineEditor(),
  );
  rebuild();
  renderProgEditor();
  renderLineEditor();
  settings.onChange((k) => { if (k === 'notation' || k === 'tuning') { fillSelects(); rebuild(); renderProgEditor(); } });
}

function fillSelects() {
  const minor = PROGRESSIONS[state.prog].minor;
  options(ui.key, Array.from({ length: 12 }, (_, pc) => [pc, pcName(pc, useFlats(pc, minor)) + (minor ? ' minore' : ' maggiore')]), state.key);
  options(ui.prog, Object.entries(PROGRESSIONS).map(([k, p]) => [k, p.label]), state.prog);
  options(ui.style, Object.entries(BASS_STYLES).map(([k, s]) => [k, s.label]), state.style);
}

function rebuild() {
  const minor = PROGRESSIONS[state.prog].minor;
  // aggiorna le etichette maggiore/minore della tonalità
  [...ui.key.options].forEach((o) => { o.textContent = pcName(Number(o.value), useFlats(Number(o.value), minor)) + (minor ? ' minore' : ' maggiore'); });
  line = buildLine(state.key, state.prog, state.style, state.seed);
  const flats = useFlats(state.key, minor);
  const chordName = (b) => pcName(b.chordPc, flats) + SUFFIX[b.q];

  ui.chart.replaceChildren(...line.map((b, i) => el('div', { class: 'bar', 'data-bar': i }, chordName(b))));

  const tuning = currentTuning().notes;
  const strings = tuning.map((m, i) => i).reverse(); // corda più acuta in alto
  ui.tabs.replaceChildren(...line.map((b, i) => {
    const grid = el('div', { class: 'tab-grid' });
    for (const s of strings) {
      grid.append(el('div', { class: 'sname' }, noteName(tuning[s], false)));
      for (let st = 0; st < 16; st++) {
        const n = b.byStep[st];
        const cell = el('div', { class: 'tc' + (st % 4 === 0 ? ' beat-start' : ''), 'data-step': st });
        if (n && n.string === s) cell.append(el('span', {}, String(n.fret)));
        grid.append(cell);
      }
    }
    return el('div', { class: 'tab-bar', 'data-bar': i }, el('div', { class: 'chord' }, `${i + 1}. ${chordName(b)}`), grid);
  }));
}

let lastBar = -1;
function highlight(bar, step) {
  if (bar !== lastBar) {
    ui.chart.querySelectorAll('.bar').forEach((e) => e.classList.toggle('now', Number(e.dataset.bar) === bar));
    ui.tabs.querySelectorAll('.tab-bar').forEach((e) => e.classList.toggle('now', Number(e.dataset.bar) === bar));
    lastBar = bar;
  }
  ui.tabs.querySelectorAll('.tc.play').forEach((c) => c.classList.remove('play'));
  if (bar >= 0) {
    const tb = ui.tabs.querySelector(`.tab-bar[data-bar="${bar}"]`);
    if (tb) tb.querySelectorAll(`.tc[data-step="${step}"]`).forEach((c) => c.classList.add('play'));
  }
}

function padVoicing(b) {
  const ct = chordTones(b.q);
  const r = 48 + mod12(b.chordPc - 48 + 0); // Do3..Si3
  const tones = [r, r + ct.third, r + ct.fifth];
  if (['7', 'm7', 'maj7', 'm7b5'].includes(b.q)) tones.push(r + ct.seventh);
  return tones;
}

const isMine = () => transport.owner === 'basslines';

async function start() {
  await ensureAudio();
  for (const n of ['bass', 'drums', 'pad']) if (bus[n]) bus[n].gain.value = Number(ui['vol_' + n].value);
  transport.bpm = bpm;
  const style = BASS_STYLES[state.style];
  const countIn = state.countIn ? 16 : 0;
  lastBar = -1;
  await transport.start('basslines', {
    spb: 4,
    label: () => `${(BASS_STYLES[state.style] || {}).label || ''} – ${(PROGRESSIONS[state.prog] || {}).label || ''}`.replace(/[★✎] /g, ''),
    swing: DRUM_STYLES[style.drum].swing,
    onStep: (step, t) => {
      if (step < countIn) {
        if (step % 4 === 0) {
          click(t, step === 0 ? 2 : 1, 'wood');
          transport.visual(t, () => { ui.status.textContent = `Conteggio… ${step / 4 + 1}`; });
        }
        return;
      }
      const s = step - countIn;
      const nBars = line.length;
      const barAbs = Math.floor(s / 16);
      const bar = barAbs % nBars;
      const st = s % 16;
      const loop = Math.floor(barAbs / nBars);
      const stepDur = 60 / transport.bpm / 4;
      const b = line[bar];

      if (state.drumsOn) {
        const fill = nBars > 1 ? bar === nBars - 1 : barAbs % 4 === 3;
        playDrumStep(drumPattern, st, t, fill);
      }
      if (state.bassOn) {
        const n = b.byStep[st];
        if (n) bassNote(t, n.midi, n.len * stepDur * 0.92, n.vel);
      }
      if (state.padOn && st === 0) padChord(t, padVoicing(b), stepDur * 16);

      transport.visual(t, () => {
        highlight(bar, st);
        if (st === 0) ui.status.textContent = `Giro ${loop + 1} · battuta ${bar + 1}/${nBars}`;
      });
    },
    onStop: () => {
      ui.play.textContent = '▶ Suona';
      ui.play.classList.add('primary');
      highlight(-1, -1);
      ui.status.textContent = '';
      keepAwake(false);
    },
  });
  ui.play.textContent = '■ Ferma';
  ui.play.classList.remove('primary');
  keepAwake(true);
}

function toggle() { if (isMine()) transport.stop(); else start(); }

// ---------- editor: giri di accordi ----------
const DEGREES = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
const QUALS = [['maj', 'maggiore'], ['min', 'minore'], ['7', '7'], ['m7', 'm7'], ['maj7', 'maj7'], ['m7b5', 'm7b5'], ['dim', 'dim'], ['sus4', 'sus4']];
const TOKENS = [['8', 'Ottava'], ['7', '7ª'], ['6', '6ª'], ['5', '5ª'], ['4', '4ª'], ['3', '3ª'], ['2', '2ª'], ['R', 'Fond.'], ['5-', '5ª giù'], ['A', 'Avvic.']];
const ed = {
  prog: { name: '', minor: false, bars: [[0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj']], editing: null },
  line: { name: '', drum: 'rock', staccato: false, grid: Array(16).fill(null), editing: null },
};

function selectProg(k) { state.prog = k; fillSelects(); rebuild(); }
function selectStyle(k) {
  state.style = k;
  const s = BASS_STYLES[k];
  drumPattern = clonePattern(s.drum);
  if (isMine()) transport.swing = DRUM_STYLES[s.drum].swing;
  fillSelects(); rebuild();
}
const flash = (node, text) => { node.textContent = text; clearTimeout(node._t); node._t = setTimeout(() => { node.textContent = ''; }, 4000); };

function buildProgEditor() {
  ui.pe = {};
  ui.pe.name = el('input', { type: 'text', class: 'text', placeholder: 'Nome del giro (es. Strofa brano X)' });
  ui.pe.name.addEventListener('input', () => { ed.prog.name = ui.pe.name.value; });
  ui.pe.minor = el('input', { type: 'checkbox' });
  ui.pe.minor.addEventListener('change', () => { ed.prog.minor = ui.pe.minor.checked; progChanged(); });
  ui.pe.bars = el('div', { class: 'ed-bars' });
  ui.pe.preview = el('div', { class: 'ed-preview' });
  ui.pe.msg = el('span', { class: 'hint' });
  ui.pe.del = el('button', { class: 'btn', onclick: deleteProg }, '🗑 Elimina');
  return el('details', { class: 'card editor' },
    el('summary', {}, '✎ Crea il tuo giro di accordi'),
    el('p', { class: 'hint' }, 'Un accordo per battuta, scritto in gradi: il giro si trasporta da solo in qualsiasi tonalità. Per un accordo che dura 2 battute, ripetilo.'),
    ui.pe.name,
    el('label', { class: 'inline', style: 'margin-top:8px' }, ui.pe.minor, 'Tonalità minore (per i nomi della tonalità)'),
    ui.pe.bars, ui.pe.preview,
    el('div', { class: 'row', style: 'margin-top:10px' },
      el('button', { class: 'btn', onclick: () => { ed.prog.bars.push([...ed.prog.bars[ed.prog.bars.length - 1]]); progChanged(); } }, '+ Battuta'),
      el('button', { class: 'btn', onclick: copyProg }, '⧉ Copia il giro selezionato')),
    el('div', { class: 'row', style: 'margin-top:8px' },
      el('button', { class: 'btn', onclick: tryProg }, '▶ Prova'),
      el('button', { class: 'btn primary', onclick: saveProg }, '💾 Salva'),
      ui.pe.del),
    ui.pe.msg);
}

function renderProgEditor() {
  if (!ui.pe) return;
  const flats = useFlats(state.key, ed.prog.minor);
  ui.pe.name.value = ed.prog.name;
  ui.pe.minor.checked = ed.prog.minor;
  ui.pe.bars.replaceChildren(...ed.prog.bars.map(([deg, q], i) => {
    const d = el('select', { 'aria-label': `Grado battuta ${i + 1}` });
    options(d, DEGREES.map((r, sem) => [sem, `${r} · ${pcName(state.key + sem, flats)}`]), deg);
    d.addEventListener('change', () => { ed.prog.bars[i][0] = Number(d.value); progChanged(); });
    const qs = el('select', { 'aria-label': `Tipo accordo battuta ${i + 1}` });
    options(qs, QUALS, q);
    qs.addEventListener('change', () => { ed.prog.bars[i][1] = qs.value; progChanged(); });
    return el('div', { class: 'ed-bar' }, el('span', { class: 'ed-num' }, String(i + 1)), d, qs,
      el('button', { class: 'icon-btn', 'aria-label': 'Rimuovi battuta', disabled: ed.prog.bars.length < 2,
        onclick: () => { ed.prog.bars.splice(i, 1); progChanged(); } }, '✕'));
  }));
  ui.pe.preview.textContent = ed.prog.bars.map(([deg, q]) => pcName(state.key + deg, flats) + SUFFIX[q]).join('  |  ');
  ui.pe.del.hidden = !ed.prog.editing;
}

function registerDraftProg() {
  PROGRESSIONS.__draft = { label: '✎ Bozza del giro (non salvata)', minor: ed.prog.minor, bars: ed.prog.bars.map((b) => [...b]) };
}
function progChanged() {
  if (state.prog === '__draft') { registerDraftProg(); rebuild(); }
  renderProgEditor();
}
function copyProg() {
  const p = PROGRESSIONS[state.prog];
  if (!p || state.prog === '__draft') return;
  ed.prog = { name: p.custom ? custom.progs[p.custom].label : p.label + ' (mia)', minor: p.minor, bars: p.bars.map((b) => [...b]), editing: p.custom || null };
  renderProgEditor();
}
function tryProg() {
  registerDraftProg();
  selectProg('__draft');
  if (!isMine()) start();
}
function saveProg() {
  const id = ed.prog.editing || Date.now().toString(36);
  const label = (ed.prog.name || '').trim() || `Il mio giro ${Object.keys(custom.progs).length + 1}`;
  custom.progs[id] = { label, minor: ed.prog.minor, bars: ed.prog.bars.map((b) => [...b]) };
  saveCustom(); registerCustom();
  delete PROGRESSIONS.__draft;
  ed.prog.editing = id; ed.prog.name = label;
  selectProg('cp_' + id);
  renderProgEditor();
  flash(ui.pe.msg, `Salvato come “${label}” ✓`);
}
function deleteProg() {
  const id = ed.prog.editing;
  if (!id || !confirm(`Eliminare il giro “${custom.progs[id].label}”?`)) return;
  delete custom.progs[id];
  saveCustom(); registerCustom();
  ed.prog.editing = null;
  if (!PROGRESSIONS[state.prog]) selectProg('blues12');
  else fillSelects();
  renderProgEditor();
  flash(ui.pe.msg, 'Eliminato.');
}

// ---------- editor: linee di basso ----------
function buildLineEditor() {
  ui.le = {};
  ui.le.name = el('input', { type: 'text', class: 'text', placeholder: 'Nome della linea (es. Groove funk 1)' });
  ui.le.name.addEventListener('input', () => { ed.line.name = ui.le.name.value; });
  ui.le.drum = el('select', { 'aria-label': 'Batteria abbinata' });
  options(ui.le.drum, Object.entries(DRUM_STYLES).map(([k, d]) => [k, d.label]), ed.line.drum);
  ui.le.drum.addEventListener('change', () => { ed.line.drum = ui.le.drum.value; lineChanged(true); });
  ui.le.stacc = el('input', { type: 'checkbox' });
  ui.le.stacc.addEventListener('change', () => { ed.line.staccato = ui.le.stacc.checked; lineChanged(); });
  ui.le.grid = el('div', { class: 'seq line-grid' });
  ui.le.msg = el('span', { class: 'hint' });
  ui.le.del = el('button', { class: 'btn', onclick: deleteLine }, '🗑 Elimina');
  return el('details', { class: 'card editor' },
    el('summary', {}, '✎ Crea la tua linea di basso'),
    el('p', { class: 'hint' }, 'Una battuta in sedicesimi. Ogni riga è una nota dell’accordo (si adatta da sola a ogni accordo del giro). Tocca: nota → accento → ghost → vuoto. Ogni nota dura fino alla successiva. “5ª giù” è la quinta sotto la fondamentale, “Avvic.” una nota cromatica che porta all’accordo seguente.'),
    ui.le.name,
    el('div', { class: 'grid2', style: 'margin-top:8px' },
      el('label', {}, 'Batteria abbinata', ui.le.drum),
      el('label', { class: 'inline' }, ui.le.stacc, 'Note staccate')),
    ui.le.grid,
    el('div', { class: 'row', style: 'margin-top:10px' },
      el('button', { class: 'btn', onclick: copyLine }, '⧉ Copia la linea selezionata'),
      el('button', { class: 'btn', onclick: () => { ed.line.grid = Array(16).fill(null); lineChanged(); } }, 'Svuota')),
    el('div', { class: 'row', style: 'margin-top:8px' },
      el('button', { class: 'btn', onclick: tryLine }, '▶ Prova'),
      el('button', { class: 'btn primary', onclick: saveLine }, '💾 Salva'),
      ui.le.del),
    ui.le.msg);
}

const VCH = (v) => (v >= 0.95 ? 'X' : v < 0.6 ? 'o' : 'x');
const CHV = { X: 1, x: 0.8, o: 0.45 };

function renderLineEditor() {
  if (!ui.le) return;
  ui.le.name.value = ed.line.name;
  ui.le.drum.value = ed.line.drum;
  ui.le.stacc.checked = ed.line.staccato;
  ui.le.grid.replaceChildren(...TOKENS.map(([tok, name]) => el('div', { class: 'seq-row' },
    el('span', { class: 'name' }, name),
    ed.line.grid.map((n, st) => el('button', {
      class: 'cell ' + (n && n.tok === tok ? n.v : ''), 'aria-label': `${name} step ${st + 1}`,
      onclick: () => {
        const cur = ed.line.grid[st];
        if (cur && cur.tok === tok) {
          const next = { x: 'X', X: 'o', o: null }[cur.v];
          ed.line.grid[st] = next ? { tok, v: next } : null;
        } else ed.line.grid[st] = { tok, v: 'x' };
        lineChanged();
      },
    })))));
  ui.le.del.hidden = !ed.line.editing;
}

function lineToEv() {
  const steps = ed.line.grid.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  return steps.map((st, j) => {
    let len = (j + 1 < steps.length ? steps[j + 1] : 16) - st;
    if (ed.line.staccato) len = Math.max(1, Math.ceil(len / 2));
    const n = ed.line.grid[st];
    return [st, len, n.tok, CHV[n.v]];
  });
}
function registerDraftLine() {
  BASS_STYLES.__draft = { label: '✎ Bozza della linea (non salvata)', drum: ed.line.drum, bpm, ev: lineToEv() };
}
function lineChanged(drumChanged = false) {
  if (state.style === '__draft') {
    registerDraftLine();
    if (drumChanged) { drumPattern = clonePattern(ed.line.drum); if (isMine()) transport.swing = DRUM_STYLES[ed.line.drum].swing; }
    rebuild();
  }
  renderLineEditor();
}
function copyLine() {
  const s = BASS_STYLES[state.style];
  if (!s || state.style === '__draft') return;
  if (s.walking) { flash(ui.le.msg, 'Il walking bass è generato in automatico: scegli un altro stile da copiare.'); return; }
  const grid = Array(16).fill(null);
  s.ev.forEach(([st, , tok, v]) => { grid[st] = { tok, v: VCH(v) }; });
  ed.line = { name: s.custom ? custom.styles[s.custom].label : s.label + ' (mia)', drum: s.drum, staccato: false, grid, editing: s.custom || null };
  renderLineEditor();
}
function tryLine() {
  if (!lineToEv().length) { flash(ui.le.msg, 'Aggiungi almeno una nota.'); return; }
  registerDraftLine();
  selectStyle('__draft');
  if (!isMine()) start();
}
function saveLine() {
  const ev = lineToEv();
  if (!ev.length) { flash(ui.le.msg, 'Aggiungi almeno una nota.'); return; }
  const id = ed.line.editing || Date.now().toString(36);
  const label = (ed.line.name || '').trim() || `La mia linea ${Object.keys(custom.styles).length + 1}`;
  custom.styles[id] = { label, drum: ed.line.drum, bpm, ev };
  saveCustom(); registerCustom();
  delete BASS_STYLES.__draft;
  ed.line.editing = id; ed.line.name = label;
  selectStyle('cs_' + id);
  renderLineEditor();
  flash(ui.le.msg, `Salvata come “${label}” ✓`);
}
function deleteLine() {
  const id = ed.line.editing;
  if (!id || !confirm(`Eliminare la linea “${custom.styles[id].label}”?`)) return;
  delete custom.styles[id];
  saveCustom(); registerCustom();
  ed.line.editing = null;
  if (!BASS_STYLES[state.style]) selectStyle('boogie');
  else fillSelects();
  renderLineEditor();
  flash(ui.le.msg, 'Eliminata.');
}

export default {
  id: 'basslines',
  title: 'Linee di basso',
  short: 'Linee',
  icon: ICON,
  mount,
};
