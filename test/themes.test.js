'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  THEMES,
  DEFAULT_THEME_ID,
  getThemes,
  isValidTheme,
  getThemeById,
  getNextTheme,
  getThemeByShortcut
} = require('../src/shared/themes');

test('contains exactly 10 unique built-in themes covering retro and modern eras', () => {
  assert.equal(THEMES.length, 10);
  const ids = new Set(THEMES.map((t) => t.id));
  const shortcuts = new Set(THEMES.map((t) => t.shortcut));
  assert.equal(ids.size, 10);
  assert.equal(shortcuts.size, 10);
  assert.ok(THEMES.some((t) => t.category === 'Retro'));
  assert.ok(THEMES.some((t) => t.category === 'Modern'));
  assert.ok(THEMES.some((t) => t.category === 'AI Native'));
});

test('every theme defines complete metadata and visualizer palette', () => {
  for (const theme of getThemes()) {
    assert.ok(theme.id && typeof theme.id === 'string');
    assert.ok(theme.name && theme.shortName && theme.era && theme.description);
    assert.ok(Array.isArray(theme.preview) && theme.preview.length >= 5);
    assert.ok(theme.visualizer && theme.visualizer.bg && theme.visualizer.wave);
    assert.ok(Array.isArray(theme.visualizer.barStops) && theme.visualizer.barStops.length === 3);
  }
});

test('every theme in themes.js has matching [data-theme] rules in themes.css', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'styles', 'themes.css'), 'utf8');
  for (const theme of THEMES) {
    assert.ok(
      css.includes(`html[data-theme="${theme.id}"]`),
      `Missing CSS selector for theme "${theme.id}" in themes.css`
    );
  }
});

test('theme validation, fallback, shortcut lookup, and wrap-around cycling work on edge inputs', () => {
  assert.equal(isValidTheme(DEFAULT_THEME_ID), true);
  assert.equal(isValidTheme('non-existent'), false);
  assert.equal(isValidTheme(null), false);
  assert.equal(isValidTheme(42), false);

  assert.equal(getThemeById('does-not-exist').id, DEFAULT_THEME_ID);
  assert.equal(getThemeByShortcut('1').id, THEMES[0].id);
  assert.equal(getThemeByShortcut('0').id, THEMES[9].id);
  assert.equal(getThemeByShortcut('x'), null);

  // Forward and backward wrap-around
  assert.equal(getNextTheme(THEMES[9].id, 1).id, THEMES[0].id);
  assert.equal(getNextTheme(THEMES[0].id, -1).id, THEMES[9].id);
  assert.equal(getNextTheme('invalid-id', 1).id, THEMES[1].id);
});
