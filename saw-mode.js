/* ═══════════════════════════════════════════════════════
   FABER · KerfTest — Saw Mode Controller
   ═══════════════════════════════════════════════════════ */

'use strict';

const SawMode = (() => {

  let steps = [];
  let currentIndex = 0;
  let wakeLock = null;

  // Build steps from optimizer result
  function buildSteps(result) {
    steps = [];
    const bins = result.bins;
    const totalBeams = bins.length;

    bins.forEach((bin, binIdx) => {
      // Beam intro step
      steps.push({
        type: 'beam-intro',
        beamNum: binIdx + 1,
        totalBeams,
        stockLength: bin.stockLength,
        totalCuts: bin.cuts.length,
      });

      // Cut steps
      bin.cuts.forEach((cut, cutIdx) => {
        steps.push({
          type: 'cut',
          beamNum: binIdx + 1,
          totalBeams,
          cutNum: cutIdx + 1,
          totalCuts: bin.cuts.length,
          length: cut.length,
          tag: cut.tag,
          sources: cut.sources,
          isLast: cutIdx === bin.cuts.length - 1,
          nextLength: cutIdx < bin.cuts.length - 1 ? bin.cuts[cutIdx + 1].length : null,
        });
      });
    });

    // Done step
    steps.push({
      type: 'done',
      totalBeams,
      totalCuts: bins.reduce((s, b) => s + b.cuts.length, 0),
    });

    return steps;
  }

  function start(result) {
    steps = buildSteps(result);
    currentIndex = 0;
    saveProgress();
    show();
    render();
    acquireWakeLock();
  }

  function resume() {
    try {
      const saved = JSON.parse(localStorage.getItem('kerftest_saw_v2'));
      if (!saved || !saved.steps) return false;
      steps = saved.steps;
      currentIndex = saved.index || 0;
      show();
      render();
      acquireWakeLock();
      return true;
    } catch {
      return false;
    }
  }

  function show() {
    document.getElementById('saw-overlay').classList.remove('hidden');
    document.getElementById('bottom-nav').style.display = 'none';
    document.getElementById('topbar').style.display = 'none';
  }

  function hide() {
    document.getElementById('saw-overlay').classList.add('hidden');
    document.getElementById('bottom-nav').style.display = '';
    document.getElementById('topbar').style.display = '';
    releaseWakeLock();
  }

  function render() {
    const step = steps[currentIndex];
    if (!step) return;

    const inner = document.getElementById('saw-inner');
    const progressFill = document.getElementById('saw-progress-fill');
    const progressLabel = document.getElementById('saw-progress-label');

    const totalSteps = steps.length;
    const pct = Math.round(((currentIndex) / (totalSteps - 1)) * 100);
    progressFill.style.width = pct + '%';

    if (step.type === 'beam-intro') {
      progressLabel.textContent = `BALK ${step.beamNum} / ${step.totalBeams}`;
      inner.innerHTML = `
        <div class="saw-intro-num">BALK ${step.beamNum} / ${step.totalBeams}</div>
        <div class="saw-intro-size">${step.stockLength}</div>
        <div class="saw-intro-unit">MM · ${step.totalCuts} SNEDE${step.totalCuts !== 1 ? 'N' : ''}</div>
        <div class="saw-head-box">
          <div class="saw-head-label">Koptrim</div>
          <div class="saw-head-val">35 mm</div>
        </div>
        <div class="saw-tap-hint">Tik om te beginnen</div>
      `;

    } else if (step.type === 'cut') {
      progressLabel.textContent = `SNEDE ${step.cutNum} / ${step.totalCuts} · BALK ${step.beamNum}/${step.totalBeams}`;

      let warningHtml = '';
      if (step.tag === 'combined' && step.sources) {
        warningHtml = `<div class="saw-warning">Gecombineerd: ${step.sources.join(' + ')} mm</div>`;
      } else if (step.tag === 'extended') {
        warningHtml = `<div class="saw-warning">Verlengd naar min. ${step.length} mm</div>`;
      }

      const nextHtml = step.nextLength ? `
        <div class="saw-divider"></div>
        <div class="saw-next-wrap">
          <div class="saw-next-label">Volgende</div>
          <div class="saw-next-val">${step.nextLength} mm</div>
        </div>
      ` : '';

      inner.innerHTML = `
        <div class="saw-beam-tag">BALK ${step.beamNum} / ${step.totalBeams}</div>
        <div class="saw-measurement">${step.length}</div>
        <div class="saw-unit">MM</div>
        <div class="saw-cut-label">Snede ${step.cutNum} / ${step.totalCuts}</div>
        ${nextHtml}
        <div class="saw-tap-hint">${step.isLast ? 'Tik — klaar met balk' : 'Tik voor volgende'}</div>
      `;

      // Insert warning after inner if needed
      if (warningHtml) {
        const wrapper = document.querySelector('.saw-overlay');
        let existing = wrapper.querySelector('.saw-warning-outer');
        if (!existing) {
          existing = document.createElement('div');
          existing.className = 'saw-warning-outer';
          wrapper.insertBefore(existing, document.getElementById('saw-inner').nextSibling);
        }
        existing.innerHTML = warningHtml;
      } else {
        const existing = document.querySelector('.saw-warning-outer');
        if (existing) existing.innerHTML = '';
      }

    } else if (step.type === 'done') {
      progressLabel.textContent = `VOLTOOID — ${step.totalBeams} BALKEN`;
      progressFill.style.width = '100%';
      inner.innerHTML = `
        <div class="saw-done-wrap">
          <div class="saw-done-check">✓</div>
          <div class="saw-done-title">KLAAR</div>
          <div class="saw-done-sub">${step.totalBeams} balk${step.totalBeams !== 1 ? 'en' : ''} · ${step.totalCuts} sneden</div>
        </div>
      `;
      clearProgress();
    }
  }

  function next() {
    if (currentIndex < steps.length - 1) {
      currentIndex++;
      saveProgress();
      render();
      vibrate();
    }
  }

  function prev() {
    if (currentIndex > 0) {
      currentIndex--;
      saveProgress();
      render();
    }
  }

  function exit() {
    hide();
    clearProgress();
    if (typeof App !== 'undefined') {
      App.checkResume();
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem('kerftest_saw_v2', JSON.stringify({
        steps,
        index: currentIndex,
      }));
    } catch {}
  }

  function clearProgress() {
    localStorage.removeItem('kerftest_saw_v2');
  }

  function hasSavedProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem('kerftest_saw_v2'));
      return saved && saved.steps && saved.index < saved.steps.length - 1;
    } catch {
      return false;
    }
  }

  function vibrate() {
    if ('vibrate' in navigator) {
      navigator.vibrate(30);
    }
  }

  async function acquireWakeLock() {
    const settings = JSON.parse(localStorage.getItem('kerftest_settings_v2') || '{}');
    if (!settings.wakeLock) return;
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {}
  }

  function releaseWakeLock() {
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }

  // Re-acquire on visibility change
  document.addEventListener('visibilitychange', () => {
    const overlay = document.getElementById('saw-overlay');
    if (document.visibilityState === 'visible' && !overlay.classList.contains('hidden')) {
      acquireWakeLock();
    }
  });

  // Swipe support
  let touchStartX = 0;
  document.getElementById('saw-overlay')?.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });

  document.getElementById('saw-overlay')?.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 60) {
      e.preventDefault();
      if (dx < 0) next();
      else prev();
    }
  });

  return { start, resume, next, prev, exit, hasSavedProgress };
})();
