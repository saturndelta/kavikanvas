/**
 * KaviKanvas Canvas Renderer
 * ------------------------
 * Renders the final 1080x1350 (4:5) Instagram post on HTML5 Canvas.
 * Supports:
 *  - Cover-fit photo cropping with smooth zoom & pan
 *  - Tasteful photographic color filters & vignettes
 *  - Minimal gradient scrims & gallery card overlays
 *  - Proper multilingual text shaping (English, Hindi, Urdu RTL, Gujarati)
 *    by drawing each complete line in a single fillText call
 *  - Full-resolution PNG export (1080x1350)
 */

import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  SAFE_PADDING_X,
  SAFE_PADDING_Y,
  LANGUAGES,
  FONTS,
} from './config.js';
import { clamp, hexToRgb, wrapPoemLines } from './engine.js';

export const STYLES = [
  {
    id: 'editorial',
    name: 'Editorial Calm',
    layout: 'calmest-region',
    font: 'mood-match',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'auto',
    colorRule: 'wcag-region',
    effects: ['hairline'],
    overlay: 'region-gradient',
    moods: ['calm', 'hopeful', 'nostalgic'],
  },
  {
    id: 'cinema',
    name: 'Cinema Mood',
    layout: 'cinematic-region',
    font: 'mood-match',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'auto',
    colorRule: 'wcag-region',
    effects: ['corner-marks', 'quote'],
    overlay: 'cinematic-scrim',
    moods: ['dark', 'romantic', 'sad'],
  },
  {
    id: 'frame',
    name: 'Poetic Frame',
    layout: 'center-card',
    font: 'mood-match',
    sizeRule: 'fit-card',
    case: 'preserve',
    align: 'center',
    colorRule: 'card-contrast',
    effects: ['inset-border', 'diamond'],
    overlay: 'glass-card',
    moods: ['calm', 'nostalgic', 'hopeful'],
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    layout: 'polaroid-print',
    font: 'mood-match',
    sizeRule: 'fit-caption',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['polaroid-frame'],
    overlay: 'none',
    moods: ['nostalgic', 'playful', 'romantic'],
  },
  {
    id: 'neon',
    name: 'Neon Glow',
    layout: 'neon-centered',
    font: 'mood-match',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'neon-contrast',
    effects: ['neon-glow'],
    overlay: 'region-gradient',
    moods: ['bold', 'playful', 'dark'],
  },
  {
    id: 'split',
    name: 'Split Screen',
    layout: 'split-screen',
    font: 'mood-match',
    sizeRule: 'fit-half',
    case: 'preserve',
    align: 'center',
    colorRule: 'split-panel',
    effects: ['split-divider'],
    overlay: 'none',
    moods: ['bold', 'calm', 'hopeful'],
  },
  {
    id: 'glass',
    name: 'Glass Card',
    layout: 'frosted-card',
    font: 'mood-match',
    sizeRule: 'fit-card',
    case: 'preserve',
    align: 'center',
    colorRule: 'frosted-contrast',
    effects: ['frosted-glass'],
    overlay: 'frosted-glass',
    moods: ['calm', 'dark', 'romantic'],
  },
  {
    id: 'stacked',
    name: 'Stacked Words',
    layout: 'stacked-words',
    font: 'mood-match',
    sizeRule: 'word-stack',
    case: 'preserve',
    align: 'center',
    colorRule: 'wcag-region',
    effects: ['stacked-words'],
    overlay: 'region-gradient',
    moods: ['bold', 'playful', 'dark'],
  },
  {
    id: 'typewriter',
    name: 'Typewriter',
    layout: 'typewriter-strip',
    font: 'monospace',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'paper-strip',
    effects: ['paper-strip', 'letter-jitter'],
    overlay: 'none',
    moods: ['nostalgic', 'calm', 'sad'],
  },
  {
    id: 'subtitle',
    name: 'Cinematic Subtitle',
    layout: 'letterbox-subtitle',
    font: 'mood-match',
    sizeRule: 'subtitle',
    case: 'preserve',
    align: 'center',
    colorRule: 'wcag-region',
    effects: ['letterbox-bars'],
    overlay: 'cinematic-scrim',
    moods: ['sad', 'dark', 'romantic'],
  },
  {
    id: 'film-strip',
    name: 'Film Strip',
    layout: 'film-strip',
    font: 'mood-match',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'wcag-region',
    effects: ['sprocket-holes', 'film-grain', 'warm-tint'],
    overlay: 'region-gradient',
    moods: ['nostalgic', 'bold', 'calm'],
  },
  {
    id: 'magazine',
    name: 'Magazine Cover',
    layout: 'magazine-cover',
    font: 'mood-match',
    sizeRule: 'cover-hierarchy',
    case: 'preserve',
    align: 'left',
    colorRule: 'wcag-region',
    effects: ['magazine-masthead', 'magazine-hierarchy'],
    overlay: 'region-gradient',
    moods: ['bold', 'playful', 'hopeful'],
  },
  {
    id: 'vertical-right',
    name: 'Vertical Right',
    layout: 'vertical-right',
    font: 'mood-match',
    sizeRule: 'vertical-fit',
    case: 'preserve',
    align: 'center',
    colorRule: 'wcag-region',
    effects: ['vertical-rule'],
    overlay: 'none',
    moods: ['bold', 'dark', 'calm'],
  },
  {
    id: 'torn-paper',
    name: 'Torn Paper',
    layout: 'torn-paper-note',
    font: 'mood-match',
    sizeRule: 'fit-card',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['torn-paper'],
    overlay: 'none',
    moods: ['nostalgic', 'calm', 'romantic'],
  },
  {
    id: 'sticky-note',
    name: 'Sticky Note',
    layout: 'sticky-note',
    font: 'handwritten',
    sizeRule: 'fit-card',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['sticky-note'],
    overlay: 'none',
    moods: ['playful', 'hopeful', 'romantic'],
  },
  {
    id: 'chalkboard',
    name: 'Chalkboard',
    layout: 'chalkboard-panel',
    font: 'chalk',
    sizeRule: 'fit-card',
    case: 'preserve',
    align: 'center',
    colorRule: 'chalk-contrast',
    effects: ['chalkboard-panel'],
    overlay: 'none',
    moods: ['bold', 'dark', 'calm'],
  },
  {
    id: 'gold-foil',
    name: 'Gold Foil',
    layout: 'gold-foil',
    font: 'mood-match',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'metallic-gold',
    effects: ['gold-foil'],
    overlay: 'dark-wash',
    moods: ['romantic', 'bold', 'nostalgic'],
  },
  {
    id: 'duotone',
    name: 'Duotone',
    layout: 'duotone-photo',
    font: 'bold-sans',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'light-duotone',
    effects: ['duotone-photo'],
    overlay: 'dark-wash',
    moods: ['dark', 'nostalgic', 'bold'],
  },
  {
    id: 'outline',
    name: 'Outline',
    layout: 'outline-poem',
    font: 'mood-match',
    sizeRule: 'outline-fit',
    case: 'preserve',
    align: 'center',
    colorRule: 'outlined-contrast',
    effects: ['outline-type'],
    overlay: 'region-gradient',
    moods: ['bold', 'dark', 'calm'],
  },
  {
    id: 'highlight-marker',
    name: 'Highlight Marker',
    layout: 'marker-lines',
    font: 'bold-sans',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-marker',
    effects: ['highlight-marker'],
    overlay: 'none',
    moods: ['playful', 'hopeful', 'bold'],
  },
  {
    id: 'circle-frame',
    name: 'Circle Frame',
    layout: 'circle-photo',
    font: 'mood-match',
    sizeRule: 'circle-caption',
    case: 'preserve',
    align: 'center',
    colorRule: 'light-on-dark',
    effects: ['circle-accent'],
    overlay: 'none',
    moods: ['calm', 'romantic', 'nostalgic'],
  },
  {
    id: 'window-arch',
    name: 'Window Arch',
    layout: 'arch-window',
    font: 'mood-match',
    sizeRule: 'arch-caption',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['arch-window-frame'],
    overlay: 'none',
    moods: ['calm', 'hopeful', 'nostalgic'],
  },
  {
    id: 'vintage-postcard',
    name: 'Vintage Postcard',
    layout: 'vintage-postcard',
    font: 'mood-match',
    sizeRule: 'postcard-fit',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['postcard-frame'],
    overlay: 'glass-card',
    moods: ['nostalgic', 'romantic', 'sad'],
  },
  {
    id: 'newspaper',
    name: 'Newspaper',
    layout: 'newspaper-page',
    font: 'serif',
    sizeRule: 'newspaper-columns',
    case: 'preserve',
    align: 'center',
    colorRule: 'ink-on-newsprint',
    effects: ['newspaper-columns'],
    overlay: 'none',
    moods: ['calm', 'nostalgic', 'hopeful'],
  },
  {
    id: 'blurred-backdrop',
    name: 'Blurred Backdrop',
    layout: 'blurred-backdrop-card',
    font: 'mood-match',
    sizeRule: 'fit-caption',
    case: 'preserve',
    align: 'center',
    colorRule: 'light-on-dark',
    effects: ['sharp-photo-card'],
    overlay: 'none',
    moods: ['dark', 'romantic', 'sad'],
  },
  {
    id: 'shadow-long',
    name: 'Shadow Long',
    layout: 'long-shadow-flat',
    font: 'bold-sans',
    sizeRule: 'fit-region',
    case: 'preserve',
    align: 'center',
    colorRule: 'light-on-flat',
    effects: ['long-shadow'],
    overlay: 'flat-color',
    moods: ['bold', 'dark', 'playful'],
  },
  {
    id: 'double-exposure',
    name: 'Double Exposure',
    layout: 'double-exposure-type',
    font: 'bold-sans',
    sizeRule: 'giant-mask',
    case: 'preserve',
    align: 'center',
    colorRule: 'photo-in-type',
    effects: ['double-exposure-mask'],
    overlay: 'none',
    moods: ['romantic', 'dark', 'nostalgic'],
  },
  {
    id: 'poster-frame',
    name: 'Poster Frame',
    layout: 'poster-footer',
    font: 'mood-match',
    sizeRule: 'small-caps-footer',
    case: 'preserve',
    align: 'center',
    colorRule: 'dark-on-paper',
    effects: ['poster-border'],
    overlay: 'none',
    moods: ['bold', 'nostalgic', 'hopeful'],
  },
];

