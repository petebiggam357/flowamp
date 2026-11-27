'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { getCatalog } = require('../src/shared/catalog');
const { searchLibrary, normalizeText, tokenize } = require('../src/shared/search-engine');

test('normalizes unicode accents and tokenizes punctuation cleanly', () => {
  assert.equal(normalizeText('  Café — Lo-Fi  '), 'cafe — lo-fi');
  assert.deepEqual(tokenize('Khris Riddick-Tynes, Neo/Soul'), ['khris', 'riddick', 'tynes', 'neo', 'soul']);
  assert.deepEqual(tokenize('   '), []);
});

test('searches across artists, tracks, and playlists with relevance ranking', () => {
  const catalog = getCatalog();
  const res = searchLibrary(catalog, 'Goshfather');
  assert.ok(res.artists.length >= 1);
  assert.equal(res.artists[0].name, 'Goshfather');
  assert.ok(res.tracks.length >= 2);
  assert.ok(res.tracks.every((t) => t.artist === 'Goshfather'));
  assert.ok(res.playlists.length >= 1);
});

test('empty query returns full lists and respects scope filters', () => {
  const catalog = getCatalog();
  const all = searchLibrary(catalog, '');
  assert.equal(all.tracks.length, catalog.tracks.length);
  assert.equal(all.artists.length, catalog.artists.length);
  assert.equal(all.playlists.length, catalog.playlists.length);

  const artistsOnly = searchLibrary(catalog, 'synthwave', { scope: 'artists' });
  assert.equal(artistsOnly.tracks.length, 0);
  assert.equal(artistsOnly.playlists.length, 0);
  assert.ok(artistsOnly.artists.length >= 1);
});

test('merges and boosts live Google Flow Music results while deduplicating IDs', () => {
  const catalog = getCatalog();
  const liveTrack = {
    id: 'live-trk-99',
    title: 'Sunlit Espresso Live Remix',
    artist: 'Goshfather',
    genre: 'House',
    tags: ['live'],
    sourceType: 'live-flow'
  };
  const dupCatalogTrack = { ...catalog.tracks[0] };
  const res = searchLibrary(
    {
      ...catalog,
      liveTracks: [liveTrack, dupCatalogTrack]
    },
    'Sunlit Espresso'
  );
  assert.ok(res.tracks.some((t) => t.id === 'live-trk-99'));
  const allAll = searchLibrary({ ...catalog, liveTracks: [dupCatalogTrack] }, '');
  assert.equal(allAll.tracks.filter((t) => t.id === dupCatalogTrack.id).length, 1);
});

test('handles unmatched queries, punctuation-only queries, null libraries, and special regex characters safely', () => {
  const catalog = getCatalog();
  const res = searchLibrary(catalog, '[[[***$$$unlikely-query-xyz***]]]');
  assert.deepEqual(res.tracks, []);
  assert.deepEqual(res.artists, []);
  assert.deepEqual(res.playlists, []);

  const punct = searchLibrary(catalog, '---///___');
  assert.deepEqual(punct.tracks, []);

  const nullLib = searchLibrary(null, 'Goshfather');
  assert.deepEqual(nullLib.tracks, []);
  assert.deepEqual(nullLib.artists, []);
  assert.deepEqual(nullLib.playlists, []);
});
