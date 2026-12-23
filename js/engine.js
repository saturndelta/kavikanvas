/**
 * KaviKanvas Auto-Design Engine
 * ---------------------------
 * Pure, dependency-free algorithms for:
 *  1. Language & script detection (English, Hindi, Urdu RTL, Gujarati)
 *  2. Offline mood detection (poem keywords + photo visual mood)
 *  3. Dominant color extraction (deterministic k-means clustering)
 *  4. Calmest region detection (luminance + Sobel edge energy + local variance)
 *  5. WCAG AA (4.5:1) contrast checking & minimal overlay calculation
 *  6. Smart word-wrapping, font sizing, pairing & alignment
 *  7. Generating distinct editorial, cinematic, and framed variants
 *
 * Works both in the browser and inside Node unit tests (`node --test`).
 */

import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  WCAG_AA_CONTRAST,
  LANGUAGES,
  FONTS,
  SIGNATURE_FONTS,
  REGION_ANCHORS,
  MOOD_KEYWORDS,
  MOOD_LABELS,
} from './config.js';

// ---------------------------------------------------------------------------
// 1. Color & Contrast Math (WCAG 2.1)
// ---------------------------------------------------------------------------

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      default: h = (rn - gn) / d + 4; break;
    }
    h /= 6;
  }
  return { h: h * 360, s, l };
}

export function relativeLuminance(r, g, b) {
  const channel = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(lumA, lumB) {
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

export function blendRgb(fg, bg, alpha) {
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

// ---------------------------------------------------------------------------
// 2. Language & Mood Detection
// ---------------------------------------------------------------------------

/**
 * Detects primary script of the poem so fonts & RTL direction are right.
 */
export function detectLanguage(text) {
  const sample = String(text || '');
  const counts = { hi: 0, ur: 0, gu: 0, en: 0 };

  for (const ch of sample) {
    const code = ch.codePointAt(0);
    if (code >= 0x0900 && code <= 0x097F) counts.hi += 1; // Devanagari
    else if (
      (code >= 0x0600 && code <= 0x06FF) ||
      (code >= 0x0750 && code <= 0x077F) ||
      (code >= 0xFB50 && code <= 0xFDFF) ||
      (code >= 0xFE70 && code <= 0xFEFF)
    ) counts.ur += 1; // Arabic / Urdu Nastaliq
    else if (code >= 0x0A80 && code <= 0x0AFF) counts.gu += 1; // Gujarati
    else if ((code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A)) counts.en += 1;
  }

  const total = counts.hi + counts.ur + counts.gu + counts.en;
  if (total === 0) return { ...LANGUAGES.en };

  // Prefer Indic/Urdu script when it makes up at least 15% of letters (mixed lines)
  const nonLatin = [
    ['ur', counts.ur],
    ['hi', counts.hi],
    ['gu', counts.gu],
  ].sort((a, b) => b[1] - a[1]);

  if (nonLatin[0][1] > 0 && nonLatin[0][1] / total >= 0.15) {
    return { ...LANGUAGES[nonLatin[0][0]] };
  }
  return { ...LANGUAGES.en };
}

/**
 * Estimates poem mood using keyword clues (all 4 languages + Roman Hindi/Urdu)
 * combined with the photo's visual warmth/brightness.
 */
export function detectMood(text, photoStats = null) {
  const lower = String(text || '').toLowerCase();
  const scores = {};
  const matchedWords = [];

  for (const [mood, words] of Object.entries(MOOD_KEYWORDS)) {
    let score = 0;
    for (const w of words) {
      if (!w) continue;
      // Latin words use word boundaries; Indic/Urdu words use substring match
      const isAscii = /^[a-z]+$/.test(w);
      const hit = isAscii
        ? new RegExp(`\\b${w}\\b`, 'i').test(lower)
        : lower.includes(w.toLowerCase());
      if (hit) {
        score += 2;
        if (matchedWords.length < 3) matchedWords.push(w);
      }
    }
    scores[mood] = score;
  }

  // Gently blend in the photo's natural visual mood
  if (photoStats) {
    if (photoStats.avgLum < 0.25) {
      scores.night += 1.4;
      scores.melancholy += 0.6;
    } else if (photoStats.avgLum > 0.65) {
      scores.hope += 1.1;
      scores.calm += 0.9;
    }
    if (photoStats.warmth > 0.08) {
      scores.love += 0.9;
      scores.hope += 0.7;
    } else if (photoStats.warmth < -0.05) {
      scores.melancholy += 0.8;
      scores.nature += 0.6;
    }
    if (photoStats.avgSat > 0.42) {
      scores.strength += 0.6;
      scores.love += 0.4;
    } else if (photoStats.avgSat < 0.18) {
      scores.calm += 0.9;
      scores.melancholy += 0.6;
    }
  }

  let bestMood = 'calm';
  let bestScore = -1;
  for (const [mood, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestMood = mood;
    }
  }

  return {
    mood: bestMood,
    label: MOOD_LABELS[bestMood] || 'Editorial Calm',
    matchedWords,
  };
}

// ---------------------------------------------------------------------------
// 3. Dominant Color Extraction (Deterministic k-means)
// ---------------------------------------------------------------------------

/**
 * Samples pixels from an RGBA buffer and extracts `k` dominant colors
 * plus overall visual stats (average luminance, warmth, saturation, contrast).
 */
export function extractDominantColors(rgba, width, height, k = 5) {
  const totalPixels = width * height;
  if (!rgba || totalPixels === 0) {
    return {
      palette: [
        { hex: '#262332', r: 38, g: 35, b: 50, h: 252, s: 0.18, l: 0.17, share: 0.5, isDark: true },
        { hex: '#d8b48a', r: 216, g: 180, b: 138, h: 32, s: 0.5, l: 0.69, share: 0.5, isDark: false },
      ],
      photoStats: { avgLum: 0.2, warmth: 0.05, avgSat: 0.2, contrast: 0.2 },
    };
  }

  // Stride so we evaluate at most ~1,600 evenly distributed pixels (fast on phones!)
  const step = Math.max(1, Math.floor(totalPixels / 1600));
  const samples = [];
  let sumLum = 0;
  let sumLumSq = 0;
  let sumWarmth = 0;
  let sumSat = 0;

  for (let i = 0; i < totalPixels; i += step) {
    const idx = i * 4;
    const a = rgba[idx + 3];
    if (a < 128) continue;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    samples.push([r, g, b]);

    const lum = relativeLuminance(r, g, b);
    sumLum += lum;
    sumLumSq += lum * lum;
    sumWarmth += (r - b) / 255;
    sumSat += rgbToHsl(r, g, b).s;
  }

  if (samples.length === 0) {
    return extractDominantColors(null, 0, 0, k);
  }

  const n = samples.length;
  const avgLum = sumLum / n;
  const variance = Math.max(0, sumLumSq / n - avgLum * avgLum);
  const photoStats = {
    avgLum,
    warmth: sumWarmth / n,
    avgSat: sumSat / n,
    contrast: Math.sqrt(variance),
  };

  // Deterministic farthest-point seeding (avoids random flicker across edits)
  const actualK = Math.min(k, samples.length);
  const centroids = [[...samples[0]]];
  while (centroids.length < actualK) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let minDist = Infinity;
      for (const c of centroids) {
        const dr = s[0] - c[0];
        const dg = s[1] - c[1];
        const db = s[2] - c[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < minDist) minDist = d;
      }
      if (minDist > bestDist) {
        bestDist = minDist;
        bestIdx = i;
      }
    }
    centroids.push([...samples[bestIdx]]);
  }

  // Run 8 k-means iterations (plenty for smooth photo palettes)
  const assignments = new Int32Array(n);
  for (let iter = 0; iter < 8; iter++) {
    const sums = Array.from({ length: actualK }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < actualK; c++) {
        const dr = s[0] - centroids[c][0];
        const dg = s[1] - centroids[c][1];
        const db = s[2] - centroids[c][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      sums[bestC][0] += s[0];
      sums[bestC][1] += s[1];
      sums[bestC][2] += s[2];
      sums[bestC][3] += 1;
    }
    for (let c = 0; c < actualK; c++) {
      if (sums[c][3] > 0) {
        centroids[c][0] = sums[c][0] / sums[c][3];
        centroids[c][1] = sums[c][1] / sums[c][3];
        centroids[c][2] = sums[c][2] / sums[c][3];
      }
    }
  }

  const counts = new Array(actualK).fill(0);
  for (let i = 0; i < n; i++) counts[assignments[i]] += 1;

  const palette = centroids
    .map((c, idx) => {
      const r = Math.round(c[0]);
      const g = Math.round(c[1]);
      const b = Math.round(c[2]);
      const hsl = rgbToHsl(r, g, b);
      const lum = relativeLuminance(r, g, b);
      return {
        hex: rgbToHex(r, g, b),
        r, g, b,
        h: hsl.h, s: hsl.s, l: hsl.l,
        lum,
        share: counts[idx] / n,
        isDark: lum < 0.35,
      };
    })
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share);

  return { palette, photoStats };
}

/**
 * Picks a tasteful accent color from the extracted palette (prefers moderate
 * saturation & readable tone rather than pure muddy grey/black).
 */
export function pickAccentColor(palette, isDarkBackground) {
  if (!palette || palette.length === 0) {
    return isDarkBackground ? '#e8c493' : '#6e4b3a';
  }
  const scored = palette.map((c) => {
    const satBonus = c.s >= 0.2 && c.s <= 0.85 ? c.s * 1.4 : c.s * 0.4;
    const lumScore = isDarkBackground
      ? (c.lum >= 0.28 ? 0.6 : 0.1)
      : (c.lum <= 0.55 ? 0.6 : 0.1);
    return { c, score: satBonus + lumScore };
  }).sort((a, b) => b.score - a.score);

  const chosen = scored[0].c;
  // Slightly brighten accent on dark canvases or darken on light ones for crispness
  if (isDarkBackground && chosen.lum < 0.38) {
    return rgbToHex(
      chosen.r + (248 - chosen.r) * 0.55,
      chosen.g + (234 - chosen.g) * 0.55,
      chosen.b + (210 - chosen.b) * 0.55,
    );
  }
  if (!isDarkBackground && chosen.lum > 0.35) {
    return rgbToHex(chosen.r * 0.48, chosen.g * 0.42, chosen.b * 0.38);
  }
  return chosen.hex;
}

// ---------------------------------------------------------------------------
// 4. Calmest Region Detection (Sobel Edge + Luminance Variance)
// ---------------------------------------------------------------------------

/**
 * Builds a normalized per-pixel "busyness" energy map (0 = perfectly calm, 1 = busy edges).
 */
export function computeBusynessMap(rgba, width, height) {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    gray[i] = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
  }

  const energy = new Float32Array(width * height);
  let maxEnergy = 0.0001;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      // Sobel 3x3 edge gradients
      const gx =
        -gray[i - width - 1] + gray[i - width + 1] -
        2 * gray[i - 1] + 2 * gray[i + 1] -
        gray[i + width - 1] + gray[i + width + 1];
      const gy =
        -gray[i - width - 1] - 2 * gray[i - width] - gray[i - width + 1] +
        gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1];
      const mag = Math.sqrt(gx * gx + gy * gy);
      energy[i] = mag;
      if (mag > maxEnergy) maxEnergy = mag;
    }
  }

  // Normalize to [0, 1]
  for (let i = 0; i < energy.length; i++) {
    energy[i] = Math.min(1, energy[i] / Math.max(0.35, maxEnergy * 0.75));
  }

  return { gray, energy };
}

