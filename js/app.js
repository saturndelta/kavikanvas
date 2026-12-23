/**
 * KaviKanvas App Controller
 * ---------------------------------
 * Connects the mobile-first editor UI to the auto-design engine and
 * HTML5 Canvas renderer. Photo processing stays local; AI mood suggestions
 * send poem text only after the user taps AI Suggest.
 */

import {
  AI_WORKER_URL,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FONTS,
  SAMPLE_POEMS,
  SAMPLE_SCENES,
  REGION_ANCHORS,
} from './config.js';
import {
  generateDesignVariants,
  clamp,
} from './engine.js';
import {
  ensureFontLoaded,
  extractCroppedSample,
  createSampleSceneCanvas,
  makeMeasureFactory,
  renderPost,
  renderStyle,
  renderToPngBlob,
  STYLES,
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
  galleryMood: null,
  galleryTopIds: [],
  galleryPoemHash: '',
};

const measureFactory = makeMeasureFactory();

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------

const el = {
  photoInput: document.getElementById('photoInput'),
  photoPickerLabel: document.getElementById('photoPickerLabel'),
  photoLoadFeedback: document.getElementById('photoLoadFeedback'),
  photoLoadProgress: document.getElementById('photoLoadProgress'),
  photoLoadMessage: document.getElementById('photoLoadMessage'),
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
  shuffleStyleBtn: document.getElementById('shuffleStyleBtn'),
  aiSuggestBtn: document.getElementById('aiSuggestBtn'),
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
let moodRequestSeq = 0;
let galleryObserver = null;
let photoIdSeq = 0;
const photoIds = new WeakMap();
const thumbnailCache = new Map();
const MAX_CACHED_THUMBNAILS = STYLES.length * 4;

const WORKER_MOOD_CATEGORIES = {
  love: 'romantic',
  melancholy: 'sad',
  night: 'dark',
  hope: 'hopeful',
  nature: 'calm',
  spiritual: 'calm',
  strength: 'bold',
  calm: 'calm',
};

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

  state.analysis = analysis;
  state.variants = variants;

  // Keep user's chosen variant id if available
  const chosen = (keepVariantId && variants.find((v) => v.id === state.activeVariantId)) || variants[0];
  state.activeVariantId = chosen.id;
  state.style = { ...chosen, signature: state.signature.trim() };
  state.hasCustomized = false;

  populateFontSelect(analysis.language.code);
  renderVariantCards();
  syncControlsFromStyle();
  updateInsightsUI();
  drawMainCanvas();

  const chosenId = chosen.id;
  const fontLoads = [ensureFontLoaded(chosen.fontFamily, chosen.fontWeight, state.poemText)];
  if (chosen.signatureFont) {
    fontLoads.push(ensureFontLoaded(chosen.signatureFont, 500, state.signature || 'Poet'));
  }
  Promise.all(fontLoads).then(() => {
    if (mySeq === designSeq && state.activeVariantId === chosenId) drawMainCanvas();
  });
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

function hashPoem(text) {
  const value = String(text ?? '');
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  }
  return (hash >>> 0).toString(16);
}

function getPhotoId(photo) {
  if (!photo || typeof photo !== 'object') return String(photo);
  if (!photoIds.has(photo)) photoIds.set(photo, ++photoIdSeq);
  return photoIds.get(photo);
}

function randomStyleIds(variants = state.variants) {
  const shuffled = [...variants];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 3).map((variant) => variant.id);
}

function rankStyleIds(mood, variants = state.variants) {
  return variants
    .map((variant, index) => {
      const config = STYLES.find((style) => style.id === variant.id);
      if (!config) throw new Error(`Unknown text style: ${variant.id}`);
      return { id: variant.id, index, matches: config.moods.includes(mood) ? 1 : 0 };
    })
    .sort((a, b) => b.matches - a.matches || a.index - b.index)
    .slice(0, 3)
    .map((style) => style.id);
}

