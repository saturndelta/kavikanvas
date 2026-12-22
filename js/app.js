/**
 * PoemPost App Controller (Phase 1)
 * ---------------------------------
 * Connects the mobile-first editor UI to the auto-design engine and
 * HTML5 Canvas renderer. Everything runs 100% locally in the browser.
 */

import {
  FONTS,
  SAMPLE_POEMS,
  SAMPLE_SCENES,
  REGION_ANCHORS,
  AI_WORKER_URL,
  AI_WORKER_URL_STORAGE_KEY,
} from './config.js';
import {
  normalizeWorkerUrl,
  analyzePoemWithWorker,
} from './ai.js';
import {
  generateDesignVariants,
  contrastRatio,
  hexToRgb,
  relativeLuminance,
  clamp,
} from './engine.js';
import {
  ensureFontLoaded,
  extractCroppedSample,
  createSampleSceneCanvas,
  makeMeasureFactory,
  renderPost,
  renderToPngBlob,
} from './renderer.js';

// ---------------------------------------------------------------------------
// App State
// ---------------------------------------------------------------------------

const state = {
  image: null, // HTMLImageElement or Canvas (sample scene)
  imageLabel: 'Dusk Mist',
  poemText: SAMPLE_POEMS[0].text,
  signature: SAMPLE_POEMS[0].signature,
  crop: { zoom: 1, panX: 0, panY: 0 },
  dragMode: 'text', // 'text' | 'photo'
  analysis: null,
  variants: [],
  activeVariantId: 'editorial',
  style: null, // mutable copy of the currently selected variant for manual tweaks
  hasCustomized: false,
  isDragging: false,
  dragStart: { x: 0, y: 0, textX: 0.5, textY: 0.5, panX: 0, panY: 0 },
  deferredInstallPrompt: null,
  workerUrl: '',
  aiSuggestion: null,
  aiLoading: false,
};

const measureFactory = makeMeasureFactory();

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------