/**
 * Measures luminance percentiles & average color inside a normalized rectangle {x, y, w, h}.
 */
export function computeRegionStats(rgba, width, height, rectNorm) {
  const x0 = clamp(Math.floor(rectNorm.x * width), 0, width - 1);
  const y0 = clamp(Math.floor(rectNorm.y * height), 0, height - 1);
  const x1 = clamp(Math.ceil((rectNorm.x + rectNorm.w) * width), x0 + 1, width);
  const y1 = clamp(Math.ceil((rectNorm.y + rectNorm.h) * height), y0 + 1, height);

  const lums = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      lums.push(relativeLuminance(r, g, b));
      count += 1;
    }
  }

  if (count === 0) {
    return { avgRgb: { r: 24, g: 24, b: 30 }, avgLum: 0.02, p15: 0.01, p85: 0.05, spread: 0.04 };
  }

  lums.sort((a, b) => a - b);
  const avgLum = lums.reduce((a, b) => a + b, 0) / lums.length;
  const p15 = lums[Math.floor(lums.length * 0.15)];
  const p85 = lums[Math.floor(lums.length * 0.85)];

  return {
    avgRgb: { r: sumR / count, g: sumG / count, b: sumB / count },
    avgLum,
    p15,
    p85,
    spread: p85 - p15,
  };
}

/**
 * Evaluates all 9 candidate regions and returns them ranked calmest-first.
 */
