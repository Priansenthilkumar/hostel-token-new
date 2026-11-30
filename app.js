// The token logo is converted from our bundled asset to a data URL before any
// token is rendered. This keeps the image origin-clean when html2canvas draws
// it, while still using the original local logo in the PDF.
const LOGO_PATH = 'kprietonline_logo.jpg';
let tokenLogoSrc = null;
let tokenLogoReady = null;

function loadImage(src) {
  return new Promise(function(resolve, reject) {
    const image = new Image();
    // This must be set before src. It also makes a future hosted logo fail
    // safely unless its server supplies Access-Control-Allow-Origin.
    image.crossOrigin = 'anonymous';
    image.onload = function() { resolve(image); };
    image.onerror = function() { reject(new Error('Unable to load image: ' + src)); };
    image.src = src;
  });
}

async function prepareTokenLogo() {
  if (tokenLogoSrc) return tokenLogoSrc;
  if (tokenLogoReady) return tokenLogoReady;

  tokenLogoReady = (async function() {
    const protocol = window.location.protocol;
    if (protocol !== 'http:' && protocol !== 'https:') {
      throw new Error('PDF export is available when you open this app over HTTP or HTTPS.');
    }

    const logoURL = new URL(LOGO_PATH, window.location.href);
    if (logoURL.origin !== window.location.origin) {
      throw new Error('The PDF logo must be served from the same website as the app.');
    }

    // Convert the bundled, same-origin asset into an origin-clean data URL
    // before html2canvas sees it.
    const response = await fetch(logoURL.href, { mode: 'cors', credentials: 'same-origin' });
    if (!response.ok) throw new Error('Logo request failed (' + response.status + '): ' + logoURL.href);
    const blob = await response.blob();
    const dataURL = await new Promise(function(resolve, reject) {
      const reader = new FileReader();
      reader.onload = function() { resolve(reader.result); };
      reader.onerror = function() { reject(new Error('Could not read the token logo.')); };
      reader.readAsDataURL(blob);
    });

    // Validate the exact source that will be placed into every token.
    await loadImage(dataURL);
    tokenLogoSrc = dataURL;
    return tokenLogoSrc;
  })();

  try {
    return await tokenLogoReady;
  } catch (error) {
    tokenLogoReady = null;
    throw error;
  }
}

// Verification symbol — shown only on Wednesday (3) and Friday (5)
// Symbol changes every Wed/Fri automatically using week-based seed
const VERIFY_SYMBOLS = [
  // SVG icons as inline strings
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>'
];

// Cached once at startup — symbol never changes within a session
let _cachedSymbol;
function getVerifySymbol() {
  if (_cachedSymbol !== undefined) return _cachedSymbol;
  const now = new Date();
  const day = now.getDay();
  if (day !== 3 && day !== 5) { _cachedSymbol = null; return null; }
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const weekNum = Math.ceil(((now - startOfYear) / 86400000 + startOfYear.getDay() + 1) / 7);
  const seed = weekNum * 10 + (day === 5 ? 1 : 0);
  _cachedSymbol = VERIFY_SYMBOLS[seed % VERIFY_SYMBOLS.length];
  return _cachedSymbol;
}

let bg  = '#0B1F5E';
let acc = '#D4AF37';
let count = 20;
let tokensPerPage = 8;
let mealLabel = localStorage.getItem('kpriet_meal') || 'Friday Lunch';
let tokenDate = localStorage.getItem('kpriet_token_date');
const MAX_TOKENS = 9999;
const TPP_KEY = 'kpriet_tpp';
const RENDER_BATCH_SIZE = 250;
let _renderTimer = null;
let _renderTokenFrame = null;
let _renderTokenCursor = 0;
let isGeneratingPDF = false;

function clearRenderQueue() {
  if (_renderTokenFrame) cancelAnimationFrame(_renderTokenFrame);
  _renderTokenFrame = null;
  _renderTokenCursor = 0;
}

function scheduleRender() {
  if (_renderTimer) clearTimeout(_renderTimer);
  clearRenderQueue();
  _renderTimer = setTimeout(render, 180);
}

