/**
 * PoemPost Unit Tests (Phase 1)
 * Run with: node --test tests/engine.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  relativeLuminance,
  contrastRatio,
  blendRgb,
  hexToRgb,
  detectLanguage,
  detectMood,
  extractDominantColors,
  findCalmestRegions,
  solveContrastAndOverlay,
  wrapPoemLines,
  generateDesignVariants,
} from '../js/engine.js';

// Helper to build a synthetic RGBA buffer
function makeSolidBuffer(width, height, r, g, b) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

// Half calm dark sky on top, high-frequency checkerboard noise on bottom
function makeTopCalmBuffer(width, height) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (y < height * 0.48) {
        buf[i] = 22;
        buf[i + 1] = 26;
        buf[i + 2] = 44;
      } else {
        const bright = (x + y) % 2 === 0;
        const v = bright ? 245 : 20;
        buf[i] = v;
        buf[i + 1] = v;
        buf[i + 2] = v;
      }
      buf[i + 3] = 255;
    }
  }
  return buf;
}

test('WCAG contrast math matches known benchmarks', () => {
  const black = relativeLuminance(0, 0, 0);
  const white = relativeLuminance(255, 255, 255);
  assert.ok(Math.abs(contrastRatio(black, white) - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio(white, white) - 1) < 0.01);
});

test('detectLanguage recognizes English, Hindi, Urdu (RTL), and Gujarati', () => {
  const en = detectLanguage('Beneath the quiet lantern sky');
  assert.equal(en.code, 'en');
  assert.equal(en.dir, 'ltr');

  const hi = detectLanguage('ख़ामोश शाम की दहलीज़ पर कुछ अल्फ़ाज़ ठहर गए');
  assert.equal(hi.code, 'hi');
  assert.equal(hi.dir, 'ltr');

  const ur = detectLanguage('ہم نے ہر شام چراغوں کی طرح جلتے دیکھا');
  assert.equal(ur.code, 'ur');
  assert.equal(ur.dir, 'rtl');

  const gu = detectLanguage('સાંજના આછા અજવાળે મનના એકાંત ખૂણે');
  assert.equal(gu.code, 'gu');
  assert.equal(gu.dir, 'ltr');
});

test('detectMood combines poem keywords and photo tone', () => {
  assert.equal(detectMood('rain and lonely tears in silent goodbye').mood, 'melancholy');
  assert.equal(detectMood('चाँद और रात के सितारे').mood, 'night');
  assert.equal(detectMood('محبت اور دل کی یاد').mood, 'love');
  assert.equal(detectMood('સવારની આશા અને પ્રકાશ').mood, 'hope');
  assert.equal(detectMood('Neutral line with no clues', { avgLum: 0.12, warmth: -0.02, avgSat: 0.2 }).mood, 'night');
});

test('extractDominantColors identifies dominant hues cleanly', () => {
  const w = 40;
  const h = 40;
  const buf = makeSolidBuffer(w, h, 30, 60, 120);
  const { palette, photoStats } = extractDominantColors(buf, w, h, 4);
  assert.ok(palette.length >= 1);
  assert.equal(palette[0].hex, '#1e3c78');
  assert.ok(photoStats.warmth < 0); // blue-dominant is cool
});

test('findCalmestRegions chooses calm top half over noisy bottom half', () => {
  const w = 64;
  const h = 80;
  const buf = makeTopCalmBuffer(w, h);
  const ranked = findCalmestRegions(buf, w, h);
  assert.ok(ranked[0].id.startsWith('top'), `Expected top region, got ${ranked[0].id}`);
});

test('solveContrastAndOverlay skips overlay when photo is already AA legible', () => {
  const w = 32;
  const h = 32;
  const darkStats = { avgRgb: { r: 16, g: 18, b: 24 }, avgLum: 0.01, p15: 0.008, p85: 0.015, spread: 0.007 };
  const solvedDark = solveContrastAndOverlay(darkStats, [], 4.5);
  assert.equal(solvedDark.isLightText, true);
  assert.equal(solvedDark.neededOverlay, false);
  assert.equal(solvedDark.overlayAlpha, 0);
  assert.ok(solvedDark.worstContrast >= 4.5);

  // Mid-grey chaotic region needs an overlay to meet AA
  const busyStats = { avgRgb: { r: 128, g: 128, b: 128 }, avgLum: 0.22, p15: 0.02, p85: 0.85, spread: 0.83 };
  const solvedBusy = solveContrastAndOverlay(busyStats, [], 4.5);
  assert.equal(solvedBusy.neededOverlay, true);
  assert.ok(solvedBusy.overlayAlpha > 0 && solvedBusy.overlayAlpha <= 0.88);
  assert.ok(solvedBusy.worstContrast >= 4.49);
});

test('wrapPoemLines preserves intentional newlines and stanza breaks', () => {
  const poem = 'Line one\nLine two is quite long and should wrap nicely\n\nStanza two';
  const measure = (s) => s.length * 10;
  const lines = wrapPoemLines(poem, measure, 220);
  assert.equal(lines[0], 'Line one');
  assert.ok(lines.includes(''));
  assert.equal(lines[lines.length - 1], 'Stanza two');
  assert.ok(lines.every((l) => measure(l) <= 220));
});

test('generateDesignVariants produces 6 distinct, accessible variants for all scripts', () => {
  const w = 64;
  const h = 80;
  const buf = makeTopCalmBuffer(w, h);
  const samples = [
    { text: 'Soft light falls on open pages', expectedDir: 'ltr', expectedLang: 'en' },
    { text: 'ख़ामोश शाम की दहलीज़ पर', expectedDir: 'ltr', expectedLang: 'hi' },
    { text: 'چاند کو شب کے کنارے سے اترتے دیکھا', expectedDir: 'rtl', expectedLang: 'ur' },
    { text: 'તારી એક મીઠી યાદ દીવા જેમ', expectedDir: 'ltr', expectedLang: 'gu' },
  ];

  for (const s of samples) {
    const { analysis, variants } = generateDesignVariants({
      poemText: s.text,
      signature: '— Poet',
      rgba: buf,
      width: w,
      height: h,
    });
    assert.equal(analysis.language.code, s.expectedLang);
    assert.equal(analysis.language.dir, s.expectedDir);
    assert.equal(variants.length, 6);
    assert.deepEqual(
      variants.map((v) => v.id),
      ['editorial', 'cinema', 'frame', 'high-contrast', 'warm-film', 'monochrome'],
    );
    for (const v of variants) {
      assert.equal(v.dir, s.expectedDir);
      assert.ok(v.contrastRatio >= 4.5, `${v.id} contrast too low: ${v.contrastRatio}`);
      assert.ok(v.fontFamily.length > 0);
      assert.ok(v.fontSize >= 26);
    }
    // Check that the variants actually differ visually
    assert.notEqual(variants[0].overlayType, variants[2].overlayType);
    assert.notEqual(variants[0].fontFamily, variants[1].fontFamily);
    assert.equal(variants[4].photoFilter, 'warm-film');
    assert.equal(variants[5].photoFilter, 'monochrome');

    const highContrast = variants[3];
    const worstCaseBackground = blendRgb(
      hexToRgb(highContrast.overlayColor),
      { r: 255, g: 255, b: 255 },
      highContrast.overlayAlpha,
    );
    const measuredContrast = contrastRatio(
      relativeLuminance(...Object.values(hexToRgb(highContrast.textColor))),
      relativeLuminance(worstCaseBackground.r, worstCaseBackground.g, worstCaseBackground.b),
    );
    assert.ok(Math.abs(highContrast.contrastRatio - measuredContrast) < 0.1);
  }
});
