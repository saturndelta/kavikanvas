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
  const weight = fontMeta ? fontMeta.weight : (style.fontWeight || 500);
  const italic = style.italic && (!fontMeta || fontMeta.italicSupport) ? 'italic ' : '';
  return `${italic}${weight} ${Math.round(sizePx)}px "${style.fontFamily}", ${lang.fallbackStack}`;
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
  }
  ctx.restore();
}

/**
 * Draws tasteful overlay gradient / scrim ONLY when needed (or for cinema mood).
 */
function drawOverlay(ctx, style, w, h, blockBounds) {
  const alpha = clamp(Number(style.overlayAlpha) || 0, 0, 0.94);
  if (style.overlayType === 'none' || alpha <= 0.01) return;

  const rgb = hexToRgb(style.overlayColor || '#120f17');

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

  if (style.overlayType === 'glass-card') {
    // Soft translucent gallery panel directly behind the poem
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
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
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
function drawFrame(ctx, style, w, h) {
  if (!style.frameStyle || style.frameStyle === 'none') return;
  const acc = hexToRgb(style.accentColor || '#e8c493');

  ctx.save();
  if (style.frameStyle === 'inset-border') {
    const m = 42;
    ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, 0.48)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  } else if (style.frameStyle === 'corner-marks') {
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
 * Renders the complete KaviKanvas design onto `canvas`.
 * Works at any scale factor (e.g., 1080x1350 for final export, 270x338 for variant thumbs).
 */
export function renderPost(canvas, {
  image,
  poemText,
  style,
  crop = { zoom: 1, panX: 0, panY: 0 },
  showSafeGuides = false,
}) {
  const ctx = canvas.getContext('2d');
  const outW = canvas.width;
  const outH = canvas.height;
  const scale = outW / CANVAS_WIDTH;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  // Work internally in logical 1080x1350 coordinates so typography & spacing match identically
  ctx.scale(scale, scale);

  const W = CANVAS_WIDTH;
  const H = CANVAS_HEIGHT;

  // 1. Draw cropped photo
  if (image) {
    const iw = image.naturalWidth || image.width;
    const ih = image.naturalHeight || image.height;
    const r = computeCoverCrop(iw, ih, W, H, crop);
    ctx.save();
    if (style.photoFilter === 'monochrome') ctx.filter = 'grayscale(1)';
    ctx.drawImage(image, r.srcX, r.srcY, r.srcW, r.srcH, 0, 0, W, H);
    ctx.restore();
  } else {
    ctx.fillStyle = '#201b28';
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Subtle photo color grade & vignette
  applyPhotoGrade(ctx, style.photoFilter, W, H);
  drawVignette(ctx, style.vignetteAlpha, W, H);

  // 3. Measure & wrap poem lines in the chosen font
  const fontSize = clamp(Number(style.fontSize) || 44, 22, 96);
  const lineHeightMul = clamp(Number(style.lineHeight) || 1.45, 1.15, 2.8);
  const lineStep = fontSize * lineHeightMul;
  const stanzaGap = lineStep * 0.55;

  const isCard = style.overlayType === 'glass-card';
  const maxTextWidth = isCard ? W * 0.72 : W - SAFE_PADDING_X * 1.85;

  // Ensure the direction of the canvas matches the poem script cleanly
  ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
  ctx.font = buildFontString(style, fontSize);
  const cleanPoem = String(poemText || '').trim() || 'Paste your poem here…';
  const lines = wrapPoemLines(cleanPoem, (str) => ctx.measureText(str).width, maxTextWidth);

  let maxLineWidth = 0;
  for (const line of lines) {
    if (line === '') continue;
    const lw = ctx.measureText(line).width;
    if (lw > maxLineWidth) maxLineWidth = lw;
  }

  // Calculate total vertical block height including optional ornament & signature
  // Urdu Nastaliq has tall rising strokes, so give extra room around ornaments
  const ornamentSpace = style.graphicStyle && style.graphicStyle !== 'none'
    ? (style.langCode === 'ur' ? 84 : 58)
    : 0;
  const hasSig = Boolean(style.signature && style.signature.trim());
  const sigFontSize = clamp(Math.round(fontSize * 0.44), 20, 30);
  const sigSpace = hasSig ? sigFontSize + (style.langCode === 'ur' ? 54 : 40) : 0;

  let linesHeight = 0;
  lines.forEach((line, i) => {
    if (line === '') linesHeight += stanzaGap;
    else linesHeight += (i === lines.length - 1 ? fontSize * 1.15 : lineStep);
  });

  const blockH = linesHeight + ornamentSpace + sigSpace;
  const blockW = Math.min(maxTextWidth, Math.max(maxLineWidth, 260));

  // Clamp center position so text never leaves the safe frame
  const halfW = blockW / 2;
  const halfH = blockH / 2;
  const centerX = clamp(W * (style.textX ?? 0.5), SAFE_PADDING_X + halfW, W - SAFE_PADDING_X - halfW);
  const centerY = clamp(H * (style.textY ?? 0.5), SAFE_PADDING_Y + halfH, H - SAFE_PADDING_Y - halfH);

  const blockBounds = {
    centerX: style.align === 'center' ? centerX : W * (style.textX ?? 0.5),
    centerY,
    boxW: blockW,
    boxH: blockH,
    topY: centerY - halfH,
    bottomY: centerY + halfH,
  };

  // 4. Draw overlay / scrim / glass card ONLY as needed
  drawOverlay(ctx, style, W, H, blockBounds);

  // 5. Optional editorial frame
  drawFrame(ctx, style, W, H);

  // 6. Anchor X coordinate for poem text alignment
  const align = style.align || 'center';
  let textAnchorX;
  if (align === 'left') {
    textAnchorX = clamp(centerX - blockW / 2, SAFE_PADDING_X, W - SAFE_PADDING_X - blockW);
  } else if (align === 'right') {
    textAnchorX = clamp(centerX + blockW / 2, SAFE_PADDING_X + blockW, W - SAFE_PADDING_X);
  } else {
    textAnchorX = centerX;
  }

  // 7. Draw subtle decorative graphic above poem
  let cursorY = blockBounds.topY;
  ctx.fillStyle = style.accentColor || '#e8c493';
  ctx.strokeStyle = style.accentColor || '#e8c493';

  if (style.graphicStyle === 'hairline') {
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
  } else if (style.graphicStyle === 'quote') {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.font = `600 84px "Playfair Display", Georgia, serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.direction = 'ltr';
    const glyph = style.dir === 'rtl' ? '”' : '“';
    ctx.fillText(glyph, textAnchorX, cursorY - 22);
    ctx.restore();
    cursorY += ornamentSpace;
  } else if (style.graphicStyle === 'diamond') {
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
    // Tiny diamond
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    cursorY += ornamentSpace;
  }

  // 8. Draw poem text — ONE complete line per fillText call!
  // This preserves HarfBuzz shaping for Devanagari, Gujarati & Urdu Nastaliq.
  ctx.save();
  // Ensure the direction of the canvas matches the poem script cleanly
  ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
  ctx.font = buildFontString(style, fontSize);
  ctx.fillStyle = style.textColor || '#FAF7F1';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';

  // Gentle text shadow only when there is no opaque card behind the text
  if (style.overlayType !== 'glass-card') {
    ctx.shadowColor = style.isLightText ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
  }

  for (const line of lines) {
    if (line === '') {
      cursorY += stanzaGap;
      continue;
    }
    ctx.fillText(line, textAnchorX, cursorY);
    cursorY += lineStep;
  }
  ctx.restore();

  // 9. Draw poet signature / credit line
  if (hasSig) {
    const sigFontFamily = style.signatureFont || 'DM Sans';
    const lang = LANGUAGES[style.langCode] || LANGUAGES.en;
    ctx.save();
    ctx.font = `500 ${sigFontSize}px "${sigFontFamily}", ${lang.fallbackStack}`;
    ctx.fillStyle = style.accentColor || style.textColor || '#FAF7F1';
    ctx.globalAlpha = 0.92;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.direction = style.dir === 'rtl' ? 'rtl' : 'ltr';
    ctx.fillText(style.signature.trim(), textAnchorX, cursorY + (style.langCode === 'ur' ? 22 : 12));
    ctx.restore();
  }

  // 10. Optional calm safe-zone guide while dragging (never included in exported PNG)
  if (showSafeGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 188, 134, 0.65)';
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 2;
    ctx.strokeRect(SAFE_PADDING_X, SAFE_PADDING_Y, W - SAFE_PADDING_X * 2, H - SAFE_PADDING_Y * 2);
    ctx.restore();
  }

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