function prepareGalleryOrder() {
  const currentPoemHash = hashPoem(state.poemText);
  if (state.galleryPoemHash !== currentPoemHash) {
    if (state.galleryPoemHash) state.galleryMood = null;
    state.galleryPoemHash = currentPoemHash;
    state.galleryTopIds = state.galleryMood
      ? rankStyleIds(state.galleryMood)
      : randomStyleIds();
  } else if (!state.galleryTopIds.length && state.variants.length) {
    state.galleryTopIds = state.galleryMood
      ? rankStyleIds(state.galleryMood)
      : randomStyleIds();
  }
}

function cacheThumbnail(key, canvas) {
  thumbnailCache.delete(key);
  thumbnailCache.set(key, canvas);
  while (thumbnailCache.size > MAX_CACHED_THUMBNAILS) {
    thumbnailCache.delete(thumbnailCache.keys().next().value);
  }
}

function drawCachedThumbnail(canvas, cached) {
  const context = canvas.getContext('2d');
  context.drawImage(cached, 0, 0);
  canvas.dataset.rendered = 'true';
}

function scheduleThumbnailRender(canvas, photo, poem, variant, cacheKey) {
  const render = () => {
    if (!canvas.isConnected || canvas.dataset.cacheKey !== cacheKey) return;
    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      thumbnailCache.delete(cacheKey);
      thumbnailCache.set(cacheKey, cached);
      drawCachedThumbnail(canvas, cached);
      return;
    }

    ensureFontLoaded(variant.fontFamily, variant.fontWeight, poem).then(() => {
      if (!canvas.isConnected || canvas.dataset.cacheKey !== cacheKey) return;
      const context = canvas.getContext('2d');
      context.save();
      try {
        context.scale(canvas.width / CANVAS_WIDTH, canvas.height / CANVAS_HEIGHT);
        renderStyle(context, photo, poem, variant);
      } finally {
        context.restore();
      }
      canvas.dataset.rendered = 'true';
      cacheThumbnail(cacheKey, canvas);
    }).catch((error) => {
      if (canvas.isConnected) showStatus(`Could not render the ${variant.name || variant.id} thumbnail.`);
      console.error(error);
    });
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(render, { timeout: 700 });
  } else {
    setTimeout(render, 0);
  }
}

function selectVariant(variantId) {
  const latest = state.variants.find((item) => item.id === variantId);
  if (!latest) return;
  state.activeVariantId = latest.id;
  state.style = { ...latest, signature: state.signature.trim() };
  state.hasCustomized = false;
  syncControlsFromStyle();
  updateInsightsUI();
  updateGallerySelection();
  drawMainCanvas();

  const selectedStyle = state.style;
  ensureFontLoaded(selectedStyle.fontFamily, selectedStyle.fontWeight, state.poemText)
    .then(() => {
      if (state.style === selectedStyle) drawMainCanvas();
    });
}

function updateGallerySelection() {
  el.variantsGrid.querySelectorAll('.variant-card').forEach((button) => {
    const isActive = button.dataset.styleId === state.activeVariantId;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-checked', String(isActive));
  });
}