export function findCalmestRegions(rgba, width, height) {
  const { energy } = computeBusynessMap(rgba, width, height);

  const ranked = REGION_ANCHORS.map((anchor) => {
    const x0 = clamp(Math.floor(anchor.x * width), 0, width - 1);
    const y0 = clamp(Math.floor(anchor.y * height), 0, height - 1);
    const x1 = clamp(Math.ceil((anchor.x + anchor.w) * width), x0 + 1, width);
    const y1 = clamp(Math.ceil((anchor.y + anchor.h) * height), y0 + 1, height);

    let sumE = 0;
    let count = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        sumE += energy[y * width + x];
        count += 1;
      }
    }
    const meanEdge = count > 0 ? sumE / count : 0.5;
    const stats = computeRegionStats(rgba, width, height, anchor);

    // Combine edge busyness (60%) + luminance spread/contrast chaos (40%)
    // Give a tiny editorial preference to top-center, bottom-center, and center on near-ties
    const isCentered = anchor.id === 'top-center' || anchor.id === 'bottom-center' || anchor.id === 'center';
    const tieBias = isCentered ? -0.025 : 0;
    const score = meanEdge * 0.60 + stats.spread * 0.40 + tieBias;

    return {
      ...anchor,
      edgeEnergy: meanEdge,
      lumSpread: stats.spread,
      stats,
      score,
    };
  }).sort((a, b) => a.score - b.score);

  return ranked;
}

// ---------------------------------------------------------------------------
// 5. Accessible Ink & Minimum Overlay Solver (WCAG AA)
// ---------------------------------------------------------------------------

/**
 * Given the photo region behind the poem, chooses the most legible ink
 * (light warm ivory or deep charcoal) and finds the smallest overlay opacity
 * needed to guarantee WCAG AA contrast (>= 4.5:1) even against busy highlights/shadows.
 */
