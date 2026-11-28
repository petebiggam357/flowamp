'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const BRIDGE_PATH = path.join(__dirname, '..', 'src', 'flow-bridge.js');
const URL_POLICY = require('../src/shared/url-policy');

function createFlowBridgeHarness(initialLinks = [], options = {}) {
  const sentMessages = [];
  const listeners = new Map();
  let currentLinks = initialLinks;
  let currentShadowLinks = options.shadowLinks || [];

  function makeLinkNode(href, text) {
    return {
      href,
      textContent: text,
      getAttribute: () => '',
      shadowRoot: null
    };
  }

  const shadowRoot = {
    querySelectorAll(sel) {
      if (sel === 'a[href]') return currentShadowLinks.map((l) => makeLinkNode(l.href, l.text));
      if (sel === 'audio, video') return options.shadowAudio ? [options.shadowAudio] : [];
      if (sel === '*') return [];
      return [];
    }
  };

  const shadowHost = { shadowRoot };

  const doc = {
    title: 'Google Flow Music',
    readyState: 'complete',
    querySelectorAll(sel) {
      if (sel === 'a[href]') return currentLinks.map((l) => makeLinkNode(l.href, l.text));
      if (sel === 'audio, video') return [];
      if (sel === 'a, button') return [];
      if (sel === 'button, [role="button"]') return [];
      if (sel === '*') return [shadowHost];
      return [];
    }
  };

  const ipcRenderer = {
    sendToHost(channel, payload) {
      sentMessages.push({ channel, payload });
    },
    on(channel, fn) {
      listeners.set(channel, fn);
    }
  };

  const fakeRequire = (mod) => {
    if (mod === 'electron') return { ipcRenderer };
    if (mod === './shared/url-policy') return URL_POLICY;
    throw new Error(`Unexpected require: ${mod}`);
  };

  const localStorageMap = new Map(Object.entries(options.localStorage || {}));
  const localStorage = {
    get length() {
      return localStorageMap.size;
    },
    key(i) {
      return Array.from(localStorageMap.keys())[i] || null;
    },
    getItem(k) {
      return localStorageMap.has(k) ? localStorageMap.get(k) : null;
    }
  };

  const sandbox = {
    require: fakeRequire,
    window: {
      location: { href: options.href || 'https://www.flowmusic.app/search' },
      localStorage,
      addEventListener() {},
      HTMLInputElement: { prototype: {} }
    },
    document: doc,
    navigator: { mediaSession: {} },
    Event: class {},
    KeyboardEvent: class {},
    setInterval: () => 1,
    setTimeout: () => 1,
    Date
  };

  const code = fs.readFileSync(BRIDGE_PATH, 'utf8');
  vm.runInNewContext(code, sandbox, { filename: BRIDGE_PATH });

  return {
    sentMessages,
    sendCommand(payload) {
      const fn = listeners.get('flow-bridge:command');
      assert.ok(fn, 'Expected flow-bridge:command listener to be registered');
      fn({}, payload);
    },
    setLinks(links) {
      currentLinks = links;
    },
    setShadowLinks(links) {
      currentShadowLinks = links;
    }
  };
}

test('flow-bridge scrapes shadow DOM links, ignores untrusted domains, and emits updates when SPA results change with same count', () => {
  const harness = createFlowBridgeHarness(
    [
      { href: 'https://flowmusic.google/artist/khris', text: 'Khris Riddick-Tynes' },
      { href: 'https://evil.example.com/artist/attacker', text: 'Attacker Artist' },
      { href: 'javascript:alert(1)', text: 'XSS Artist' }
    ],
    {
      shadowLinks: [
        { href: 'https://flowmusic.google/playlist/late-night', text: 'Late Night Spaces' }
      ],
      shadowAudio: {
        paused: false,
        ended: false,
        readyState: 4,
        currentTime: 12,
        duration: 180,
        volume: 0.8
      }
    }
  );

  const initialState = harness.sentMessages.find((m) => m.channel === 'flow-bridge:state');
  assert.ok(initialState, 'Expected initial playback state');
  assert.equal(initialState.payload.hasMedia, true, 'Expected Shadow DOM <audio> element to be detected');
  assert.equal(initialState.payload.playing, true);

  const initialCatalog = harness.sentMessages.find((m) => m.channel === 'flow-bridge:catalog');
  assert.ok(initialCatalog, 'Expected initial catalog scrape');
  assert.equal(initialCatalog.payload.liveArtists.length, 1);
  assert.equal(initialCatalog.payload.liveArtists[0].name, 'Khris Riddick-Tynes');
  assert.equal(initialCatalog.payload.livePlaylists.length, 1);
  assert.equal(initialCatalog.payload.livePlaylists[0].name, 'Late Night Spaces');

  // Now simulate SPA search swapping 1 artist for a DIFFERENT 1 artist at the SAME URL & SAME count
  harness.setLinks([{ href: 'https://flowmusic.google/artist/goshfather', text: 'Goshfather' }]);
  harness.setShadowLinks([]);
  harness.sendCommand({ action: 'scrape' });

  const catalogs = harness.sentMessages.filter((m) => m.channel === 'flow-bridge:catalog');
  assert.equal(catalogs.length, 2);
  assert.equal(catalogs[1].payload.liveArtists[0].name, 'Goshfather');
  assert.equal(catalogs[1].payload.manualSync, true);

  // Manual sync with 0 items still responds with manualSync=true so UI gives feedback
  harness.setLinks([]);
  harness.sendCommand({ action: 'scrape' });
  const latest = harness.sentMessages.filter((m) => m.channel === 'flow-bridge:catalog').at(-1);
  assert.equal(latest.payload.manualSync, true);
  assert.equal(latest.payload.liveArtists.length, 0);
});

test('flow-bridge detects Supabase localStorage auth session and scrapes www.flowmusic.app routes', () => {
  const harness = createFlowBridgeHarness(
    [
      { href: 'https://www.flowmusic.app/profile/khris', text: 'Khris Riddick-Tynes' },
      { href: 'https://www.flowmusic.app/song/abc-123', text: 'Midnight Lyria' },
      { href: 'https://www.flowmusic.app/space/synth-lab', text: 'Synth Lab Space' }
    ],
    {
      href: 'https://www.flowmusic.app/explore',
      localStorage: {
        'sb-flowmusic-auth-token': JSON.stringify({
          access_token: 'eyJhbGciOiJIUzI1NiJ9.test.token',
          user: { id: 'user-123' }
        })
      }
    }
  );

  const initialState = harness.sentMessages.find((m) => m.channel === 'flow-bridge:state');
  assert.ok(initialState);
  assert.equal(initialState.payload.domSignedIn, true);

  const initialCatalog = harness.sentMessages.find((m) => m.channel === 'flow-bridge:catalog');
  assert.ok(initialCatalog);
  assert.equal(initialCatalog.payload.liveArtists.length, 1);
  assert.equal(initialCatalog.payload.liveTracks.length, 1);
  assert.equal(initialCatalog.payload.livePlaylists.length, 1);
});