/**
 * Ensures a Google Font family is loaded before we paint on Canvas.
 * Silently falls back if the user is offline before the font was cached.
 */
export async function ensureFontLoaded(fontFamily, weight = 400, sampleText = 'Poem कविता شعر કવિતા') {
  if (!document.fonts || !fontFamily) return;
  try {
    const spec = `${weight} 48px "${fontFamily}"`;
    await Promise.race([
      document.fonts.load(spec, sampleText),
      new Promise((resolve) => setTimeout(resolve, 2200)), // never hang offline
    ]);
  } catch {
    // Graceful fallback to system font stack
  }
}

/**
 * Builds the CSS font string with script-safe fallback fonts.
 */
export function buildFontString(style, sizePx) {
  const lang = LANGUAGES[style.langCode] || LANGUAGES.en;
  const fontMeta = FONTS.find((f) => f.id === style.fontFamily);
  const weight = style.forceWeight || (fontMeta ? fontMeta.weight : (style.fontWeight || 500));
  const italic = style.italic && (style.forceItalic || !fontMeta || fontMeta.italicSupport) ? 'italic ' : '';
  const smallCaps = style.smallCaps ? 'small-caps ' : '';
  const family = style.fontFamily === 'monospace' ? 'monospace' : `"${style.fontFamily}"`;
  return `${italic}${smallCaps}${weight} ${Math.round(sizePx)}px ${family}, ${lang.fallbackStack}`;
}

/**
 * Computes source & destination rectangle to draw a photo cover-fit inside
 * `destW x destH` with user zoom (>= 1) and normalized pan (-1..1).
 */
export function computeCoverCrop(imgW, imgH, destW, destH, crop = { zoom: 1, panX: 0, panY: 0 }) {
  const zoom = clamp(Number(crop.zoom) || 1, 1, 3);
  const imgRatio = imgW / imgH;
  const destRatio = destW / destH;

  let baseSrcW;
  let baseSrcH;
  if (imgRatio > destRatio) {
    // Image is wider than 4:5 → crop sides
    baseSrcH = imgH;
    baseSrcW = imgH * destRatio;
  } else {
    // Image is taller than 4:5 → crop top/bottom
    baseSrcW = imgW;
    baseSrcH = imgW / destRatio;
  }

  const srcW = baseSrcW / zoom;
  const srcH = baseSrcH / zoom;
  const maxOffsetX = (imgW - srcW) / 2;
  const maxOffsetY = (imgH - srcH) / 2;

  const panX = clamp(Number(crop.panX) || 0, -1, 1);
  const panY = clamp(Number(crop.panY) || 0, -1, 1);

  const srcX = clamp((imgW - srcW) / 2 + panX * maxOffsetX, 0, Math.max(0, imgW - srcW));
  const srcY = clamp((imgH - srcH) / 2 + panY * maxOffsetY, 0, Math.max(0, imgH - srcH));

  return { srcX, srcY, srcW, srcH, destX: 0, destY: 0, destW, destH };
}

/**
 * Samples the currently cropped photo into a small RGBA pixel array (96x120)
 * so the auto-design engine analyzes exactly what the viewer will see.
 */
export function extractCroppedSample(imageEl, crop = { zoom: 1, panX: 0, panY: 0 }, sampleW = 96, sampleH = 120) {
  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const ctx = off.getContext('2d', { willReadFrequently: true });

  const iw = imageEl.naturalWidth || imageEl.width;
  const ih = imageEl.naturalHeight || imageEl.height;
  const r = computeCoverCrop(iw, ih, sampleW, sampleH, crop);
  ctx.drawImage(imageEl, r.srcX, r.srcY, r.srcW, r.srcH, 0, 0, sampleW, sampleH);

  const data = ctx.getImageData(0, 0, sampleW, sampleH);
  return { rgba: data.data, width: sampleW, height: sampleH };
}

/**
 * Generates an offline procedural photographic canvas for "Try sample photo"
 * so a new user can explore KaviKanvas right away without selecting a file.
 */
