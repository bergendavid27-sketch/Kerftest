# KerfTest · FABER Suite

Snijoptimalisatie en zaagbegeleiding voor de werkplaats.  
Onderdeel van de **FABER** app suite.

---

## Mapstructuur

```
faber-kerftest/
├── index.html          ← App shell + HTML
├── styles.css          ← FABER light industrial styling
├── app.js              ← Hoofd controller (navigatie, UI, state)
├── optimizer.js        ← Snijoptimalisatie engine
├── saw-mode.js         ← Zaagmodus controller
├── service-worker.js   ← Offline caching
├── manifest.json       ← PWA manifest
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
└── README.md
```

---

## Lokaal draaien

### Python (aanbevolen)
```bash
cd faber-kerftest
python3 -m http.server 8080
```
Open: **http://localhost:8080**

### Node.js
```bash
npx serve faber-kerftest
```

> ⚠️ Gebruik altijd `http://localhost` — niet `file://`. De Service Worker werkt alleen via HTTP/HTTPS.

---

## GitHub Pages

1. Maak repository `kerftest` aan op GitHub
2. Upload alle bestanden naar de root van `main`
3. Ga naar **Settings → Pages → Deploy from branch → main → / (root)**
4. App live op: `https://jouwnaam.github.io/kerftest/`

---

## Als PWA installeren

### Android (Chrome)
- Installatiebanner verschijnt automatisch
- Of: ⋮ menu → **Toevoegen aan startscherm**

### iPhone/iPad (Safari)
- Tik op **Delen** (□↑)
- **Zet op beginscherm**

### Desktop (Chrome/Edge)
- Klik op ⊕ in de adresbalk

---

## App-functionaliteit

### Snijlijst (Balken/Latten)
- Voer benodigde stukken in: `lengte × aantal`
- Voer beschikbaar materiaal in: `lengte × voorraad (0 = onbeperkt)`
- Druk **Bereken** → optimale verdeling over balken

**Minimum lengte regel (650 mm standaard):**
- Stukken korter dan 650 mm worden **samengevoegd** als dat kan
- Anders worden ze **verlengd** naar 650 mm
- Beide gevallen worden duidelijk gemarkeerd

### Zaagmodus
- Stap-voor-stap begeleiding per snede
- Enorm grote maten, hoog contrast
- **Tik** voor volgende · **Veeg rechts** voor vorige
- Voortgang automatisch opgeslagen → hervatten na onderbreking
- Optioneel: **WakeLock** houdt scherm aan

### Instellingen
- Kerf (mm)
- Minimale stuklengte (mm)
- Scherm wakker houden (WakeLock API)

---

## Technisch

- Pure HTML / CSS / Vanilla JavaScript — geen frameworks
- First-Fit Decreasing (FFD) bin packing algoritme
- Service Worker met cache-first strategie
- localStorage voor persistentie
- WakeLock API voor scherm wakker houden
- Vibration API voor feedback in zaagmodus
