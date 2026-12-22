/**
 * PoemPost AI Worker Client Unit Tests (Phase 2)
 * Run with: node --test poempost/tests/ai.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeWorkerUrl,
  buildAnalyzeEndpoint,
  validateWorkerResponse,
  analyzePoemWithWorker,
} from '../js/ai.js';

const VALID_PAYLOAD = {
  mood: 'night',
  theme: 'Lantern in Silence',
  language: 'en',
  fontSuggestion: {
    family: 'Playfair Display',
    reason: 'Classic serif suits reflective nocturnal lines.',
  },
  palette: {
    text: '#FAF6EE',
    accent: '#E6BC86',
    background: '#141729',
    colors: ['#141729', '#32385C', '#E6BC86', '#FAF6EE'],
  },
  caption: 'A soft lantern waiting to be lit.',
  hashtags: ['#MidnightPoetry', '#LanternLight', '#PoemPost'],
  source: 'gemini',
  fallback: false,
};

test('normalizeWorkerUrl allows https and local dev http only', () => {
  assert.equal(normalizeWorkerUrl('https://poempost-worker.example.workers.dev/'), 'https://poempost-worker.example.workers.dev');
  assert.equal(normalizeWorkerUrl('http://127.0.0.1:8787/'), 'http://127.0.0.1:8787');
  assert.equal(normalizeWorkerUrl('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(normalizeWorkerUrl('http://192.168.0.129:8787'), 'http://192.168.0.129:8787');
  assert.equal(normalizeWorkerUrl('http://insecure.example.com'), '');
  assert.equal(normalizeWorkerUrl('not a url'), '');
  assert.equal(buildAnalyzeEndpoint('https://poempost-worker.example.workers.dev/'), 'https://poempost-worker.example.workers.dev/analyze');
  assert.equal(buildAnalyzeEndpoint('https://poempost-worker.example.workers.dev/analyze'), 'https://poempost-worker.example.workers.dev/analyze');
});

test('validateWorkerResponse accepts valid data and rejects malformed payloads', () => {
  const valid = validateWorkerResponse(VALID_PAYLOAD);
  assert.ok(valid);
  assert.equal(valid.mood, 'night');
  assert.equal(valid.fontSuggestion.family, 'Playfair Display');
  assert.equal(valid.fallback, false);

  assert.equal(validateWorkerResponse(null), null);
  assert.equal(validateWorkerResponse({ mood: 'unknown', language: 'en' }), null);
  assert.equal(validateWorkerResponse({ ...VALID_PAYLOAD, palette: { text: 'red', accent: '#FFF', background: '#000' } }), null);
});

test('analyzePoemWithWorker sends only poem and signature (never photo data)', async () => {
  let capturedBody = null;
  const mockFetch = async (_url, init) => {
    capturedBody = JSON.parse(init.body);
    return new Response(JSON.stringify(VALID_PAYLOAD), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await analyzePoemWithWorker({
    poemText: 'A soft lantern waiting to be lit.',
    signature: '— Poet',
    workerUrl: 'https://poempost-worker.example.workers.dev',
    fetchImpl: mockFetch,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(capturedBody).sort(), ['poem', 'signature']);
  assert.equal(result.data.source, 'gemini');
});

test('analyzePoemWithWorker handles missing URL, network error, HTTP error, and timeout gracefully', async () => {
  const missing = await analyzePoemWithWorker({ poemText: 'Hello', workerUrl: '' });
  assert.equal(missing.ok, false);

  const netErr = await analyzePoemWithWorker({
    poemText: 'Hello',
    workerUrl: 'https://poempost-worker.example.workers.dev',
    fetchImpl: async () => { throw new TypeError('Failed to fetch'); },
  });
  assert.equal(netErr.ok, false);

  const httpErr = await analyzePoemWithWorker({
    poemText: 'Hello',
    workerUrl: 'https://poempost-worker.example.workers.dev',
    fetchImpl: async () => new Response('boom', { status: 502 }),
  });
  assert.equal(httpErr.ok, false);

  const badJson = await analyzePoemWithWorker({
    poemText: 'Hello',
    workerUrl: 'https://poempost-worker.example.workers.dev',
    fetchImpl: async () => new Response(JSON.stringify({ garbage: true }), { status: 200 }),
  });
  assert.equal(badJson.ok, false);

  const timeoutErr = await analyzePoemWithWorker({
    poemText: 'Hello',
    workerUrl: 'https://poempost-worker.example.workers.dev',
    timeoutMs: 15,
    fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    }),
  });
  assert.equal(timeoutErr.ok, false);
  assert.match(timeoutErr.error, /timed out/i);
});
