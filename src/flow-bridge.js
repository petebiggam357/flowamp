'use strict';

/**
 * Injected into the embedded Google Flow Music <webview> (partition: persist:flowmusic).
 * Synchronizes media transport controls, playback telemetry, search queries, and
 * discovered live tracks/artists/playlists back to FlowAmp's Winamp shell.
 */
const { ipcRenderer } = require('electron');
const { isFlowMusicUrl } = require('./shared/url-policy');

(function initFlowBridge() {
  let lastScrapedHash = '';
  let lastStateSentAt = 0;
  let started = false;

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function queryAllDeep(selector, rootNode = document) {
    const results = [];
    const visitedRoots = new Set();

    function walk(node) {
      if (!node || visitedRoots.has(node)) return;
      visitedRoots.add(node);

      if (typeof node.querySelectorAll === 'function') {
        try {
          const matches = node.querySelectorAll(selector);
          for (let i = 0; i < matches.length; i++) {
            results.push(matches[i]);
          }
        } catch {
          // ignore invalid selector on edge nodes
        }

        const all = node.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
          if (all[i].shadowRoot) {
            walk(all[i].shadowRoot);
          }
        }
      }
    }

    walk(rootNode);
    return results;
  }

  function queryFirstDeep(selector) {
    const found = queryAllDeep(selector);
    return found.length > 0 ? found[0] : null;
  }

  function findActiveMediaElement() {
    const media = queryAllDeep('audio, video');
    if (media.length === 0) return null;
    const playing = media.find((el) => !el.paused && !el.ended && el.readyState > 0);
    if (playing) return playing;
    const withSrc = media.find((el) => el.currentSrc || el.src);
    return withSrc || media[0];
  }

  function extractMediaMetadata() {
    const meta = navigator.mediaSession && navigator.mediaSession.metadata;
    if (meta && (meta.title || meta.artist)) {
      return {
        title: meta.title || '',
        artist: meta.artist || '',
        album: meta.album || 'Google Flow Music'
      };
    }

    const titleCandidate =
      queryFirstDeep('[data-testid*="track-title"], [aria-label*="Now playing"], .now-playing-title, footer h3, footer h4')
        ?.textContent?.trim() || '';
    const artistCandidate =
      queryFirstDeep('[data-testid*="artist"], .now-playing-artist, footer a[href*="/artist"], footer a[href*="/profile"]')
        ?.textContent?.trim() || '';

    return {
      title: titleCandidate,
      artist: artistCandidate,
      album: 'Google Flow Music'
    };
  }

  function hasSupabaseSessionStorage() {
    try {
      const ls = window.localStorage;
      if (ls && typeof ls.length === 'number') {
        for (let i = 0; i < ls.length; i++) {
          const key = ls.key(i) || '';
          if (/^sb-.*-auth-token$/i.test(key) || key === 'supabase.auth.token') {
            const raw = ls.getItem(key);
            if (!raw) continue;
            try {
              const parsed = JSON.parse(raw);
              const sess = parsed && (parsed.access_token ? parsed : parsed.currentSession);
              if (sess && (sess.access_token || sess.refresh_token || (sess.user && sess.user.id))) {
                return true;
              }
            } catch {
              // ignore malformed storage entry
            }
          }
        }
      }
    } catch {
      // localStorage may be unavailable on sandboxed/opaque pages
    }
    try {
      if (typeof document.cookie === 'string' && /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=[^;]{8,}/i.test(document.cookie)) {
        return true;
      }
    } catch {
      // ignore cookie access failure
    }
    return false;
  }

  function detectSignedInDom() {
    if (hasSupabaseSessionStorage()) return true;
    const href = String((window.location && window.location.href) || '');
    if (/\/(direct-login|login|auth)(\/|\?|#|$)/i.test(href)) return false;

    const signInBtn = queryAllDeep('a, button').find((el) =>
      /^\s*(sign in|log in|login)\s*$/i.test(el.textContent || '')
    );
    const avatar = queryFirstDeep(
      'img[alt*="Google Account"], img[src*="googleusercontent.com"], button[aria-label*="Account"], a[href*="/profile"], a[href*="/library"]'
    );
    return Boolean(avatar && !signInBtn);
  }

  function sendPlaybackState(force = false) {
    const now = Date.now();
    if (!force && now - lastStateSentAt < 250) return;
    lastStateSentAt = now;

    const el = findActiveMediaElement();
    const meta = extractMediaMetadata();
    ipcRenderer.sendToHost('flow-bridge:state', {
      url: window.location.href,
      pageTitle: document.title,
      domSignedIn: detectSignedInDom(),
      hasMedia: Boolean(el),
      playing: el ? !el.paused && !el.ended : false,
      currentTime: el && Number.isFinite(el.currentTime) ? el.currentTime : 0,
      duration: el && Number.isFinite(el.duration) ? el.duration : 0,
      volume: el ? el.volume : 1,
      title: meta.title,
      artist: meta.artist,
      album: meta.album
    });
  }

  function clickButtonByLabels(patterns) {
    const buttons = queryAllDeep('button, [role="button"]');
    for (const pat of patterns) {
      const match = buttons.find((btn) => {
        const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.textContent || ''}`.trim();
        return pat.test(label);
      });
      if (match) {
        match.click();
        return true;
      }
    }
    return false;
  }

  function scrapeFlowCatalog(force = false) {
    const liveTracks = [];
    const liveArtists = [];
    const livePlaylists = [];
    const seen = new Set();

    const links = queryAllDeep('a[href]');
    for (const a of links) {
      const href = a.href || '';
      if (!isFlowMusicUrl(href)) continue;

      const text = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length < 2 || text.length > 90) continue;
      if (seen.has(href)) continue;

      const stableKey = hashString(href);
      if (/\/(artist|creator|creators|profile|u)\//i.test(href)) {
        seen.add(href);
        liveArtists.push({
          id: `live-artist-${stableKey}`,
          name: text,
          handle: `@${text.toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
          role: 'Google Flow Music Artist',
          genres: ['Live Flow'],
          verified: true,
          bio: 'Discovered live from Google Flow Music.',
          flowUrl: href,
          accent: '#4285f4'
        });
      } else if (/\/(playlist|album|collection|project|space)\//i.test(href)) {
        seen.add(href);
        livePlaylists.push({
          id: `live-pl-${stableKey}`,
          name: text,
          curator: 'Google Flow Music',
          description: 'Live playlist discovered in your Google Flow Music session.',
          tags: ['live', 'flow-music'],
          flowUrl: href,
          trackIds: []
        });
      } else if (/\/(song|track|riff|music|listen|video)\//i.test(href)) {
        seen.add(href);
        liveTracks.push({
          id: `live-trk-${stableKey}`,
          title: text,
          artist: 'Google Flow Music',
          album: 'Live Flow Stream',
          genre: 'Flow Music',
          bpm: 112,
          bitrate: 320,
          sampleRate: 48,
          duration: 180,
          tags: ['live', 'flow-music'],
          sourceType: 'live-flow',
          flowUrl: href
        });
      }
    }

    const slicedTracks = liveTracks.slice(0, 40);
    const slicedArtists = liveArtists.slice(0, 30);
    const slicedPlaylists = livePlaylists.slice(0, 20);

    // Content-based digest (includes hrefs + titles) so SPA searches returning same count still sync
    const contentFingerprint = [
      window.location.href,
      ...slicedTracks.map((t) => `${t.id}:${t.title}`),
      ...slicedArtists.map((a) => `${a.id}:${a.name}`),
      ...slicedPlaylists.map((p) => `${p.id}:${p.name}`)
    ].join('|');
    const digest = hashString(contentFingerprint);

    const hasItems = slicedTracks.length > 0 || slicedArtists.length > 0 || slicedPlaylists.length > 0;
    if (force || (digest !== lastScrapedHash && hasItems)) {
      lastScrapedHash = digest;
      ipcRenderer.sendToHost('flow-bridge:catalog', {
        manualSync: Boolean(force),
        liveTracks: slicedTracks,
        liveArtists: slicedArtists,
        livePlaylists: slicedPlaylists
      });
    }
  }

  function triggerInPageSearch(query) {
    const q = String(query || '').trim();
    const input = queryFirstDeep(
      'input[type="search"], input[placeholder*="Search" i], input[aria-label*="Search" i]'
    );
    if (input) {
      input.focus();
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(input, q);
      } else {
        input.value = q;
      }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      setTimeout(() => scrapeFlowCatalog(false), 1200);
      return true;
    }
    return false;
  }

  ipcRenderer.on('flow-bridge:command', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    const el = findActiveMediaElement();

    switch (payload.action) {
      case 'play':
        if (el) el.play().catch(() => {});
        else clickButtonByLabels([/^play$/i, /play track/i, /play/i]);
        break;
      case 'pause':
        if (el) el.pause();
        else clickButtonByLabels([/^pause$/i, /pause/i]);
        break;
      case 'toggle':
        if (el) {
          if (el.paused) el.play().catch(() => {});
          else el.pause();
        } else {
          clickButtonByLabels([/^(play|pause)$/i, /play|pause/i]);
        }
        break;
      case 'seek':
        if (el && Number.isFinite(payload.time)) {
          const maxDur = Number.isFinite(el.duration) ? el.duration : 0;
          el.currentTime = Math.max(0, Math.min(maxDur, payload.time));
        }
        break;
      case 'volume':
        if (el && Number.isFinite(payload.volume)) {
          el.volume = Math.max(0, Math.min(1, payload.volume));
        }
        break;
      case 'next':
        clickButtonByLabels([/next/i, /skip forward/i]);
        break;
      case 'prev':
        clickButtonByLabels([/previous/i, /prev/i, /skip back/i]);
        break;
      case 'search':
        triggerInPageSearch(payload.query);
        break;
      case 'scrape':
        scrapeFlowCatalog(true);
        break;
      default:
        break;
    }
    setTimeout(() => sendPlaybackState(true), 120);
  });

  function startBridgeLoops() {
    if (started) return;
    started = true;
    sendPlaybackState(true);
    scrapeFlowCatalog(false);

    setInterval(() => {
      sendPlaybackState(false);
    }, 500);

    setInterval(() => {
      scrapeFlowCatalog(false);
    }, 3500);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', startBridgeLoops, { once: true });
  } else {
    startBridgeLoops();
  }
})();
