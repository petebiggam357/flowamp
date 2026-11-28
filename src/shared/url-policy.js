(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpUrlPolicy = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FLOW_MUSIC_ORIGIN = 'https://www.flowmusic.app';
  const FLOW_MUSIC_ROUTES = Object.freeze({
    home: 'https://www.flowmusic.app/',
    login: 'https://www.flowmusic.app/direct-login',
    explore: 'https://www.flowmusic.app/explore',
    search: 'https://www.flowmusic.app/search',
    playlists: 'https://www.flowmusic.app/library',
    library: 'https://www.flowmusic.app/library',
    creators: 'https://www.flowmusic.app/creators',
    labs: 'https://labs.google/flow'
  });

  const ALLOWED_FLOW_HOSTS = new Set([
    'flowmusic.app',
    'www.flowmusic.app',
    'sb.flowmusic.app',
    'flowmusic.google',
    'www.flowmusic.google',
    'labs.google',
    'www.labs.google',
    'producer.ai',
    'www.producer.ai',
    'riffusion.com',
    'www.riffusion.com'
  ]);

  const ALLOWED_AUTH_HOSTS = new Set([
    'accounts.google.com',
    'accounts.youtube.com',
    'myaccount.google.com',
    'gds.google.com',
    'consent.google.com',
    'ogs.google.com',
    'apis.google.com',
    'oauth2.googleapis.com',
    'sb.flowmusic.app'
  ]);

  function parseUrlSafe(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    try {
      return new URL(rawUrl.trim());
    } catch {
      return null;
    }
  }

  function isRegionalGoogleAccountsHost(hostname) {
    return /^accounts\.google\.[a-z]{2,3}(\.[a-z]{2})?$/i.test(hostname);
  }

  function isAllowedHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    if (ALLOWED_FLOW_HOSTS.has(h) || ALLOWED_AUTH_HOSTS.has(h)) return true;
    if (isRegionalGoogleAccountsHost(h)) return true;
    if (h.endsWith('.flowmusic.app')) return true;
    if (h.endsWith('.flowmusic.google')) return true;
    if (h.endsWith('.labs.google')) return true;
    if (h.endsWith('.producer.ai')) return true;
    if (h.endsWith('.riffusion.com')) return true;
    if (h.endsWith('.googleusercontent.com')) return true;
    if (h.endsWith('.gstatic.com')) return true;
    if (h.endsWith('.googleapis.com')) return true;
    if (
      h.endsWith('.google.com') &&
      (h.startsWith('accounts.') ||
        h.startsWith('myaccount.') ||
        h.startsWith('consent.') ||
        h.startsWith('ogs.') ||
        h.startsWith('gds.') ||
        h.startsWith('apis.'))
    ) {
      return true;
    }
    return false;
  }

  function isFlowMusicUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'sb.flowmusic.app') return false;
    return (
      ALLOWED_FLOW_HOSTS.has(h) ||
      h.endsWith('.flowmusic.app') ||
      h.endsWith('.flowmusic.google') ||
      h.endsWith('.labs.google') ||
      h.endsWith('.producer.ai') ||
      h.endsWith('.riffusion.com')
    );
  }

  function isGoogleAuthUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return (
      ALLOWED_AUTH_HOSTS.has(h) ||
      isRegionalGoogleAccountsHost(h) ||
      h.endsWith('.accounts.google.com')
    );
  }

  function isFlowAuthIntermediateUrl(rawUrl) {
    const u = parseUrlSafe(rawUrl);
    if (!u || u.protocol !== 'https:') return true;
    if (isGoogleAuthUrl(rawUrl)) return true;
    const p = u.pathname.toLowerCase();
    return (
      p === '/auth' ||
      p.startsWith('/auth/') ||
      p === '/direct-login' ||
      p.startsWith('/direct-login/') ||
      p === '/login' ||
      p.startsWith('/login/')
    );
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
    isFlowAuthIntermediateUrl,
    isAllowedInAppNavigation,
    isSafeExternalUrl,
    buildFlowSearchUrl,
    buildChromeUserAgent
  };
});