function renderVariantCards() {
  prepareGalleryOrder();
  if (galleryObserver) galleryObserver.disconnect();
  el.variantsGrid.innerHTML = '';

  const orderedIds = [...state.galleryTopIds, ...state.variants
    .map((variant) => variant.id)
    .filter((id) => !state.galleryTopIds.includes(id))];
  const variantsById = new Map(state.variants.map((variant) => [variant.id, variant]));
  const photo = { image: state.image, crop: { ...state.crop } };
  const photoId = getPhotoId(state.image);
  const previewPoem = String(state.poemText || '').trim().split(/\r?\n/).slice(0, 2).join('\n');
  const poemHash = hashPoem(state.poemText);

  if (typeof IntersectionObserver === 'function') {
    galleryObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        galleryObserver.unobserve(entry.target);
        scheduleThumbnailRender(
          entry.target,
          photo,
          previewPoem,
          variantsById.get(entry.target.dataset.styleId),
          entry.target.dataset.cacheKey,
        );
      });
    }, { root: el.variantsGrid, rootMargin: '0px 160px' });
  } else {
    galleryObserver = null;
  }

  orderedIds.forEach((id) => {
    const variant = variantsById.get(id);
    if (!variant) return;
    const config = STYLES.find((style) => style.id === variant.id);
    if (!config) throw new Error(`Unknown text style: ${variant.id}`);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'radio';
    btn.className = `variant-card${variant.id === state.activeVariantId ? ' active' : ''}`;
    btn.dataset.styleId = variant.id;
    btn.setAttribute('aria-checked', String(variant.id === state.activeVariantId));

    if (state.galleryMood && state.galleryTopIds.includes(variant.id)) {
      const suggestion = document.createElement('span');
      suggestion.className = 'variant-suggestion';
      suggestion.textContent = 'Suggested';
      btn.appendChild(suggestion);
    }

    const thumb = document.createElement('canvas');
    thumb.width = 120;
    thumb.height = 150;
    thumb.dataset.styleId = variant.id;
    thumb.dataset.cacheKey = `${variant.id}|${photoId}|${poemHash}`;
    const cached = thumbnailCache.get(thumb.dataset.cacheKey);
    if (cached) {
      thumbnailCache.delete(thumb.dataset.cacheKey);
      thumbnailCache.set(thumb.dataset.cacheKey, cached);
      drawCachedThumbnail(thumb, cached);
    } else if (galleryObserver) {
      galleryObserver.observe(thumb);
    } else {
      scheduleThumbnailRender(thumb, photo, previewPoem, variant, thumb.dataset.cacheKey);
    }

    const name = document.createElement('span');
    name.className = 'variant-name';
    name.textContent = config.name;

    const tag = document.createElement('span');
    tag.className = 'variant-tag';
    tag.textContent = variant.tagline;

    btn.appendChild(thumb);
    btn.appendChild(name);
    btn.appendChild(tag);
    btn.addEventListener('click', () => selectVariant(variant.id));
    el.variantsGrid.appendChild(btn);
  });
}

function resetGallerySuggestions() {
  moodRequestSeq += 1;
  state.galleryMood = null;
  state.galleryTopIds = [];
  state.galleryPoemHash = '';
  if (el.statusMessage.textContent.startsWith('Sending only your poem text')) {
    el.statusMessage.textContent = '';
  }
  el.aiSuggestBtn.disabled = false;
  el.aiSuggestBtn.textContent = 'AI Suggest';
}

function useRandomGallerySuggestions(message) {
  state.galleryMood = null;
  state.galleryTopIds = randomStyleIds();
  state.galleryPoemHash = hashPoem(state.poemText);
  renderVariantCards();
  showStatus(message);
}

async function requestMoodSuggestions() {
  const poem = state.poemText.trim();
  const poemHash = hashPoem(state.poemText);
  const requestId = ++moodRequestSeq;
  if (!poem || navigator.onLine === false) {
    useRandomGallerySuggestions('AI mood suggestions are unavailable; showing three random styles.');
    return;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  el.aiSuggestBtn.disabled = true;
  el.aiSuggestBtn.textContent = 'Suggesting…';
  showStatus('Sending only your poem text to the KaviKanvas Worker…', 0);

  try {
    const response = await fetch(`${AI_WORKER_URL}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ poem }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Worker returned HTTP ${response.status}.`);
    const result = await response.json();
    const hasMood = Object.prototype.hasOwnProperty.call(WORKER_MOOD_CATEGORIES, result?.mood);
    const mood = hasMood ? WORKER_MOOD_CATEGORIES[result.mood] : null;
    if (!mood || result.fallback === true || result.source === 'fallback') {
      throw new Error('Worker did not return an AI mood result.');
    }
    if (requestId !== moodRequestSeq || poemHash !== hashPoem(state.poemText)) return;

    state.galleryMood = mood;
    state.galleryTopIds = rankStyleIds(mood);
    state.galleryPoemHash = poemHash;
    renderVariantCards();
    showStatus(`Three styles suggested for a ${mood} mood.`);
  } catch {
    if (requestId === moodRequestSeq && poemHash === hashPoem(state.poemText)) {
      useRandomGallerySuggestions('AI mood suggestions are unavailable; showing three random styles.');
    }
  } finally {
    clearTimeout(timeoutId);
    if (requestId === moodRequestSeq) {
      el.aiSuggestBtn.disabled = false;
      el.aiSuggestBtn.textContent = 'AI Suggest';
    }
  }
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
  const monoOption = document.createElement('option');
  monoOption.value = 'monospace';
  monoOption.textContent = 'System Monospace';
  el.fontSelect.appendChild(monoOption);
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
  photoLoadSeq += 1;
  el.photoLoadFeedback.hidden = true;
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

let photoLoadSeq = 0;
let photoFeedbackTimer;
let heicDecoderPromise;

function updatePhotoLoadFeedback(loadId, message, step, isError = false) {
  if (loadId !== photoLoadSeq) return;
  clearTimeout(photoFeedbackTimer);
  el.photoLoadFeedback.hidden = false;
  el.photoLoadFeedback.classList.toggle('is-error', isError);
  el.photoLoadMessage.textContent = message;
  el.photoLoadProgress.value = step;
}

function hidePhotoLoadFeedbackLater(loadId) {
  photoFeedbackTimer = setTimeout(() => {
    if (loadId === photoLoadSeq) el.photoLoadFeedback.hidden = true;
  }, 5000);
}

function isHeifFile(file) {
  return /\.(heic|heif)$/i.test(file?.name || '') || /image\/hei[cf]/i.test(file?.type || '');
}

function decodeImageUrl(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('The image has no usable dimensions.'));
        return;
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error('The browser could not decode this image.'));
    image.src = url;
  });
}

