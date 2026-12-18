// Avvio dell'app: navigazione tra le sezioni, impostazioni, service worker
import { settings } from './settings.js';
import { TUNINGS } from './theory.js';
import { $, el, options } from './util.js';
import tuner from './tuner.js';
import metronome from './metronome.js';
import drums from './drums.js';
import basslines from './basslines.js';
import scales from './scales.js';
import looper from './looper.js';
import ear from './ear.js';
import slowdown from './slowdown.js';
import diary from './diary.js';

// Le prime 4 sezioni hanno una scheda in basso; le altre stanno sotto "Altro"
const mainModules = [tuner, metronome, drums, basslines];
const extraModules = [looper, slowdown, ear, scales, diary];

const more = {
  id: 'more',
  title: 'Altri strumenti',
  short: 'Altro',
  icon: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>',
  mount(root) {
    const tile = (m) => {
      const a = el('a', { href: '#' + m.id, class: 'tool' },
        el('span', { class: 'tool-icon' }),
        el('span', { class: 'tool-text' }, el('b', {}, m.title), el('span', {}, m.desc || '')));
      a.querySelector('.tool-icon').innerHTML = m.icon;
      return a;
    };
    root.append(
      el('div', { class: 'tools' }, extraModules.map(tile)),
      el('p', { class: 'hint', style: 'text-align:center' }, 'Le sezioni principali sono nella barra in basso.'),
      el('p', { class: 'credit' }, 'Sviluppato da Flavio Rossoni'),
    );
  },
};

const modules = [...mainModules, ...extraModules, more];
const pages = $('#pages');
const tabbar = $('#tabbar');
let current = null;

for (const m of modules) {
  m.section = el('section', { class: 'page', id: 'page-' + m.id, hidden: true });
  pages.append(m.section);
  m.mount(m.section);
}
for (const m of [...mainModules, more]) {
  const btn = el('a', { href: '#' + m.id, class: 'tab', 'data-id': m.id },
    el('span', { class: 'tab-icon' }), el('span', { class: 'tab-label' }, m.short || m.title));
  btn.querySelector('.tab-icon').innerHTML = m.icon;
  tabbar.append(btn);
}

function route() {
  const id = location.hash.slice(1) || modules[0].id;
  const next = modules.find((m) => m.id === id) || modules[0];
  if (next === current) return;
  if (current) { current.section.hidden = true; current.hide && current.hide(); }
  current = next;
  current.section.hidden = false;
  current.show && current.show();
  $('#page-title').textContent = current.title;
  const tabId = extraModules.includes(current) ? 'more' : current.id;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.id === tabId));
  $('#btn-back').hidden = !extraModules.includes(current);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();
$('#btn-back').addEventListener('click', () => { location.hash = '#more'; });

// ---------- impostazioni ----------
const dlg = $('#settings-dialog');
const notation = $('#set-notation');
const tuning = $('#set-tuning');
const a4 = $('#set-a4');
const vol = $('#set-volume');
options(tuning, Object.entries(TUNINGS).map(([k, t]) => [k, t.label]), settings.get('tuning'));

function syncSettingsUI() {
  notation.value = settings.get('notation');
  tuning.value = settings.get('tuning');
  a4.value = settings.get('a4');
  $('#set-a4-val').textContent = settings.get('a4');
  vol.value = settings.get('volume');
}
$('#btn-settings').addEventListener('click', () => { syncSettingsUI(); dlg.showModal(); });
notation.addEventListener('change', () => settings.set('notation', notation.value));
tuning.addEventListener('change', () => settings.set('tuning', tuning.value));
a4.addEventListener('input', () => { settings.set('a4', Number(a4.value)); $('#set-a4-val').textContent = a4.value; });
vol.addEventListener('input', () => settings.set('volume', Number(vol.value)));
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

// ---------- installazione ----------
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const hint = $('#install-hint');
if (standalone) hint.textContent = 'App installata ✓';
else if (isIOS) hint.textContent = 'Per installarla su iPhone/iPad: apri in Safari → tasto Condividi → "Aggiungi alla schermata Home".';
else hint.textContent = 'Per installarla: menu del browser → "Installa app" o "Aggiungi a schermata Home".';

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const b = el('button', { class: 'btn', type: 'button' }, 'Installa BassLab');
  b.addEventListener('click', async () => {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null; b.remove();
  });
  hint.replaceChildren(b);
});

// Chiede al browser di non cancellare registrazioni e diario quando lo spazio scarseggia
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
