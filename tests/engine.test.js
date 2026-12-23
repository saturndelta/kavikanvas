/**
 * PoemPost Unit Tests (Phase 1)
 * Run with: node --test tests/engine.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  relativeLuminance,
  contrastRatio,
  detectLanguage,
  detectMood,
  extractDominantColors,
  findCalmestRegions,
  solveContrastAndOverlay,
  wrapPoemLines,
  generateDesignVariants,
} from '../js/engine.js';
import { renderPost, STYLES } from '../js/renderer.js';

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

test('generateDesignVariants produces 28 distinct, accessible variants for all scripts', () => {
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
    assert.equal(variants.length, 28);
    assert.deepEqual(
      variants.map((v) => v.id),
      [
        'editorial', 'cinema', 'frame', 'polaroid', 'neon', 'split', 'glass', 'stacked',
        'typewriter', 'subtitle', 'film-strip', 'magazine', 'vertical-right',
        'torn-paper', 'sticky-note', 'chalkboard', 'gold-foil', 'duotone',
        'outline', 'highlight-marker', 'circle-frame', 'window-arch', 'vintage-postcard',
        'newspaper', 'blurred-backdrop', 'shadow-long', 'double-exposure', 'poster-frame',
      ],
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
  }
});

test('new style configs use distinct layouts and effects', () => {
  const addedStyles = STYLES.slice(23);
  assert.equal(new Set(addedStyles.map((style) => style.layout)).size, 5);
  assert.equal(new Set(addedStyles.map((style) => style.effects[0])).size, 5);
});

test('every registered style has two or three supported gallery moods', () => {
  const moods = new Set(['romantic', 'sad', 'calm', 'hopeful', 'bold', 'nostalgic', 'dark', 'playful']);
  assert.ok(STYLES.every((style) => (
    Array.isArray(style.moods)
    && style.moods.length >= 2
    && style.moods.length <= 3
    && style.moods.every((mood) => moods.has(mood))
  )));
});

test('renderPost preserves shaped lines across all styles and supported scripts', () => {
  const width = 64;
  const height = 80;
  const rgba = makeTopCalmBuffer(width, height);
  const samples = [
    'Soft light falls on open pages',
    'ख़ामोश शाम की दहलीज़ पर',
    'چاند کی ایک سطر',
    'તારી એક મીઠી યાદ દીવા જેમ',
  ];
  const renderedText = [];
  const drawImages = [];
  const assignments = [];
  const fillRects = [];
  const translations = [];
  const rotations = [];
  const duotonePixels = [];
  const arcs = [];
  const fills = [];
  const strokeRects = [];
  const strokeCalls = [];
  const dashPatterns = [];
  const outlinedText = [];
  const exposureText = [];
  const compositeOperations = [];
  let activeFont = '';
  let clipCount = 0;
  const noop = () => {};
  const gradient = { addColorStop: noop };
  const ctx = new Proxy({
    save: noop,
    restore: noop,
    clearRect: noop,
    scale: noop,
    fillRect: (...args) => fillRects.push(args),
    drawImage: (...args) => drawImages.push(args),
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    closePath: noop,
    fill: () => fills.push(ctx.fillStyle),
    stroke: () => strokeCalls.push(true),
    strokeRect: (...args) => strokeRects.push(args),
    setLineDash: (pattern) => dashPatterns.push(pattern),
    quadraticCurveTo: noop,
    clip: () => { clipCount += 1; },
    translate: (...args) => translations.push(args),
    rotate: (angle) => rotations.push(angle),
    arc: (...args) => arcs.push(args),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: (text) => ({ width: text.length * 8 }),
    fillText: (text, x, y) => renderedText.push([text, x, y, activeFont]),
    strokeText: (text, x, y) => outlinedText.push([text, x, y, activeFont]),
  }, {
    set(target, key, value) {
      target[key] = value;
      if (key === 'font') activeFont = value;
      assignments.push([key, value]);
      return true;
    },
  });
  const canvas = { width: 270, height: 338, getContext: () => ctx };
  const image = { width: 640, height: 480 };

  for (const poem of samples) {
    const { variants } = generateDesignVariants({ poemText: poem, rgba, width, height });
    assert.deepEqual(variants.map((style) => style.id), STYLES.map((style) => style.id));
    for (const style of variants) {
      const before = renderedText.length;
      const beforeImages = drawImages.length;
      const beforeAssignments = assignments.length;
      const beforeFillRects = fillRects.length;
      const beforeTranslations = translations.length;
      const beforeRotations = rotations.length;
      const beforeClips = clipCount;
      const beforeArcs = arcs.length;
      const beforeFills = fills.length;
      const beforeOutlinedText = outlinedText.length;
      const beforeStrokeRects = strokeRects.length;
      const beforeDashPatterns = dashPatterns.length;
      const beforeExposureText = exposureText.length;
      const previousDocument = globalThis.document;
      if (style.id === 'duotone') {
        globalThis.document = {
          createElement: () => ({
            getContext: () => ({
              save: noop,
              restore: noop,
              drawImage: noop,
              getImageData: () => ({ data: new Uint8ClampedArray([128, 128, 128, 255]) }),
              putImageData: (pixels) => duotonePixels.push(Array.from(pixels.data)),
            }),
          }),
        };
      } else if (style.id === 'double-exposure') {
        const maskContext = {
          save: noop,
          restore: noop,
          drawImage: noop,
          fillText: (text, x, y) => exposureText.push([text, x, y, maskContext.font]),
        };
        Object.defineProperty(maskContext, 'globalCompositeOperation', {
          set(value) { compositeOperations.push(value); },
        });
        globalThis.document = {
          createElement: () => ({
            getContext: () => maskContext,
          }),
        };
      }
      try {
        renderPost(canvas, { image, poemText: poem, style });
      } finally {
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
      }
      const textDraws = renderedText.slice(before);
      const expectedLines = style.id === 'stacked' ? (poem.match(/\S+/gu) || []) : [poem];
      const poemDraws = style.id === 'outline'
        ? outlinedText.slice(beforeOutlinedText)
        : style.id === 'double-exposure'
          ? exposureText.slice(beforeExposureText)
          : textDraws;
      for (const line of expectedLines) {
        assert.equal(poemDraws.filter(([text]) => text === line).length, 1, `${style.id}: ${line}`);
      }

      if (style.id === 'polaroid') {
        const [photoDraw] = drawImages.slice(beforeImages);
        const poemDraw = textDraws.find(([text]) => text === poem);
        assert.ok(photoDraw[5] > 0 && photoDraw[6] > 0);
        assert.ok(poemDraw[2] > photoDraw[6] + photoDraw[8]);
      } else if (style.id === 'split') {
        const [photoDraw] = drawImages.slice(beforeImages);
        assert.equal(photoDraw[7], 540);
        assert.equal(photoDraw[5], style.dir === 'rtl' ? 540 : 0);
      } else if (style.id === 'neon') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'shadowBlur' && value === 36));
      } else if (style.id === 'glass') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'filter' && value === 'blur(20px)'));
        assert.ok(clipCount > beforeClips);
      } else if (style.id === 'torn-paper') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'shadowBlur' && value === 26));
      } else if (style.id === 'typewriter') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'font' && value.includes('monospace')));
      } else if (style.id === 'sticky-note') {
        assert.ok(rotations.length > beforeRotations);
        assert.ok(textDraws.some(([, , , font]) => font.includes(style.fontFamily)));
      } else if (style.id === 'chalkboard') {
        assert.ok(fillRects.length - beforeFillRects >= 150);
        assert.ok(textDraws.some(([, , , font]) => font.includes(style.fontFamily)));
      } else if (style.id === 'subtitle') {
        const bars = fillRects.slice(beforeFillRects);
        assert.ok(bars.some(([, y, , h]) => y === 0 && h > 0));
        assert.ok(bars.some(([, y, , h]) => y > 0 && h > 0));
        assert.ok(textDraws.some(([, , , font]) => font.includes('italic')));
      } else if (style.id === 'film-strip') {
        assert.ok(fillRects.length - beforeFillRects >= 720);
      } else if (style.id === 'magazine') {
        const masthead = textDraws.find(([text]) => text === 'KAVIKANVAS');
        const poemDraw = textDraws.find(([text]) => text === poem);
        assert.ok(masthead);
        assert.ok(Number.parseFloat(poemDraw[3].match(/(\d+(?:\.\d+)?)px/)?.[1]) > style.fontSize);
      } else if (style.id === 'vertical-right') {
        assert.ok(translations.length > beforeTranslations);
        assert.ok(rotations.length > beforeRotations);
      } else if (style.id === 'gold-foil') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'fillStyle' && value === gradient));
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'fillStyle' && typeof value === 'string' && value.startsWith('rgba(11, 9, 16')));
      } else if (style.id === 'duotone') {
        assert.ok(duotonePixels.length > 0);
        assert.notDeepEqual(duotonePixels.at(-1), [128, 128, 128, 255]);
      } else if (style.id === 'outline') {
        assert.equal(textDraws.filter(([text]) => text === poem).length, 0);
        assert.ok(outlinedText.slice(beforeOutlinedText).some(([text]) => text === poem));
      } else if (style.id === 'highlight-marker') {
        assert.ok(fills.slice(beforeFills).includes(style.markerColor));
      } else if (style.id === 'circle-frame') {
        assert.ok(arcs.length > beforeArcs);
        assert.ok(clipCount > beforeClips);
      } else if (style.id === 'window-arch') {
        assert.ok(arcs.length > beforeArcs);
        assert.ok(clipCount > beforeClips);
      } else if (style.id === 'vintage-postcard') {
        assert.ok(strokeRects.length - beforeStrokeRects >= 3);
        assert.ok(dashPatterns.slice(beforeDashPatterns).some((pattern) => pattern.length > 0));
        assert.ok(fillRects.length - beforeFillRects >= 2);
      } else if (style.id === 'newspaper') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'filter' && value === 'grayscale(1)'));
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'fillStyle' && value === style.paperColor));
      } else if (style.id === 'blurred-backdrop') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'filter' && value.includes('blur(32px)')));
        assert.ok(strokeCalls.length > 0);
      } else if (style.id === 'shadow-long') {
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'shadowOffsetX' && value === 38));
        assert.ok(assignments.slice(beforeAssignments).some(([key, value]) => key === 'shadowOffsetY' && value === 44));
      } else if (style.id === 'double-exposure') {
        assert.ok(compositeOperations.includes('source-in'));
        assert.ok(exposureText.slice(beforeExposureText).some(([text]) => text === poem));
      } else if (style.id === 'poster-frame') {
        assert.ok(strokeRects.length - beforeStrokeRects >= 1);
        assert.ok(textDraws.some(([, , , font]) => font.includes('small-caps')));
      }
    }
  }

  const newspaperPoem = [
    'The Rain Gazette',
    'Each bright morning opens the street',
    'A small boat crosses the river',
    'Letters drift beneath our windows',
    'The last lamp glows in the square',
  ].join('\n');
  const newspaperStyle = generateDesignVariants({
    poemText: newspaperPoem,
    rgba,
    width,
    height,
  }).variants.find((style) => style.id === 'newspaper');
  const beforeNewspaper = renderedText.length;
  renderPost(canvas, { image, poemText: newspaperPoem, style: newspaperStyle });
  const newspaperDraws = renderedText.slice(beforeNewspaper);
  const bodyDraws = newspaperDraws.filter(([text]) => text !== 'The Rain Gazette');
  assert.equal(newspaperDraws.filter(([text]) => text === 'The Rain Gazette').length, 1);
  assert.equal(bodyDraws.length, 4);
  assert.ok(bodyDraws.some(([, x]) => x < 400));
  assert.ok(bodyDraws.some(([, x]) => x > 500));
});
