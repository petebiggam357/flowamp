'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const {
  isSupportedAudioFile,
  getAudioMimeType,
  parseFilenameMetadata,
  parseByteRange,
  LocalMediaRegistry
} = require('../src/shared/local-media');

test('validates supported audio extensions and resolves MIME types safely', () => {
  assert.equal(isSupportedAudioFile('/music/song.mp3'), true);
  assert.equal(isSupportedAudioFile('/music/track.FLAC'), true);
  assert.equal(isSupportedAudioFile('/music/clip.opus'), true);
  assert.equal(isSupportedAudioFile('/etc/passwd'), false);
  assert.equal(isSupportedAudioFile('/tmp/payload.html'), false);
  assert.equal(isSupportedAudioFile(''), false);

  assert.equal(getAudioMimeType('track.mp3'), 'audio/mpeg');
  assert.equal(getAudioMimeType('track.flac'), 'audio/flac');
  assert.equal(getAudioMimeType('track.wav'), 'audio/wav');
  assert.equal(getAudioMimeType('track.unknown'), 'application/octet-stream');
});

test('parses artist, title, and leading track numbers from audio filenames', () => {
  assert.deepEqual(parseFilenameMetadata('/music/01 - Khris Riddick-Tynes - Midnight Pocket.mp3'), {
    artist: 'Khris Riddick-Tynes',
    title: 'Midnight Pocket',
    genre: 'MP3'
  });

  assert.deepEqual(parseFilenameMetadata('/music/Goshfather - Sunlit Espresso.flac'), {
    artist: 'Goshfather',
    title: 'Sunlit Espresso',
    genre: 'FLAC'
  });

  assert.deepEqual(parseFilenameMetadata('/music/Café Lo-Fi Beat.ogg'), {
    artist: 'Local Audio',
    title: 'Café Lo-Fi Beat',
    genre: 'OGG'
  });
});

test('parses HTTP byte ranges for seeking including suffix, open-ended, clamped, and invalid 416 cases', () => {
  assert.deepEqual(parseByteRange(null, 1000), {
    valid: true,
    partial: false,
    start: 0,
    end: 999,
    length: 1000
  });

  assert.deepEqual(parseByteRange('bytes=0-99', 1000), {
    valid: true,
    partial: true,
    start: 0,
    end: 99,
    length: 100
  });

  assert.deepEqual(parseByteRange('bytes=500-', 1000), {
    valid: true,
    partial: true,
    start: 500,
    end: 999,
    length: 500
  });

  assert.deepEqual(parseByteRange('bytes=-200', 1000), {
    valid: true,
    partial: true,
    start: 800,
    end: 999,
    length: 200
  });

  // End past EOF clamps cleanly to totalSize - 1
  assert.deepEqual(parseByteRange('bytes=900-5000', 1000), {
    valid: true,
    partial: true,
    start: 900,
    end: 999,
    length: 100
  });

  // Invalid / out-of-bounds ranges return 416
  assert.equal(parseByteRange('bytes=1000-1200', 1000).valid, false);
  assert.equal(parseByteRange('bytes=500-100', 1000).valid, false);
  assert.equal(parseByteRange('bytes=-', 1000).valid, false);
  assert.equal(parseByteRange('items=0-10', 1000).valid, false);
  assert.equal(parseByteRange('bytes=0-10', 0).valid, false);
});

test('LocalMediaRegistry registers approved audio files, rejects non-audio/traversal, and resolves tokens', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowamp-media-test-'));
  try {
    const audioPath = path.join(tmpDir, '02 - Test Artist - Space Song.mp3');
    const txtPath = path.join(tmpDir, 'notes.txt');
    fs.writeFileSync(audioPath, Buffer.from('ID3fake-mp3-bytes'));
    fs.writeFileSync(txtPath, 'not audio');

    const reg = new LocalMediaRegistry();
    const first = reg.registerFile(audioPath);
    assert.ok(first);
    assert.ok(first.mediaUrl.startsWith('flowamp-media://local/'));

    // Re-registering via file:// URL yields deterministic same token
    const viaUrl = reg.registerFile(pathToFileURL(audioPath).href);
    assert.equal(viaUrl.token, first.token);

    // Resolving registered token returns file metadata
    const resolved = reg.resolveToken(first.token);
    assert.ok(resolved);
    assert.equal(resolved.filePath, audioPath);
    assert.equal(resolved.mimeType, 'audio/mpeg');
    assert.equal(resolved.size, Buffer.from('ID3fake-mp3-bytes').length);

    // Rejects non-audio files, missing files, and invalid tokens
    assert.equal(reg.registerFile(txtPath), null);
    assert.equal(reg.registerFile(path.join(tmpDir, 'missing.mp3')), null);
    assert.equal(reg.resolveToken('../etc/passwd'), null);
    assert.equal(reg.resolveToken('deadbeefdeadbeefdeadbeef'), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
