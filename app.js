/* ═══════════════════════════════════════════════════════
   FABER · KerfTest — Main Application Controller
   ═══════════════════════════════════════════════════════ */

'use strict';

const App = (() => {

  // ── STATE ──────────────────────────────────────────────
  let currentTab = 'home';
  let currentSubTab = 'batten'; // 'batten' | 'sheet'
  let lastResult = null;
  let deferredInstall = null;
  let toastTimer = null;

  const defaultSettings = {
    kerf: 3.2,
    minLength: 650,
    wakeLock: false,
    unit: 'mm',
  };

  // ── INIT ───────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    navigate('home');
    registerSW();
    initInstallPrompt();
    checkResume();

    // Restore last result if available
    try {
      const saved = JSON.parse(localStorage.getItem('kerftest_last_result'));
      if (saved) lastResult = saved;
    } catch {}
  });

  // ── SERVICE WORKER ─────────────────────────────────────
  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    }
  }

  // ── INSTALL ────────────────────────────────────────────
  function initInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstall = e;
      document.getElementById('install-banner').classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      document.getElementById('install-banner').classList.add('hidden');
      deferredInstall = null;
    });
  }

  function installPWA() {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.then(() => {
      deferredInstall = null;
      document.getElementById('install-banner').classList.add('hidden');
    });
  }

  function dismissInstall() {
    document.getElementById('install-banner').classList.add('hidden');
  }

  // ── SETTINGS ───────────────────────────────────────────
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('kerftest_settings_v2') || '{}');
      Object.assign(defaultSettings, s);
    } catch {}
    return defaultSettings;
  }

  function saveSettings() {
    const s = {
      kerf:      parseFloat(document.getElementById('set-kerf')?.value) || 3.2,
      minLength: parseFloat(document.getElementById('set-minlen')?.value) || 650,
      wakeLock:  document.getElementById('set-wakelock')?.classList.contains('on') || false,
      unit:      'mm',
    };
    Object.assign(defaultSettings, s);
    localStorage.setItem('kerftest_settings_v2', JSON.stringify(s));
    showToast('Instellingen opgeslagen');
  }

  function getSettings() { return defaultSettings; }

  // ── NAVIGATION ─────────────────────────────────────────
  function navigate(tab) {
    currentTab = tab;
    document.querySelectorAll('.nav-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tab === tab);
    });

    const content = document.getElementById('main-content');
    const topbarActions = document.getElementById('topbar-actions');
    topbarActions.innerHTML = '';

    switch (tab) {
      case 'home':     renderHome(content, topbarActions);     break;
      case 'cutlist':  renderCutList(content, topbarActions);  break;
      case 'sawmode':  renderSawTab(content, topbarActions);   break;
      case 'settings': renderSettings(content, topbarActions); break;
    }
  }

  // ── CHECK RESUME ──────────────────────────────────────
  function checkResume() {
    // Called after exiting saw mode; re-render home to show/hide resume button
    if (currentTab === 'home') navigate('home');
  }

  // ── HOME ───────────────────────────────────────────────
  function renderHome(el, actions) {
    const s = getSettings();
    const hasResume = SawMode.hasSavedProgress();

    el.innerHTML = `
      <div class="page">
        <div class="home-hero">
          <div class="home-hero-sub">FABER Suite · v1.0</div>
          <h1 class="home-hero-title">Snij<span>planner</span></h1>
          <p class="home-hero-desc">Optimaliseer balken & latten.<br>Stap-voor-stap zaagbegeleiding.</p>
        </div>

        <div class="home-grid">
          <div class="home-card primary" onclick="App.navigate('cutlist')">
            <span class="home-card-icon">◫</span>
            <div>
              <div class="home-card-label">Nieuw snijplan</div>
              <div class="home-card-sub">BALKEN / LATTEN</div>
            </div>
            <span class="home-card-arrow">→</span>
          </div>
          <div class="home-card" onclick="App.navigate('sawmode')">
            <span class="home-card-icon">◈</span>
            <div class="home-card-label">Zaagmodus</div>
            <div class="home-card-sub">STAP-VOOR-STAP</div>
          </div>
          <div class="home-card" onclick="App.navigate('settings')">
            <span class="home-card-icon">⚙</span>
            <div class="home-card-label">Instellingen</div>
            <div class="home-card-sub">KERF · MATEN</div>
          </div>
        </div>

        ${hasResume ? `
        <div class="card" style="border-color: var(--green); background: var(--green-bg);">
          <div class="card-body" style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:24px;">▶</span>
            <div style="flex:1">
              <div style="font-weight:700;font-size:15px;color:var(--green)">Doorgaan met zagen</div>
              <div style="font-size:12px;color:var(--text-3);font-family:var(--font-mono);margin-top:2px;">Onderbroken sessie gevonden</div>
            </div>
            <button class="btn btn-saw" style="width:auto;padding:10px 16px;font-size:14px;" onclick="SawMode.resume()">Hervat</button>
          </div>
        </div>
        ` : ''}

        <div class="home-status">
          <div class="home-status-title">Instellingen</div>
          <div class="status-row">
            <span class="status-key">Kerf</span>
            <span class="status-val">${s.kerf} mm</span>
          </div>
          <div class="status-row">
            <span class="status-key">Min. stuklengte</span>
            <span class="status-val accent">${s.minLength} mm</span>
          </div>
          <div class="status-row">
            <span class="status-key">Scherm wakker</span>
            <span class="status-val ${s.wakeLock ? 'green' : ''}">${s.wakeLock ? 'Aan' : 'Uit'}</span>
          </div>
        </div>
      </div>
    `;
  }

  // ── CUT LIST INPUT ─────────────────────────────────────
  let battenPieces = [{ length: '', qty: 1 }];
  let battenStocks = [{ length: '', qty: 0 }];

  function renderCutList(el, actions) {
    actions.innerHTML = `
      <button class="topbar-btn" onclick="App.runOptimizer()">Bereken ▶</button>
    `;

    el.innerHTML = `
      <div class="page">
        <div class="sub-tabs">
          <button class="sub-tab ${currentSubTab === 'batten' ? 'active' : ''}" onclick="App.setSubTab('batten')">Balken / Latten</button>
          <button class="sub-tab ${currentSubTab === 'sheet' ? 'active' : ''}" onclick="App.setSubTab('sheet')">Platen</button>
        </div>

        ${currentSubTab === 'batten' ? renderBattenInputs() : renderSheetPlaceholder()}
      </div>
    `;
  }

  function setSubTab(tab) {
    currentSubTab = tab;
    navigate('cutlist');
  }

  function renderBattenInputs() {
    const s = getSettings();
    return `
      <!-- Required Pieces -->
      <div class="section-title">Benodigde stukken</div>
      <div class="card">
        <div class="card-header">
          <span class="card-title">Stukken</span>
          <div class="piece-col-labels">
            <span class="piece-col-label qty-col">Aantal</span>
            <span class="piece-col-label len-col">Lengte (mm)</span>
          </div>
        </div>
        <div class="card-body" style="padding:8px 12px 12px;">
          <div class="piece-list" id="pieces-list">
            ${battenPieces.map((p, i) => renderPieceRow(p, i, 'pieces')).join('')}
          </div>
          <button class="add-row-btn" onclick="App.addRow('pieces')">＋ Stuk toevoegen</button>
        </div>
      </div>

      <!-- Stock -->
      <div class="section-title">Beschikbaar materiaal</div>
      <div class="card">
        <div class="card-header">
          <span class="card-title">Voorraad balken</span>
          <div class="piece-col-labels">
            <span class="piece-col-label qty-col">Aantal</span>
            <span class="piece-col-label len-col">Lengte (mm)</span>
          </div>
        </div>
        <div class="card-body" style="padding:8px 12px 12px;">
          <div class="piece-list" id="stocks-list">
            ${battenStocks.map((s, i) => renderPieceRow(s, i, 'stocks')).join('')}
          </div>
          <button class="add-row-btn" onclick="App.addRow('stocks')">＋ Balk toevoegen</button>
        </div>
      </div>

      <!-- Saw Settings -->
      <div class="section-title">Zaaginstellingen</div>
      <div class="card">
        <div class="card-body">
          <div class="input-row">
            <div class="field">
              <label class="field-label">Kerf <span class="field-hint">mm</span></label>
              <input id="kerf-input" class="input large" type="number" step="0.1" value="${s.kerf}" inputmode="decimal" />
            </div>
            <div class="field">
              <label class="field-label">Min. lengte <span class="field-hint">mm</span></label>
              <input id="minlen-input" class="input large" type="number" value="${s.minLength}" inputmode="numeric" />
            </div>
          </div>
        </div>
      </div>

      <button class="btn btn-primary mt16" onclick="App.runOptimizer()">▶ Bereken snijplan</button>

      <!-- Results -->
      <div id="results-area"></div>
    `;

    // Re-render results if available
    setTimeout(() => {
      if (lastResult) renderResults(lastResult);
    }, 0);
  }

  function renderPieceRow(piece, idx, listType) {
    const isStock = listType === 'stocks';
    const qtyPlaceholder = isStock ? '0=∞' : 'st.';
    return `
      <div class="piece-row" id="${listType}-row-${idx}">
        <input
          class="piece-input piece-qty"
          type="number"
          inputmode="numeric"
          placeholder="${qtyPlaceholder}"
          value="${piece.qty}"
          min="0"
          onchange="App.updateRow('${listType}', ${idx}, 'qty', this.value)"
          onfocus="this.select()"
        />
        <input
          class="piece-input piece-len"
          type="number"
          inputmode="numeric"
          placeholder="mm"
          value="${piece.length}"
          min="1"
          onchange="App.updateRow('${listType}', ${idx}, 'length', this.value)"
          onfocus="this.select()"
        />
        <button class="piece-delete" onclick="App.deleteRow('${listType}', ${idx})">×</button>
      </div>
    `;
  }

  function renderSheetPlaceholder() {
    return `
      <div class="coming-soon">
        <span class="coming-soon-icon">◫</span>
        <div class="coming-soon-title">Platen Optimizer</div>
        <div class="coming-soon-sub">2D nestoptimalisatie voor plaatmateriaal.<br>Beschikbaar in versie 2.</div>
      </div>
    `;
  }

  function addRow(listType) {
    if (listType === 'pieces') {
      battenPieces.push({ length: '', qty: 1 });
    } else {
      battenStocks.push({ length: '', qty: 0 });
    }
    navigate('cutlist');
    // Focus qty input of new row
    setTimeout(() => {
      const list = document.getElementById(`${listType}-list`);
      if (list) {
        const rows = list.querySelectorAll('.piece-row');
        if (rows.length) {
          const lastQty = rows[rows.length - 1].querySelector('.piece-qty');
          if (lastQty) lastQty.focus();
        }
      }
    }, 50);
  }

  function deleteRow(listType, idx) {
    if (listType === 'pieces') {
      if (battenPieces.length <= 1) return;
      battenPieces.splice(idx, 1);
    } else {
      if (battenStocks.length <= 1) return;
      battenStocks.splice(idx, 1);
    }
    navigate('cutlist');
  }

  function updateRow(listType, idx, field, value) {
    if (listType === 'pieces') {
      battenPieces[idx][field] = field === 'qty' ? parseInt(value) || 1 : parseFloat(value) || '';
    } else {
      battenStocks[idx][field] = field === 'qty' ? parseInt(value) || 0 : parseFloat(value) || '';
    }
  }

  function runOptimizer() {
    // Collect current values from DOM inputs
    collectInputValues();

    const pieces = battenPieces.filter(p => p.length > 0 && p.qty > 0);
    const stocks = battenStocks.filter(s => s.length > 0);

    if (!pieces.length) { showToast('Voer minimaal één stuk in'); return; }
    if (!stocks.length) { showToast('Voer minimaal één balk in'); return; }

    const kerf = parseFloat(document.getElementById('kerf-input')?.value) || defaultSettings.kerf;
    const minLen = parseFloat(document.getElementById('minlen-input')?.value) || defaultSettings.minLength;

    const result = Optimizer.optimize(pieces, stocks, kerf, minLen);

    if (result.error) { showToast(result.error); return; }

    lastResult = result;
    try { localStorage.setItem('kerftest_last_result', JSON.stringify(result)); } catch {}

    renderResults(result);

    // Scroll to results
    setTimeout(() => {
      const ra = document.getElementById('results-area');
      if (ra) ra.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }

  function collectInputValues() {
    // inputs[0] = qty, inputs[1] = length (qty-first layout)
    document.querySelectorAll('#pieces-list .piece-row').forEach((row, i) => {
      const qtyEl  = row.querySelector('.piece-qty');
      const lenEl  = row.querySelector('.piece-len');
      if (qtyEl  && battenPieces[i]) battenPieces[i].qty    = parseInt(qtyEl.value)   || 1;
      if (lenEl  && battenPieces[i]) battenPieces[i].length = parseFloat(lenEl.value) || '';
    });
    document.querySelectorAll('#stocks-list .piece-row').forEach((row, i) => {
      const qtyEl  = row.querySelector('.piece-qty');
      const lenEl  = row.querySelector('.piece-len');
      if (qtyEl  && battenStocks[i]) battenStocks[i].qty    = parseInt(qtyEl.value)   || 0;
      if (lenEl  && battenStocks[i]) battenStocks[i].length = parseFloat(lenEl.value) || '';
    });
  }

  function renderResults(result) {
    const ra = document.getElementById('results-area');
    if (!ra) return;

    const { bins, warnings, stats } = result;

    let html = `
      <div style="margin-top:24px;">
        <div class="section-title">Resultaat</div>

        <!-- Warnings -->
        ${warnings.map(w => `
          <div class="warning-box ${w.type}">
            <span class="warning-icon">${w.type === 'combined' ? '⚡' : '⚠'}</span>
            <span>${w.message}</span>
          </div>
        `).join('')}

        <!-- Summary stats -->
        <div class="result-summary">
          <div class="summary-stat">
            <span class="summary-val accent">${stats.totalBeams}</span>
            <span class="summary-key">Balken</span>
          </div>
          <div class="summary-stat">
            <span class="summary-val">${stats.totalCuts}</span>
            <span class="summary-key">Sneden</span>
          </div>
          <div class="summary-stat">
            <span class="summary-val ${stats.wastePercent < 10 ? 'green' : ''}">${stats.wastePercent}%</span>
            <span class="summary-key">Verlies</span>
          </div>
        </div>

        <!-- Per beam -->
        ${bins.map((bin, i) => {
          const wasteClass = bin.waste / bin.stockLength < 0.1 ? 'good' : bin.waste / bin.stockLength > 0.3 ? 'bad' : '';
          const wastePct = Math.round((bin.waste / bin.stockLength) * 100);
          const usedPct = 100 - wastePct;

          return `
            <div class="beam-card">
              <div class="beam-header">
                <span class="beam-title">BALK ${i + 1}</span>
                <span class="beam-length-badge">${bin.stockLength} mm</span>
              </div>
              <div class="beam-cuts">
                ${bin.cuts.map((cut, ci) => `
                  <div class="cut-row ${cut.tag === 'waste' ? 'waste' : ''}">
                    <div class="cut-step">${ci + 1}</div>
                    <div class="cut-length">${cut.length}<span class="cut-length-unit"> mm</span></div>
                    ${cut.tag === 'combined' ? '<span class="cut-tag combined">Samen</span>' : ''}
                    ${cut.tag === 'extended' ? '<span class="cut-tag extended">Verlengd</span>' : ''}
                  </div>
                `).join('')}
                ${bin.waste > 0 ? `
                  <div class="cut-row waste">
                    <div class="cut-step" style="background:var(--border-dark);">~</div>
                    <div class="cut-length" style="color:var(--text-3)">${Math.round(bin.waste)}<span class="cut-length-unit"> mm</span></div>
                    <span class="cut-tag waste">Rest</span>
                  </div>
                ` : ''}
              </div>
              <div class="beam-footer">
                <span style="font-size:11px;color:var(--text-3);letter-spacing:1px;">REST</span>
                <div class="beam-waste-bar-wrap">
                  <div class="beam-waste-bar ${wasteClass}" style="width:${usedPct}%"></div>
                </div>
                <span class="beam-waste-pct">${wastePct}%</span>
              </div>
            </div>
          `;
        }).join('')}

        <!-- Start saw mode -->
        <button class="btn btn-saw mt16" onclick="SawMode.start(App.getLastResult())">
          ◈ Start zaagmodus
        </button>
        <div style="height:8px;"></div>
      </div>
    `;

    ra.innerHTML = html;
  }

  function getLastResult() { return lastResult; }

  // ── SAW TAB ────────────────────────────────────────────
  function renderSawTab(el, actions) {
    const hasResult = !!lastResult;
    const hasResume = SawMode.hasSavedProgress();

    el.innerHTML = `
      <div class="page">
        <div class="section-title">Zaagmodus</div>

        ${hasResume ? `
          <div class="card" style="border-color:var(--green);background:var(--green-bg);margin-bottom:16px;">
            <div class="card-body">
              <div style="font-weight:700;font-size:16px;color:var(--green);margin-bottom:6px;">Onderbroken sessie</div>
              <div style="font-size:13px;color:var(--text-2);font-family:var(--font-mono);margin-bottom:14px;">Er is een opgeslagen zaagprogress gevonden.</div>
              <button class="btn btn-saw" onclick="SawMode.resume()">▶ Doorgaan</button>
            </div>
          </div>
        ` : ''}

        ${hasResult ? `
          <div class="card" style="margin-bottom:16px;">
            <div class="card-header">
              <span class="card-title">Huidig snijplan</span>
              <span style="font-size:12px;font-family:var(--font-mono);color:var(--text-3)">${lastResult.stats.totalBeams} balken · ${lastResult.stats.totalCuts} sneden</span>
            </div>
            <div class="card-body">
              <button class="btn btn-primary" onclick="SawMode.start(App.getLastResult())">◈ Start zaagmodus</button>
            </div>
          </div>
        ` : `
          <div class="empty-state">
            <span class="empty-icon">◫</span>
            <div class="empty-title">Geen snijplan</div>
            <div class="empty-sub">Ga naar Snijlijst,<br>voer je stukken in en bereken.</div>
          </div>
          <button class="btn btn-secondary" style="width:100%" onclick="App.navigate('cutlist')">→ Naar snijlijst</button>
        `}

        <div style="margin-top:24px;">
          <div class="section-title">Hoe werkt het</div>
          <div class="card">
            <div class="card-body" style="display:flex;flex-direction:column;gap:14px;">
              ${['Tik op het scherm voor de volgende snede', 'Veeg links = volgende · Veeg rechts = vorige', 'Grote cijfers, hoog contrast voor in de werkplaats', 'Voortgang wordt automatisch opgeslagen'].map((tip, i) => `
                <div style="display:flex;gap:12px;align-items:flex-start">
                  <div style="width:24px;height:24px;border-radius:50%;background:var(--accent);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-family:var(--font-mono)">${i+1}</div>
                  <div style="font-size:14px;color:var(--text-2);padding-top:3px;line-height:1.4">${tip}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ── SETTINGS ───────────────────────────────────────────
  function renderSettings(el, actions) {
    const s = getSettings();

    actions.innerHTML = `
      <button class="topbar-btn" onclick="App.saveSettings()">Opslaan</button>
    `;

    el.innerHTML = `
      <div class="page">
        <div class="section-title">Zaaginstellingen</div>
        <div class="settings-group">
          <div class="settings-row">
            <div class="settings-row-label">
              <div class="settings-row-title">Zaagsnede (kerf)</div>
              <div class="settings-row-sub">Breedte van het zaagblad</div>
            </div>
            <input id="set-kerf" class="settings-input" type="number" step="0.1" value="${s.kerf}" inputmode="decimal" />
          </div>
          <div class="settings-row">
            <div class="settings-row-label">
              <div class="settings-row-title">Min. stuklengte</div>
              <div class="settings-row-sub">Kortste bruikbaar stuk</div>
            </div>
            <input id="set-minlen" class="settings-input" type="number" value="${s.minLength}" inputmode="numeric" />
          </div>
        </div>

        <div class="section-title">Weergave</div>
        <div class="settings-group">
          <div class="settings-row">
            <div class="settings-row-label">
              <div class="settings-row-title">Scherm wakker houden</div>
              <div class="settings-row-sub">Tijdens zaagmodus (WakeLock)</div>
            </div>
            <button id="set-wakelock" class="toggle ${s.wakeLock ? 'on' : ''}" onclick="this.classList.toggle('on')"></button>
          </div>
        </div>

        <button class="btn btn-primary mt16" onclick="App.saveSettings()">Instellingen opslaan</button>

        <div style="margin-top:32px;">
          <div class="section-title">Over</div>
          <div class="settings-group">
            <div class="settings-row">
              <div class="settings-row-label">
                <div class="settings-row-title">KerfTest</div>
                <div class="settings-row-sub">FABER Suite · v1.0</div>
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-row-label">
                <div class="settings-row-title">Minimale stuklengte regel</div>
                <div class="settings-row-sub">Stukken &lt; min. lengte worden samengevoegd of verlengd</div>
              </div>
            </div>
          </div>
        </div>

        <div style="margin-top:16px;">
          <button class="btn btn-danger" style="width:100%" onclick="App.clearAllData()">Alle data wissen</button>
        </div>
      </div>
    `;
  }

  function clearAllData() {
    if (!confirm('Weet je zeker dat je alle opgeslagen data wil wissen?')) return;
    localStorage.clear();
    lastResult = null;
    battenPieces = [{ length: '', qty: 1 }];
    battenStocks = [{ length: '', qty: 0 }];
    loadSettings();
    navigate('home');
    showToast('Data gewist');
  }

  // ── TOAST ──────────────────────────────────────────────
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  return {
    navigate,
    setSubTab,
    addRow,
    deleteRow,
    updateRow,
    runOptimizer,
    saveSettings,
    clearAllData,
    installPWA,
    dismissInstall,
    checkResume,
    getLastResult,
    showToast,
  };
})();
