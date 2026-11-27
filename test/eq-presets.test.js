'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  EQ_BANDS,
  MIN_DB,
  MAX_DB,
  clampDb,
  normalizeGains,
  getPreset,
  listPresets
} = require('../src/shared/eq-presets');

test('defines classic 10-band Winamp equalizer frequencies in ascending order', () => {
  assert.equal(EQ_BANDS.length, 10);
  for (let i = 1; i < EQ_BANDS.length; i++) {
    assert.ok(EQ_BANDS[i].hz > EQ_BANDS[i - 1].hz);
  }
  assert.equal(EQ_BANDS[0].hz, 60);
  assert.equal(EQ_BANDS[9].hz, 16000);
});

test('clampDb clamps extreme, NaN, and decimal inputs safely', () => {
  assert.equal(clampDb(25), MAX_DB);
  assert.equal(clampDb(-99), MIN_DB);
  assert.equal(clampDb('not-a-number'), 0);
  assert.equal(clampDb(Infinity), 0);
  assert.equal(clampDb(3.46), 3.5);
  assert.equal(clampDb(-0.04), 0);
});

test('normalizeGains handles short, long, and invalid arrays', () => {
  assert.deepEqual(normalizeGains(null), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(normalizeGains([20, -20, 4.5]), [12, -12, 4.5, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(normalizeGains(new Array(25).fill(5)).length, 10);
});

test('presets return cloned arrays and fall back to flat for unknown IDs', () => {
  const presets = listPresets();
  assert.equal(presets.length, 10);
  const p = getPreset('bassBoost');
  assert.equal(p.id, 'bassBoost');
  assert.equal(p.gains.length, 10);
  p.gains[0] = -12;
  assert.notEqual(getPreset('bassBoost').gains[0], -12);

  const fallback = getPreset('unknown-preset');
  assert.equal(fallback.id, 'flat');
  assert.deepEqual(fallback.gains, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
