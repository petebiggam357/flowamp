'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { getCatalog } = require('../src/shared/catalog');
const { PlaylistStore } = require('../src/shared/playlist-store');

test('initializes queue, tracks, playlists, and supports next/prev/repeat modes', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({
    tracks: cat.tracks.slice(0, 3),
    playlists: cat.playlists,
    repeat: 'off'
  });

  assert.equal(store.getCurrentTrack().id, cat.tracks[0].id);
  assert.equal(store.nextTrack().id, cat.tracks[1].id);
  assert.equal(store.nextTrack().id, cat.tracks[2].id);
  // End of queue with repeat=off returns null
  assert.equal(store.nextTrack(), null);

  // Cycle repeat: off -> all -> one -> off
  assert.equal(store.cycleRepeat(), 'all');
  assert.equal(store.nextTrack().id, cat.tracks[0].id);
  assert.equal(store.prevTrack().id, cat.tracks[2].id);

  assert.equal(store.cycleRepeat(), 'one');
  assert.equal(store.nextTrack().id, cat.tracks[2].id);
  assert.equal(store.prevTrack().id, cat.tracks[2].id);

  assert.equal(store.cycleRepeat(), 'off');
});

test('shuffle avoids immediate repeat when queue has >1 track', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks.slice(0, 4) });
  store.toggleShuffle();
  assert.equal(store.shuffle, true);

  const startId = store.getCurrentTrack().id;
  // Even if randomFn tries to return index 0 repeatedly, guard advances cleanly
  const next = store.nextTrack(() => 0);
  assert.notEqual(next.id, startId);
});

test('reorders queue items while preserving currently playing track index', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks.slice(0, 4) });
  store.selectQueueIndex(1); // second track active
  const activeId = store.getCurrentTrack().id;

  assert.equal(store.moveQueueItem(1, 3), true);
  assert.equal(store.currentIndex, 3);
  assert.equal(store.getCurrentTrack().id, activeId);

  // Out-of-bounds moves safely return false
  assert.equal(store.moveQueueItem(-1, 2), false);
  assert.equal(store.moveQueueItem(0, 99), false);
  assert.equal(store.moveQueueItem(2, 2), false);
});

test('removes queue items and adjusts currentIndex safely including empty queue', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks.slice(0, 3) });
  store.selectQueueIndex(2);
  assert.equal(store.removeFromQueue(0), true);
  assert.equal(store.currentIndex, 1);

  assert.equal(store.removeFromQueue(1), true);
  assert.equal(store.currentIndex, 0);

  assert.equal(store.removeFromQueue(0), true);
  assert.equal(store.currentIndex, -1);
  assert.equal(store.getCurrentTrack(), null);
  assert.equal(store.nextTrack(), null);
  assert.equal(store.prevTrack(), null);
});

test('supports custom playlist CRUD, favorites, and JSON serialization', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks, playlists: cat.playlists });

  assert.throws(() => store.createPlaylist('   '), /cannot be empty/i);

  const custom = store.createPlaylist('My Flow Mix', ['flow-trk-01', 'flow-trk-06', 'nonexistent']);
  assert.equal(custom.custom, true);
  assert.deepEqual(custom.trackIds, ['flow-trk-01', 'flow-trk-06']);

  assert.equal(store.addTrackToPlaylist(custom.id, 'flow-trk-08'), true);
  assert.equal(store.addTrackToPlaylist(custom.id, 'flow-trk-08'), true); // no dup
  assert.equal(custom.trackIds.length, 3);

  const first = store.loadPlaylistIntoQueue(custom.id);
  assert.equal(first.id, 'flow-trk-01');
  assert.equal(store.queue.length, 3);

  // Favorites
  assert.equal(store.toggleFavorite('flow-trk-01'), true);
  assert.equal(store.isFavorite('flow-trk-01'), true);
  assert.equal(store.toggleFavorite('flow-trk-01'), false);
  assert.equal(store.toggleFavorite('missing-id'), false);

  // Curated playlists cannot be deleted, custom playlists can
  assert.equal(store.deletePlaylist('pl-flow-sessions'), false);
  const serialized = store.toJSON();
  assert.equal(serialized.customPlaylists.length, 1);
  assert.equal(store.deletePlaylist(custom.id), true);
  assert.equal(store.toJSON().customPlaylists.length, 0);
});

test('moveQueueItem preserves exact currentIndex even when duplicate track IDs exist in queue', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks.slice(0, 3) });
  store.setQueue([cat.tracks[0].id, cat.tracks[1].id, cat.tracks[0].id], 2);
  assert.equal(store.currentIndex, 2);

  assert.equal(store.moveQueueItem(0, 1), true);
  assert.equal(store.currentIndex, 2);

  assert.equal(store.moveQueueItem(2, 0), true);
  assert.equal(store.currentIndex, 0);
});

test('toJSON preserves localPath on local files while excluding ephemeral blob: tracks', () => {
  const cat = getCatalog();
  const store = new PlaylistStore({ tracks: cat.tracks.slice(0, 2) });
  store.enqueueTrack({
    id: 'local-1',
    title: 'Local Track',
    artist: 'Tester',
    sourceType: 'file',
    localPath: '/music/local.mp3',
    sourceUrl: 'flowamp-media://local/abcdef0123456789'
  });
  store.enqueueTrack({
    id: 'ephemeral-blob',
    title: 'Blob Track',
    artist: 'Browser',
    sourceType: 'file',
    sourceUrl: 'blob:null/1234-5678'
  });

  const saved = store.toJSON();
  assert.equal(saved.customTracks.some((t) => t.id === 'local-1' && t.localPath === '/music/local.mp3'), true);
  assert.equal(saved.customTracks.some((t) => t.id === 'ephemeral-blob'), false);
  assert.equal(saved.queue.includes('ephemeral-blob'), false);
});