const el = {
  photoInput: document.getElementById('photoInput'),
  photoPickerLabel: document.getElementById('photoPickerLabel'),
  samplePoemChips: document.getElementById('samplePoemChips'),
  poemInput: document.getElementById('poemInput'),
  signatureInput: document.getElementById('signatureInput'),
  autoResetBtn: document.getElementById('autoResetBtn'),
  canvasWrap: document.getElementById('canvasWrap'),
  previewCanvas: document.getElementById('previewCanvas'),
  dragHint: document.getElementById('dragHint'),
  moodBadge: document.getElementById('moodBadge'),
  contrastBadge: document.getElementById('contrastBadge'),
  langBadge: document.getElementById('langBadge'),
  variantsGrid: document.getElementById('variantsGrid'),
  fontSelect: document.getElementById('fontSelect'),
  sizeSlider: document.getElementById('sizeSlider'),
  sizeVal: document.getElementById('sizeVal'),
  lineHeightSlider: document.getElementById('lineHeightSlider'),
  lineHeightVal: document.getElementById('lineHeightVal'),
  italicToggle: document.getElementById('italicToggle'),
  graphicToggle: document.getElementById('graphicToggle'),
  frameToggle: document.getElementById('frameToggle'),
  textColorSwatches: document.getElementById('textColorSwatches'),
  accentColorSwatches: document.getElementById('accentColorSwatches'),
  overlaySlider: document.getElementById('overlaySlider'),
  overlayVal: document.getElementById('overlayVal'),
  anchorGrid: document.getElementById('anchorGrid'),
  zoomSlider: document.getElementById('zoomSlider'),
  zoomVal: document.getElementById('zoomVal'),
  resetCropBtn: document.getElementById('resetCropBtn'),
  shareBtn: document.getElementById('shareBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  copyPoemBtn: document.getElementById('copyPoemBtn'),
  statusMessage: document.getElementById('statusMessage'),
  analysisPalette: document.getElementById('analysisPalette'),
  analysisRegion: document.getElementById('analysisRegion'),
  analysisMood: document.getElementById('analysisMood'),
  analysisOverlay: document.getElementById('analysisOverlay'),
  installBtn: document.getElementById('installBtn'),
  offlineBadge: document.getElementById('offlineBadge'),
  aiSuggestBtn: document.getElementById('aiSuggestBtn'),
  aiEndpointState: document.getElementById('aiEndpointState'),
  aiResultCard: document.getElementById('aiResultCard'),
  aiTheme: document.getElementById('aiTheme'),
  aiSourceBadge: document.getElementById('aiSourceBadge'),
  aiFontNote: document.getElementById('aiFontNote'),
  aiPaletteDots: document.getElementById('aiPaletteDots'),
  applyAiPaletteBtn: document.getElementById('applyAiPaletteBtn'),
  aiCaption: document.getElementById('aiCaption'),
  aiHashtags: document.getElementById('aiHashtags'),
  copyAiCaptionBtn: document.getElementById('copyAiCaptionBtn'),
  aiWarning: document.getElementById('aiWarning'),
  aiSettings: document.getElementById('aiSettings'),
  workerUrlInput: document.getElementById('workerUrlInput'),
  saveWorkerUrlBtn: document.getElementById('saveWorkerUrlBtn'),
  clearWorkerUrlBtn: document.getElementById('clearWorkerUrlBtn'),
};

// ---------------------------------------------------------------------------
// Core Flow: Auto-Design + Render
// ---------------------------------------------------------------------------

function showStatus(msg, durationMs = 3500) {
  el.statusMessage.textContent = msg;
  if (durationMs > 0) {
    clearTimeout(showStatus._t);
    showStatus._t = setTimeout(() => {
      if (el.statusMessage.textContent === msg) el.statusMessage.textContent = '';
    }, durationMs);
  }
}

let designSeq = 0; // Guards against stale async font loads overwriting newer edits

function updateTextareaDirection(langCode) {
  el.poemInput.classList.remove('is-rtl', 'is-hi', 'is-gu');
  if (langCode === 'ur') {
    el.poemInput.dir = 'rtl';
    el.signatureInput.dir = 'rtl';
    el.poemInput.classList.add('is-rtl');
  } else {
    el.poemInput.dir = 'ltr';
    el.signatureInput.dir = 'ltr';
    if (langCode === 'hi') el.poemInput.classList.add('is-hi');
    if (langCode === 'gu') el.poemInput.classList.add('is-gu');
  }
}

async function runAutoDesign(keepVariantId = true) {
  if (!state.image) return;
  const mySeq = ++designSeq;

  const sample = extractCroppedSample(state.image, state.crop, 96, 120);
  const { analysis, variants } = generateDesignVariants({
    poemText: state.poemText,
    signature: state.signature,
    rgba: sample.rgba,
    width: sample.width,
    height: sample.height,
    measureFnFactory: measureFactory,
  });

  // Update text input direction immediately so typing feels instant
  updateTextareaDirection(analysis.language.code);

  // Preload all 3 variant fonts + signature font before painting crisp previews
  const loads = variants.map((v) => ensureFontLoaded(v.fontFamily, v.fontWeight, state.poemText));
  if (variants[0]?.signatureFont) {
    loads.push(ensureFontLoaded(variants[0].signatureFont, 500, state.signature || 'Poet'));
  }
  await Promise.all(loads);

  // Ignore if a newer design run started while fonts were loading
  if (mySeq !== designSeq) return;

  state.analysis = analysis;
  state.variants = variants;

  // Keep user's chosen variant id if available
  const chosen = (keepVariantId && variants.find((v) => v.id === state.activeVariantId)) || variants[0];
  state.activeVariantId = chosen.id;
  state.style = { ...chosen };
  state.hasCustomized = false;

  populateFontSelect(analysis.language.code);
  renderVariantCards();
  syncControlsFromStyle();
  updateInsightsUI();
  drawMainCanvas();
}

function drawMainCanvas() {
  if (!state.style) return;
  renderPost(el.previewCanvas, {
    image: state.image,
    poemText: state.poemText,
    style: state.style,
    crop: state.crop,
    showSafeGuides: state.isDragging && state.dragMode === 'text',
  });
}

function renderVariantCards() {
  el.variantsGrid.innerHTML = '';

  state.variants.forEach((variant) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'radio';
    btn.className = `variant-card${variant.id === state.activeVariantId ? ' active' : ''}`;
    btn.setAttribute('aria-checked', String(variant.id === state.activeVariantId));

    const thumb = document.createElement('canvas');
    thumb.width = 270;
    thumb.height = 338;
    renderPost(thumb, {
      image: state.image,
      poemText: state.poemText,
      style: variant,
      crop: state.crop,
      showSafeGuides: false,
    });

    const name = document.createElement('span');
    name.className = 'variant-name';
    name.textContent = variant.name;

    const tag = document.createElement('span');
    tag.className = 'variant-tag';
    tag.textContent = variant.tagline;

    btn.appendChild(thumb);
    btn.appendChild(name);
    btn.appendChild(tag);

    btn.addEventListener('click', async () => {
      const latest = state.variants.find((v) => v.id === variant.id) || variant;
      state.activeVariantId = latest.id;
      state.style = { ...latest, signature: state.signature.trim() };
      state.hasCustomized = false;
      await ensureFontLoaded(state.style.fontFamily, state.style.fontWeight, state.poemText);
      syncControlsFromStyle();
      updateInsightsUI();
      renderVariantCards();
      drawMainCanvas();
    });

    el.variantsGrid.appendChild(btn);
  });
}

