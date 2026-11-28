'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  FLOW_MUSIC_ORIGIN,
  FLOW_MUSIC_ROUTES,
  isFlowMusicUrl,
  isGoogleAuthUrl,
  isFlowAuthIntermediateUrl,
  isAllowedInAppNavigation,
  isSafeExternalUrl,
  buildFlowSearchUrl,
  buildChromeUserAgent
} = require('../src/shared/url-policy');

test('allows Google Flow Music (flowmusic.app & flowmusic.google) and Auth HTTPS URLs while blocking untrusted domains & schemes', () => {
  assert.equal(FLOW_MUSIC_ORIGIN, 'https://www.flowmusic.app');
  assert.equal(isFlowMusicUrl('https://www.flowmusic.app/explore'), true);
  assert.equal(isFlowMusicUrl('https://flowmusic.app/'), true);
  assert.equal(isFlowMusicUrl('https://flowmusic.google/explore'), true);
  assert.equal(isFlowMusicUrl('http://flowmusic.google/explore'), false);
  assert.equal(isFlowMusicUrl('http://www.flowmusic.app/'), false);
  assert.equal(isFlowMusicUrl('https://labs.google/flow'), true);
  assert.equal(isFlowMusicUrl('https://sb.flowmusic.app/auth/v1/callback'), false);
  assert.equal(isFlowMusicUrl('https://evil-flowmusic.google.attacker.com/'), false);
  assert.equal(isFlowMusicUrl('https://evil-flowmusic.app.attacker.com/'), false);

  assert.equal(isGoogleAuthUrl('https://accounts.google.com/ServiceLogin'), true);
  assert.equal(isGoogleAuthUrl('https://accounts.google.co.uk/v3/signin'), true);
  assert.equal(isGoogleAuthUrl('https://sb.flowmusic.app/auth/v1/authorize?provider=google'), true);
  assert.equal(isGoogleAuthUrl('http://accounts.google.com/ServiceLogin'), false);

  assert.equal(isFlowAuthIntermediateUrl('https://www.flowmusic.app/direct-login'), true);
  assert.equal(isFlowAuthIntermediateUrl('https://www.flowmusic.app/auth?code=abc'), true);
  assert.equal(isFlowAuthIntermediateUrl('https://sb.flowmusic.app/auth/v1/callback'), true);
  assert.equal(isFlowAuthIntermediateUrl('https://accounts.google.com/o/oauth2/v2/auth'), true);
  assert.equal(isFlowAuthIntermediateUrl('https://www.flowmusic.app/'), false);
  assert.equal(isFlowAuthIntermediateUrl('https://www.flowmusic.app/explore'), false);

  assert.equal(isAllowedInAppNavigation('https://www.flowmusic.app/'), true);
  assert.equal(isAllowedInAppNavigation('https://sb.flowmusic.app/auth/v1/authorize'), true);
  assert.equal(isAllowedInAppNavigation('https://flowmusic.google/playlists'), true);
  assert.equal(isAllowedInAppNavigation('https://accounts.google.com/v3/signin'), true);
  assert.equal(isAllowedInAppNavigation('https://oauth2.googleapis.com/token'), true);
  assert.equal(isAllowedInAppNavigation('about:blank'), true);
  assert.equal(isAllowedInAppNavigation('https://example.com'), false);
  assert.equal(isAllowedInAppNavigation('javascript:alert(1)'), false);
  assert.equal(isAllowedInAppNavigation('file:///etc/passwd'), false);
});

test('validates safe external URLs and builds encoded Flow search URLs', () => {
  assert.equal(isSafeExternalUrl('https://www.flowmusic.app'), true);
  assert.equal(isSafeExternalUrl('https://flowmusic.google'), true);
  assert.equal(isSafeExternalUrl('http://localhost:3000'), true);
  assert.equal(isSafeExternalUrl('javascript:void(0)'), false);
  assert.equal(isSafeExternalUrl('file:///tmp/test'), false);
  assert.equal(isSafeExternalUrl(''), false);

  assert.equal(buildFlowSearchUrl('   '), FLOW_MUSIC_ROUTES.explore);
  assert.equal(
    buildFlowSearchUrl('Khris Riddick-Tynes'),
    'https://www.flowmusic.app/search?q=Khris%20Riddick-Tynes'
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
