'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseM3U, exportM3U } = require('../src/shared/m3u');

test('parses standard EXTM3U files with EXTINF artist/title/duration and CRLF line endings', () => {
  const sample = [
    '#EXTM3U',
    '#PLAYLIST:Flow Sessions',
    '#EXTINF:218,Goshfather - Sunlit Espresso',
    'https://flowmusic.google/track/sunlit-espresso.mp3',
    '#EXTINF:180,Max Vehuni - Tape Ghost',
    '/music/tape_ghost.flac'
  ].join('\r\n');

  const tracks = parseM3U(sample);
  assert.equal(tracks.length, 2);
  assert.equal(tracks[0].artist, 'Goshfather');
  assert.equal(tracks[0].title, 'Sunlit Espresso');
  assert.equal(tracks[0].duration, 218);
  assert.equal(tracks[0].sourceType, 'stream');

  assert.equal(tracks[1].artist, 'Max Vehuni');
  assert.equal(tracks[1].title, 'Tape Ghost');
  assert.equal(tracks[1].sourceType, 'file');
});

test('handles empty, whitespace, comment-only, and bare-path M3U inputs', () => {
  assert.deepEqual(parseM3U(''), []);
  assert.deepEqual(parseM3U(null), []);
  assert.deepEqual(parseM3U('#EXTM3U\n# Just a comment\n   '), []);

  const bare = parseM3U('/home/user/Midnight%20Groove.ogg\n');
  assert.equal(bare.length, 1);
  assert.equal(bare[0].title, 'Midnight Groove');
  assert.equal(bare[0].artist, 'Imported Track');
});

test('round-trips exported M3U8 playlists cleanly and sanitizes newlines', () => {
  const exported = exportM3U(
    [
      {
        id: 't1',
        artist: 'Khris\nRiddick-Tynes',
        title: 'Midnight Pocket',
        duration: 194,
        sourceUrl: 'https://flowmusic.google/track/t1'
      }
    ],
    'My\nFlow Mix'
  );

  assert.ok(exported.startsWith('#EXTM3U\n#PLAYLIST:My Flow Mix\n'));
  const reparsed = parseM3U(exported);
  assert.equal(reparsed.length, 1);
  assert.equal(reparsed[0].artist, 'Khris Riddick-Tynes');
  assert.equal(reparsed[0].title, 'Midnight Pocket');
  assert.equal(reparsed[0].duration, 194);
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LocalMediaRegistry } = require('../src/shared/local-media');

test('strips leading UTF-8 BOM so #EXTM3U header is not parsed as a track', () => {
  const bomM3u = '\uFEFF#EXTM3U\n#EXTINF:200,Max Vehuni - Tape Ghost\n/music/tape.mp3\n';
  const parsed = parseM3U(bomM3u);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].artist, 'Max Vehuni');
  assert.equal(parsed[0].title, 'Tape Ghost');
  assert.equal(parsed[0].sourceUrl, '/music/tape.mp3');
});