function updateInsightsUI() {
  if (!state.analysis || !state.style) return;
  const { language, mood, palette, calmestRegion } = state.analysis;

  el.langBadge.textContent = language.label;
  el.moodBadge.textContent = mood.label;

  const cr = state.style.contrastRatio ? state.style.contrastRatio.toFixed(1) : '—';
  const passAA = Number(state.style.contrastRatio) >= 4.5;
  el.contrastBadge.textContent = passAA ? `Contrast ${cr}:1 ✓` : `Contrast ${cr}:1`;
  el.contrastBadge.classList.toggle('badge-ok', passAA);

  // Analysis drawer
  el.analysisRegion.textContent = calmestRegion.label;
  el.analysisMood.textContent = mood.matchedWords.length > 0
    ? `${mood.label} ("${mood.matchedWords.slice(0, 2).join('", "')}")`
    : `${mood.label} (from photo tone)`;

  const ovPct = Math.round((state.style.overlayAlpha || 0) * 100);
  el.analysisOverlay.textContent = ovPct === 0 || state.style.overlayType === 'none'
    ? 'None needed (already AA readable)'
    : `${ovPct}% ${state.style.overlayType.replace('-', ' ')}`;

  el.analysisPalette.innerHTML = '';
  palette.slice(0, 5).forEach((c) => {
    const dot = document.createElement('span');
    dot.className = 'palette-dot';
    dot.style.backgroundColor = c.hex;
    dot.title = c.hex;
    el.analysisPalette.appendChild(dot);
  });
}

// ---------------------------------------------------------------------------
// Controls Sync & Manual Tweaks
// ---------------------------------------------------------------------------

function populateFontSelect(langCode) {
  const ordered = [
    ...FONTS.filter((f) => f.lang === langCode),
    ...FONTS.filter((f) => f.lang !== langCode && f.lang === 'en'),
  ];
  el.fontSelect.innerHTML = '';
  ordered.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = `${f.label} (${f.lang.toUpperCase()})`;
    el.fontSelect.appendChild(opt);
  });
}

