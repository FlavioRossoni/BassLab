# BassLab 🎸

*Sviluppato da Flavio Rossoni*

Una PWA (Progressive Web App) per chi suona il basso elettrico. Funziona su **Android, iPhone/iPad e computer**, si installa sulla schermata Home e funziona anche **offline**.

## Funzioni

La barra in basso porta alle 4 sezioni principali. Le altre si trovano sotto **Altro**.

| Sezione | Cosa fa |
|---|---|
| **Accordatore** | Accordatore cromatico tramite microfono (algoritmo YIN), adatto anche alle note gravi del basso (fino al Si basso). Lancetta in cent, accordature 4/5/6 corde, Drop D, mezzo tono sotto, un tono sotto, Drop C. Tocchi una corda e senti la nota di riferimento. |
| **Metronomo** | 30–300 BPM, tap tempo, tempi 2/4 → 12/8, accenti modificabili, suddivisioni, 3 suoni. **Allenamento velocità** e **battute mute**. |
| **Basi ritmiche** | Drum machine con 12 stili, swing regolabile, fill ogni 4 battute e griglia a 16 step modificabile. |
| **Linee di basso** | 11 giri di accordi × 11 stili di linea in tutte le tonalità, tablatura a tempo, batteria e accordi d'accompagnamento. **Editor**: crea e salva i tuoi giri di accordi (in gradi, si trasportano da soli) e le tue linee di basso (griglia a 16 step con note dell'accordo, accenti e ghost note). |
| **Looper e registratore** | Loop a strati sincronizzati col tempo (1–8 battute) con sovraincisioni, volume/mute per strato e annulla. Registrazione libera sopra click o batteria. Le registrazioni restano salvate nell'app: si possono riascoltare, rinominare e scaricare o condividere in WAV. Compensazione della latenza con calibrazione automatica. |
| **Rallentatore** | Apri un brano (mp3, m4a, wav…) e rallentalo dal 25% al 150% **senza cambiare l'intonazione**. Puoi anche cambiarne la tonalità (±12 semitoni) e ripetere un passaggio in loop A–B, con regolazione al decimo di secondo. Filtri: esalta il basso, solo frequenze basse, **togli il basso** per suonarci sopra. |
| **Allenamento orecchio** | Intervalli (ascendenti, discendenti, armonici), accordi (9 tipi) e gradi della scala dopo una cadenza. Tre livelli, statistiche per voce, e le domande che sbagli tornano più spesso. |
| **Scale** | Tastiera interattiva con 19 scale/arpeggi, note o intervalli, 12–24 tasti, esercizio a tempo. |
| **Diario di pratica** | Registra da solo il tempo passato su metronomo, basi, linee, scale, looper, orecchio e rallentatore. Obiettivo giornaliero, giorni di fila, grafico degli ultimi 7 giorni, minuti per attività, **record di BPM** per esercizio, cronometro per lo studio senza app, sessioni manuali, backup JSON ed esportazione CSV. |

Impostazioni (⚙️): notazione Do‑Re‑Mi o C‑D‑E, accordatura, calibrazione del La (430–450 Hz), volume.

## Pubblicazione su GitHub Pages (5 minuti)

1. Crea un nuovo repository su GitHub (es. `basslab`), pubblico.
2. Carica **tutti i file di questa cartella** nella radice del repository
   (dal sito: *Add file → Upload files*, trascina tutto e fai *Commit*), oppure da terminale:
   ```bash
   git init
   git add .
   git commit -m "Prima versione di BassLab"
   git branch -M main
   git remote add origin https://github.com/TUO-UTENTE/basslab.git
   git push -u origin main
   ```
3. Nel repository vai su **Settings → Pages**, in *Build and deployment* scegli
   **Source: Deploy from a branch**, branch **main**, cartella **/ (root)**, poi *Save*.
4. Dopo circa un minuto l'app è online su `https://TUO-UTENTE.github.io/basslab/`.

> GitHub Pages usa HTTPS: è obbligatorio sia per il microfono (accordatore) sia per l'installazione come app.

## Installazione sul telefono