function setMealLabel(val) {
  mealLabel = val.trim() || 'Friday Lunch';
  localStorage.setItem('kpriet_meal', mealLabel);
  scheduleRender();
}

function setTokenDate(val) {
  if (!val) return;
  tokenDate = val;
  localStorage.setItem('kpriet_token_date', tokenDate);
  scheduleRender();
}

function loadTPP() {
  const saved = parseInt(localStorage.getItem(TPP_KEY), 10);
  if (saved && saved >= 1 && saved <= 100) tokensPerPage = saved;
}

function saveTPP(val) {
  tokensPerPage = val;
  localStorage.setItem(TPP_KEY, val);
  updateTPPHint();
}

function updateTPPHint() {
  const hint = document.getElementById('tppHint');
  if (hint) hint.textContent = tokensPerPage + ' tokens per page · PDF will auto-paginate';
}

function setTPP(val, btn) {
  saveTPP(val);
  document.querySelectorAll('.tpp-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  const custom = document.getElementById('tppCustom');
  if (custom) custom.value = '';
}

function setTPPCustom(val) {
  const n = parseInt(val, 10);
  if (!n || n < 1 || n > 100) return;
  saveTPP(n);
  document.querySelectorAll('.tpp-btn').forEach(function(b) { b.classList.remove('active'); });
}

function syncTPPButtons() {
  const presets = [4, 6, 8, 10, 12];
  document.querySelectorAll('.tpp-btn').forEach(function(btn, i) {
    btn.classList.toggle('active', presets[i] === tokensPerPage);
  });
  if (!presets.includes(tokensPerPage)) {
    const custom = document.getElementById('tppCustom');
    if (custom) custom.value = tokensPerPage;
  }
}

function padNum(n, total) {
  const digits = String(total).length;
  return String(n).padStart(digits, '0');
}

function getDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

// Initialize tokenDate with today's local date if empty or invalid
if (!tokenDate || isNaN(new Date(tokenDate).getTime())) {
  tokenDate = getDateInputValue(new Date());
}

function formatTokenDate(value) {
  if (!value) return '';
  const parts = value.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(d.getTime())) return '';
  const days = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return days[d.getDay()] + ' • ' + d.getDate().toString().padStart(2,'0') + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
}

function buildToken(n, total) {
  const num = padNum(n, total);
  return '<div class="tok" style="--t-bg:' + bg + ';--t-acc:' + acc + ';border-color:' + bg + ';">' 
    + '<div class="tok-banner" style="background:' + bg + ';">' 
    + '<img class="tok-logo" crossorigin="anonymous" src="' + tokenLogoSrc + '" alt="KPR"/>'
    + '<div class="tok-banner-text">'
    + '<span class="tok-inst">KPR Mess Token</span>'
    + '</div>'
    + '</div>'
    + '<div class="tok-body">'
    + '<div class="tok-num-wrap" style="border-color:' + acc + ';background:' + bg + '0f;">'
    + '<span class="tok-num" style="color:' + bg + ';font-size:' + (num.length > 2 ? (num.length > 3 ? '1.1rem' : '1.5rem') : '2.2rem') + ';">' + num + '</span>'
    + '</div>'
    + '<div class="tok-meal-row" style="color:' + acc + ';">' + mealLabel + '</div>'
    + '<div class="tok-date">' + formatTokenDate(tokenDate) + '</div>'
    + '</div>'
    + '</div>';
}

function render() {
  if (_renderTimer) {
    clearTimeout(_renderTimer);
    _renderTimer = null;
  }

  document.documentElement.style.setProperty('--bg', bg);
  document.documentElement.style.setProperty('--acc', acc);
  const el = document.getElementById('countDisplay');
  if (el) el.value = count;

  const grid = document.getElementById('tokenGrid');
  if (!grid) return;

  clearRenderQueue();
  grid.replaceChildren();

  const total = count;
  const renderChunk = function () {
    const fragment = document.createDocumentFragment();
    const end = Math.min(total, _renderTokenCursor + RENDER_BATCH_SIZE);

    for (let i = _renderTokenCursor + 1; i <= end; i++) {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = buildToken(i, total);
      const token = wrapper.firstElementChild;
      if (token) fragment.appendChild(token);
    }

    _renderTokenCursor = end;
    grid.appendChild(fragment);

    if (_renderTokenCursor < total) {
      _renderTokenFrame = requestAnimationFrame(renderChunk);
    } else {
      _renderTokenFrame = null;
    }
  };

  _renderTokenCursor = 0;
  _renderTokenFrame = requestAnimationFrame(renderChunk);
}