function buildSwatchRow(container, colors, activeHex, onPick) {
  container.innerHTML = '';
  const unique = [...new Set(colors.map((c) => c.toLowerCase()))];

  unique.forEach((hex) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch${hex === (activeHex || '').toLowerCase() ? ' active' : ''}`;
    btn.style.backgroundColor = hex;
    btn.title = hex;
    btn.addEventListener('click', () => onPick(hex));
    container.appendChild(btn);
  });

  // Custom color picker
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.className = 'color-input-native';
  picker.value = activeHex || '#faf7f1';
  picker.title = 'Custom color';
  picker.addEventListener('input', () => onPick(picker.value));
  container.appendChild(picker);
}

function syncControlsFromStyle() {
  if (!state.style) return;
  const s = state.style;

  el.fontSelect.value = s.fontFamily;
  el.sizeSlider.value = s.fontSize;
  el.sizeVal.textContent = `${Math.round(s.fontSize)}px`;
  el.lineHeightSlider.value = s.lineHeight;
  el.lineHeightVal.textContent = `${Number(s.lineHeight).toFixed(2)}×`;

  el.italicToggle.classList.toggle('active', Boolean(s.italic));
  el.graphicToggle.classList.toggle('active', s.graphicStyle !== 'none');
  el.frameToggle.classList.toggle('active', s.frameStyle !== 'none');

  el.overlaySlider.value = s.overlayAlpha || 0;
  el.overlayVal.textContent = `${Math.round((s.overlayAlpha || 0) * 100)}%`;

  document.querySelectorAll('[data-overlay]').forEach((b) => {
    b.classList.toggle('active', b.dataset.overlay === s.overlayType);
  });

  document.querySelectorAll('[data-align]').forEach((b) => {
    b.classList.toggle('active', b.dataset.align === s.align);
  });

  document.querySelectorAll('.anchor-dot').forEach((d) => {
    d.classList.toggle('active', d.dataset.anchor === s.positionId);
  });

  el.zoomSlider.value = state.crop.zoom;
  el.zoomVal.textContent = `${Number(state.crop.zoom).toFixed(1)}×`;

  const paletteHexes = [
    ...(state.aiSuggestion?.palette?.colors || []),
    ...(state.analysis?.palette || []).map((c) => c.hex),
  ];
  buildSwatchRow(
    el.textColorSwatches,
    ['#FAF7F1', '#FFFFFF', '#E6BC86', '#18151D', '#2C2420', ...paletteHexes.slice(0, 3)],
    s.textColor,
    (hex) => {
      state.style.textColor = hex;
      state.hasCustomized = true;
      syncControlsFromStyle();
      drawMainCanvas();
    },
  );
  buildSwatchRow(
    el.accentColorSwatches,
    ['#E6BC86', '#F4D8B4', '#D98E73', '#8CC0B8', '#FAF7F1', '#2B222C', ...paletteHexes.slice(0, 3)],
    s.accentColor,
    (hex) => {
      state.style.accentColor = hex;
      state.hasCustomized = true;
      syncControlsFromStyle();
      drawMainCanvas();
    },
  );
}

// ---------------------------------------------------------------------------
// Photo Loading
// ---------------------------------------------------------------------------

function loadSampleScene(sceneId) {
  const scene = SAMPLE_SCENES.find((s) => s.id === sceneId) || SAMPLE_SCENES[0];
  state.image = createSampleSceneCanvas(scene);
  state.imageLabel = scene.label;
  state.crop = { zoom: 1, panX: 0, panY: 0 };
  el.photoPickerLabel.textContent = 'Change photo';
  document.querySelectorAll('[data-scene]').forEach((b) => {
    b.classList.toggle('active', b.dataset.scene === scene.id);
  });
  runAutoDesign(true);
}

function handlePhotoFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showStatus('Please pick a JPG, PNG, or WebP photo.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.imageLabel = file.name;
      state.crop = { zoom: 1, panX: 0, panY: 0 };
      el.photoPickerLabel.textContent = 'Change photo';
      document.querySelectorAll('[data-scene]').forEach((b) => b.classList.remove('active'));
      runAutoDesign(true);
      showStatus('Photo analyzed on-device — 3 styles ready!');
    };
    img.onerror = () => showStatus('Could not read that image. Try another photo.');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

// ---------------------------------------------------------------------------
// Export & Share (Web Share API with Download Fallback)
// ---------------------------------------------------------------------------

function makeFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `poempost-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function handleExportAndShare(preferShare = true) {
  if (!state.image || !state.style) return;
  try {
    await ensureFontLoaded(state.style.fontFamily, state.style.fontWeight, state.poemText);
    const blob = await renderToPngBlob({
      image: state.image,
      poemText: state.poemText,
      style: state.style,
      crop: state.crop,
    });
    const filename = makeFilename();
    const file = new File([blob], filename, { type: 'image/png' });

    if (preferShare && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: 'PoemPost',
        text: state.poemText,
      });
      showStatus('Shared! Ready to post on Instagram.');
      return;
    }

    // Fallback: instant download
    triggerDownload(blob, filename);
    if (preferShare) {
      showStatus('PNG saved! Open Instagram → + Post → pick it from Gallery.', 5500);
    } else {
      showStatus(`Saved ${filename} (1080 × 1350 px).`);
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      showStatus('Share cancelled.');
      return;
    }
    showStatus('Could not export image. Please try again.');
  }
}

