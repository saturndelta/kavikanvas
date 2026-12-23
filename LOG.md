# Verification log

## 2026-12-23 — `main` mood-ranked style gallery

- `node --test tests/engine.test.js` — 11 passed, 0 failed.
- `node --check js/app.js && node --check js/renderer.js && node --check js/config.js && node --check sw.js && node --check tests/engine.test.js && git diff --check` — passed.
- Browser validation at `http://10.126.10.231:8778/`: all 28 cards loaded with 120×150 canvases; only 6 thumbnails rendered initially and 10 after scrolling; Shuffle changed the selected style; a mocked Worker `hope` response put Editorial Calm, Poetic Frame, and Split Screen first with exactly 3 Suggested labels; only poem text was sent. Worker fallback showed random styles without labels. Hindi, Urdu RTL, and Gujarati directions were correct; PNG export reported 1080 × 1350.

## 2026-12-23 — `main` newspaper, backdrop, and poster styles

- `node --test tests/engine.test.js` — 10 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && node --check sw.js && node --check tests/engine.test.js && git diff --check` — passed.
- Renderer tests exercised all 28 styles in English, Hindi, Urdu RTL, and Gujarati; newspaper columns, blurred card, long shadow, photo-in-type mask, and poster frame were verified.

## 2026-12-23 — `main` outlined, masked, and postcard styles

- `node --test tests/engine.test.js` — 10 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && node --check sw.js && git diff --check` — passed.
- Renderer tests exercised all 23 styles in English, Hindi, Urdu RTL, and Gujarati; outline shaping, marker bars, circular/arched photo clipping, postcard frame, and AA contrast were verified.

## 2026-12-23 — `main` paper, chalk, and color treatments

- `node --test tests/engine.test.js` — 10 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && node --check sw.js && git diff --check` — passed.
- Renderer tests exercised all 18 styles in English, Hindi, Urdu RTL, and Gujarati; the five new layouts/effects and reported AA contrast were verified.

## 2026-12-23 — `main` typography and film styles

- `node --test tests/engine.test.js` — 10 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && node --check sw.js && git diff --check` — passed.
- Renderer tests verified all 13 styles render English, Hindi, Urdu RTL, and Gujarati, including monospaced text, subtitle bars, film grain, magazine hierarchy, and vertical rotation.

## 2026-12-23 — `main` additional style layouts

- `node --test tests/engine.test.js` — 10 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && node --check sw.js && git diff --check` — passed.
- Renderer tests verified all 8 styles render English, Hindi, Urdu RTL, and Gujarati; unique layouts, photo/text regions, glow, blur, and stacked words are covered.

## 2026-12-23 — `main` text style registry

- `node --test tests/engine.test.js` — 9 passed, 0 failed.
- `node --check js/renderer.js && node --check js/engine.js && node --check js/app.js && git diff --check` — passed.
- `renderPost` mock-canvas test — all 3 registry styles rendered with complete shaped lines.

## 2026-12-22 — `main`

- `node --test tests/engine.test.js` — 8 passed, 0 failed.
- `node --check js/app.js && node --check js/engine.js && node --check js/renderer.js && node --check sw.js` — passed.
- `git diff --check` — passed.
- `curl --fail --silent --show-error --head http://127.0.0.1:8080/` — HTTP 200 OK.
- `curl --fail --silent --show-error --output /dev/null --write-out 'HEIC decoder HTTP %{http_code}, %{size_download} bytes\n' http://127.0.0.1:8080/vendor/heic2any.min.js` — HTTP 200, 1,351,840 bytes.
- Live Pages deployment run `51075936939` — success.
- Live browser checks — six styles rendered; high-contrast selection reported 14.5:1; two-pointer gestures synchronized text size to 72px and photo zoom to 1.6×.
- Live HEIC fixture upload — staged loading messages appeared, photo converted locally, decoder cached in `kavikanvas-v5`, and no page errors occurred.

## 2026-12-22 — `main` mobile layout refinement

- `node --test tests/engine.test.js` — 8 passed, 0 failed.
- `node --check js/app.js && node --check js/engine.js && node --check js/renderer.js && node --check sw.js` — passed.
- `git diff --check` — passed.
- Mobile browser validation at 390 CSS px — document width 390 px (no horizontal overflow); stage stayed sticky at 8 px while fine-tuning controls were in view.
- Mobile layout Pages deployment run `51077776757` — success.