function setCountFromInput(val) {
  const raw = String(val).trim();
  if (raw === '' || raw === '-') return;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_TOKENS) return;
  count = n;
  scheduleRender();
}

function changeCount(d) {
  const next = count + d;
  if (next < 1 || next > MAX_TOKENS) return;
  count = next;
  render();
}

function setCount(n) {
  if (n < 1 || n > MAX_TOKENS) return;
  count = n;
  render();
}

function setColor(b, a, el) {
  bg = b; acc = a;
  document.querySelectorAll('.csw').forEach(function(s) { s.classList.remove('active'); });
  if (el) el.classList.add('active');
  render();
}

window.addEventListener('DOMContentLoaded', function () {
  var mi = document.getElementById('mealLabel');
  if (mi) mi.value = mealLabel;
  var di = document.getElementById('tokenDate');
  if (di) di.value = tokenDate;
  loadTPP();
  syncTPPButtons();
  updateTPPHint();
  prepareTokenLogo().then(render).catch(function(error) {
    console.error('Token logo setup failed:', error);
    alert(error.message);
  });
});

async function savePDF() {
  if (isGeneratingPDF) return;
  const btn = document.querySelector('.btn-pdf');
  const original = btn.innerHTML;

  if (!window.jspdf || !window.html2canvas) {
    alert('PDF generation libraries failed to load. Please check your internet connection or try again.');
    return;
  }

  isGeneratingPDF = true;
  btn.innerHTML = 'Generating…';
  btn.disabled = true;

  const { jsPDF } = window.jspdf;
  const A4_W = 210, A4_H = 297;
  const MARGIN = 10;          // mm
  const GAP_MM = 2;           // mm gap between tokens
  
  const TPP = tokensPerPage;
  let COLS = 2, ROWS = 2;
  if (TPP <= 4) { COLS = 2; ROWS = 2; }
  else if (TPP <= 6) { COLS = 2; ROWS = 3; }
  else if (TPP <= 8) { COLS = 2; ROWS = 4; }
  else if (TPP <= 10) { COLS = 2; ROWS = 5; }
  else if (TPP <= 12) { COLS = 3; ROWS = 4; }
  else if (TPP <= 15) { COLS = 3; ROWS = 5; }
  else if (TPP <= 20) { COLS = 4; ROWS = 5; }
  else if (TPP <= 24) { COLS = 4; ROWS = 6; }
  else if (TPP <= 30) { COLS = 5; ROWS = 6; }
  else { COLS = 5; ROWS = Math.ceil(TPP / 5); }

  const RENDER_SCALE = 2;
  const PX_TO_MM = 25.4 / 96;
  const MM_TO_PX = 96 / 25.4;

  const printW = A4_W - MARGIN * 2;  // 190 mm
  const printH = A4_H - MARGIN * 2;  // 277 mm

  // Step 1: read EXACT live .tok size from the homepage preview
  const grid    = document.getElementById('tokenGrid');
  const liveTok = grid && grid.querySelector('.tok');
  if (!liveTok) { btn.innerHTML = original; btn.disabled = false; return; }
  const rect    = liveTok.getBoundingClientRect();
  const nativeW = Math.round(rect.width);
  const nativeH = Math.round(rect.height);

  // Step 2: convert live px size to mm (1 CSS px = 25.4/96 mm)
  const tokMmW  = nativeW * PX_TO_MM;
  const tokMmH  = nativeH * PX_TO_MM;

  // Step 3: compute full grid mm size
  const gridMmW = COLS * tokMmW + (COLS - 1) * GAP_MM;
  const gridMmH = ROWS * tokMmH + (ROWS - 1) * GAP_MM;

  // Step 4: scale down ONLY if grid exceeds printable area, else 1:1
  const fitScale       = Math.min(1, printW / gridMmW, printH / gridMmH);
  const finalGridMmW   = gridMmW * fitScale;
  const finalGridMmH   = gridMmH * fitScale;
  const xOff           = MARGIN + (printW - finalGridMmW) / 2;
  const yOff           = MARGIN + (printH - finalGridMmH) / 2;

  // Step 5: off-screen grid at exact native px — CSS resolves identically to preview
  const gapPx       = Math.round(GAP_MM * MM_TO_PX);
  const nativeGridW = COLS * nativeW + (COLS - 1) * gapPx;
  const nativeGridH = ROWS * nativeH + (ROWS - 1) * gapPx;

  const pdf        = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const totalPages = Math.ceil(count / TPP);

  let wrap = null;

  try {
    // Never let html2canvas see an image that has not completed its clean load.
    await prepareTokenLogo();
    for (let page = 0; page < totalPages; page++) {
      if (page > 0) pdf.addPage();

      const start = page * TPP + 1;
      const end   = Math.min(start + TPP - 1, count);

      wrap = document.createElement('div');
      Object.assign(wrap.style, {
        position:            'fixed',
        top:                 '-99999px',
        left:                '0',
        width:               nativeGridW + 'px',
        height:              nativeGridH + 'px',
        display:             'grid',
        gridTemplateColumns: 'repeat(' + COLS + ', ' + nativeW + 'px)',
        gridTemplateRows:    'repeat(' + ROWS + ', ' + nativeH + 'px)',
        columnGap:           gapPx + 'px',
        rowGap:              gapPx + 'px',
        background:          '#ffffff',
        boxSizing:           'border-box',
      });

      for (let i = start; i <= end; i++) {
        const tmp = document.createElement('div');
        tmp.innerHTML = buildToken(i, count);
        const tok = tmp.firstElementChild;
        // Lock to exact live preview dimensions — no flex stretching
        Object.assign(tok.style, {
          width:      nativeW + 'px',
          height:     nativeH + 'px',
          minWidth:   nativeW + 'px',
          maxWidth:   nativeW + 'px',
          minHeight:  nativeH + 'px',
          maxHeight:  nativeH + 'px',
          boxSizing:  'border-box',
          overflow:   'hidden',
          flexShrink: '0',
        });
        wrap.appendChild(tok);
      }

      document.body.appendChild(wrap);
      await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));

      const images = Array.from(wrap.querySelectorAll('img'));
      await Promise.all(images.map(async function(image) {
        if (!image.complete) {
          await new Promise(function(resolve, reject) {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', function() {
              reject(new Error('A PDF image failed to load: ' + (image.alt || 'untitled image')));
            }, { once: true });
          });
        }
        if (!image.naturalWidth) {
          throw new Error('A PDF image failed to load: ' + (image.alt || 'untitled image'));
        }
        if (image.decode) await image.decode();
      }));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;

      const canvas = await html2canvas(wrap, {
        scale:           RENDER_SCALE,
        useCORS:         true,
        allowTaint:      false,
        backgroundColor: '#ffffff',
        width:           nativeGridW,
        height:          nativeGridH,
        x: 0, y: 0, scrollX: 0, scrollY: 0,
        windowWidth:     nativeGridW,
        windowHeight:    nativeGridH,
        logging:         false,
      });

      document.body.removeChild(wrap);

      // addImage at finalGridMmW x finalGridMmH — jsPDF scales canvas to fit exactly
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', xOff, yOff, finalGridMmW, finalGridMmH);
      wrap = null; // cleared for next iteration
    }

    pdf.save('KPR_Mess_Tokens.pdf');
  } catch (err) {
    console.error('PDF error:', err);
    alert('PDF generation failed: ' + (err && err.message ? err.message : err));
  } finally {
    if (wrap && document.body.contains(wrap)) {
      document.body.removeChild(wrap);
    }
    isGeneratingPDF = false;
    btn.innerHTML = original;
    btn.disabled = false;
  }
}