// ---------------------------------------------------------------------------
// Pointer Drag Gestures (Move Text / Pan Photo)
// ---------------------------------------------------------------------------

function bindCanvasDrag() {
  el.canvasWrap.addEventListener('pointerdown', (e) => {
    if (!state.style) return;
    state.isDragging = true;
    el.canvasWrap.setPointerCapture(e.pointerId);
    el.dragHint.classList.add('hidden');
    state.dragStart = {
      x: e.clientX,
      y: e.clientY,
      textX: state.style.textX ?? 0.5,
      textY: state.style.textY ?? 0.5,
      panX: state.crop.panX,
      panY: state.crop.panY,
    };
    drawMainCanvas();
  });

  el.canvasWrap.addEventListener('pointermove', (e) => {
    if (!state.isDragging || !state.style) return;
    const rect = el.canvasWrap.getBoundingClientRect();
    const dx = (e.clientX - state.dragStart.x) / rect.width;
    const dy = (e.clientY - state.dragStart.y) / rect.height;

    if (state.dragMode === 'text') {
      state.style.textX = clamp(state.dragStart.textX + dx, 0.14, 0.86);
      state.style.textY = clamp(state.dragStart.textY + dy, 0.12, 0.88);
      state.style.positionId = 'custom';
      state.hasCustomized = true;
    } else {
      // Pan photo inside cropped 4:5 frame (drag right moves photo right → srcX moves left)
      state.crop.panX = clamp(state.dragStart.panX - dx * 2.1, -1, 1);
      state.crop.panY = clamp(state.dragStart.panY - dy * 2.1, -1, 1);
    }
    drawMainCanvas();
  });

  const endDrag = () => {
    if (!state.isDragging) return;
    state.isDragging = false;
    drawMainCanvas();
  };
  el.canvasWrap.addEventListener('pointerup', endDrag);
  el.canvasWrap.addEventListener('pointercancel', endDrag);
}

// ---------------------------------------------------------------------------
// Init & Event Wiring
// ---------------------------------------------------------------------------