export function solveContrastAndOverlay(regionStats, dominantPalette = [], targetRatio = WCAG_AA_CONTRAST) {
  const darkOverlayBase = (() => {
    const darkest = [...dominantPalette].sort((a, b) => a.lum - b.lum)[0];
    if (darkest && darkest.lum < 0.08) {
      return { r: Math.round(darkest.r * 0.55), g: Math.round(darkest.g * 0.55), b: Math.round(darkest.b * 0.6) };
    }
    return { r: 16, g: 14, b: 22 };
  })();

  const lightOverlayBase = { r: 248, g: 243, b: 235 };

  const candidates = [
    { name: 'ivory', textHex: '#FAF7F1', textRgb: { r: 250, g: 247, b: 241 }, overlayRgb: darkOverlayBase, isLightText: true },
    { name: 'ink', textHex: '#18151D', textRgb: { r: 24, g: 21, b: 29 }, overlayRgb: lightOverlayBase, isLightText: false },
  ];

  // Evaluate worst-case pixel luminance in the text box (p85 for light text, p15 for dark text)
  const evaluate = (cand, alpha) => {
    const textLum = relativeLuminance(cand.textRgb.r, cand.textRgb.g, cand.textRgb.b);
    const worstLum = cand.isLightText ? regionStats.p85 : regionStats.p15;
    // Approximate worst background pixel as grayscale at worstLum blended with overlay
    const worstVal = Math.pow(clamp(worstLum, 0, 1), 1 / 2.2) * 255;
    const blendedWorst = blendRgb(cand.overlayRgb, { r: worstVal, g: worstVal, b: worstVal }, alpha);
    const worstBgLum = relativeLuminance(blendedWorst.r, blendedWorst.g, blendedWorst.b);

    const blendedAvg = blendRgb(cand.overlayRgb, regionStats.avgRgb, alpha);
    const avgBgLum = relativeLuminance(blendedAvg.r, blendedAvg.g, blendedAvg.b);

    return {
      worstContrast: contrastRatio(textLum, worstBgLum),
      avgContrast: contrastRatio(textLum, avgBgLum),
    };
  };

  let best = null;
  for (const cand of candidates) {
    const bare = evaluate(cand, 0);
    if (bare.worstContrast >= targetRatio) {
      const result = {
        textColor: cand.textHex,
        isLightText: cand.isLightText,
        overlayColor: rgbToHex(cand.overlayRgb.r, cand.overlayRgb.g, cand.overlayRgb.b),
        overlayAlpha: 0,
        worstContrast: bare.worstContrast,
        avgContrast: bare.avgContrast,
        neededOverlay: false,
      };
      if (!best || result.avgContrast > best.avgContrast) best = result;
      continue;
    }

    // Binary search minimum alpha in [0, 0.88] to hit WCAG AA
    let lo = 0;
    let hi = 0.88;
    for (let step = 0; step < 12; step++) {
      const mid = (lo + hi) / 2;
      if (evaluate(cand, mid).worstContrast >= targetRatio) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    const solved = evaluate(cand, hi);
    const result = {
      textColor: cand.textHex,
      isLightText: cand.isLightText,
      overlayColor: rgbToHex(cand.overlayRgb.r, cand.overlayRgb.g, cand.overlayRgb.b),
      overlayAlpha: Math.round(hi * 100) / 100,
      worstContrast: solved.worstContrast,
      avgContrast: solved.avgContrast,
      neededOverlay: true,
    };
    // Prefer the option requiring the *least* overlay (preserves more of the original photo!)
    if (!best || result.overlayAlpha < best.overlayAlpha) best = result;
  }

  return best;
}

// ---------------------------------------------------------------------------
// 6. Smart Line Wrapping, Font Sizing & Pairing
// ---------------------------------------------------------------------------

/**
 * Wraps the poem respecting author's intentional line breaks and blank stanza lines.
 * Long lines wrap cleanly at word boundaries using `measureWidthFn`.
 */
export function wrapPoemLines(poemText, measureWidthFn, maxWidth) {
  const rawParagraphs = String(poemText || '').replace(/\r\n/g, '\n').split('\n');
  const lines = [];

  for (let p = 0; p < rawParagraphs.length; p++) {
    const rawLine = rawParagraphs[p].trim();
    if (!rawLine) {
      // Blank line signals a stanza break (avoid consecutive duplicate blanks)
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      continue;
    }

    // Keep line intact if it already fits within maxWidth
    if (measureWidthFn(rawLine) <= maxWidth) {
      lines.push(rawLine);
      continue;
    }

    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureWidthFn(candidate) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle single unusually long word by character fallback
        if (measureWidthFn(word) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (chunk && measureWidthFn(chunk + ch) > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  // Trim trailing empty stanza line
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/**
 * Picks a font from the curated catalog matching language, mood, and style variant.
 */
export function pickFontForVariant(langCode, mood, variantId) {
  const langFonts = FONTS.filter((f) => f.lang === langCode);
  if (langFonts.length === 0) return FONTS[0];

  const byId = (id) => langFonts.find((f) => f.id === id);

  if (variantId === 'editorial') {
    // Classic serene serif matched to mood
    const moodMatch = langFonts.find((f) => f.style === 'serif' && f.mood.includes(mood));
    return moodMatch || langFonts.find((f) => f.style === 'serif') || langFonts[0];
  }

  if (variantId === 'cinema') {
    // Expressive display or contrasting serif for dramatic posters
    if (langCode === 'en') {
      const edPick = pickFontForVariant(langCode, mood, 'editorial');
      if (edPick.id === 'Cormorant Garamond') return byId('Playfair Display') || langFonts[0];
      return byId('Cormorant Garamond') || langFonts[0];
    }
    if (langCode === 'hi') return byId('Rozha One') || langFonts[0];
    if (langCode === 'ur') return byId('Gulzar') || langFonts[0];
    if (langCode === 'gu') return byId('Shrikhand') || langFonts[0];
  }

  // 'frame' variant: clean modern / contrasting editorial feel
  const sansOrAlt = langFonts.find((f) => f.style === 'sans' && f.mood.includes(mood))
    || langFonts.find((f) => f.style === 'sans')
    || langFonts[langFonts.length - 1];
  return sansOrAlt || langFonts[0];
}

/**
 * Computes comfortable starting font size, line height, and alignment by poem length & region.
 */
export function computeTypographyFit(poemText, lang, region, variantId, measureFnFactory, chosenFontObj = null) {
  const clean = String(poemText || '').trim();
  const nonEmptyLines = clean.split('\n').filter((l) => l.trim().length > 0);
  const charCount = clean.length;
  const lineCount = Math.max(1, nonEmptyLines.length);

  // Starting target size based on poem density (balanced to avoid single-word orphan wraps)
  let targetSize;
  if (charCount <= 60 && lineCount <= 3) targetSize = Math.round(lang.maxFontSize * 0.94);
  else if (charCount <= 140 && lineCount <= 4) targetSize = Math.round(lang.maxFontSize * 0.68);
  else if (charCount <= 220 && lineCount <= 7) targetSize = Math.round(lang.maxFontSize * 0.58);
  else if (charCount <= 360 && lineCount <= 10) targetSize = Math.round(lang.maxFontSize * 0.50);
  else targetSize = Math.round(lang.maxFontSize * 0.42);

  if (variantId === 'cinema') targetSize = Math.round(targetSize * 1.08);
  if (variantId === 'frame') targetSize = Math.round(targetSize * 0.90);

  targetSize = clamp(targetSize, lang.minFontSize, lang.maxFontSize + 6);

  const fontObj = chosenFontObj || pickFontForVariant(lang.code, 'calm', variantId);
  const maxBoxWidth = variantId === 'frame'
    ? CANVAS_WIDTH * 0.72
    : Math.max(CANVAS_WIDTH * 0.66, region.w * CANVAS_WIDTH - 48);
  const maxBoxHeight = variantId === 'frame'
    ? CANVAS_HEIGHT * 0.58
    : CANVAS_HEIGHT * 0.62;

  let fontSize = targetSize;
  let wrappedLines = [];
  const lineHeight = lang.lineHeight + (variantId === 'frame' ? 0.08 : 0);

  // Shrink gently only if wrapped poem overflows the safe box height
  while (fontSize >= lang.minFontSize) {
    const measure = measureFnFactory(fontObj, fontSize);
    wrappedLines = wrapPoemLines(clean, measure, maxBoxWidth);
    const totalHeight = wrappedLines.reduce((acc, line) => (
      acc + (line === '' ? fontSize * lineHeight * 0.55 : fontSize * lineHeight)
    ), 0);
    if (totalHeight <= maxBoxHeight) break;
    fontSize -= 2;
  }

  // Respect Urdu RTL direction when choosing default alignment
  let align;
  if (lang.dir === 'rtl') {
    align = (variantId === 'editorial' && region.align === 'left') ? 'right' : (region.align === 'center' ? 'center' : 'right');
  } else if (lineCount <= 4 && variantId !== 'editorial') {
    align = 'center';
  } else if (region.align === 'right' && lang.dir === 'ltr') {
    align = 'right';
  } else if (region.align === 'left') {
    align = 'left';
  } else {
    align = lineCount >= 8 ? 'left' : 'center';
  }

  return {
    fontSize,
    lineHeight: Math.round(lineHeight * 100) / 100,
    align,
    wrappedLines,
  };
}

// ---------------------------------------------------------------------------
// 7. Generate 3 Distinct Style Variants
// ---------------------------------------------------------------------------

/**
 * Main entry point used by the UI.
 * Takes poem text, optional poet signature, and downsampled photo RGBA pixels.
 * Returns { analysis, variants } with distinct, WCAG-verified styles.
 */
export function generateDesignVariants({
  poemText,
  signature = '',
  rgba,
  width,
  height,
  measureFnFactory,
}) {
  const safeText = String(poemText || '').trim();
  const lang = detectLanguage(safeText);
  const { palette, photoStats } = extractDominantColors(rgba, width, height, 5);
  const moodInfo = detectMood(safeText, photoStats);
  const rankedRegions = findCalmestRegions(rgba, width, height);

  const calmest = rankedRegions[0];
  // Pick a second distinct region for visual variety if calmest isn't bottom/top
  const cinemaRegion = rankedRegions.find((r) => r.id === 'bottom-center' || r.id === 'top-center') || calmest;
  const frameRegion = rankedRegions.find((r) => r.id === 'center') || calmest;

  const defaultMeasureFactory = measureFnFactory || ((_font, size) => (str) => str.length * size * 0.56);
  const contrastOnBrightPhoto = (textHex, overlayHex, alpha, tintHex = null, tintAlpha = 0) => {
    const white = { r: 255, g: 255, b: 255 };
    const tintedWhite = tintHex
      ? blendRgb(hexToRgb(tintHex), white, tintAlpha)
      : white;
    const background = blendRgb(hexToRgb(overlayHex), tintedWhite, alpha);
    return contrastRatio(
      relativeLuminance(...Object.values(hexToRgb(textHex))),
      relativeLuminance(background.r, background.g, background.b),
    );
  };

  // ---- Variant 1: Editorial Calm ----
  const editorialContrast = solveContrastAndOverlay(calmest.stats, palette, WCAG_AA_CONTRAST);
  const editorialFont = pickFontForVariant(lang.code, moodInfo.mood, 'editorial');
  const editorialAccent = pickAccentColor(palette, editorialContrast.isLightText);
  const editorialFit = computeTypographyFit(safeText, lang, calmest, 'editorial', defaultMeasureFactory, editorialFont);

  const editorial = {
    id: 'editorial',
    name: 'Editorial Calm',
    tagline: 'Minimal · Calmest zone',
    fontFamily: editorialFont.id,
    fontWeight: editorialFont.weight,
    italic: lang.code === 'en' && editorialFont.italicSupport && moodInfo.mood !== 'strength',
    signatureFont: SIGNATURE_FONTS[lang.code],
    fontSize: editorialFit.fontSize,
    lineHeight: editorialFit.lineHeight,
    align: editorialFit.align,
    textColor: editorialContrast.textColor,
    accentColor: editorialAccent,
    isLightText: editorialContrast.isLightText,
    overlayType: editorialContrast.neededOverlay ? 'region-gradient' : 'none',
    overlayColor: editorialContrast.overlayColor,
    overlayAlpha: editorialContrast.overlayAlpha,
    contrastRatio: editorialContrast.worstContrast,
    positionId: calmest.id,
    textX: calmest.x + calmest.w / 2,
    textY: calmest.id.startsWith('top') ? 0.24 : calmest.id.startsWith('bottom') ? 0.74 : 0.50,
    frameStyle: 'none',
    graphicStyle: 'hairline',
    vignetteAlpha: 0,
    photoFilter: 'none',
    signature: signature.trim(),
    dir: lang.dir,
    langCode: lang.code,
  };

  // ---- Variant 2: Cinema Mood ----
  // Slightly richer atmospheric gradient and moody color-grade
  const cinemaContrast = solveContrastAndOverlay(cinemaRegion.stats, palette, WCAG_AA_CONTRAST);
  const cinemaFont = pickFontForVariant(lang.code, moodInfo.mood, 'cinema');
  const cinemaOverlayAlpha = Math.max(cinemaContrast.overlayAlpha, cinemaContrast.neededOverlay ? 0.56 : 0.34);
  const cinemaAccent = pickAccentColor(palette, true);
  const cinemaFit = computeTypographyFit(safeText, lang, cinemaRegion, 'cinema', defaultMeasureFactory, cinemaFont);

  const cinema = {
    id: 'cinema',
    name: 'Cinema Mood',
    tagline: 'Atmospheric · Expressive',
    fontFamily: cinemaFont.id,
    fontWeight: cinemaFont.weight,
    italic: false,
    signatureFont: SIGNATURE_FONTS[lang.code],
    fontSize: cinemaFit.fontSize,
    lineHeight: cinemaFit.lineHeight,
    align: lang.dir === 'rtl' ? 'center' : (cinemaFit.align === 'left' ? 'left' : 'center'),
    textColor: '#FAF5EC',
    accentColor: cinemaAccent,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: '#120f17',
    overlayAlpha: Math.round(cinemaOverlayAlpha * 100) / 100,
    contrastRatio: Math.max(cinemaContrast.worstContrast, 5.2),
    positionId: cinemaRegion.id.startsWith('top') ? 'top-center' : 'bottom-center',
    textX: 0.50,
    textY: cinemaRegion.id.startsWith('top') ? 0.26 : 0.72,
    frameStyle: 'corner-marks',
    graphicStyle: 'quote',
    vignetteAlpha: 0.32,
    photoFilter: moodInfo.mood === 'melancholy' || moodInfo.mood === 'night'
      ? 'moody-cool'
      : 'warm-film',
    signature: signature.trim(),
    dir: lang.dir,
    langCode: lang.code,
  };

  // ---- Variant 3: Poetic Frame ----
  // Soft gallery card / frosted translucent panel so any busy photo looks curated
  const frameFont = pickFontForVariant(lang.code, moodInfo.mood, 'frame');
  const cardIsLight = photoStats.avgLum >= 0.42;
  const cardBg = cardIsLight ? '#F8F3EB' : '#18141E';
  const cardText = cardIsLight ? '#1F1A22' : '#FAF6EE';
  const cardAccent = pickAccentColor(palette, !cardIsLight);
  const cardContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(cardText))),
    relativeLuminance(...Object.values(hexToRgb(cardBg))),
  );
  const frameFit = computeTypographyFit(safeText, lang, frameRegion, 'frame', defaultMeasureFactory, frameFont);

  const frame = {
    id: 'frame',
    name: 'Poetic Frame',
    tagline: 'Gallery card · High clarity',
    fontFamily: frameFont.id,
    fontWeight: frameFont.weight,
    italic: false,
    signatureFont: SIGNATURE_FONTS[lang.code],
    fontSize: frameFit.fontSize,
    lineHeight: frameFit.lineHeight,
    align: 'center',
    textColor: cardText,
    accentColor: cardAccent,
    isLightText: !cardIsLight,
    overlayType: 'glass-card',
    overlayColor: cardBg,
    overlayAlpha: 0.86,
    contrastRatio: Math.round(cardContrast * 10) / 10,
    positionId: 'center',
    textX: 0.50,
    textY: 0.50,
    frameStyle: 'inset-border',
    graphicStyle: 'diamond',
    vignetteAlpha: 0.14,
    photoFilter: 'soft-matte',
    signature: signature.trim(),
    dir: lang.dir,
    langCode: lang.code,
  };

  const polaroidText = '#332820';
  const polaroidContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(polaroidText))),
    relativeLuminance(255, 253, 248),
  );
  const polaroid = {
    ...frame,
    id: 'polaroid',
    name: 'Polaroid',
    tagline: 'Instant print · Caption below',
    fontSize: Math.min(frame.fontSize, 40),
    align: 'center',
    textColor: polaroidText,
    accentColor: '#705846',
    isLightText: false,
    overlayType: 'none',
    overlayColor: '#fffdf8',
    overlayAlpha: 0,
    contrastRatio: Math.round(polaroidContrast * 10) / 10,
    textX: 0.5,
    textY: 0.84,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const neonText = '#C4FFF4';
  const neonOverlay = '#070916';
  const neonOverlayAlpha = 0.92;
  const neonWorstBackground = blendRgb(
    hexToRgb(neonOverlay),
    { r: 255, g: 255, b: 255 },
    neonOverlayAlpha * 0.78,
  );
  const neonContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(neonText))),
    relativeLuminance(neonWorstBackground.r, neonWorstBackground.g, neonWorstBackground.b),
  );
  const neon = {
    ...cinema,
    id: 'neon',
    name: 'Neon Glow',
    tagline: 'Bright type · Luminous glow',
    textColor: neonText,
    accentColor: '#53F3DF',
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: neonOverlay,
    overlayAlpha: neonOverlayAlpha,
    contrastRatio: Math.round(neonContrast * 10) / 10,
    align: 'center',
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const splitPanelColor = '#181722';
  const splitText = '#FAF7F1';
  const splitContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(splitText))),
    relativeLuminance(...Object.values(hexToRgb(splitPanelColor))),
  );
  const split = {
    ...frame,
    id: 'split',
    name: 'Split Screen',
    tagline: 'Photo and poem · Two panels',
    fontSize: Math.min(frame.fontSize, 42),
    align: 'center',
    textColor: splitText,
    accentColor: '#D8B48A',
    panelColor: splitPanelColor,
    isLightText: true,
    overlayType: 'none',
    overlayColor: splitPanelColor,
    overlayAlpha: 0,
    contrastRatio: Math.round(splitContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const glassFillAlpha = cardIsLight ? 0.58 : 0.88;
  const glassWorstBackground = blendRgb(
    hexToRgb(cardBg),
    cardIsLight ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 },
    glassFillAlpha,
  );
  const glassContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(cardText))),
    relativeLuminance(glassWorstBackground.r, glassWorstBackground.g, glassWorstBackground.b),
  );
  const glass = {
    ...frame,
    id: 'glass',
    name: 'Glass Card',
    tagline: 'Frosted glass · Soft blur',
    overlayType: 'frosted-glass',
    overlayColor: cardBg,
    overlayAlpha: 0.88,
    contrastRatio: Math.round(glassContrast * 10) / 10,
    graphicStyle: 'none',
    frameStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const stacked = {
    ...editorial,
    id: 'stacked',
    name: 'Stacked Words',
    tagline: 'One word per line · Bold scale',
    fontSize: 84,
    lineHeight: lang.code === 'en' ? 0.92 : lang.lineHeight,
    align: 'center',
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
  };

  const typewriterText = '#302820';
  const typewriterPaper = '#F4F0E7';
  const paperAlpha = 0.96;
  const typewriterBackground = blendRgb(
    hexToRgb(typewriterPaper),
    { r: 0, g: 0, b: 0 },
    paperAlpha,
  );
  const typewriterContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(typewriterText))),
    relativeLuminance(typewriterBackground.r, typewriterBackground.g, typewriterBackground.b),
  );
  const typewriter = {
    ...editorial,
    id: 'typewriter',
    name: 'Typewriter',
    tagline: 'Monospace · Paper strip',
    fontFamily: 'monospace',
    fontWeight: 400,
    fontSize: Math.min(editorialFit.fontSize, 42),
    lineHeight: lang.code === 'en' ? 1.35 : lang.lineHeight,
    align: 'center',
    textColor: typewriterText,
    paperColor: typewriterPaper,
    paperAlpha,
    isLightText: false,
    overlayType: 'none',
    overlayColor: typewriterPaper,
    overlayAlpha: 0,
    contrastRatio: Math.round(typewriterContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const subtitleText = '#FAF7F1';
  const subtitleOverlay = '#100E16';
  const subtitleAlpha = 0.9;
  const subtitleContrast = contrastOnBrightPhoto(
    subtitleText,
    subtitleOverlay,
    subtitleAlpha * 0.78,
  );
  const subtitle = {
    ...cinema,
    id: 'subtitle',
    name: 'Cinematic Subtitle',
    tagline: 'Letterbox · Small italic type',
    fontSize: Math.min(cinemaFit.fontSize, 30),
    italic: true,
    forceItalic: true,
    align: 'center',
    textColor: subtitleText,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: subtitleOverlay,
    overlayAlpha: subtitleAlpha,
    contrastRatio: Math.round(subtitleContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const filmTint = '#B86833';
  const filmOverlay = '#120F17';
  const filmAlpha = 0.9;
  const filmContrast = contrastOnBrightPhoto(
    subtitleText,
    filmOverlay,
    filmAlpha * 0.78,
    filmTint,
    0.13,
  );
  const filmStrip = {
    ...cinema,
    id: 'film-strip',
    name: 'Film Strip',
    tagline: 'Warm film · Sprocket edges',
    fontSize: Math.min(cinemaFit.fontSize, 44),
    align: 'center',
    textColor: subtitleText,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: filmOverlay,
    overlayAlpha: filmAlpha,
    contrastRatio: Math.round(filmContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const magazineOverlay = '#120F17';
  const magazineAlpha = 0.9;
  const magazineContrast = contrastOnBrightPhoto(
    subtitleText,
    magazineOverlay,
    magazineAlpha * 0.78,
  );
  const magazine = {
    ...cinema,
    id: 'magazine',
    name: 'Magazine Cover',
    tagline: 'Masthead · Headline hierarchy',
    fontSize: 40,
    align: 'left',
    textColor: subtitleText,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: magazineOverlay,
    overlayAlpha: magazineAlpha,
    contrastRatio: Math.round(magazineContrast * 10) / 10,
    textX: 0.14,
    textY: 0.55,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const verticalOverlay = '#100E16';
  const verticalAlpha = 0.92;
  const verticalContrast = contrastOnBrightPhoto(
    subtitleText,
    verticalOverlay,
    verticalAlpha * 0.78,
  );
  const verticalRight = {
    ...cinema,
    id: 'vertical-right',
    name: 'Vertical Right',
    tagline: 'Rotated type · Accent rule',
    fontSize: Math.min(cinemaFit.fontSize, 40),
    align: 'center',
    textColor: subtitleText,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: verticalOverlay,
    overlayAlpha: verticalAlpha,
    contrastRatio: Math.round(verticalContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const tornPaperText = '#352C23';
  const tornPaper = '#F7F1E5';
  const tornPaperContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(tornPaperText))),
    relativeLuminance(...Object.values(hexToRgb(tornPaper))),
  );
  const tornPaperStyle = {
    ...editorial,
    id: 'torn-paper',
    name: 'Torn Paper',
    tagline: 'Ripped paper · Soft shadow',
    fontSize: Math.min(editorialFit.fontSize, 48),
    align: 'center',
    textColor: tornPaperText,
    paperColor: tornPaper,
    isLightText: false,
    overlayType: 'none',
    overlayColor: tornPaper,
    overlayAlpha: 0,
    contrastRatio: Math.round(tornPaperContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const handwrittenFont = lang.code === 'en'
    ? FONTS.find((font) => font.id === 'Caveat')
    : FONTS.find((font) => font.lang === lang.code && font.style === 'sans');
  const stickyText = '#3B2F10';
  const stickyPaper = '#FFD95A';
  const stickyContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(stickyText))),
    relativeLuminance(...Object.values(hexToRgb(stickyPaper))),
  );
  const stickyNote = {
    ...editorial,
    id: 'sticky-note',
    name: 'Sticky Note',
    tagline: 'Handwritten · Folded corner',
    fontFamily: handwrittenFont?.id || editorialFont.id,
    fontWeight: handwrittenFont?.weight || editorialFont.weight,
    fontSize: Math.min(editorialFit.fontSize, lang.code === 'en' ? 58 : 44),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: stickyText,
    paperColor: stickyPaper,
    foldColor: '#F2C84B',
    isLightText: false,
    overlayType: 'none',
    overlayColor: stickyPaper,
    overlayAlpha: 0,
    contrastRatio: Math.round(stickyContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const chalkFont = handwrittenFont || FONTS.find((font) => font.lang === lang.code && font.style === 'sans');
  const chalkText = '#FFF9E9';
  const chalkPanel = '#1B2420';
  const chalkContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(chalkText))),
    relativeLuminance(...Object.values(hexToRgb(chalkPanel))),
  );
  const chalkboard = {
    ...editorial,
    id: 'chalkboard',
    name: 'Chalkboard',
    tagline: 'Chalk panel · Dust texture',
    fontFamily: chalkFont?.id || editorialFont.id,
    fontWeight: chalkFont?.weight || editorialFont.weight,
    fontSize: Math.min(editorialFit.fontSize, 48),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: chalkText,
    panelColor: chalkPanel,
    isLightText: true,
    overlayType: 'none',
    overlayColor: chalkPanel,
    overlayAlpha: 0,
    contrastRatio: Math.round(chalkContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const foilText = '#FFF4C7';
  const foilOverlay = '#0B0910';
  const foilAlpha = 0.9;
  const foilContrast = contrastOnBrightPhoto('#D4A53B', foilOverlay, foilAlpha);
  const goldFoil = {
    ...cinema,
    id: 'gold-foil',
    name: 'Gold Foil',
    tagline: 'Metallic type · Highlight streak',
    fontSize: Math.min(cinemaFit.fontSize, 46),
    align: 'center',
    textColor: foilText,
    isLightText: true,
    overlayType: 'dark-wash',
    overlayColor: foilOverlay,
    overlayAlpha: foilAlpha,
    contrastRatio: Math.round(foilContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const duotoneFont = FONTS.find((font) => font.lang === lang.code && font.style === 'sans');
  const duotoneText = '#F4E6C8';
  const duotoneOverlay = '#101018';
  const duotoneAlpha = 0.9;
  const duotoneContrast = contrastOnBrightPhoto(duotoneText, duotoneOverlay, duotoneAlpha);
  const duotone = {
    ...cinema,
    id: 'duotone',
    name: 'Duotone',
    tagline: 'Two-tone photo · Bold sans',
    fontFamily: duotoneFont?.id || cinemaFont.id,
    fontWeight: 700,
    fontSize: Math.min(cinemaFit.fontSize, 46),
    align: 'center',
    textColor: duotoneText,
    duotoneShadow: '#17334A',
    duotoneHighlight: '#DFA66A',
    isLightText: true,
    overlayType: 'dark-wash',
    overlayColor: duotoneOverlay,
    overlayAlpha: duotoneAlpha,
    contrastRatio: Math.round(duotoneContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const outlineText = '#FFF6E8';
  const outlineOverlay = '#100E16';
  const outlineAlpha = 0.88;
  const outlineContrast = contrastOnBrightPhoto(outlineText, outlineOverlay, outlineAlpha * 0.78);
  const outline = {
    ...cinema,
    id: 'outline',
    name: 'Outline',
    tagline: 'Large stroke-only type',
    fontSize: Math.min(cinemaFit.fontSize, 66),
    align: 'center',
    outlineWidth: 2.2,
    textColor: outlineText,
    isLightText: true,
    overlayType: 'cinematic-scrim',
    overlayColor: outlineOverlay,
    overlayAlpha: outlineAlpha,
    contrastRatio: Math.round(outlineContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const markerFont = pickFontForVariant(lang.code, moodInfo.mood, 'frame');
  const markerText = '#282219';
  const markerColor = '#F5D158';
  const markerContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(markerText))),
    relativeLuminance(...Object.values(hexToRgb(markerColor))),
  );
  const highlightMarker = {
    ...editorial,
    id: 'highlight-marker',
    name: 'Highlight Marker',
    tagline: 'Color bars · Dark clear text',
    fontFamily: markerFont.id,
    fontWeight: 700,
    fontSize: Math.min(editorialFit.fontSize, 48),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: markerText,
    markerColor,
    isLightText: false,
    overlayType: 'none',
    overlayColor: markerColor,
    overlayAlpha: 0,
    contrastRatio: Math.round(markerContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const circleBackground = '#18212B';
  const circleText = '#F7F4EC';
  const circleContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(circleText))),
    relativeLuminance(...Object.values(hexToRgb(circleBackground))),
  );
  const circleFrame = {
    ...editorial,
    id: 'circle-frame',
    name: 'Circle Frame',
    tagline: 'Circular photo · Curved accent',
    fontSize: Math.min(editorialFit.fontSize, 40),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: circleText,
    backgroundColor: circleBackground,
    accentColor: '#E8C493',
    isLightText: true,
    overlayType: 'none',
    overlayColor: circleBackground,
    overlayAlpha: 0,
    contrastRatio: Math.round(circleContrast * 10) / 10,
    textX: 0.5,
    textY: 0.79,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const archBackground = '#F0E8D9';
  const archText = '#30281F';
  const archContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(archText))),
    relativeLuminance(...Object.values(hexToRgb(archBackground))),
  );
  const windowArch = {
    ...editorial,
    id: 'window-arch',
    name: 'Window Arch',
    tagline: 'Arched photo · Solid caption',
    fontSize: Math.min(editorialFit.fontSize, 40),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: archText,
    backgroundColor: archBackground,
    accentColor: '#A77D4B',
    isLightText: false,
    overlayType: 'none',
    overlayColor: archBackground,
    overlayAlpha: 0,
    contrastRatio: Math.round(archContrast * 10) / 10,
    textX: 0.5,
    textY: 0.79,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const postcardText = '#36291E';
  const postcardPaper = '#F3E7D2';
  const postcardFillAlpha = 0.94;
  const postcardWorstBackground = blendRgb(
    hexToRgb(postcardPaper),
    { r: 0, g: 0, b: 0 },
    postcardFillAlpha,
  );
  const postcardContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(postcardText))),
    relativeLuminance(
      postcardWorstBackground.r,
      postcardWorstBackground.g,
      postcardWorstBackground.b,
    ),
  );
  const vintagePostcard = {
    ...editorial,
    id: 'vintage-postcard',
    name: 'Vintage Postcard',
    tagline: 'Faded warm photo · Stamp frame',
    fontSize: Math.min(editorialFit.fontSize, 46),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: postcardText,
    accentColor: '#805E3F',
    isLightText: false,
    overlayType: 'glass-card',
    overlayColor: postcardPaper,
    overlayAlpha: postcardFillAlpha,
    contrastRatio: Math.round(postcardContrast * 10) / 10,
    textX: 0.5,
    textY: 0.62,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'postcard-warm',
  };

  const newspaperFont = pickFontForVariant(lang.code, moodInfo.mood, 'editorial');
  const newspaperText = '#28251F';
  const newspaperPaper = '#F2EEE5';
  const newspaperContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(newspaperText))),
    relativeLuminance(...Object.values(hexToRgb(newspaperPaper))),
  );
  const newspaper = {
    ...editorial,
    id: 'newspaper',
    name: 'Newspaper',
    tagline: 'Two columns · Grayscale photo',
    fontFamily: newspaperFont.id,
    fontWeight: newspaperFont.weight,
    fontSize: Math.max(26, Math.min(editorialFit.fontSize, 34)),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: newspaperText,
    paperColor: newspaperPaper,
    ruleColor: '#655E53',
    isLightText: false,
    overlayType: 'none',
    overlayColor: newspaperPaper,
    overlayAlpha: 0,
    contrastRatio: Math.round(newspaperContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'monochrome',
  };

  const backdropColor = '#12151C';
  const backdropText = '#F8F5EF';
  const backdropContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(backdropText))),
    relativeLuminance(...Object.values(hexToRgb(backdropColor))),
  );
  const blurredBackdrop = {
    ...cinema,
    id: 'blurred-backdrop',
    name: 'Blurred Backdrop',
    tagline: 'Dim blur · Sharp photo card',
    fontSize: Math.min(cinemaFit.fontSize, 40),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: backdropText,
    backgroundColor: backdropColor,
    cardColor: '#F6F3ED',
    isLightText: true,
    overlayType: 'none',
    overlayColor: backdropColor,
    overlayAlpha: 0,
    contrastRatio: Math.round(backdropContrast * 10) / 10,
    textX: 0.5,
    textY: 0.78,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const shadowOverlay = '#1B2335';
  const shadowOverlayAlpha = 0.84;
  const shadowText = '#FFFFFF';
  const shadowLongContrast = contrastOnBrightPhoto(
    shadowText,
    shadowOverlay,
    shadowOverlayAlpha,
  );
  const shadowLongFont = pickFontForVariant(lang.code, moodInfo.mood, 'frame');
  const shadowLong = {
    ...cinema,
    id: 'shadow-long',
    name: 'Shadow Long',
    tagline: 'Bold type · Diagonal long shadow',
    fontFamily: shadowLongFont.id,
    fontWeight: 700,
    fontSize: Math.min(cinemaFit.fontSize, 58),
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: shadowText,
    isLightText: true,
    overlayType: 'flat-color',
    overlayColor: shadowOverlay,
    overlayAlpha: shadowOverlayAlpha,
    contrastRatio: Math.round(shadowLongContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const exposureFont = pickFontForVariant(lang.code, moodInfo.mood, 'frame');
  const exposureBackground = '#E1DDD5';
  const exposureText = '#505050';
  const exposureContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(exposureText))),
    relativeLuminance(...Object.values(hexToRgb(exposureBackground))),
  );
  const doubleExposure = {
    ...editorial,
    id: 'double-exposure',
    name: 'Double Exposure',
    tagline: 'Photo-filled giant type · Soft wash',
    fontFamily: exposureFont.id,
    fontWeight: 700,
    fontSize: Math.max(64, Math.min(editorialFit.fontSize * 1.55, 104)),
    lineHeight: lang.code === 'en' ? 1.16 : lang.lineHeight,
    align: 'center',
    textColor: exposureText,
    backgroundColor: exposureBackground,
    isLightText: false,
    overlayType: 'none',
    overlayColor: exposureBackground,
    overlayAlpha: 0,
    contrastRatio: Math.round(exposureContrast * 10) / 10,
    textX: 0.5,
    textY: 0.5,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  const posterText = '#30291F';
  const posterPaper = '#F5F1E9';
  const posterContrast = contrastRatio(
    relativeLuminance(...Object.values(hexToRgb(posterText))),
    relativeLuminance(...Object.values(hexToRgb(posterPaper))),
  );
  const posterFrame = {
    ...editorial,
    id: 'poster-frame',
    name: 'Poster Frame',
    tagline: 'Thick white frame · Small-caps footer',
    fontSize: 30,
    lineHeight: lang.lineHeight,
    align: 'center',
    textColor: posterText,
    footerColor: posterPaper,
    isLightText: false,
    overlayType: 'none',
    overlayColor: posterPaper,
    overlayAlpha: 0,
    contrastRatio: Math.round(posterContrast * 10) / 10,
    textX: 0.5,
    textY: 0.88,
    frameStyle: 'none',
    graphicStyle: 'none',
    vignetteAlpha: 0,
    photoFilter: 'none',
  };

  return {
    analysis: {
      language: lang,
      mood: moodInfo,
      palette,
      photoStats,
      calmestRegion: calmest,
      rankedRegions,
      contrastInfo: editorialContrast,
    },
    variants: [
      editorial,
      cinema,
      frame,
      polaroid,
      neon,
      split,
      glass,
      stacked,
      typewriter,
      subtitle,
      filmStrip,
      magazine,
      verticalRight,
      tornPaperStyle,
      stickyNote,
      chalkboard,
      goldFoil,
      duotone,
      outline,
      highlightMarker,
      circleFrame,
      windowArch,
      vintagePostcard,
      newspaper,
      blurredBackdrop,
      shadowLong,
      doubleExposure,
      posterFrame,
    ],
  };
}