function loadHeicDecoder() {
  if (typeof window.heic2any === 'function') return Promise.resolve(window.heic2any);
  if (heicDecoderPromise) return heicDecoderPromise;

  heicDecoderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../vendor/heic2any.min.js', import.meta.url);
    script.async = true;
    script.onload = () => {
      if (typeof window.heic2any !== 'function') {
        heicDecoderPromise = null;
        reject(new Error('The on-device HEIC decoder did not load correctly.'));
        return;
      }
      resolve(window.heic2any);
    };
    script.onerror = () => {
      heicDecoderPromise = null;
      reject(new Error('The on-device HEIC decoder could not be loaded.'));
    };
    document.head.appendChild(script);
  });

  return heicDecoderPromise;
}

async function handlePhotoFile(file) {
  const loadId = ++photoLoadSeq;
  const isHeif = isHeifFile(file);
  const hasImageType = file?.type?.startsWith('image/');
  const hasImageExtension = /\.(avif|bmp|gif|jpe?g|png|tiff?|webp|heic|heif)$/i.test(file?.name || '');
  if (!file || (!hasImageType && !hasImageExtension)) {
    updatePhotoLoadFeedback(loadId, 'Choose an image file such as JPG, PNG, WebP, HEIC, or HEIF.', 0, true);
    showStatus('That file type is not supported as a photo.');
    return;
  }

  updatePhotoLoadFeedback(loadId, 'Checking photo…', 1);
  let imageUrl = URL.createObjectURL(file);
  try {
    updatePhotoLoadFeedback(loadId, 'Opening photo…', 2);
    let image;
    try {
      image = await decodeImageUrl(imageUrl);
    } catch (nativeDecodeError) {
      if (!isHeif) throw nativeDecodeError;

      updatePhotoLoadFeedback(loadId, 'Loading on-device HEIC support…', 2);
      const convertHeif = await loadHeicDecoder();
      updatePhotoLoadFeedback(loadId, 'Decoding HEIC/HEIF on this device…', 2);
      const result = await convertHeif({ blob: file, toType: 'image/jpeg', quality: 0.92 });
      const convertedBlob = Array.isArray(result) ? result[0] : result;
      if (!(convertedBlob instanceof Blob)) {
        throw new Error('The HEIC decoder did not return a usable image.');
      }

      URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(convertedBlob);
      image = await decodeImageUrl(imageUrl);
    }

    if (loadId !== photoLoadSeq) return;
    updatePhotoLoadFeedback(loadId, 'Analyzing photo and preparing styles…', 3);
    const previousImage = state.image;
    const previousLabel = state.imageLabel;
    const previousCrop = state.crop;
    state.image = image;
    state.imageLabel = file.name;
    state.crop = { zoom: 1, panX: 0, panY: 0 };

    try {
      await runAutoDesign(true);
    } catch (error) {
      state.image = previousImage;
      state.imageLabel = previousLabel;
      state.crop = previousCrop;
      drawMainCanvas();
      throw error;
    }

    if (loadId !== photoLoadSeq) return;
    el.photoPickerLabel.textContent = 'Change photo';
    document.querySelectorAll('[data-scene]').forEach((button) => button.classList.remove('active'));
    const message = 'Photo ready — twenty-eight styles prepared on this device.';
    updatePhotoLoadFeedback(loadId, message, 3);
    hidePhotoLoadFeedbackLater(loadId);
    showStatus(message);
  } catch (error) {
    if (loadId !== photoLoadSeq) return;
    const decoderNotCachedOffline = isHeif
      && typeof window.heic2any !== 'function'
      && navigator.onLine === false;
    let message;
    if (decoderNotCachedOffline) {
      message = 'HEIC support is not cached for offline use yet. Connect once and retry, or choose JPG, PNG, or WebP.';
    } else if (isHeif) {
      message = 'Could not decode this HEIC/HEIF photo. Try another image or use JPG, PNG, or WebP.';
    } else {
      message = 'Could not decode this photo. Try a JPG, PNG, or WebP image.';
    }
    updatePhotoLoadFeedback(loadId, message, 0, true);
    showStatus(message, 6000);
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

// ---------------------------------------------------------------------------
// Export & Share (Web Share API with Download Fallback)
// ---------------------------------------------------------------------------

function makeFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `kavikanvas-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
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
        title: 'KaviKanvas',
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
  const pointers = new Map();
  let pinchStart = null;

  el.canvasWrap.addEventListener('pointerdown', (e) => {
    if (!state.style) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.canvasWrap.setPointerCapture(e.pointerId);
    el.dragHint.classList.add('hidden');
    if (pointers.size === 2) {
      state.isDragging = false;
      const [first, second] = pointers.values();
      pinchStart = {
        distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
        mode: state.dragMode,
        zoom: state.crop.zoom,
        fontSize: state.style.fontSize,
      };
      drawMainCanvas();
      return;
    }
    if (pointers.size > 2) {
      state.isDragging = false;
      pinchStart = null;
      return;
    }
    if (pointers.size !== 1) return;
    state.isDragging = true;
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
    if (!pointers.has(e.pointerId) || !state.style) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchStart && pointers.size >= 2) {
      const [first, second] = pointers.values();
      const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
      const scale = distance / pinchStart.distance;
      if (pinchStart.mode === 'text') {
        const minSize = Number(el.sizeSlider.min);
        const maxSize = Number(el.sizeSlider.max);
        state.style.fontSize = Math.round(clamp(pinchStart.fontSize * scale, minSize, maxSize));
        el.sizeSlider.value = String(state.style.fontSize);
        el.sizeVal.textContent = `${state.style.fontSize}px`;
        state.hasCustomized = true;
      } else {
        const minZoom = Number(el.zoomSlider.min);
        const maxZoom = Number(el.zoomSlider.max);
        const zoomStep = Number(el.zoomSlider.step) || 0.01;
        const zoom = clamp(pinchStart.zoom * scale, minZoom, maxZoom);
        state.crop.zoom = clamp(
          minZoom + Math.round((zoom - minZoom) / zoomStep) * zoomStep,
          minZoom,
          maxZoom,
        );
        el.zoomSlider.value = String(state.crop.zoom);
        el.zoomVal.textContent = `${state.crop.zoom.toFixed(1)}×`;
      }
      drawMainCanvas();
      return;
    }
    if (!state.isDragging) return;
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

  const endDrag = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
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
      resetGallerySuggestions();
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
    resetGallerySuggestions();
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
      el.dragHint.textContent = state.dragMode === 'text'
        ? 'Drag text · pinch to resize'
        : 'Drag photo · pinch to zoom';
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

  el.shuffleStyleBtn.addEventListener('click', () => {
    if (!state.variants.length) return;
    const choices = state.variants.filter((variant) => variant.id !== state.activeVariantId);
    const pool = choices.length ? choices : state.variants;
    selectVariant(pool[Math.floor(Math.random() * pool.length)].id);
  });
  el.aiSuggestBtn.addEventListener('click', requestMoodSuggestions);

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
      showStatus('KaviKanvas installed to your home screen!');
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