function buildSamplePoemChips() {
  el.samplePoemChips.innerHTML = '';
  SAMPLE_POEMS.forEach((sample, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${idx === 0 ? ' active' : ''}`;
    btn.textContent = sample.label;
    btn.addEventListener('click', () => {
      document.querySelectorAll('#samplePoemChips .chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.poemText = sample.text;
      state.signature = sample.signature;
      el.poemInput.value = sample.text;
      el.signatureInput.value = sample.signature;
      runAutoDesign(true);
    });
    el.samplePoemChips.appendChild(btn);
  });
}

function buildAnchorGrid() {
  el.anchorGrid.innerHTML = '';
  REGION_ANCHORS.forEach((anchor) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'anchor-dot';
    btn.dataset.anchor = anchor.id;
    btn.title = anchor.label;
    btn.setAttribute('aria-label', anchor.label);
    btn.addEventListener('click', () => {
      if (!state.style) return;
      state.style.positionId = anchor.id;
      state.style.textX = anchor.id.endsWith('left') ? 0.34 : anchor.id.endsWith('right') ? 0.66 : 0.50;
      state.style.textY = anchor.id.startsWith('top') ? 0.24 : anchor.id.startsWith('bottom') ? 0.74 : 0.50;
      state.hasCustomized = true;
      syncControlsFromStyle();
      drawMainCanvas();
    });
    el.anchorGrid.appendChild(btn);
  });
}

function bindEvents() {
  // Photo file picker
  el.photoInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handlePhotoFile(file);
    e.target.value = '';
  });

  // Sample scenes
  document.querySelectorAll('[data-scene]').forEach((btn) => {
    btn.addEventListener('click', () => loadSampleScene(btn.dataset.scene));
  });

  // Poem typing (debounced so typing stays buttery smooth on phones)
  let typeTimer;
  el.poemInput.addEventListener('input', () => {
    state.poemText = el.poemInput.value;
    clearTimeout(typeTimer);
    typeTimer = setTimeout(() => runAutoDesign(true), 220);
  });

  el.signatureInput.addEventListener('input', () => {
    state.signature = el.signatureInput.value;
    if (state.style) {
      state.style.signature = state.signature.trim();
      drawMainCanvas();
    }
  });

  el.autoResetBtn.addEventListener('click', () => {
    runAutoDesign(false);
    showStatus('Fresh auto-design applied.');
  });

  // Drag mode buttons
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dragMode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
      el.dragHint.textContent = state.dragMode === 'text' ? 'Drag to move text' : 'Drag to pan photo';
      el.dragHint.classList.remove('hidden');
    });
  });

  // Tweak Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      document.querySelectorAll('.tab-pane').forEach((p) => {
        p.classList.toggle('active', p.dataset.pane === target);
      });
    });
  });

  // Font controls
  el.fontSelect.addEventListener('change', async () => {
    if (!state.style) return;
    const picked = FONTS.find((f) => f.id === el.fontSelect.value);
    state.style.fontFamily = el.fontSelect.value;
    if (picked) state.style.fontWeight = picked.weight;
    state.hasCustomized = true;
    await ensureFontLoaded(state.style.fontFamily, state.style.fontWeight, state.poemText);
    drawMainCanvas();
  });

  el.sizeSlider.addEventListener('input', () => {
    if (!state.style) return;
    state.style.fontSize = Number(el.sizeSlider.value);
    el.sizeVal.textContent = `${state.style.fontSize}px`;
    state.hasCustomized = true;
    drawMainCanvas();
  });

  el.lineHeightSlider.addEventListener('input', () => {
    if (!state.style) return;
    state.style.lineHeight = Number(el.lineHeightSlider.value);
    el.lineHeightVal.textContent = `${state.style.lineHeight.toFixed(2)}×`;
    state.hasCustomized = true;
    drawMainCanvas();
  });

  el.italicToggle.addEventListener('click', () => {
    if (!state.style) return;
    state.style.italic = !state.style.italic;
    syncControlsFromStyle();
    drawMainCanvas();
  });

  el.graphicToggle.addEventListener('click', () => {
    if (!state.style) return;
    state.style.graphicStyle = state.style.graphicStyle === 'none' ? 'hairline' : 'none';
    syncControlsFromStyle();
    drawMainCanvas();
  });

  el.frameToggle.addEventListener('click', () => {
    if (!state.style) return;
    state.style.frameStyle = state.style.frameStyle === 'none' ? 'inset-border' : 'none';
    syncControlsFromStyle();
    drawMainCanvas();
  });

  // Overlay controls
  el.overlaySlider.addEventListener('input', () => {
    if (!state.style) return;
    const v = Number(el.overlaySlider.value);
    state.style.overlayAlpha = v;
    if (v > 0 && state.style.overlayType === 'none') {
      state.style.overlayType = 'region-gradient';
    }
    el.overlayVal.textContent = `${Math.round(v * 100)}%`;
    syncControlsFromStyle();
    drawMainCanvas();
    updateInsightsUI();
  });

  document.querySelectorAll('[data-overlay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.style) return;
      state.style.overlayType = btn.dataset.overlay;
      if (state.style.overlayType === 'none') state.style.overlayAlpha = 0;
      else if (state.style.overlayAlpha < 0.25) {
        state.style.overlayAlpha = state.style.overlayType === 'glass-card' ? 0.84 : 0.45;
      }
      syncControlsFromStyle();
      drawMainCanvas();
      updateInsightsUI();
    });
  });

  // Alignment buttons
  document.querySelectorAll('[data-align]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.style) return;
      state.style.align = btn.dataset.align;
      syncControlsFromStyle();
      drawMainCanvas();
    });
  });

  // Crop zoom
  el.zoomSlider.addEventListener('input', () => {
    state.crop.zoom = Number(el.zoomSlider.value);
    el.zoomVal.textContent = `${state.crop.zoom.toFixed(1)}×`;
    drawMainCanvas();
  });

  el.resetCropBtn.addEventListener('click', () => {
    state.crop = { zoom: 1, panX: 0, panY: 0 };
    syncControlsFromStyle();
    runAutoDesign(true);
    showStatus('Crop reset.');
  });

  // Export & Share
  el.shareBtn.addEventListener('click', () => handleExportAndShare(true));
  el.downloadBtn.addEventListener('click', () => handleExportAndShare(false));

  el.copyPoemBtn.addEventListener('click', async () => {
    const text = state.signature.trim()
      ? `${state.poemText.trim()}\n\n${state.signature.trim()}`
      : state.poemText.trim();
    try {
      await navigator.clipboard.writeText(text);
      showStatus('Poem copied! Paste it as your Instagram caption.');
    } catch {
      showStatus('Select and copy the poem from the text box.');
    }
  });

  bindCanvasDrag();
  bindAiEvents();
}

// ---------------------------------------------------------------------------
// Phase 2: Optional Cloudflare Worker AI Suggestions
// ---------------------------------------------------------------------------

function loadStoredWorkerUrl() {
  try {
    const saved = localStorage.getItem(AI_WORKER_URL_STORAGE_KEY);
    if (saved) return normalizeWorkerUrl(saved);
  } catch {
    // Ignore storage access errors in restricted/private contexts
  }
  return normalizeWorkerUrl(AI_WORKER_URL);
}

function saveStoredWorkerUrl(url) {
  try {
    if (url) localStorage.setItem(AI_WORKER_URL_STORAGE_KEY, url);
    else localStorage.removeItem(AI_WORKER_URL_STORAGE_KEY);
  } catch {
    // Non-fatal
  }
}

function updateAiEndpointUI() {
  state.workerUrl = loadStoredWorkerUrl();
  el.workerUrlInput.value = state.workerUrl;
  if (state.workerUrl) {
    let host = 'Worker set';
    try {
      host = new URL(state.workerUrl).hostname;
    } catch {
      // Keep fallback text
    }
    el.aiEndpointState.textContent = `Ready · ${host}`;
  } else {
    el.aiEndpointState.textContent = 'Offline mode (set URL below)';
  }
}

function renderAiResultCard(suggestion) {
  if (!suggestion) {
    el.aiResultCard.hidden = true;
    return;
  }

  el.aiTheme.textContent = suggestion.theme;
  el.aiSourceBadge.textContent = suggestion.fallback ? 'Fallback' : 'Gemini AI';
  el.aiSourceBadge.classList.toggle('badge-ok', !suggestion.fallback);

  const fontReason = suggestion.fontSuggestion.reason ? ` — ${suggestion.fontSuggestion.reason}` : '';
  el.aiFontNote.textContent = `Font: ${suggestion.fontSuggestion.family}${fontReason}`;

  el.aiPaletteDots.innerHTML = '';
  suggestion.palette.colors.forEach((hex) => {
    const dot = document.createElement('span');
    dot.className = 'palette-dot';
    dot.style.backgroundColor = hex;
    dot.title = hex;
    el.aiPaletteDots.appendChild(dot);
  });

  el.aiCaption.textContent = suggestion.caption;
  el.aiHashtags.textContent = suggestion.hashtags.join(' ');
  el.aiWarning.textContent = suggestion.warning || '';
  el.aiResultCard.hidden = false;
}

async function handleAiSuggest() {
  if (state.aiLoading) return;
  const activeUrl = state.workerUrl || normalizeWorkerUrl(el.workerUrlInput.value);
  if (!activeUrl) {
    el.aiSettings.open = true;
    el.workerUrlInput.focus();
    showStatus('Paste your Cloudflare Worker URL to enable AI suggestions.');
    return;
  }

  state.aiLoading = true;
  el.aiSuggestBtn.disabled = true;
  el.aiSuggestBtn.textContent = 'Analyzing poem…';

  try {
    const result = await analyzePoemWithWorker({
      poemText: state.poemText,
      signature: state.signature,
      workerUrl: activeUrl,
    });

    if (!result.ok) {
      showStatus(result.error, 5000);
      return;
    }

    const suggestion = result.data;
    state.aiSuggestion = suggestion;
    renderAiResultCard(suggestion);

    // Apply validated font, accent color, and mood badge safely without hurting photo readability
    if (state.style) {
      const pickedFont = FONTS.find((f) => f.id === suggestion.fontSuggestion.family);
      if (pickedFont && pickedFont.lang === state.style.langCode) {
        state.style.fontFamily = pickedFont.id;
        state.style.fontWeight = pickedFont.weight;
        state.style.italic = state.style.italic && pickedFont.italicSupport;
        await ensureFontLoaded(state.style.fontFamily, state.style.fontWeight, state.poemText);
      }
      state.style.accentColor = suggestion.palette.accent;
      state.hasCustomized = true;

      if (state.analysis) {
        state.analysis.mood = {
          mood: suggestion.mood,
          label: suggestion.moodLabel,
          matchedWords: state.analysis.mood.matchedWords || [],
        };
      }

      syncControlsFromStyle();
      updateInsightsUI();
      drawMainCanvas();
    }

    showStatus(
      suggestion.fallback
        ? 'Worker returned fallback suggestion (offline mode).'
        : `AI applied: ${suggestion.theme}`,
      4500,
    );
  } finally {
    state.aiLoading = false;
    el.aiSuggestBtn.disabled = false;
    el.aiSuggestBtn.textContent = '✨ AI suggest mood & caption';
  }
}

function bindAiEvents() {
  updateAiEndpointUI();

  el.aiSuggestBtn.addEventListener('click', handleAiSuggest);

  el.saveWorkerUrlBtn.addEventListener('click', () => {
    const normalized = normalizeWorkerUrl(el.workerUrlInput.value);
    if (!normalized) {
      showStatus('Enter a valid https:// Worker URL (or http://localhost for local dev).', 4500);
      return;
    }
    saveStoredWorkerUrl(normalized);
    updateAiEndpointUI();
    showStatus('Worker URL saved locally.');
  });

  el.clearWorkerUrlBtn.addEventListener('click', () => {
    saveStoredWorkerUrl('');
    updateAiEndpointUI();
    state.aiSuggestion = null;
    renderAiResultCard(null);
    showStatus('Worker URL cleared — back to offline-only mode.');
  });

  el.applyAiPaletteBtn.addEventListener('click', () => {
    if (!state.style || !state.aiSuggestion) return;
    const { background, text, accent } = state.aiSuggestion.palette;
    state.style.overlayType = 'glass-card';
    state.style.overlayColor = background;
    state.style.overlayAlpha = 0.88;
    state.style.textColor = text;
    state.style.accentColor = accent;
    const bgRgb = hexToRgb(background);
    const fgRgb = hexToRgb(text);
    state.style.contrastRatio = Math.round(
      contrastRatio(relativeLuminance(fgRgb.r, fgRgb.g, fgRgb.b), relativeLuminance(bgRgb.r, bgRgb.g, bgRgb.b)) * 10,
    ) / 10;
    state.hasCustomized = true;
    syncControlsFromStyle();
    updateInsightsUI();
    drawMainCanvas();
    showStatus('AI palette applied to card.');
  });

  el.copyAiCaptionBtn.addEventListener('click', async () => {
    if (!state.aiSuggestion) return;
    const fullCaption = [
      state.aiSuggestion.caption,
      state.aiSuggestion.hashtags.join(' '),
    ].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(fullCaption);
      showStatus('AI caption & hashtags copied!');
    } catch {
      showStatus('Could not copy automatically — select the text above.');
    }
  });
}

function registerPWA() {
  // Register Service Worker for offline editing
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then(() => {
          el.offlineBadge.hidden = false;
        })
        .catch(() => {
          // Non-fatal in file:// previews; works on https:// and localhost
        });
    });
  }

  // Capture Chrome "Install App" prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    el.installBtn.hidden = false;
  });

  el.installBtn.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const result = await state.deferredInstallPrompt.userChoice;
    if (result.outcome === 'accepted') {
      el.installBtn.hidden = true;
      showStatus('PoemPost installed to your home screen!');
    }
    state.deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    el.installBtn.hidden = true;
  });
}

function init() {
  el.poemInput.value = state.poemText;
  el.signatureInput.value = state.signature;
  buildSamplePoemChips();
  buildAnchorGrid();
  bindEvents();
  registerPWA();
  loadSampleScene('dusk-mist');
}

init();