- **Android (Chrome):** apri il link → menu ⋮ → *Installa app* (oppure usa il pulsante in ⚙️ Impostazioni).
- **iPhone/iPad (Safari):** apri il link → tasto *Condividi* → *Aggiungi alla schermata Home*.

## Provarla sul computer

Serve un piccolo server locale (aprendo `index.html` con doppio clic i moduli JavaScript non vengono caricati):

```bash
cd basslab
python3 -m http.server 8000
# poi apri http://localhost:8000
```

## Aggiornare l'app

1. Dopo ogni modifica, apri `sw.js` e aumenta il numero in `VERSION` (es. da `basslab-v9` a `basslab-v10`). Senza questo cambio i telefoni continuano a usare la versione che hanno già.
2. Carica i file su GitHub e aspetta che la pubblicazione finisca (spunta verde nella scheda **Actions**).
3. Chi apre l'app con internet scarica la nuova versione in sottofondo e vede il riquadro **Nuova versione disponibile**: toccando **Aggiorna** l'app si riavvia già aggiornata. Se tocca **Più tardi**, la nuova versione parte alla prossima riapertura dell'app.

Il numero di versione si vede in **⚙️ Impostazioni → Versione dell'app**; il pulsante **Cerca aggiornamenti** controlla subito se ce n'è una nuova. Diario, impostazioni e registrazioni non vengono toccati dagli aggiornamenti.

## Struttura del progetto

```
index.html              pagina principale
manifest.webmanifest    dati per l'installazione (nome, icone, colori)
sw.js                   service worker (funzionamento offline)
css/style.css           grafica
js/app.js               navigazione e impostazioni
js/audio.js             motore audio: scheduler, suoni di batteria, basso e click (tutti sintetizzati)
js/theory.js            note, accordature, scale
js/tuner.js             accordatore
js/metronome.js         metronomo
js/drums.js             basi ritmiche (stili in STYLES)
js/basslines.js         linee di basso (PROGRESSIONS e BASS_STYLES)
js/scales.js            scale e tastiera
js/looper.js            looper, registrazione libera, archivio registrazioni
js/rec-worklet.js       AudioWorklet che registra il microfono con precisione al campione
js/slowdown.js          rallentatore
js/stretch-worker.js    algoritmo WSOLA (rallenta senza cambiare intonazione), in un Web Worker
js/ear.js               allenamento dell'orecchio
js/diary.js             diario di pratica
js/db.js                archivio IndexedDB e codifica WAV
icons/                  icone dell'app
```

Nessuna dipendenza esterna e nessun passaggio di build: è JavaScript puro.

### Aggiungere uno stile di batteria
In `js/drums.js`, aggiungi una voce a `STYLES`. Ogni traccia è una stringa di 16 caratteri (sedicesimi di una battuta in 4/4): `X` accento, `x` colpo, `o` ghost note, `.` pausa.

### Aggiungere una linea di basso
In `js/basslines.js`, aggiungi una voce a `BASS_STYLES` con eventi `[step, durata, nota, intensità]`, dove nota è `R` (fondamentale), `3`, `5`, `6`, `7`, `8` (ottava), `5-` (quinta sotto) o `A` (nota di avvicinamento all'accordo successivo).

## Dove finiscono i dati
Diario, statistiche dell'orecchio, giri e linee personalizzati e registrazioni restano **solo sul dispositivo** (localStorage e IndexedDB del browser): non c'è nessun server. Se cancelli i dati del sito o disinstalli l'app li perdi, quindi usa ogni tanto il backup del diario e scarica le registrazioni che vuoi tenere.

## Note per iPhone
- Se non senti audio, controlla l'interruttore silenzioso e il volume.
- Per il looper conviene usare le cuffie, così il microfono registra il basso e non il click. Con le cuffie la calibrazione automatica della latenza non funziona: imposta il valore a mano.
- I brani acquistati o in streaming protetti (Apple Music, Spotify) non si possono aprire nel rallentatore. Funzionano i file mp3/m4a/wav salvati in File.
- Gli altoparlanti del telefono non riproducono bene le frequenze più basse del basso: per ascoltare la linea al meglio usa cuffie o un altoparlante esterno.