export function createSampleSceneCanvas(scene) {
  const c = document.createElement('canvas');
  c.width = CANVAS_WIDTH;
  c.height = CANVAS_HEIGHT;
  const ctx = c.getContext('2d');

  // Main atmospheric vertical gradient
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  grad.addColorStop(0, scene.top);
  grad.addColorStop(0.55, scene.mid);
  grad.addColorStop(1, scene.bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Soft sun/mist light source
  const gx = scene.glowX * CANVAS_WIDTH;
  const gy = scene.glowY * CANVAS_HEIGHT;
  const radial = ctx.createRadialGradient(gx, gy, 24, gx, gy, CANVAS_WIDTH * 0.72);
  const gRgb = hexToRgb(scene.glowColor);
  radial.addColorStop(0, `rgba(${gRgb.r}, ${gRgb.g}, ${gRgb.b}, 0.58)`);
  radial.addColorStop(0.45, `rgba(${gRgb.r}, ${gRgb.g}, ${gRgb.b}, 0.18)`);
  radial.addColorStop(1, `rgba(${gRgb.r}, ${gRgb.g}, ${gRgb.b}, 0)`);
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle horizon silhouettes for depth (makes calm region finder genuinely meaningful!)
  const isLight = scene.id === 'parchment-dawn';
  ctx.fillStyle = isLight ? 'rgba(130, 102, 74, 0.16)' : 'rgba(10, 10, 18, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, CANVAS_HEIGHT * 0.76);
  ctx.bezierCurveTo(
    CANVAS_WIDTH * 0.28, CANVAS_HEIGHT * 0.66,
    CANVAS_WIDTH * 0.62, CANVAS_HEIGHT * 0.80,
    CANVAS_WIDTH, CANVAS_HEIGHT * 0.68,
  );
  ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.lineTo(0, CANVAS_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Gentle soft film grain texture (subtle organic feel)
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 180;
  grainCanvas.height = 180;
  const gctx = grainCanvas.getContext('2d');
  const gd = gctx.createImageData(180, 180);
  // Deterministic LCG so samples look identical every time
  let seed = 4219;
  for (let i = 0; i < gd.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 255;
    gd.data[i] = v;
    gd.data[i + 1] = v;
    gd.data[i + 2] = v;
    gd.data[i + 3] = 13;
  }
  gctx.putImageData(gd, 0, 0);
  const pattern = ctx.createPattern(grainCanvas, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  return c;
}

/**
 * Draws rounded rectangle path compatible with older Android WebViews.
 */
function roundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function traceTornPaper(ctx, x, y, width, height) {
  const segments = Math.max(8, Math.ceil(width / 34));
  const offset = (index) => ((index * 7 + 3) % 9 - 4) * 3;
  ctx.beginPath();
  ctx.moveTo(x, y + offset(0));
  for (let i = 1; i <= segments; i++) {
    ctx.lineTo(x + (width * i) / segments, y + offset(i));
  }
  ctx.lineTo(x + width + offset(segments + 1), y);
  for (let i = 1; i <= segments; i++) {
    ctx.lineTo(x + width + offset(segments + i), y + (height * i) / segments);
  }
  ctx.lineTo(x + width, y + height + offset(segments + 2));
  for (let i = 1; i <= segments; i++) {
    ctx.lineTo(x + width - (width * i) / segments, y + height + offset(segments + i));
  }
  ctx.lineTo(x + offset(segments + 3), y + height);
  for (let i = 1; i <= segments; i++) {
    ctx.lineTo(x + offset(segments + i), y + height - (height * i) / segments);
  }
  ctx.closePath();
}

function drawStickyNote(ctx, blockBounds, blockW, blockH, style) {
  const size = clamp(Math.max(blockW, blockH) + 100, 520, 900);
  const left = blockBounds.centerX - size / 2;
  const top = blockBounds.centerY - size / 2;
  ctx.save();
  ctx.translate(blockBounds.centerX, blockBounds.centerY);
  ctx.rotate(-0.035);
  ctx.shadowColor = 'rgba(18, 15, 8, 0.32)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetX = 5;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = style.paperColor || '#FFD95A';
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = style.foldColor || '#F2C84B';
  ctx.beginPath();
  ctx.moveTo(size / 2 - 70, -size / 2);
  ctx.lineTo(size / 2, -size / 2 + 70);
  ctx.lineTo(size / 2 - 70, -size / 2 + 70);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(91, 67, 19, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left + size - 70, top);
  ctx.lineTo(left + size - 70, top + 70);
  ctx.lineTo(left + size, top + 70);
  ctx.stroke();
  ctx.restore();
}

function drawChalkboard(ctx, blockBounds, blockW, blockH, style) {
  const panel = {
    x: blockBounds.centerX - Math.max(blockW + 128, 460) / 2,
    y: blockBounds.topY - 64,
    width: Math.max(blockW + 128, 460),
    height: blockH + 128,
  };
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  roundedRect(ctx, panel.x, panel.y, panel.width, panel.height, 18);
  ctx.fillStyle = style.panelColor || '#1B2420';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(226, 231, 212, 0.28)';
  ctx.lineWidth = 3;
  roundedRect(ctx, panel.x + 10, panel.y + 10, panel.width - 20, panel.height - 20, 12);
  ctx.stroke();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#F3F0E5';
  for (let i = 0; i < 150; i++) {
    const x = panel.x + 18 + ((i * 97 + 29) % Math.max(1, panel.width - 36));
    const y = panel.y + 18 + ((i * 53 + 11) % Math.max(1, panel.height - 36));
    const size = i % 7 === 0 ? 3 : 2;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

/**
 * Helper to create a canvas text-measurement function for `engine.js`.
 */
export function makeMeasureFactory(canvas = null) {
  const c = canvas || document.createElement('canvas');
  const ctx = c.getContext('2d');
  return (fontObj, sizePx) => {
    const lang = LANGUAGES[fontObj.lang] || LANGUAGES.en;
    ctx.font = `${fontObj.weight || 500} ${sizePx}px "${fontObj.id}", ${lang.fallbackStack}`;
    return (text) => ctx.measureText(text).width;
  };
}

/**
 * Draws subtle optional photographic color grade on the image layer.
 */
function applyPhotoGrade(ctx, filterName, w, h) {
  if (!filterName || filterName === 'none') return;
  ctx.save();
  if (filterName === 'warm-film') {
    ctx.fillStyle = 'rgba(218, 152, 92, 0.08)';
    ctx.fillRect(0, 0, w, h);
  } else if (filterName === 'moody-cool') {
    ctx.fillStyle = 'rgba(42, 62, 108, 0.14)';
    ctx.fillRect(0, 0, w, h);
  } else if (filterName === 'soft-matte') {
    ctx.fillStyle = 'rgba(235, 224, 210, 0.06)';
    ctx.fillRect(0, 0, w, h);
  } else if (filterName === 'postcard-warm') {
    ctx.fillStyle = 'rgba(177, 117, 65, 0.18)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 239, 205, 0.12)';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

/**
 * Draws tasteful overlay gradient / scrim ONLY when needed (or for cinema mood).
 */
function drawOverlay(ctx, style, w, h, blockBounds, photo) {
  const alpha = clamp(Number(style.overlayAlpha) || 0, 0, 0.94);
  if (style.overlayType === 'none' || alpha <= 0.01) return;

  const rgb = hexToRgb(style.overlayColor || '#120f17');

  if (style.overlayType === 'flat-color') {
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (style.overlayType === 'dark-wash') {
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (style.overlayType === 'region-gradient') {
    // Soft localized glow behind text block — preserves rest of the photo untouched
    const cy = blockBounds.centerY;
    const rad = Math.max(blockBounds.boxW * 0.78, blockBounds.boxH * 1.15, w * 0.45);
    const grad = ctx.createRadialGradient(w * style.textX, cy, rad * 0.12, w * style.textX, cy, rad);
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`);
    grad.addColorStop(0.65, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.68})`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (style.overlayType === 'cinematic-scrim') {
    // Smooth editorial linear gradient weighted toward the poem's vertical half
    const isTop = style.textY < 0.42;
    const isBottom = style.textY > 0.58;
    const grad = ctx.createLinearGradient(0, isTop ? 0 : h, 0, isTop ? h : 0);

    if (isTop || isBottom) {
      grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.min(0.92, alpha * 1.12)})`);
      grad.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.62})`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.18})`);
    } else {
      ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.78})`;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (style.overlayType === 'glass-card' || style.overlayType === 'frosted-glass') {
    const padX = Math.round(w * 0.068);
    const padY = Math.round(w * 0.068);
    const cardW = clamp(blockBounds.boxW + padX * 2, w * 0.58, w - SAFE_PADDING_X * 1.6);
    const cardH = clamp(blockBounds.boxH + padY * 2, 220, h - SAFE_PADDING_Y * 1.6);
    const cardX = clamp(blockBounds.centerX - cardW / 2, SAFE_PADDING_X * 0.8, w - SAFE_PADDING_X * 0.8 - cardW);
    const cardY = clamp(blockBounds.centerY - cardH / 2, SAFE_PADDING_Y * 0.8, h - SAFE_PADDING_Y * 0.8 - cardH);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 14;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    if (style.overlayType === 'frosted-glass' && photo.image) {
      ctx.clip();
      ctx.filter = 'blur(20px)';
      drawPhotoToRect(ctx, photo.image, photo.crop, { x: 0, y: 0, width: w, height: h });
    }
    ctx.filter = 'none';
    const fillAlpha = style.overlayType === 'frosted-glass'
      ? (style.isLightText ? Math.max(alpha, 0.88) : Math.min(alpha, 0.58))
      : alpha;
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${fillAlpha})`;
    roundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    ctx.fill();
    ctx.restore();

    // Crisp hairline border tinted with accent
    const acc = hexToRgb(style.accentColor || '#d8b48a');
    ctx.save();
    roundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.42)`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws subtle editorial framing elements (inset border or corner viewfinder marks).
 */
function drawFrame(ctx, effect, style, w, h) {
  const acc = hexToRgb(style.accentColor || '#e8c493');

  ctx.save();
  if (effect === 'inset-border') {
    const m = 42;
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.48)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  } else if (effect === 'corner-marks') {
    const m = 54;
    const len = 36;
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.55)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    // Top-right
    ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
    // Bottom-left
    ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
    // Bottom-right
    ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPhotoToRect(ctx, image, crop, rect, photoFilter = 'none') {
  if (!image) {
    ctx.fillStyle = '#28232d';
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    return;
  }

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const cropRect = computeCoverCrop(imageWidth, imageHeight, rect.width, rect.height, crop);
  ctx.save();
  if (photoFilter === 'monochrome') ctx.filter = 'grayscale(1)';
  ctx.drawImage(
    image,
    cropRect.srcX,
    cropRect.srcY,
    cropRect.srcW,
    cropRect.srcH,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
  );
  ctx.restore();
}

function getCanvasPixelScale(ctx) {
  if (typeof ctx.getTransform !== 'function') return { x: 1, y: 1 };
  const transform = ctx.getTransform();
  return {
    x: Math.max(0.01, Math.min(1, Math.hypot(transform.a, transform.b) || 1)),
    y: Math.max(0.01, Math.min(1, Math.hypot(transform.c, transform.d) || 1)),
  };
}

function drawDuotonePhoto(ctx, image, crop, rect, style) {
  const scale = getCanvasPixelScale(ctx);
  const pixelWidth = Math.max(1, Math.round(rect.width * scale.x));
  const pixelHeight = Math.max(1, Math.round(rect.height * scale.y));
  const offscreen = document.createElement('canvas');
  offscreen.width = pixelWidth;
  offscreen.height = pixelHeight;
  const offscreenContext = offscreen.getContext('2d', { willReadFrequently: true });
  if (typeof offscreenContext.scale === 'function') {
    offscreenContext.scale(pixelWidth / rect.width, pixelHeight / rect.height);
  }
  drawPhotoToRect(
    offscreenContext,
    image,
    crop,
    { x: 0, y: 0, width: rect.width, height: rect.height },
    'monochrome',
  );

  const pixels = offscreenContext.getImageData(0, 0, pixelWidth, pixelHeight);
  const shadow = hexToRgb(style.duotoneShadow || '#17334A');
  const highlight = hexToRgb(style.duotoneHighlight || '#DFA66A');
  for (let i = 0; i < pixels.data.length; i += 4) {
    const luminance = (
      pixels.data[i] * 0.2126 +
      pixels.data[i + 1] * 0.7152 +
      pixels.data[i + 2] * 0.0722
    ) / 255;
    pixels.data[i] = shadow.r + (highlight.r - shadow.r) * luminance;
    pixels.data[i + 1] = shadow.g + (highlight.g - shadow.g) * luminance;
    pixels.data[i + 2] = shadow.b + (highlight.b - shadow.b) * luminance;
  }
  offscreenContext.putImageData(pixels, 0, 0);
  ctx.drawImage(offscreen, rect.x, rect.y, rect.width, rect.height);
}

function drawDoubleExposureMask(ctx, photo, lines, textFontStyle, style, fontSize, lineStep, x, y, align, w, h) {
  const scale = getCanvasPixelScale(ctx);
  const mask = document.createElement('canvas');
  mask.width = Math.max(1, Math.round(w * scale.x));
  mask.height = Math.max(1, Math.round(h * scale.y));
  const maskContext = mask.getContext('2d');
  if (typeof maskContext.scale === 'function') {
    maskContext.scale(mask.width / w, mask.height / h);
  }
  maskContext.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
  maskContext.font = buildFontString(textFontStyle, fontSize);
  maskContext.fillStyle = '#FFFFFF';
  maskContext.textAlign = align;
  maskContext.textBaseline = 'top';
  let cursorY = y;
  lines.forEach((line) => {
    if (!line) {
      cursorY += lineStep * 0.55;
      return;
    }
    maskContext.fillText(line, x, cursorY);
    cursorY += lineStep;
  });
  maskContext.globalCompositeOperation = 'source-in';
  maskContext.filter = 'brightness(0.24) saturate(0.8)';
  drawPhotoToRect(maskContext, photo.image, photo.crop, { x: 0, y: 0, width: w, height: h });
  maskContext.filter = 'none';
  maskContext.globalCompositeOperation = 'source-over';
  ctx.drawImage(mask, 0, 0, w, h);
  return cursorY;
}

function drawPhotoLayout(ctx, photo, style, layout, w, h) {
  if (layout === 'newspaper-page') {
    ctx.fillStyle = style.paperColor || '#F2EEE5';
    ctx.fillRect(0, 0, w, h);
    const imageRect = { x: 64, y: 72, width: w - 128, height: 286 };
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, 'monochrome');
    return {
      imageRect,
      textRect: { x: 82, y: 394, width: w - 164, height: h - 478 },
    };
  }

  if (layout === 'blurred-backdrop-card') {
    ctx.fillStyle = style.backgroundColor || '#12151C';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.filter = 'blur(32px) brightness(0.42)';
    drawPhotoToRect(ctx, photo.image, photo.crop, { x: -48, y: -48, width: w + 96, height: h + 96 });
    ctx.restore();
    ctx.fillStyle = 'rgba(8, 10, 15, 0.3)';
    ctx.fillRect(0, 0, w, h);

    const card = { x: 170, y: 70, width: 740, height: 670 };
    const imageRect = { x: card.x + 18, y: card.y + 18, width: card.width - 36, height: card.height - 36 };
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    roundedRect(ctx, card.x, card.y, card.width, card.height, 22);
    ctx.fillStyle = style.cardColor || '#F6F3ED';
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundedRect(ctx, imageRect.x, imageRect.y, imageRect.width, imageRect.height, 14);
    ctx.clip();
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, style.photoFilter);
    ctx.restore();
    return {
      card,
      imageRect,
      textRect: { x: 96, y: 820, width: w - 192, height: 440 },
    };
  }

  if (layout === 'double-exposure-type') {
    ctx.fillStyle = style.backgroundColor || '#E1DDD5';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.18;
    drawPhotoToRect(ctx, photo.image, photo.crop, { x: 0, y: 0, width: w, height: h });
    ctx.restore();
    return {
      textRect: { x: 70, y: 140, width: w - 140, height: h - 280 },
    };
  }

  if (layout === 'poster-footer') {
    ctx.fillStyle = style.footerColor || '#F5F1E9';
    ctx.fillRect(0, 0, w, h);
    const imageRect = { x: 90, y: 86, width: w - 180, height: 930 };
    ctx.save();
    ctx.shadowColor = 'rgba(24, 20, 15, 0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(imageRect.x - 22, imageRect.y - 22, imageRect.width + 44, imageRect.height + 44);
    ctx.restore();
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, style.photoFilter);
    return {
      imageRect,
      textRect: { x: 110, y: 1070, width: w - 220, height: 240 },
    };
  }

  if (layout === 'circle-photo') {
    ctx.fillStyle = style.backgroundColor || '#18212B';
    ctx.fillRect(0, 0, w, h);
    const imageRect = { x: 195, y: 72, width: 690, height: 690 };
    ctx.save();
    ctx.beginPath();
    ctx.arc(
      imageRect.x + imageRect.width / 2,
      imageRect.y + imageRect.height / 2,
      imageRect.width / 2,
      0,
      Math.PI * 2,
    );
    ctx.clip();
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, style.photoFilter);
    ctx.restore();
    return {
      imageRect,
      textRect: { x: 110, y: 858, width: w - 220, height: 420 },
    };
  }

  if (layout === 'arch-window') {
    ctx.fillStyle = style.backgroundColor || '#F0E8D9';
    ctx.fillRect(0, 0, w, h);
    const imageRect = { x: 180, y: 70, width: 720, height: 720 };
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(imageRect.x, imageRect.y + imageRect.height);
    ctx.lineTo(imageRect.x, imageRect.y + imageRect.width / 2);
    ctx.arc(
      imageRect.x + imageRect.width / 2,
      imageRect.y + imageRect.width / 2,
      imageRect.width / 2,
      Math.PI,
      Math.PI * 2,
    );
    ctx.lineTo(imageRect.x + imageRect.width, imageRect.y + imageRect.height);
    ctx.closePath();
    ctx.clip();
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, style.photoFilter);
    ctx.restore();
    return {
      imageRect,
      textRect: { x: 105, y: 860, width: w - 210, height: 420 },
    };
  }

  if (layout === 'duotone-photo') {
    drawDuotonePhoto(ctx, photo.image, photo.crop, { x: 0, y: 0, width: w, height: h }, style);
    return {
      textRect: {
        x: 96,
        y: SAFE_PADDING_Y,
        width: w - 192,
        height: h - SAFE_PADDING_Y * 2,
      },
    };
  }

  if (layout === 'polaroid-print') {
    ctx.fillStyle = '#e8e2d9';
    ctx.fillRect(0, 0, w, h);

    const card = { x: 54, y: 48, width: w - 108, height: h - 96 };
    ctx.save();
    ctx.shadowColor = 'rgba(24, 19, 16, 0.24)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(card.x, card.y, card.width, card.height);
    ctx.restore();

    const imageRect = {
      x: card.x + 48,
      y: card.y + 48,
      width: card.width - 96,
      height: 830,
    };
    drawPhotoToRect(ctx, photo.image, photo.crop, imageRect, style.photoFilter);
    return {
      card,
      imageRect,
      textRect: {
        x: card.x + 70,
        y: imageRect.y + imageRect.height + 28,
        width: card.width - 140,
        height: card.y + card.height - imageRect.y - imageRect.height - 70,
      },
    };
  }

  if (layout === 'split-screen') {
    const splitX = Math.round(w / 2);
    const photoOnLeft = style.dir !== 'rtl';
    const photoRect = {
      x: photoOnLeft ? 0 : splitX,
      y: 0,
      width: splitX,
      height: h,
    };
    const textRect = {
      x: photoOnLeft ? splitX + 42 : 42,
      y: 88,
      width: splitX - 84,
      height: h - 176,
    };
    ctx.fillStyle = style.panelColor || '#191824';
    ctx.fillRect(0, 0, w, h);
    drawPhotoToRect(ctx, photo.image, photo.crop, photoRect, style.photoFilter);
    return { splitX, photoRect, textRect };
  }

  drawPhotoToRect(ctx, photo.image, photo.crop, { x: 0, y: 0, width: w, height: h }, style.photoFilter);
  if (layout === 'letterbox-subtitle') {
    return {
      textRect: {
        x: w * 0.1,
        y: h * 0.64,
        width: w * 0.8,
        height: h * 0.22,
      },
    };
  }
  if (layout === 'film-strip') {
    return {
      textRect: {
        x: 118,
        y: SAFE_PADDING_Y,
        width: w - 236,
        height: h - SAFE_PADDING_Y * 2,
      },
    };
  }
  if (layout === 'magazine-cover') {
    return {
      textRect: {
        x: 86,
        y: 226,
        width: w - 172,
        height: h - 300,
      },
    };
  }
  if (layout === 'torn-paper-note' || layout === 'sticky-note' || layout === 'chalkboard-panel') {
    return {
      textRect: {
        x: 142,
        y: layout === 'sticky-note' ? 220 : 150,
        width: w - 284,
        height: layout === 'sticky-note' ? h - 440 : h - 300,
      },
    };
  }
  if (layout === 'gold-foil') {
    return {
      textRect: {
        x: SAFE_PADDING_X,
        y: SAFE_PADDING_Y,
        width: w - SAFE_PADDING_X * 2,
        height: h - SAFE_PADDING_Y * 2,
      },
    };
  }
  if (layout === 'outline-poem' || layout === 'marker-lines') {
    return {
      textRect: {
        x: 96,
        y: SAFE_PADDING_Y,
        width: w - 192,
        height: h - SAFE_PADDING_Y * 2,
      },
    };
  }
  if (layout === 'vintage-postcard') {
    return {
      textRect: {
        x: 108,
        y: 352,
        width: w - 216,
        height: h - 470,
      },
    };
  }
  if (layout === 'long-shadow-flat') {
    return {
      textRect: {
        x: 92,
        y: SAFE_PADDING_Y,
        width: w - 184,
        height: h - SAFE_PADDING_Y * 2,
      },
    };
  }
  if (layout === 'neon-centered') {
    return {
      textRect: {
        x: w * 0.08,
        y: h * 0.16,
        width: w * 0.84,
        height: h * 0.68,
      },
    };
  }
  return {
    textRect: {
      x: SAFE_PADDING_X,
      y: SAFE_PADDING_Y,
      width: w - SAFE_PADDING_X * 2,
      height: h - SAFE_PADDING_Y * 2,
    },
  };
}

function drawFilmGrain(ctx, w, h) {
  ctx.save();
  ctx.globalAlpha = 0.11;
  for (let i = 0; i < 720; i++) {
    const x = (i * 73 + 19) % w;
    const y = (i * 137 + 43) % h;
    ctx.fillStyle = i % 2 ? '#f7e7c9' : '#1a100b';
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}

function drawWarmTint(ctx, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(184, 104, 51, 0.13)';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/**
 * Draws a subtle photographic vignette around the outer edges.
 */
function drawVignette(ctx, alpha, w, h) {
  if (!alpha || alpha <= 0.01) return;
  const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.30, w / 2, h / 2, h * 0.68);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, `rgba(10, 8, 14, ${clamp(alpha, 0, 0.7)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draws a style into the logical 1080x1350 canvas coordinate space.
 */
export function renderStyle(ctx, photo, poem, style) {
  const W = CANVAS_WIDTH;
  const H = CANVAS_HEIGHT;
  const config = STYLES.find((item) => item.id === style.id);
  if (!config) throw new Error(`Unknown text style: ${style.id}`);
  const overlayType = style.overlayType ?? config.overlay;
  const isCard = overlayType === 'glass-card' || overlayType === 'frosted-glass';
  const effects = new Set(config.effects);
  const graphicEffects = ['hairline', 'quote', 'diamond'];
  const frameEffects = ['inset-border', 'corner-marks'];
  const isMagazine = effects.has('magazine-hierarchy');
  const isVertical = config.layout === 'vertical-right';
  const isStickyNote = config.layout === 'sticky-note';
  const isNewspaper = config.layout === 'newspaper-page';
  const isDoubleExposure = config.layout === 'double-exposure-type';

  if (style.graphicStyle !== undefined) {
    graphicEffects.forEach((effect) => effects.delete(effect));
    if (style.graphicStyle !== 'none') effects.add(style.graphicStyle);
  }
  if (style.frameStyle !== undefined) {
    frameEffects.forEach((effect) => effects.delete(effect));
    if (style.frameStyle !== 'none') effects.add(style.frameStyle);
  }

  // 1. Draw the photo using the selected composition.
  const layoutParts = drawPhotoLayout(ctx, photo, style, config.layout, W, H);

  // 2. Subtle photo color grade & vignette
  applyPhotoGrade(ctx, style.photoFilter, W, H);
  if (effects.has('warm-tint')) drawWarmTint(ctx, W, H);
  if (effects.has('film-grain')) drawFilmGrain(ctx, W, H);
  drawVignette(ctx, style.vignetteAlpha, W, H);

  // 3. Measure & fit poem lines in the chosen font and layout.
  const textRect = layoutParts.textRect;
  const customTextLayouts = [
    'polaroid-print',
    'split-screen',
    'neon-centered',
    'letterbox-subtitle',
    'film-strip',
    'magazine-cover',
    'typewriter-strip',
    'torn-paper-note',
    'sticky-note',
    'chalkboard-panel',
    'gold-foil',
    'duotone-photo',
    'outline-poem',
    'marker-lines',
    'circle-photo',
    'arch-window',
    'vintage-postcard',
    'newspaper-page',
    'blurred-backdrop-card',
    'long-shadow-flat',
    'double-exposure-type',
    'poster-footer',
  ];
  const maxTextWidth = isNewspaper
    ? (textRect.width - 64) / 2
    : isVertical
    ? H - SAFE_PADDING_Y * 2
    : isCard
      ? W * 0.72
      : customTextLayouts.includes(config.layout)
        ? textRect.width
        : W - SAFE_PADDING_X * 1.85;
  const fontSizeFallbacks = {
    'fit-region': 44,
    'fit-card': 42,
    'fit-caption': 36,
    'fit-half': 40,
    'word-stack': 86,
    subtitle: 30,
    'cover-hierarchy': 38,
    'vertical-fit': 40,
    'newspaper-columns': 34,
    'giant-mask': 92,
    'small-caps-footer': 30,
  };
  let fontSize = clamp(
    Number(style.fontSize) || fontSizeFallbacks[config.sizeRule] || 44,
    22,
    96,
  );
  const isStacked = effects.has('stacked-words');
  const lineHeightMul = isStacked && style.langCode === 'en'
    ? 0.92
    : clamp(Number(style.lineHeight) || 1.45, 1.15, 2.8);
  const cleanPoem = String(poem || '').trim() || 'Paste your poem here…';
  const displayPoem = config.case === 'upper'
    ? cleanPoem.toLocaleUpperCase()
    : config.case === 'lower'
      ? cleanPoem.toLocaleLowerCase()
      : cleanPoem;
  const hasSig = Boolean(style.signature && style.signature.trim());
  const ornamentSpace = style.graphicStyle && style.graphicStyle !== 'none'
    ? (style.langCode === 'ur' ? 84 : 58)
    : 0;
  let lines;
  let lineStep;
  let stanzaGap;
  let maxLineWidth;
  let linesHeight;
  let blockH;
  let blockW;
  let sigFontSize;
  let sigSpace;
  let headlineFontSize;
  let magazineBodySize;
  let newspaperHeadline;
  let newspaperBodyPoem = '';
  let newspaperHeadlineLines = [];
  let newspaperBodyLines = [];
  let newspaperColumns = [[], []];
  let newspaperHeadlineFontSize;
  let newspaperHeadlineHeight;
  let newspaperBodyHeight;
  const textFontStyle = {
    ...style,
    forceWeight: config.font === 'bold-sans' && style.id !== 'duotone' ? 700 : style.forceWeight,
    smallCaps: config.sizeRule === 'small-caps-footer',
    fontFamily: ['mood-match', 'handwritten', 'chalk', 'bold-sans', 'serif'].includes(config.font)
      ? style.fontFamily
      : config.font,
  };

  if (isNewspaper) {
    const poemLines = displayPoem.split('\n');
    const headlineIndex = poemLines.findIndex((line) => line.trim());
    newspaperHeadline = headlineIndex < 0 ? '' : poemLines.splice(headlineIndex, 1)[0].trim();
    while (poemLines.length && !poemLines[0].trim()) poemLines.shift();
    newspaperBodyPoem = poemLines.join('\n');
  }

  const measureBlock = () => {
    lineStep = fontSize * lineHeightMul;
    stanzaGap = lineStep * 0.55;
    sigFontSize = clamp(Math.round(fontSize * 0.44), 20, 30);
    sigSpace = hasSig ? sigFontSize + (style.langCode === 'ur' ? 54 : 40) : 0;
    headlineFontSize = Math.min(96, Math.max(fontSize * 1.65, 48));
    magazineBodySize = Math.max(22, fontSize * 0.68);
    ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
    if (isNewspaper) {
      newspaperHeadlineFontSize = Math.min(74, Math.max(44, fontSize * 1.62));
      ctx.font = buildFontString({ ...textFontStyle, forceWeight: 700 }, newspaperHeadlineFontSize);
      newspaperHeadlineLines = wrapPoemLines(
        newspaperHeadline,
        (str) => ctx.measureText(str).width,
        textRect.width,
      );
      ctx.font = buildFontString(textFontStyle, fontSize);
      newspaperBodyLines = wrapPoemLines(
        newspaperBodyPoem,
        (str) => ctx.measureText(str).width,
        maxTextWidth - 30,
      );
      const splitIndex = Math.ceil(newspaperBodyLines.length / 2);
      newspaperColumns = style.dir === 'rtl'
        ? [newspaperBodyLines.slice(splitIndex), newspaperBodyLines.slice(0, splitIndex)]
        : [newspaperBodyLines.slice(0, splitIndex), newspaperBodyLines.slice(splitIndex)];
      lines = [...newspaperHeadlineLines, ...newspaperBodyLines];
    } else {
      ctx.font = buildFontString(textFontStyle, isMagazine ? magazineBodySize : fontSize);
      lines = isStacked
        ? (displayPoem.match(/\S+/gu) || [])
        : wrapPoemLines(displayPoem, (str) => ctx.measureText(str).width, maxTextWidth);
    }

    maxLineWidth = 0;
    if (isNewspaper) {
      ctx.font = buildFontString(textFontStyle, fontSize);
      for (const line of newspaperBodyLines) {
        if (line) maxLineWidth = Math.max(maxLineWidth, ctx.measureText(line).width);
      }
    } else {
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line === '') continue;
        if (isMagazine) {
          ctx.font = buildFontString(textFontStyle, i === 0 ? headlineFontSize : magazineBodySize);
        }
        maxLineWidth = Math.max(maxLineWidth, ctx.measureText(line).width);
      }
    }

    if (isNewspaper) {
      newspaperHeadlineHeight = newspaperHeadlineLines.length * newspaperHeadlineFontSize * lineHeightMul;
      const columnHeight = (column) => column.reduce(
        (height, line) => height + (line ? lineStep : stanzaGap),
        0,
      );
      newspaperBodyHeight = Math.max(columnHeight(newspaperColumns[0]), columnHeight(newspaperColumns[1]));
      linesHeight = newspaperHeadlineHeight + 40 + newspaperBodyHeight;
      blockH = linesHeight + sigSpace;
      blockW = textRect.width;
    } else {
      linesHeight = 0;
      lines.forEach((line, i) => {
        if (line === '') linesHeight += stanzaGap;
        else if (isMagazine) {
          linesHeight += (i === 0 ? headlineFontSize : magazineBodySize) * lineHeightMul;
        }
        else if (i === lines.length - 1 && !isStacked) linesHeight += fontSize * 1.15;
        else linesHeight += lineStep;
      });
      blockH = linesHeight + ornamentSpace + sigSpace;
      blockW = Math.min(maxTextWidth, Math.max(maxLineWidth, 260));
    }
  };

  measureBlock();
  const availableBlockHeight = isVertical
    ? W * 0.52
    : isStickyNote
      ? Math.min(textRect.height, 760)
      : textRect.height;
  for (let attempt = 0; attempt < 5; attempt++) {
    const widthRatio = maxLineWidth > maxTextWidth ? maxTextWidth / maxLineWidth : 1;
    const heightRatio = blockH > availableBlockHeight ? availableBlockHeight / blockH : 1;
    const scale = Math.min(widthRatio, heightRatio);
    if (scale >= 0.99) break;
    const fittedSize = Math.max(22, Math.floor(fontSize * scale * 0.96));
    if (fittedSize >= fontSize) break;
    fontSize = fittedSize;
    measureBlock();
  }

  const align = style.align || (config.align === 'auto' ? 'center' : config.align);
  const centeredLayout = [
    'polaroid-print',
    'split-screen',
    'neon-centered',
    'letterbox-subtitle',
    'torn-paper-note',
    'sticky-note',
    'chalkboard-panel',
    'gold-foil',
    'duotone-photo',
    'outline-poem',
    'marker-lines',
    'circle-photo',
    'arch-window',
    'vintage-postcard',
    'newspaper-page',
    'blurred-backdrop-card',
    'long-shadow-flat',
    'double-exposure-type',
    'poster-footer',
  ].includes(config.layout);
  const desiredCenterX = centeredLayout ? textRect.x + textRect.width / 2 : W * (style.textX ?? 0.5);
  const desiredCenterY = centeredLayout ? textRect.y + textRect.height / 2 : H * (style.textY ?? 0.5);
  const halfW = blockW / 2;
  const halfH = blockH / 2;
  const centerX = clamp(desiredCenterX, textRect.x + halfW, textRect.x + textRect.width - halfW);
  const centerY = clamp(desiredCenterY, textRect.y + halfH, textRect.y + textRect.height - halfH);
  const blockBounds = {
    centerX: align === 'center' ? centerX : desiredCenterX,
    centerY,
    boxW: blockW,
    boxH: blockH,
    topY: centerY - halfH,
    bottomY: centerY + halfH,
  };
  // 4. Draw overlay / scrim / glass card ONLY as needed
  if (!effects.has('frosted-glass')) {
    drawOverlay(ctx, { ...style, overlayType }, W, H, blockBounds, photo);
  }

  // 5. Anchor X coordinate for poem text alignment
  let textAnchorX;
  if (align === 'left') {
    textAnchorX = clamp(centerX - blockW / 2, textRect.x, textRect.x + textRect.width - blockW);
  } else if (align === 'right') {
    textAnchorX = clamp(centerX + blockW / 2, textRect.x + blockW, textRect.x + textRect.width);
  } else {
    textAnchorX = centerX;
  }

  // 6. Draw configured decorative effects
  let cursorY = blockBounds.topY;
  let neonGlow = false;
  let goldFoil = false;
  let outlineText = false;
  let longShadow = false;
  let doubleExposure = false;
  ctx.fillStyle = style.accentColor || '#e8c493';
  ctx.strokeStyle = style.accentColor || '#e8c493';

  for (const effect of effects) {
    if ([
      'stacked-words',
      'letter-jitter',
      'magazine-hierarchy',
      'film-grain',
      'warm-tint',
      'duotone-photo',
    ].includes(effect)) continue;
    switch (effect) {
      case 'inset-border':
      case 'corner-marks':
        drawFrame(ctx, effect, style, W, H);
        break;
      case 'hairline': {
        const lineW = 72;
        const lx = align === 'left' ? textAnchorX : align === 'right' ? textAnchorX - lineW : textAnchorX - lineW / 2;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, cursorY + 8);
        ctx.lineTo(lx + lineW, cursorY + 8);
        ctx.stroke();
        ctx.restore();
        cursorY += ornamentSpace;
        break;
      }
      case 'quote': {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.font = '600 84px "Playfair Display", Georgia, serif';
        ctx.textAlign = align;
        ctx.textBaseline = 'top';
        ctx.direction = 'ltr';
        const glyph = style.dir === 'rtl' ? '”' : '“';
        ctx.fillText(glyph, textAnchorX, cursorY - 22);
        ctx.restore();
        cursorY += ornamentSpace;
        break;
      }
      case 'diamond': {
        ctx.save();
        ctx.globalAlpha = 0.8;
        const cx = align === 'left' ? textAnchorX + 46 : align === 'right' ? textAnchorX - 46 : textAnchorX;
        const cy = cursorY + 16;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - 46, cy);
        ctx.lineTo(cx - 14, cy);
        ctx.moveTo(cx + 14, cy);
        ctx.lineTo(cx + 46, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx, cy + 6);
        ctx.lineTo(cx - 6, cy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        cursorY += ornamentSpace;
        break;
      }
      case 'polaroid-frame':
        ctx.save();
        ctx.strokeStyle = 'rgba(126, 105, 83, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          layoutParts.card.x,
          layoutParts.card.y,
          layoutParts.card.width,
          layoutParts.card.height,
        );
        ctx.restore();
        break;
      case 'split-divider':
        ctx.save();
        ctx.strokeStyle = style.accentColor || '#e8c493';
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(layoutParts.splitX, 0);
        ctx.lineTo(layoutParts.splitX, H);
        ctx.stroke();
        ctx.restore();
        break;
      case 'neon-glow':
        neonGlow = true;
        break;
      case 'frosted-glass':
        drawOverlay(ctx, { ...style, overlayType }, W, H, blockBounds, photo);
        break;
      case 'paper-strip': {
        const padX = 36;
        const padY = 26;
        const paper = hexToRgb(style.paperColor || '#f4f0e7');
        ctx.save();
        roundedRect(
          ctx,
          blockBounds.centerX - blockW / 2 - padX,
          blockBounds.topY - padY,
          blockW + padX * 2,
          blockH + padY * 2,
          8,
        );
        ctx.fillStyle = `rgba(${paper.r}, ${paper.g}, ${paper.b}, ${style.paperAlpha ?? 0.96})`;
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'torn-paper': {
        const padX = 58;
        const padY = 44;
        ctx.save();
        ctx.shadowColor = 'rgba(20, 16, 12, 0.34)';
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 12;
        traceTornPaper(
          ctx,
          blockBounds.centerX - blockW / 2 - padX,
          blockBounds.topY - padY,
          blockW + padX * 2,
          blockH + padY * 2,
        );
        ctx.fillStyle = style.paperColor || '#F7F1E5';
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'sticky-note':
        drawStickyNote(ctx, blockBounds, blockW, blockH, style);
        break;
      case 'chalkboard-panel':
        drawChalkboard(ctx, blockBounds, blockW, blockH, style);
        break;
      case 'gold-foil':
        goldFoil = true;
        break;
      case 'outline-type':
        outlineText = true;
        break;
      case 'highlight-marker': {
        let markerY = blockBounds.topY;
        ctx.save();
        ctx.fillStyle = style.markerColor || '#F5D158';
        ctx.globalAlpha = 1;
        lines.forEach((line) => {
          if (!line) {
            markerY += stanzaGap;
            return;
          }
          const lineWidth = Math.min(maxTextWidth, ctx.measureText(line).width + 42);
          const x = align === 'left'
            ? textAnchorX - 18
            : align === 'right'
              ? textAnchorX - lineWidth + 18
              : textAnchorX - lineWidth / 2;
          const height = Math.max(20, fontSize * 0.78);
          roundedRect(ctx, x, markerY + fontSize * 0.18, lineWidth, height, height / 2);
          ctx.fill();
          markerY += lineStep;
        });
        ctx.restore();
        break;
      }
      case 'circle-accent': {
        const imageRect = layoutParts.imageRect;
        ctx.save();
        ctx.strokeStyle = style.accentColor || '#E8C493';
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(imageRect.x + 205, imageRect.y + imageRect.height + 45);
        ctx.quadraticCurveTo(
          imageRect.x + imageRect.width / 2,
          imageRect.y + imageRect.height + 80,
          imageRect.x + imageRect.width - 205,
          imageRect.y + imageRect.height + 45,
        );
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'arch-window-frame': {
        const imageRect = layoutParts.imageRect;
        ctx.save();
        ctx.strokeStyle = style.accentColor || '#A77D4B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(imageRect.x - 2, imageRect.y + imageRect.height);
        ctx.lineTo(imageRect.x - 2, imageRect.y + imageRect.width / 2);
        ctx.arc(
          imageRect.x + imageRect.width / 2,
          imageRect.y + imageRect.width / 2,
          imageRect.width / 2 + 2,
          Math.PI,
          Math.PI * 2,
        );
        ctx.lineTo(imageRect.x + imageRect.width + 2, imageRect.y + imageRect.height);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'postcard-frame': {
        ctx.save();
        ctx.strokeStyle = style.accentColor || '#805E3F';
        ctx.globalAlpha = 0.86;
        ctx.lineWidth = 5;
        ctx.strokeRect(36, 36, W - 72, H - 72);
        ctx.lineWidth = 2;
        ctx.strokeRect(52, 52, W - 104, H - 104);
        ctx.setLineDash([10, 8]);
        ctx.lineWidth = 3;
        ctx.strokeRect(W - 258, 74, 184, 214);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(W - 238, 272);
        ctx.lineTo(W - 96, 94);
        ctx.moveTo(W - 238, 94);
        ctx.lineTo(W - 96, 272);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'newspaper-columns': {
        const rect = layoutParts.textRect;
        const headlineBottom = blockBounds.topY + newspaperHeadlineHeight;
        const bodyTop = headlineBottom + 28;
        const columnMiddle = rect.x + rect.width / 2;
        ctx.save();
        ctx.strokeStyle = style.ruleColor || '#655E53';
        ctx.globalAlpha = 0.68;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rect.x, blockBounds.topY - 10);
        ctx.lineTo(rect.x + rect.width, blockBounds.topY - 10);
        ctx.moveTo(rect.x, headlineBottom + 12);
        ctx.lineTo(rect.x + rect.width, headlineBottom + 12);
        ctx.moveTo(columnMiddle, bodyTop);
        ctx.lineTo(columnMiddle, bodyTop + newspaperBodyHeight);
        ctx.moveTo(rect.x, bodyTop + newspaperBodyHeight + 10);
        ctx.lineTo(rect.x + rect.width, bodyTop + newspaperBodyHeight + 10);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'sharp-photo-card': {
        const card = layoutParts.card;
        ctx.save();
        roundedRect(ctx, card.x, card.y, card.width, card.height, 22);
        ctx.strokeStyle = style.accentColor || '#F5F1E8';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'long-shadow':
        longShadow = true;
        break;
      case 'double-exposure-mask':
        doubleExposure = true;
        break;
      case 'poster-border': {
        const rect = layoutParts.imageRect;
        ctx.save();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 34;
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
        ctx.strokeStyle = style.accentColor || '#80745F';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(108, 1045);
        ctx.lineTo(W - 108, 1045);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'letterbox-bars': {
        const barHeight = Math.round(H * 0.09);
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.94)';
        ctx.fillRect(0, 0, W, barHeight);
        ctx.fillRect(0, H - barHeight, W, barHeight);
        ctx.restore();
        break;
      }
      case 'sprocket-holes': {
        const railWidth = 82;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 13, 10, 0.62)';
        ctx.fillRect(0, 0, railWidth, H);
        ctx.fillRect(W - railWidth, 0, railWidth, H);
        for (let y = 35; y < H - 24; y += 86) {
          ctx.fillStyle = 'rgba(244, 221, 185, 0.92)';
          roundedRect(ctx, 25, y, 32, 24, 7);
          ctx.fill();
          roundedRect(ctx, W - railWidth + 25, y, 32, 24, 7);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'magazine-masthead':
        ctx.save();
        ctx.fillStyle = 'rgba(18, 15, 21, 0.92)';
        ctx.fillRect(0, 0, W, 170);
        ctx.fillStyle = style.accentColor || '#e8c493';
        ctx.fillRect(0, 166, W, 4);
        ctx.font = '500 38px "DM Sans", sans-serif';
        ctx.fillStyle = '#FAF7F1';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.direction = 'ltr';
        ctx.fillText('KAVIKANVAS', 76, 80);
        ctx.restore();
        break;
      case 'vertical-rule':
        ctx.save();
        ctx.strokeStyle = style.accentColor || '#e8c493';
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(W - 58, 84);
        ctx.lineTo(W - 58, H - 84);
        ctx.stroke();
        ctx.restore();
        break;
      default:
        throw new Error(`Unknown text effect: ${effect}`);
    }
  }

  // 7. Draw poem text — ONE complete line per fillText call!
  // This preserves HarfBuzz shaping for Devanagari, Gujarati & Urdu Nastaliq.
  ctx.save();
  // Ensure the direction of the canvas matches the poem script cleanly
  ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
  ctx.font = buildFontString(textFontStyle, isMagazine ? magazineBodySize : fontSize);
  ctx.fillStyle = style.textColor || (config.colorRule === 'card-contrast' ? '#FAF6EE' : '#FAF7F1');
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';

  // Gentle text shadow only when there is no opaque card behind the text
  if (neonGlow) {
    ctx.shadowColor = style.accentColor || '#54f1e2';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 0;
  } else if (overlayType !== 'glass-card' && overlayType !== 'frosted-glass') {
    ctx.shadowColor = style.isLightText ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
  }
  if (longShadow) {
    ctx.shadowColor = 'rgba(5, 8, 14, 0.76)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 38;
    ctx.shadowOffsetY = 44;
  }

  if (goldFoil) {
    const foil = ctx.createLinearGradient(
      blockBounds.centerX - blockW / 2,
      blockBounds.topY,
      blockBounds.centerX + blockW / 2,
      blockBounds.bottomY,
    );
    foil.addColorStop(0, '#D4A53B');
    foil.addColorStop(0.34, '#F3D77E');
    foil.addColorStop(0.48, '#FFF9DB');
    foil.addColorStop(0.53, '#FFFFFF');
    foil.addColorStop(0.62, '#E9C45D');
    foil.addColorStop(1, '#D4A53B');
    ctx.fillStyle = foil;
    ctx.shadowColor = 'rgba(243, 194, 82, 0.42)';
    ctx.shadowBlur = 12;
  }
  if (outlineText) {
    ctx.strokeStyle = style.outlineColor || style.textColor || '#FAF7F1';
    ctx.lineWidth = style.outlineWidth || 2.2;
    ctx.shadowBlur = 0;
  }

  if (isStickyNote) {
    ctx.translate(blockBounds.centerX, blockBounds.centerY);
    ctx.rotate(-0.035);
    ctx.translate(-blockBounds.centerX, -blockBounds.centerY);
  }

  if (isNewspaper) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
    ctx.font = buildFontString({ ...textFontStyle, forceWeight: 700 }, newspaperHeadlineFontSize);
    let headlineY = blockBounds.topY;
    for (const line of newspaperHeadlineLines) {
      ctx.fillText(line, textRect.x + textRect.width / 2, headlineY);
      headlineY += newspaperHeadlineFontSize * lineHeightMul;
    }

    const bodyY = blockBounds.topY + newspaperHeadlineHeight + 28;
    const columnWidth = (textRect.width - 64) / 2;
    ctx.font = buildFontString(textFontStyle, fontSize);
    ctx.textAlign = style.dir === 'rtl' ? 'right' : 'left';
    newspaperColumns.forEach((column, index) => {
      const columnX = textRect.x + index * (columnWidth + 64);
      const anchorX = style.dir === 'rtl' ? columnX + columnWidth - 16 : columnX + 16;
      let columnY = bodyY;
      column.forEach((line) => {
        if (!line) {
          columnY += stanzaGap;
          return;
        }
        ctx.fillText(line, anchorX, columnY);
        columnY += lineStep;
      });
    });
    cursorY = bodyY + newspaperBodyHeight;
  } else if (isDoubleExposure) {
    cursorY = drawDoubleExposureMask(
      ctx,
      photo,
      lines,
      textFontStyle,
      style,
      fontSize,
      lineStep,
      textAnchorX,
      blockBounds.topY,
      align,
      W,
      H,
    );
  } else if (isVertical) {
    ctx.save();
    ctx.translate(W - 100 - blockH / 2, H / 2);
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let verticalCursor = -blockH / 2;
    lines.forEach((line, i) => {
      if (line === '') {
        verticalCursor += stanzaGap;
        return;
      }
      const advance = i === lines.length - 1 ? fontSize * 1.15 : lineStep;
      ctx.fillText(line, 0, verticalCursor + advance / 2);
      verticalCursor += advance;
    });
    if (hasSig) {
      const sigFontFamily = style.signatureFont || 'DM Sans';
      const lang = LANGUAGES[style.langCode] || LANGUAGES.en;
      ctx.font = `500 ${sigFontSize}px "${sigFontFamily}", ${lang.fallbackStack}`;
      ctx.fillStyle = style.accentColor || style.textColor || '#FAF7F1';
      ctx.fillText(style.signature.trim(), 0, verticalCursor + sigFontSize / 2);
    }
    ctx.restore();
  } else {
    let contentLineIndex = 0;
    lines.forEach((line, i) => {
      if (line === '') {
        cursorY += stanzaGap;
        return;
      }
      let lineFontSize = fontSize;
      if (isMagazine) {
        lineFontSize = i === 0 ? headlineFontSize : magazineBodySize;
        ctx.font = buildFontString(textFontStyle, lineFontSize);
      }
      const jitterX = effects.has('letter-jitter')
        ? (((contentLineIndex * 17 + line.length * 7) % 5) - 2) * 0.6
        : 0;
      const jitterY = effects.has('letter-jitter')
        ? (((contentLineIndex * 11 + line.length * 3) % 5) - 2) * 0.45
        : 0;
      if (outlineText) {
        ctx.strokeText(line, textAnchorX + jitterX, cursorY + jitterY);
      } else {
        ctx.fillText(line, textAnchorX + jitterX, cursorY + jitterY);
      }
      cursorY += isMagazine ? lineFontSize * lineHeightMul : lineStep;
      contentLineIndex += 1;
    });
  }
  ctx.restore();

  // 8. Draw poet signature / credit line
  if (hasSig && !isVertical) {
    const sigFontFamily = style.signatureFont || 'DM Sans';
    const lang = LANGUAGES[style.langCode] || LANGUAGES.en;
    ctx.save();
    ctx.font = `500 ${sigFontSize}px "${sigFontFamily}", ${lang.fallbackStack}`;
    ctx.fillStyle = style.accentColor || style.textColor || '#FAF7F1';
    ctx.globalAlpha = 0.92;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
    if (isStickyNote) {
      ctx.translate(blockBounds.centerX, blockBounds.centerY);
      ctx.rotate(-0.035);
      ctx.translate(-blockBounds.centerX, -blockBounds.centerY);
    }
    ctx.fillText(style.signature.trim(), textAnchorX, cursorY + (style.langCode === 'ur' ? 22 : 12));
    ctx.restore();
  }

  // 9. Optional calm safe-zone guide while dragging (never included in exported PNG)
  if (style.showSafeGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 188, 134, 0.65)';
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 2;
    ctx.strokeRect(SAFE_PADDING_X, SAFE_PADDING_Y, W - SAFE_PADDING_X * 2, H - SAFE_PADDING_Y * 2);
    ctx.restore();
  }
}

/**
 * Renders the complete design at any canvas scale, including final exports and thumbnails.
 */
export function renderPost(canvas, {
  image,
  poemText,
  style,
  crop = { zoom: 1, panX: 0, panY: 0 },
  showSafeGuides = false,
}) {
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / CANVAS_WIDTH;
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  renderStyle(ctx, { image, crop }, poemText, { ...style, showSafeGuides });
  ctx.restore();
}

/**
 * Renders the final design at exact 1080x1350 resolution and returns a PNG Blob.
 */
export function renderToPngBlob(options) {
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = CANVAS_WIDTH;
  exportCanvas.height = CANVAS_HEIGHT;
  renderPost(exportCanvas, { ...options, showSafeGuides: false });

  return new Promise((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export PNG from canvas.'));
    }, 'image/png', 1);
  });
}