test('exportM3U writes localPath instead of internal flowamp-media:// URLs and re-imports cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowamp-m3u-local-'));
  try {
    const audioPath = path.join(tmpDir, 'Goshfather - Sunlit Café.flac');
    fs.writeFileSync(audioPath, Buffer.from('fLaC-mock-audio-data'));

    const registry = new LocalMediaRegistry();
    const reg = registry.registerFile(audioPath);
    assert.ok(reg);
    assert.ok(reg.mediaUrl.startsWith('flowamp-media://local/'));

    const tracks = [
      {
        id: `local-${reg.token.slice(0, 12)}`,
        artist: 'Goshfather',
        title: 'Sunlit Café',
        duration: 215,
        sourceType: 'file',
        localPath: reg.localPath,
        sourceUrl: reg.mediaUrl
      },
      {
        id: 'stream-1',
        artist: 'Live Radio',
        title: 'Flow Stream',
        duration: 0,
        sourceType: 'stream',
        localPath: null,
        sourceUrl: 'https://cdn.example.com/flow-stream.mp3'
      },
      {
        id: 'flow-trk-01',
        artist: 'Khris Riddick-Tynes',
        title: 'Showcase Synth',
        duration: 184,
        sourceType: 'synth',
        localPath: null,
        sourceUrl: null,
        flowUrl: 'https://flowmusic.google/track/flow-trk-01'
      }
    ];

    const exported = exportM3U(tracks, 'Mixed Local & Flow');
    assert.equal(exported.includes('flowamp-media://'), false, 'Exported M3U8 must never leak flowamp-media:// URLs');
    assert.ok(exported.includes(audioPath), 'Exported M3U8 must contain real localPath');
    assert.ok(exported.includes('https://cdn.example.com/flow-stream.mp3'));
    assert.ok(exported.includes('https://flowmusic.google/track/flow-trk-01'));

    // Re-parse exported M3U8 and re-register local track in a fresh LocalMediaRegistry
    const reparsed = parseM3U(exported);
    assert.equal(reparsed.length, 3);
    assert.equal(reparsed[0].sourceType, 'file');
    assert.equal(reparsed[0].sourceUrl, audioPath);
    assert.equal(reparsed[0].artist, 'Goshfather');
    assert.equal(reparsed[0].title, 'Sunlit Café');
    assert.equal(reparsed[0].duration, 215);

    const freshRegistry = new LocalMediaRegistry();
    const reregistered = freshRegistry.registerFile(reparsed[0].sourceUrl);
    assert.ok(reregistered, 'Re-imported local track path must register cleanly');
    assert.equal(reregistered.localPath, audioPath);
    assert.equal(reregistered.token, reg.token);

    assert.equal(reparsed[1].sourceType, 'stream');
    assert.equal(reparsed[1].sourceUrl, 'https://cdn.example.com/flow-stream.mp3');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('exportM3U handles whitespace localPath fallback and sanitizes newlines in localPath', () => {
  const exported = exportM3U([
    {
      id: 'local-blank',
      artist: 'Artist A',
      title: 'Fallback Path',
      duration: 90,
      sourceType: 'file',
      localPath: '   ',
      sourceUrl: '/music/fallback.mp3'
    },
    {
      id: 'local-newline',
      artist: 'Artist B',
      title: 'Sanitized Path',
      duration: 120,
      localPath: '/music/My\nAlbum/track.ogg',
      sourceUrl: 'flowamp-media://local/0123456789abcdef01234567'
    }
  ]);

  const parsed = parseM3U(exported);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].sourceUrl, '/music/fallback.mp3');
  assert.equal(parsed[1].sourceUrl, '/music/My Album/track.ogg');
  assert.equal(exported.includes('flowamp-media://'), false);
});

test('exportM3U omits unexportable flowamp-media:// and blob: tracks without localPath and escapes leading # paths', () => {
  const exported = exportM3U([
    {
      id: 'local-orphan',
      artist: 'Orphan Artist',
      title: 'Missing Local Path',
      duration: 120,
      sourceType: 'file',
      localPath: null,
      sourceUrl: 'flowamp-media://local/0123456789abcdef01234567'
    },
    {
      id: 'drop-blob',
      artist: 'Dropped Audio',
      title: 'Ephemeral Blob',
      duration: 95,
      sourceType: 'file',
      localPath: '',
      sourceUrl: 'blob:file:///12345678-1234-1234-1234-1234567890ab'
    },
    {
      id: 'local-hash',
      artist: 'Chart Artist',
      title: 'Number One',
      duration: 180,
      sourceType: 'file',
      localPath: '#1-hit.mp3',
      sourceUrl: 'flowamp-media://local/abcdef0123456789abcdef01'
    }
  ]);

  assert.equal(exported.includes('flowamp-media://'), false, 'Must never emit flowamp-media://');
  assert.equal(exported.includes('blob:'), false, 'Must never emit ephemeral blob: URLs');

  const reparsed = parseM3U(exported);
  assert.equal(reparsed.length, 1);
  assert.equal(reparsed[0].artist, 'Chart Artist');
  assert.equal(reparsed[0].title, 'Number One');
  assert.equal(reparsed[0].sourceType, 'file');
  assert.equal(reparsed[0].sourceUrl, './#1-hit.mp3');
});
