(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpUrlPolicy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FLOW_MUSIC_ORIGIN = 'https://flowmusic.google';
  const FLOW_MUSIC_ROUTES = Object.freeze({
    home: 'https://flowmusic.google/',
    explore: 'https://flowmusic.google/explore',
    search: 'https://flowmusic.google/search',
    playlists: 'https://flowmusic.google/playlists',
    library: 'https://flowmusic.google/library',
    labs: 'https://labs.google/flow'
  });

  const ALLOWED_FLOW_HOSTS = new Set([
    'flowmusic.google',
    'www.flowmusic.google',
    'labs.google',
    'www.labs.google',
    'producer.ai',
    'www.producer.ai'
  ]);

  const ALLOWED_AUTH_HOSTS = new Set([
    'accounts.google.com',
    'accounts.youtube.com',
    'myaccount.google.com',
    'gds.google.com',
    'consent.google.com',
    'ogs.google.com'
  ]);

  function parseUrlSafe(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    try {
      return new URL(rawUrl.trim());
    } catch {
      return null;
    }
  }

  function isAllowedHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    if (ALLOWED_FLOW_HOSTS.has(h) || ALLOWED_AUTH_HOSTS.has(h)) return true;
    if (h.endsWith('.flowmusic.google')) return true;
    if (h.endsWith('.labs.google')) return true;
    if (h.endsWith('.googleusercontent.com')) return true;
    if (h.endsWith('.gstatic.com')) return true;
    if (h.endsWith('.google.com') && (h.startsWith('accounts.') || h.startsWith('myaccount.') || h.startsWith('consent.') || h.startsWith('ogs.'))) {
      return true;
    }
    return false;
  }

  function isFlowMusicUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return (
      ALLOWED_FLOW_HOSTS.has(h) ||
      h.endsWith('.flowmusic.google') ||
      h.endsWith('.labs.google')
    );
  }

  function isGoogleAuthUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return ALLOWED_AUTH_HOSTS.has(h) || h.endsWith('.accounts.google.com');
  }

  function isAllowedInAppNavigation(rawUrl) {
    if (rawUrl === 'about:blank') return true;
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return false;
    return isAllowedHost(u.hostname);
  }

  function isSafeExternalUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u) return false;
    return u.protocol === 'https:' || u.protocol === 'http:';
  }

  function buildFlowSearchUrl(query) {
    const q = typeof query === 'string' ? query.trim() : '';
    if (!q) return FLOW_MUSIC_ROUTES.explore;
    return `${FLOW_MUSIC_ROUTES.search}?q=${encodeURIComponent(q)}`;
  }

  function buildChromeUserAgent(defaultUa) {
    const fallback =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    if (typeof defaultUa !== 'string' || !defaultUa.trim()) return fallback;
    const cleaned = defaultUa
      .replace(/\sElectron\/[^\s]+/gi, '')
      .replace(/\sFlowAmp\/[^\s]+/gi, '')
      .replace(/\sflowamp\/[^\s]+/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return cleaned || fallback;
  }

  return {
    FLOW_MUSIC_ORIGIN,
    FLOW_MUSIC_ROUTES,
    parseUrlSafe,
    isFlowMusicUrl,
    isGoogleAuthUrl,
    isAllowedInAppNavigation,
    isSafeExternalUrl,
    buildFlowSearchUrl,
    buildChromeUserAgent
  };
});
