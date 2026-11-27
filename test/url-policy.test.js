'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  FLOW_MUSIC_ROUTES,
  isFlowMusicUrl,
  isGoogleAuthUrl,
  isAllowedInAppNavigation,
  isSafeExternalUrl,
  buildFlowSearchUrl,
  buildChromeUserAgent
} = require('../src/shared/url-policy');

test('allows Google Flow Music and Google Auth HTTPS URLs while blocking untrusted domains & schemes', () => {
  assert.equal(isFlowMusicUrl('https://flowmusic.google/explore'), true);
  assert.equal(isFlowMusicUrl('http://flowmusic.google/explore'), false);
  assert.equal(isFlowMusicUrl('https://labs.google/flow'), true);
  assert.equal(isFlowMusicUrl('https://evil-flowmusic.google.attacker.com/'), false);

  assert.equal(isGoogleAuthUrl('https://accounts.google.com/ServiceLogin'), true);
  assert.equal(isGoogleAuthUrl('http://accounts.google.com/ServiceLogin'), false);

  assert.equal(isAllowedInAppNavigation('https://flowmusic.google/playlists'), true);
  assert.equal(isAllowedInAppNavigation('https://accounts.google.com/v3/signin'), true);
  assert.equal(isAllowedInAppNavigation('about:blank'), true);
  assert.equal(isAllowedInAppNavigation('https://example.com'), false);
  assert.equal(isAllowedInAppNavigation('javascript:alert(1)'), false);
  assert.equal(isAllowedInAppNavigation('file:///etc/passwd'), false);
});

test('validates safe external URLs and builds encoded Flow search URLs', () => {
  assert.equal(isSafeExternalUrl('https://flowmusic.google'), true);
  assert.equal(isSafeExternalUrl('http://localhost:3000'), true);
  assert.equal(isSafeExternalUrl('javascript:void(0)'), false);
  assert.equal(isSafeExternalUrl('file:///tmp/test'), false);
  assert.equal(isSafeExternalUrl(''), false);

  assert.equal(buildFlowSearchUrl('   '), FLOW_MUSIC_ROUTES.explore);
  assert.equal(
    buildFlowSearchUrl('Khris Riddick-Tynes'),
    'https://flowmusic.google/search?q=Khris%20Riddick-Tynes'
  );
});

test('strips Electron and FlowAmp tokens from User-Agent for Google Sign-In compatibility', () => {
  const dirty =
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) FlowAmp/0.0.1-alpha Chrome/131.0.0.0 Electron/35.0.1 Safari/537.36';
  const clean = buildChromeUserAgent(dirty);
  assert.ok(!/Electron\//i.test(clean));
  assert.ok(!/FlowAmp\//i.test(clean));
  assert.ok(clean.includes('Chrome/131.0.0.0'));
  assert.ok(buildChromeUserAgent('').includes('Chrome/'));
});
