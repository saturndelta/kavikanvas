/**
 * PoemPost AI Worker Client (Phase 2)
 * -----------------------------------
 * Optional, strictly opt-in adapter for calling the PoemPost Cloudflare Worker.
 * - Never sends photos off-device — only poem text (and optional signature).
 * - Never stores or sends API keys from client code.
 * - Validates every response strictly so malformed payloads fail safely.
 *
 * Pure enough to run in both the browser and Node unit tests (`node --test`).
 */

import {
  AI_WORKER_URL,
  AI_REQUEST_TIMEOUT_MS,
  FONTS,
  LANGUAGES,
  MOOD_LABELS,
} from './config.js';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/**
 * Validates and normalizes the Worker base URL (removes trailing slashes).
 * Allows https:// anywhere and http:// only for local dev (localhost / 127.0.0.1 / LAN IP).
 */
export function normalizeWorkerUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalHost = (
    host === 'localhost'
    || host === '127.0.0.1'
    || host.startsWith('192.168.')
    || host.startsWith('10.')
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    return '';
  }

  return parsed.href.replace(/\/+$/, '');
}

/**
 * Builds the POST /analyze endpoint URL from a validated base URL.
 */
export function buildAnalyzeEndpoint(baseUrl) {
  const clean = normalizeWorkerUrl(baseUrl);
  if (!clean) return '';
  return clean.endsWith('/analyze') ? clean : `${clean}/analyze`;
}

/**
 * Strictly validates the JSON payload returned by the Worker.
 * Returns normalized object or null if required fields are invalid.
 */
export function validateWorkerResponse(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;

  const mood = typeof payload.mood === 'string' && payload.mood in MOOD_LABELS
    ? payload.mood
    : null;
  const language = typeof payload.language === 'string' && payload.language in LANGUAGES
    ? payload.language
    : null;
  const theme = typeof payload.theme === 'string' ? payload.theme.trim().slice(0, 80) : '';
  const caption = typeof payload.caption === 'string' ? payload.caption.trim().slice(0, 280) : '';

  if (!mood || !language || !theme || !caption) return null;

  const allowedFonts = FONTS.filter((f) => f.lang === language).map((f) => f.id);
  const rawFont = typeof payload.fontSuggestion === 'string'
    ? payload.fontSuggestion
    : payload.fontSuggestion?.family;
  const fontFamily = allowedFonts.find((f) => f.toLowerCase() === String(rawFont || '').trim().toLowerCase())
    || LANGUAGES[language].defaultFont;
  const fontReason = typeof payload.fontSuggestion === 'object' && typeof payload.fontSuggestion?.reason === 'string'
    ? payload.fontSuggestion.reason.trim().slice(0, 180)
    : '';

  const rawPalette = payload.palette && typeof payload.palette === 'object' ? payload.palette : null;
  if (!rawPalette) return null;
  const textHex = HEX_RE.test(String(rawPalette.text || '')) ? rawPalette.text.toUpperCase() : null;
  const accentHex = HEX_RE.test(String(rawPalette.accent || '')) ? rawPalette.accent.toUpperCase() : null;
  const bgHex = HEX_RE.test(String(rawPalette.background || '')) ? rawPalette.background.toUpperCase() : null;
  if (!textHex || !accentHex || !bgHex) return null;

  const colors = Array.isArray(rawPalette.colors)
    ? [...new Set(rawPalette.colors.filter((c) => HEX_RE.test(String(c || ''))).map((c) => c.toUpperCase()))].slice(0, 5)
    : [];

  const hashtags = Array.isArray(payload.hashtags)
    ? payload.hashtags
      .filter((t) => typeof t === 'string')
      .map((t) => t.trim())
      .filter((t) => t.startsWith('#') && !/\s/.test(t))
      .slice(0, 6)
    : [];

  return {
    mood,
    moodLabel: MOOD_LABELS[mood],
    theme,
    language,
    fontSuggestion: { family: fontFamily, reason: fontReason },
    palette: {
      text: textHex,
      accent: accentHex,
      background: bgHex,
      colors: colors.length >= 2 ? colors : [bgHex, accentHex, textHex],
    },
    caption,
    hashtags,
    source: payload.source === 'gemini' ? 'gemini' : 'fallback',
    fallback: Boolean(payload.fallback),
    warning: typeof payload.warning === 'string' ? payload.warning.trim().slice(0, 160) : '',
  };
}

/**
 * Sends poem text (never photos) to the configured Cloudflare Worker.
 */
export async function analyzePoemWithWorker({
  poemText,
  signature = '',
  workerUrl = AI_WORKER_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = AI_REQUEST_TIMEOUT_MS,
}) {
  const poem = String(poemText || '').trim();
  if (!poem) {
    return { ok: false, error: 'Add a poem before asking AI for suggestions.' };
  }

  const endpoint = buildAnalyzeEndpoint(workerUrl);
  if (!endpoint) {
    return { ok: false, error: 'Set a valid HTTPS Worker URL in AI settings first.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        poem,
        signature: String(signature || '').trim(),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, error: `Worker returned HTTP ${response.status}. Using offline design.` };
    }

    const raw = await response.json();
    const validated = validateWorkerResponse(raw);
    if (!validated) {
      return { ok: false, error: 'Worker returned unexpected JSON. Using offline design.' };
    }

    return { ok: true, data: validated };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { ok: false, error: 'AI request timed out. Using offline design.' };
    }
    return { ok: false, error: 'Could not reach AI Worker. Using offline design.' };
  } finally {
    clearTimeout(timer);
  }
}
