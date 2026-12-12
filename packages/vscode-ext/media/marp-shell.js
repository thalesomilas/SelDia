// =============================================================================
// SelDiA — Marp Slide Preview shell script
// =============================================================================
// Served as a static webview resource (loaded with a CSP nonce from
// preview-panel.ts) instead of being inlined into the shell HTML, so Marp deck
// content can never inject executable script into the preview webview.
//
// Configuration (speaker notes) is passed from the extension host as an
// escaped JSON blob on `window.__SELDIA_MARP_CONFIG__`, written by
// preview-panel.ts just before this script is loaded.
// =============================================================================
(function() {
  'use strict';
  const config = window.__SELDIA_MARP_CONFIG__ || {};
  const vscode = acquireVsCodeApi();
  const container = document.getElementById('slides');
  const notes = Array.isArray(config.notes) ? config.notes : [];

  const sections = Array.from(document.querySelectorAll('#slides svg[data-marpit-svg]'));
  let idx = 0;

  function fit() {
    const active = sections[idx];
    if (!active) return;
    const viewBox = active.getAttribute('viewBox');
    let naturalW = 1280, naturalH = 720;
    if (viewBox) {
      const parts = viewBox.split(/\s+/).map(Number);
      if (parts.length === 4) { naturalW = parts[2]; naturalH = parts[3]; }
    }
    const pad = 24;
    const availW = container.clientWidth - pad * 2;
    const availH = container.clientHeight - pad * 2;
    const scale = Math.max(0.05, Math.min(availW / naturalW, availH / naturalH));
    active.style.width = naturalW + 'px';
    active.style.height = naturalH + 'px';
    active.style.transform = 'scale(' + scale + ')';
  }

  const notesEl = document.getElementById('notes');
  const notesToggle = document.getElementById('notesToggle');
  const presentBtn = document.getElementById('present');

  function render() {
    sections.forEach((s, i) => s.classList.toggle('active', i === idx));
    document.getElementById('counter').textContent = sections.length ? (idx + 1) + ' / ' + sections.length : '';
    notesEl.textContent = notes[idx] || '';
    // Measure before fit() applies its scale transform: shrinkDiagramsToFit
    // needs the section's natural (unscaled) box so the max-height it writes
    // is in the same 1280x720 coordinate space the SVG's own viewBox uses.
    const active = sections[idx];
    if (active && !active.dataset.seldiaShrunk) {
      shrinkDiagramsToFit(active);
      active.dataset.seldiaShrunk = '1';
    }
    fit();
  }

  document.getElementById('prev').addEventListener('click', () => { idx = Math.max(0, idx - 1); render(); });
  document.getElementById('next').addEventListener('click', () => { idx = Math.min(sections.length - 1, idx + 1); render(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { idx = Math.min(sections.length - 1, idx + 1); render(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { idx = Math.max(0, idx - 1); render(); }
    if (e.key === 'Escape' && document.body.classList.contains('presenting')) { exitPresent(); }
    if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) { togglePresent(); }
  });
  window.addEventListener('resize', fit);

  notesToggle.addEventListener('click', () => {
    notesEl.classList.toggle('visible');
    notesToggle.classList.toggle('toggled', notesEl.classList.contains('visible'));
    fit();
  });

  function enterPresent() {
    document.body.classList.add('presenting');
    presentBtn.classList.add('toggled');
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    fit();
  }
  function exitPresent() {
    document.body.classList.remove('presenting');
    presentBtn.classList.remove('toggled');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    fit();
  }
  function togglePresent() {
    if (document.body.classList.contains('presenting')) exitPresent(); else enterPresent();
  }
  presentBtn.addEventListener('click', togglePresent);
  document.getElementById('export').addEventListener('click', () => {
    vscode.postMessage({ type: 'export' });
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('presenting')) exitPresent();
  });
  document.getElementById('slides').addEventListener('dblclick', togglePresent);

  render();
})();
