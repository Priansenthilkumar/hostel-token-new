(() => {
  'use strict';

  const LOGO_PATH = 'kprietonline_logo.jpg';
  const MAX_TOKENS = 5000;
  const MAX_TOKENS_PER_PAGE = 30;
  const TOKENS_PER_PDF_PAGE = 20;
  const DEFAULTS = { count: 20, meal: 'Friday Lunch', date: '', tpp: 8, bg: '#0B1F5E', acc: '#D4AF37' };
  const STORAGE_KEY = 'kpriet_token_settings_v2';
  let logoDataUrl = '';
  let logoPromise = null;
  let renderTimer = 0;
  let renderFrame = 0;
  let exporting = false;
  let state = loadState();

  function validHex(value) { return /^#[0-9a-f]{6}$/i.test(value || ''); }
  function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(new Date(value + 'T12:00:00').getTime()); }
  function clampInt(value, minimum, maximum, fallback) {
    const number = Number(value);
    return Number.isInteger(number) && number >= minimum && number <= maximum ? number : fallback;
  }
  function cleanMeal(value) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60) || DEFAULTS.meal;
  }
  // Do not use UTC here: around local midnight it can assign tokens to the
  // previous/next calendar day, which then affects date-based reporting.
  function today() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        count: clampInt(saved.count, 1, MAX_TOKENS, DEFAULTS.count),
        meal: cleanMeal(saved.meal),
        date: validDate(saved.date) ? saved.date : today(),
        tpp: clampInt(saved.tpp, 1, MAX_TOKENS_PER_PAGE, DEFAULTS.tpp),
        bg: validHex(saved.bg) ? saved.bg : DEFAULTS.bg,
        acc: validHex(saved.acc) ? saved.acc : DEFAULTS.acc
      };
    } catch (_) { return { ...DEFAULTS, date: today() }; }
  }
  function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} }
  function byId(id) { return document.getElementById(id); }
  function setStatus(message, error) {
    const status = byId('statusMessage');
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('error', Boolean(error));
  }
  function dataUrlFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read the logo image.'));
      reader.readAsDataURL(blob);
    });
  }
  async function prepareLogo() {
    if (logoDataUrl) return logoDataUrl;
    if (!logoPromise) {
      logoPromise = (async () => {
        // The bundled development server runs on localhost over HTTP. Keep
        // production exports HTTPS-only, but allow this same-origin local case.
        const isLocalHttp = location.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
        if (location.protocol !== 'https:' && !isLocalHttp) throw new Error('Open the app through HTTPS (or localhost for development) to create a PDF.');
        const url = new URL(LOGO_PATH, location.href);
        if (url.origin !== location.origin) throw new Error('The logo must be hosted with this application.');
        const response = await fetch(url.href, { credentials: 'same-origin', cache: 'force-cache' });
        if (!response.ok) throw new Error('Could not load the KPR logo (' + response.status + ').');
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) throw new Error('The KPR logo is not a valid image.');
        const source = await dataUrlFromBlob(blob);
        await new Promise((resolve, reject) => {
          const image = new Image(); image.onload = resolve; image.onerror = () => reject(new Error('Could not decode the KPR logo.')); image.src = source;
        });
        logoDataUrl = source;
        return source;
      })().catch(error => { logoPromise = null; throw error; });
    }
    return logoPromise;
  }
  function formatDate(value) {
    if (!validDate(value)) return '';
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value + 'T12:00:00')).toUpperCase();
  }
  // One source of truth for preview, printing, and PDF export. The current
  // generator has no stored cancellation/deletion state, so every generated
  // record is valid; record-backed versions can filter status here.
  function getValidTokenRecords(settings = state) {
    const total = clampInt(settings.count, 1, MAX_TOKENS, DEFAULTS.count);
    const meal = cleanMeal(settings.meal);
    const date = validDate(settings.date) ? settings.date : today();
    return Array.from({ length: total }, (_, offset) => Object.freeze({
      id: `token-${offset + 1}`, sequence: offset + 1, total, meal, date, status: 'valid'
    })).filter(record => record.status === 'valid');
  }
  function tokenNumber(record) { return String(record.sequence).padStart(String(record.total).length, '0'); }
  function createToken(record) {
    const token = document.createElement('article');
    token.className = 'tok';
    token.dataset.tokenId = record.id;
    token.dataset.tokenStatus = record.status;
    token.style.setProperty('--t-bg', state.bg); token.style.setProperty('--t-acc', state.acc); token.style.borderColor = state.bg;
    const banner = document.createElement('div'); banner.className = 'tok-banner'; banner.style.backgroundColor = state.bg;
    const logo = document.createElement('img'); logo.className = 'tok-logo'; logo.src = logoDataUrl || LOGO_PATH; logo.alt = 'KPR'; logo.crossOrigin = 'anonymous';
    const bannerText = document.createElement('div'); bannerText.className = 'tok-banner-text';
    const institution = document.createElement('span'); institution.className = 'tok-inst'; institution.textContent = 'KPR Mess Token';
    bannerText.append(institution); banner.append(logo, bannerText);
    const body = document.createElement('div'); body.className = 'tok-body';
    const numberWrap = document.createElement('div'); numberWrap.className = 'tok-num-wrap'; numberWrap.style.borderColor = state.acc; numberWrap.style.backgroundColor = state.bg + '0f';
    const number = document.createElement('span'); number.className = 'tok-num'; number.style.color = state.bg; number.textContent = tokenNumber(record);
    numberWrap.append(number);
    const meal = document.createElement('div'); meal.className = 'tok-meal-row'; meal.style.color = state.acc; meal.textContent = record.meal;
    const date = document.createElement('div'); date.className = 'tok-date'; date.textContent = formatDate(record.date);
    body.append(numberWrap, meal, date); token.append(banner, body);
    return token;
  }
  function render() {
    cancelAnimationFrame(renderFrame); renderTimer = 0;
    document.documentElement.style.setProperty('--bg', state.bg); document.documentElement.style.setProperty('--acc', state.acc);
    const grid = byId('tokenGrid'); if (!grid) return;
    const records = getValidTokenRecords();
    grid.replaceChildren(); let cursor = 0;
    const addBatch = () => {
      const fragment = document.createDocumentFragment(); const end = Math.min(records.length, cursor + 100);
      while (cursor < end) fragment.append(createToken(records[cursor++]));
      grid.append(fragment);
      if (cursor < records.length) renderFrame = requestAnimationFrame(addBatch);
    };
    renderFrame = requestAnimationFrame(addBatch);
  }
  function scheduleRender() { clearTimeout(renderTimer); cancelAnimationFrame(renderFrame); renderTimer = setTimeout(render, 120); }
  function syncControls() {
    byId('countDisplay').value = state.count; byId('mealLabel').value = state.meal; byId('tokenDate').value = state.date;
  }
  function update(next, renderPreview = true) { state = { ...state, ...next }; persist(); syncControls(); if (renderPreview) scheduleRender(); }
  function setCount(value) { update({ count: clampInt(value, 1, MAX_TOKENS, state.count) }); }
  function pageLayout(perPage) {
    if (perPage <= 4) return [2, 2]; if (perPage <= 6) return [2, 3]; if (perPage <= 8) return [2, 4]; if (perPage <= 10) return [2, 5]; if (perPage <= 12) return [3, 4]; if (perPage <= 15) return [3, 5]; if (perPage <= 20) return [4, 5]; return [5, 6];
  }
  function waitForImages(root) {
    return Promise.all([...root.querySelectorAll('img')].map(image => image.complete && image.naturalWidth ? Promise.resolve() : new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('A PDF image failed to load.')); })));
  }
  function canvasBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode the PDF page image.')), 'image/jpeg', 0.92);
    });
  }
  function splitIntoPages(records, perPage) {
    const pages = [];
    for (let offset = 0; offset < records.length; offset += perPage) pages.push(records.slice(offset, offset + perPage));
    return pages;
  }
  function verifyExportRecords(records, pages) {
    const exported = pages.flat();
    const uniqueIds = new Set(exported.map(record => record.id));
    if (exported.length !== records.length || uniqueIds.size !== records.length || exported.some(record => record.status !== 'valid')) {
      throw new Error('PDF validation failed: the valid token set is incomplete or contains duplicates.');
    }
    return exported.length;
  }
  async function savePDF() {
    if (exporting) return;
    const button = byId('pdfButton'); const original = button.textContent;
    const exportControls = ['countDisplay', 'mealLabel', 'tokenDate'].map(byId).filter(Boolean);
    if (!window.html2canvas || !window.jspdf) { setStatus('PDF libraries are unavailable. Reload the page and try again.', true); return; }
    exporting = true; button.disabled = true; exportControls.forEach(control => { control.disabled = true; }); button.textContent = 'Generating PDF…'; setStatus('Preparing PDF…');
    let staging;
    try {
      await prepareLogo();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      // Snapshot the valid set once so changes during rendering cannot make
      // the downloaded PDF disagree with the displayed total.
      const records = getValidTokenRecords();
      const recordPages = splitIntoPages(records, TOKENS_PER_PDF_PAGE);
      const verifiedTotal = verifyExportRecords(records, recordPages);
      let renderedTotal = 0;
      const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      pdf.setProperties({ title: 'KPR Mess Tokens', subject: `Valid token total: ${verifiedTotal}` });
      const [cols, rows] = pageLayout(TOKENS_PER_PDF_PAGE); const margin = 10; const gap = 2; const pageWidth = 210 - margin * 2; const pageHeight = 297 - margin * 2;
      const tokenWidth = Math.floor((pageWidth - gap * (cols - 1)) / cols * 96 / 25.4);
      const tokenHeight = Math.floor((pageHeight - gap * (rows - 1)) / rows * 96 / 25.4);
      const gridWidth = cols * tokenWidth + (cols - 1) * Math.round(gap * 96 / 25.4);
      const gridHeight = rows * tokenHeight + (rows - 1) * Math.round(gap * 96 / 25.4);
      for (let page = 0; page < recordPages.length; page++) {
        if (page) pdf.addPage();
        staging = document.createElement('section'); staging.className = 'pdf-staging';
        Object.assign(staging.style, { position: 'fixed', left: '-100000px', top: '0', width: gridWidth + 'px', height: gridHeight + 'px', display: 'grid', gridTemplateColumns: `repeat(${cols}, ${tokenWidth}px)`, gridTemplateRows: `repeat(${rows}, ${tokenHeight}px)`, gap: Math.round(gap * 96 / 25.4) + 'px', padding: '0', background: '#fff' });
        const pageRecords = recordPages[page];
        for (const record of pageRecords) { const token = createToken(record); Object.assign(token.style, { width: tokenWidth + 'px', height: tokenHeight + 'px', minWidth: '0', minHeight: '0' }); staging.append(token); }
        if (staging.querySelectorAll('[data-token-status="valid"]').length !== pageRecords.length) throw new Error('PDF validation failed while preparing a page.');
        document.body.append(staging); await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); await waitForImages(staging);
        const canvas = await html2canvas(staging, { scale: 1.25, useCORS: true, allowTaint: false, backgroundColor: '#ffffff', logging: false, width: gridWidth, height: gridHeight, windowWidth: gridWidth, windowHeight: gridHeight, scrollX: 0, scrollY: 0 });
        const blob = await canvasBlob(canvas); const image = new Uint8Array(await blob.arrayBuffer());
        pdf.addImage(image, 'JPEG', margin, margin, pageWidth, pageHeight, undefined, 'FAST');
        renderedTotal += pageRecords.length;
        pdf.setFontSize(7);
        pdf.setTextColor(70, 70, 70);
        pdf.text(`Tokens ${pageRecords[0].sequence}-${pageRecords[pageRecords.length - 1].sequence} of ${verifiedTotal} | Page ${page + 1} of ${recordPages.length}`, 10, 292);
        staging.remove(); staging = null; canvas.width = 1; canvas.height = 1;
        button.textContent = `Generating ${page + 1}/${recordPages.length}…`;
        setStatus(`Generating PDF: ${renderedTotal} of ${verifiedTotal} valid tokens.`);
      }
      if (renderedTotal !== verifiedTotal) throw new Error(`PDF validation failed: rendered ${renderedTotal} of ${verifiedTotal} valid tokens.`);
      pdf.save('KPR_Mess_Tokens.pdf'); setStatus(`PDF downloaded and verified: ${verifiedTotal} valid tokens.`);
    } catch (error) { console.error('PDF export failed:', error); setStatus(error.message || 'PDF generation failed. Please try again.', true); }
    finally { if (staging) staging.remove(); exporting = false; button.disabled = false; exportControls.forEach(control => { control.disabled = false; }); button.textContent = original; }
  }
  function initialise() {
    syncControls(); prepareLogo().then(render).catch(error => { console.error(error); setStatus(error.message || 'Logo could not be loaded. Preview and PDF export are unavailable.', true); render(); });
    byId('countDisplay').addEventListener('change', event => setCount(event.target.value));
    byId('mealLabel').addEventListener('input', event => update({ meal: cleanMeal(event.target.value) }));
    byId('tokenDate').addEventListener('change', event => update({ date: validDate(event.target.value) ? event.target.value : today() }));
    byId('printButton').addEventListener('click', () => window.print()); byId('pdfButton').addEventListener('click', savePDF);
  }
  // Read-only test seam; this does not change the UI or persisted settings.
  window.KPRTokenApp = Object.freeze({ getValidTokenRecords, splitIntoPages, verifyExportRecords });
  document.addEventListener('DOMContentLoaded', initialise);
})();
