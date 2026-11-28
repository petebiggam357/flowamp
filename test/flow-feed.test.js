'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  extractNextDataFromHtml,
  extractGenreAndBpmFromPrompt,
  normalizeFlowClip,
  parseFlowMusicPageHtml
} = require('../src/shared/flow-feed');

test('extractNextDataFromHtml extracts JSON payload safely and handles malformed/missing markup', () => {
  const html = '<html><body><script id="__NEXT_DATA__" type="application/json">{"props":{"ok":true}}</script></body></html>';
  assert.deepEqual(extractNextDataFromHtml(html), { props: { ok: true } });
  assert.equal(extractNextDataFromHtml('<html>no data</html>'), null);
  assert.equal(extractNextDataFromHtml('<script id="__NEXT_DATA__">{invalid</script>'), null);
  assert.equal(extractNextDataFromHtml(null), null);
});

test('extractGenreAndBpmFromPrompt parses genre, BPM, and tags cleanly', () => {
  const res = extractGenreAndBpmFromPrompt('Latin Hip-Hop, Salsa-Boom Bap, dark mood, 88 BPM, male vocals');
  assert.equal(res.genre, 'Latin Hip-Hop');
  assert.equal(res.bpm, 88);
  assert.ok(res.tags.includes('latin hip-hop'));
  assert.ok(res.tags.includes('live'));

  const fallback = extractGenreAndBpmFromPrompt('');
  assert.equal(fallback.genre, 'Flow Music');
  assert.equal(fallback.bpm, 110);
});

test('normalizeFlowClip validates public HTTPS audio clips and rejects private or unsafe URLs', () => {
  const users = new Map([['u1', { user_id: 'u1', username: 'DrBeat007' }]]);
  const clip = normalizeFlowClip(
    {
      id: 'clip-1',
      author_id: 'u1',
      title: 'Viento Frío',
      privacy: 'public',
      duration: { value: '179.2' },
      audio_url: 'https://storage.googleapis.com/producer-app-public/clips/clip-1.m4a',
      image_url: 'https://storage.googleapis.com/producer-app-public/assets/img-1.jpg',
      play_count: 33359,
      favorite_count: 1679,
      operation: { sound_prompt: 'Latin Hip-Hop, 88 BPM' },
      lyrics: { value: { text: '[Intro]\nSopla el viento' } }
    },
    users
  );

  assert.equal(clip.id, 'flow-live-clip-1');
  assert.equal(clip.artist, 'DrBeat007');
  assert.equal(clip.artistHandle, '@DrBeat007');
  assert.equal(clip.duration, 179);
  assert.equal(clip.bpm, 88);
  assert.equal(clip.sourceType, 'stream');
  assert.equal(clip.flowUrl, 'https://www.flowmusic.app/song/clip-1');
  assert.ok(clip.lyrics.includes('Sopla el viento'));

  // Reject private clips & non-HTTPS audio URLs
  assert.equal(
    normalizeFlowClip({ id: 'priv-1', privacy: 'private', audio_url: 'https://storage.googleapis.com/a.m4a' }),
    null
  );
  assert.equal(
    normalizeFlowClip({ id: 'http-1', privacy: 'public', audio_url: 'http://storage.googleapis.com/a.m4a' }),
    null
  );
  assert.equal(
    normalizeFlowClip({ id: 'js-1', privacy: 'public', audio_url: 'javascript:alert(1)' }),
    null
  );
});

test('parseFlowMusicPageHtml extracts ordered Explore featured tracks, creators, and Live Featured playlist', () => {
  const nextData = {
    props: {
      sdc: {
        queryClient: {
          queries: [
            { queryKey: ['username', 'author-a'], state: { data: { user_id: 'author-a', username: 'SynthChef' } } },
            { queryKey: ['featuredClips', 'featured'], state: { data: { pages: [{ clipIds: ['c2', 'c1'] }] } } },
            {
              queryKey: ['clip', 'c1'],
              state: {
                data: {
                  id: 'c1',
                  author_id: 'author-a',
                  title: 'Track One',
                  privacy: 'public',
                  duration: { value: '140.4' },
                  audio_url: 'https://storage.googleapis.com/producer-app-public/clips/c1.m4a',
                  operation: { sound_prompt: 'Synthwave, 118 BPM' }
                }
              }
            },
            {
              queryKey: ['clip', 'c2'],
              state: {
                data: {
                  id: 'c2',
                  author_id: 'author-b',
                  title: 'Track Two',
                  privacy: 'public',
                  duration: { value: '165.0' },
                  audio_url: 'https://storage.googleapis.com/producer-app-public/clips/c2.m4a',
                  operation: { sound_prompt: 'Lo-Fi Beats, 84 BPM' }
                }
              }
            }
          ]
        }
      }
    }
  };

  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></html>`;
  const parsed = parseFlowMusicPageHtml(html, 'https://www.flowmusic.app/explore');

  assert.equal(parsed.tracks.length, 2);
  // Preserves featuredClips ordering: c2 before c1
  assert.equal(parsed.tracks[0].id, 'flow-live-c2');
  assert.equal(parsed.tracks[1].id, 'flow-live-c1');
  assert.equal(parsed.tracks[1].artist, 'SynthChef');
  assert.equal(parsed.artists.length, 2);
  assert.equal(parsed.playlists.length, 1);
  assert.equal(parsed.playlists[0].id, 'flow-live-featured');
  assert.deepEqual(parsed.playlists[0].trackIds, ['flow-live-c2', 'flow-live-c1']);
});
