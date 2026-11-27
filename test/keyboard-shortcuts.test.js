'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP_JS_PATH = path.join(__dirname, '..', 'src', 'renderer', 'app.js');

const FlowAmpThemes = require('../src/shared/themes');
const FlowAmpEQ = require('../src/shared/eq-presets');
const FlowAmpUrlPolicy = require('../src/shared/url-policy');
const FlowAmpM3U = require('../src/shared/m3u');
const FlowAmpCatalog = require('../src/shared/catalog');
const FlowAmpSearch = require('../src/shared/search-engine');
const FlowAmpPlaylistStore = require('../src/shared/playlist-store');

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add(...cls) {
      for (const c of cls) set.add(c);
    },
    remove(...cls) {
      for (const c of cls) set.delete(c);
    },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) {
          set.delete(c);
          return false;
        }
        set.add(c);
        return true;
      }
      if (force) set.add(c);
      else set.delete(c);
      return Boolean(force);
    },
    contains(c) {
      return set.has(c);
    }
  };
}

function createElement(tag, doc, { id = '', type = '', classes = [], attrs = {} } = {}) {
  const listeners = new Map();
  const attrMap = new Map(Object.entries(attrs));
  if (id) attrMap.set('id', id);
  if (type) attrMap.set('type', type);

  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id,
    type,
    value: '',
    checked: false,
    textContent: '',
    innerHTML: '',
    isContentEditable: false,
    className: classes.join(' '),
    classList: createClassList(classes),
    style: {},
    dataset: {},
    children: [],
    focusCount: 0,
    selectCount: 0,
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    setAttribute(k, v) {
      attrMap.set(k, String(v));
      if (k.startsWith('data-')) {
        const key = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[key] = String(v);
      }
    },
    getAttribute(k) {
      return attrMap.has(k) ? attrMap.get(k) : null;
    },
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    dispatchEvent(evtObj) {
      const list = listeners.get(evtObj.type) || [];
      for (const fn of list) fn(evtObj);
    },
    click() {
      this.dispatchEvent({ type: 'click', target: this, stopPropagation() {}, preventDefault() {} });
    },
    focus() {
      this.focusCount++;
      doc.activeElement = this;
    },
    select() {
      this.selectCount++;
    },
    closest() {
      return null;
    }
  };
  return el;
}

async function createAppHarness() {
  const byId = new Map();
  const windowListeners = new Map();
  const shadeCalls = [];
  const audioLog = [];

  const doc = {
    activeElement: null,
    documentElement: createElement('html', null),
    createElement(tag) {
      return createElement(tag, doc);
    },
    createTextNode(txt) {
      return { nodeType: 3, textContent: String(txt) };
    },
    getElementById(id) {
      if (!byId.has(id)) {
        const spec = ELEMENT_SPECS[id] || { tag: 'div' };
        byId.set(id, createElement(spec.tag, doc, { id, type: spec.type || '', classes: spec.classes || [] }));
      }
      return byId.get(id);
    },
    querySelectorAll() {
      return [];
    }
  };

  const ELEMENT_SPECS = {
    'search-input': { tag: 'input', type: 'search' },
    'volume-slider': { tag: 'input', type: 'range' },
    'balance-slider': { tag: 'input', type: 'range' },
    'seek-slider': { tag: 'input', type: 'range' },
    'eq-preamp-slider': { tag: 'input', type: 'range' },
    'eq-preset-select': { tag: 'select' },
    'new-pl-name': { tag: 'input', type: 'text' },
    'new-pl-desc': { tag: 'input', type: 'text' },
    'new-pl-include-queue': { tag: 'input', type: 'checkbox' },
    'theme-modal': { tag: 'div', classes: ['modal-backdrop', 'hidden'] },
    'info-modal': { tag: 'div', classes: ['modal-backdrop', 'hidden'] },
    'playlist-modal': { tag: 'div', classes: ['modal-backdrop', 'hidden'] },
    'toggle-pl': { tag: 'button', classes: ['mini-toggle', 'active'] },
    'toggle-eq': { tag: 'button', classes: ['mini-toggle', 'active'] },
    'btn-play': { tag: 'button' },
    'btn-shade': { tag: 'button' },
    'btn-flow-signout': { tag: 'button', classes: ['hidden'] }
  };

  doc.activeElement = createElement('body', doc);

  class MockAudioEngine {
    constructor(callbacks) {
      this.callbacks = callbacks;
      this.playing = false;
      this.currentTime = 0;
      this.duration = 180;
      this.currentTrack = null;
    }
    setVolume() {}
    setBalance() {}
    setEqEnabled() {}
    setAllEq() {}
    setBandGain() {}
    setPreamp() {}
    isDirectStream() {
      return false;
    }
    getFrequencyData() {
      return false;
    }
    getTimeDomainData() {}
    loadTrack(track, autoPlay) {
      this.currentTrack = track;
      this.playing = Boolean(autoPlay && track);
      audioLog.push({ op: 'loadTrack', id: track?.id || null, autoPlay: Boolean(autoPlay) });
    }
    play() {
      this.playing = true;
      audioLog.push({ op: 'play' });
    }
    pause() {
      this.playing = false;
      audioLog.push({ op: 'pause' });
    }
    stop() {
      this.playing = false;
      this.currentTime = 0;
      audioLog.push({ op: 'stop' });
    }
    seek(t) {
      this.currentTime = t;
    }
  }

  class MockVisualizer {
    constructor(_canvas, opts) {
      this.mode = opts.mode || 'spectrum';
    }
    start() {}
    setPalette() {}
    cycleMode() {
      return this.mode;
    }
  }

  const flowampBridge = {
    getAppInfo: async () => ({ name: 'FlowAmp', version: '0.0.1-alpha' }),
    loadState: async () => ({}),
    saveState: async () => true,
    window: {
      minimize: async () => {},
      close: async () => {},
      toggleMaximize: async () => false,
      toggleAlwaysOnTop: async () => false,
      setShade: async (next) => {
        const val = Boolean(next);
        shadeCalls.push(val);
        return val;
      },
      setCompact: async (c) => Boolean(c)
    },
    flow: {
      getAuthStatus: async () => ({ authenticated: false }),
      openAuth: async () => false,
      signOut: async () => ({ authenticated: false }),
      onAuthChanged: () => () => {},
      onAuthCompleted: () => () => {}
    },
    files: {
      openAudioFiles: async () => [],
      importPaths: async () => [],
      getPathForFile: () => '',
      exportM3U: async () => ({ saved: false })
    },
    shell: {
      openExternal: async () => true
    }
  };

  const rafQueue = [];

  const win = {
    FlowAmpThemes,
    FlowAmpEQ,
    FlowAmpUrlPolicy,
    FlowAmpM3U,
    FlowAmpCatalog,
    FlowAmpSearch,
    FlowAmpPlaylistStore,
    FlowAudioEngine: MockAudioEngine,
    FlowVisualizer: MockVisualizer,
    flowamp: flowampBridge,
    requestAnimationFrame(cb) {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    addEventListener(evt, fn) {
      if (!windowListeners.has(evt)) windowListeners.set(evt, []);
      windowListeners.get(evt).push(fn);
    }
  };

  const sandbox = {
    window: win,
    document: doc,
    URL,
    Set,
    Map,
    Date,
    setTimeout,
    clearTimeout,
    console
  };

  const code = fs.readFileSync(APP_JS_PATH, 'utf8');
  vm.runInNewContext(code, sandbox, { filename: APP_JS_PATH });

  // Run DOMContentLoaded init()
  const initHandlers = windowListeners.get('DOMContentLoaded') || [];
  for (const fn of initHandlers) {
    await fn();
  }

  async function dispatchKey(opts) {
    let prevented = false;
    const evt = {
      key: opts.key ?? '',
      code: opts.code ?? '',
      ctrlKey: Boolean(opts.ctrlKey),
      metaKey: Boolean(opts.metaKey),
      altKey: Boolean(opts.altKey),
      repeat: Boolean(opts.repeat),
      target: opts.target || doc.activeElement,
      preventDefault() {
        prevented = true;
      }
    };
    const handlers = windowListeners.get('keydown') || [];
    for (const fn of handlers) {
      fn(evt);
    }
    // Flush async microtasks (e.g., setShadeMode promise inside focusSearchBar)
    await new Promise((r) => setImmediate(r));
    return { prevented };
  }

  function flushRaf() {
    while (rafQueue.length > 0) {
      const cb = rafQueue.shift();
      cb();
    }
  }

  return {
    doc,
    byId,
    shadeCalls,
    audioLog,
    dispatchKey,
    flushRaf
  };
}

test('pressing / unhides pl-hidden and both / and Ctrl+F exit Windowshade mode before focusing search', async () => {
  const h = await createAppHarness();
  const workspace = h.doc.getElementById('workspace-body');
  const togglePl = h.doc.getElementById('toggle-pl');
  const shell = h.doc.getElementById('app-shell');
  const btnShade = h.doc.getElementById('btn-shade');
  const searchInput = h.doc.getElementById('search-input');

  // 1. Hide Playlist/Library stage and press '/'
  togglePl.click();
  assert.equal(workspace.classList.contains('pl-hidden'), true);
  assert.equal(togglePl.classList.contains('active'), false);

  const slashRes = await h.dispatchKey({ key: '/', code: 'Slash' });
  assert.equal(slashRes.prevented, true);
  assert.equal(workspace.classList.contains('pl-hidden'), false, '/ must unhide pl-hidden');
  assert.equal(togglePl.classList.contains('active'), true, '/ must reactivate PL toggle button');
  assert.equal(h.doc.activeElement, searchInput);
  assert.equal(searchInput.selectCount, 1);

  // Blur search input
  h.doc.activeElement = h.doc.getElementById('btn-play');

  // 2. Enter Windowshade mode AND hide PL, then press '/'
  togglePl.click();
  btnShade.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(shell.classList.contains('shaded'), true);
  assert.equal(workspace.classList.contains('pl-hidden'), true);

  const slashFromShade = await h.dispatchKey({ key: '/', code: 'Slash' });
  assert.equal(slashFromShade.prevented, true);
  assert.equal(shell.classList.contains('shaded'), false, '/ must exit Windowshade mode');
  assert.equal(btnShade.classList.contains('active'), false);
  assert.equal(workspace.classList.contains('pl-hidden'), false);
  assert.equal(h.doc.activeElement, searchInput);
  assert.equal(h.shadeCalls.at(-1), false);

  // Blur search input
  h.doc.activeElement = h.doc.getElementById('btn-play');

  // 3. Enter Windowshade mode AND hide PL, then press Ctrl+F
  togglePl.click();
  btnShade.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(shell.classList.contains('shaded'), true);
  assert.equal(workspace.classList.contains('pl-hidden'), true);

  const ctrlFRes = await h.dispatchKey({ key: 'f', code: 'KeyF', ctrlKey: true });
  assert.equal(ctrlFRes.prevented, true);
  assert.equal(shell.classList.contains('shaded'), false, 'Ctrl+F must exit Windowshade mode');
  assert.equal(btnShade.classList.contains('active'), false);
  assert.equal(workspace.classList.contains('pl-hidden'), false);
  assert.equal(h.doc.activeElement, searchInput);
  assert.equal(h.shadeCalls.at(-1), false);
});

test('Space does not hijack checkboxes/radios or open modals, and resumes playback toggle once modal closes', async () => {
  const h = await createAppHarness();
  const plModal = h.doc.getElementById('playlist-modal');
  const themeModal = h.doc.getElementById('theme-modal');
  const infoModal = h.doc.getElementById('info-modal');
  const checkbox = h.doc.getElementById('new-pl-include-queue');
  const playBtn = h.doc.getElementById('btn-play');

  // 1. Open Create Playlist modal, focus checkbox #new-pl-include-queue, press Space
  plModal.classList.remove('hidden');
  checkbox.focus();

  const spaceOnModalCheckbox = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spaceOnModalCheckbox.prevented, false, 'Space on modal checkbox must not call preventDefault');
  assert.equal(h.audioLog.length, 0, 'Space on modal checkbox must not trigger playback');

  // 2. While modal is open, Space on non-input (e.g., modal button) and '/' must also NOT trigger playback/search
  h.doc.activeElement = playBtn;
  const spaceOnOpenModal = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spaceOnOpenModal.prevented, false, 'Space while playlist modal is open must not trigger playback');
  assert.equal(h.audioLog.length, 0);

  const slashOnOpenModal = await h.dispatchKey({ key: '/', code: 'Slash' });
  assert.equal(slashOnOpenModal.prevented, false, '/ while modal is open must not steal focus');

  // 3. Same protection for Theme Studio and Info modals
  plModal.classList.add('hidden');
  themeModal.classList.remove('hidden');
  assert.equal((await h.dispatchKey({ key: ' ', code: 'Space' })).prevented, false);
  assert.equal(h.audioLog.length, 0);

  themeModal.classList.add('hidden');
  infoModal.classList.remove('hidden');
  assert.equal((await h.dispatchKey({ key: ' ', code: 'Space' })).prevented, false);
  assert.equal(h.audioLog.length, 0);

  // 4. Close modals with Escape
  await h.dispatchKey({ key: 'Escape', code: 'Escape' });
  assert.equal(infoModal.classList.contains('hidden'), true);

  // 5. Even with all modals closed, Space on a checkbox or radio must NOT hijack control interaction
  checkbox.focus();
  const spaceOnCheckboxOutsideModal = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spaceOnCheckboxOutsideModal.prevented, false, 'Space on checkbox must not be hijacked');
  assert.equal(h.audioLog.length, 0);

  const radio = createElement('input', h.doc, { type: 'radio' });
  radio.focus();
  const spaceOnRadio = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spaceOnRadio.prevented, false, 'Space on radio must not be hijacked');
  assert.equal(h.audioLog.length, 0);

  // 6. With modals closed and normal deck focus, Space toggles playback cleanly
  playBtn.focus();
  const spaceNormal = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spaceNormal.prevented, true);
  assert.equal(h.audioLog.length, 1, 'Space should start playback when no modal/checkbox is active');
  assert.equal(h.audioLog[0].op, 'loadTrack');
  assert.equal(h.audioLog[0].autoPlay, true);

  const spacePause = await h.dispatchKey({ key: ' ', code: 'Space' });
  assert.equal(spacePause.prevented, true);
  assert.equal(h.audioLog.at(-1).op, 'pause');
});

test('Ctrl+T/Ctrl+W respect Windowshade & open modals, Space ignores key-repeat/submit inputs, and rAF restores search focus', async () => {
  const h = await createAppHarness();
  const shell = h.doc.getElementById('app-shell');
  const btnShade = h.doc.getElementById('btn-shade');
  const themeModal = h.doc.getElementById('theme-modal');
  const plModal = h.doc.getElementById('playlist-modal');
  const searchInput = h.doc.getElementById('search-input');
  const playBtn = h.doc.getElementById('btn-play');

  // 1. Enter Windowshade, then press Ctrl+T -> exits Windowshade before opening theme modal
  btnShade.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(shell.classList.contains('shaded'), true);

  await h.dispatchKey({ key: 't', code: 'KeyT', ctrlKey: true });
  assert.equal(shell.classList.contains('shaded'), false, 'Ctrl+T must exit Windowshade before opening Theme Studio');
  assert.equal(themeModal.classList.contains('hidden'), false);

  // Pressing Ctrl+T again closes Theme Studio
  await h.dispatchKey({ key: 't', code: 'KeyT', ctrlKey: true });
  assert.equal(themeModal.classList.contains('hidden'), true);

  // 2. While playlist modal is open, Ctrl+W must not shade and Ctrl+T must not stack Theme Studio
  plModal.classList.remove('hidden');
  const ctrlWRes = await h.dispatchKey({ key: 'w', code: 'KeyW', ctrlKey: true });
  assert.equal(ctrlWRes.prevented, false);
  assert.equal(shell.classList.contains('shaded'), false, 'Ctrl+W must not shade while a modal is open');

  await h.dispatchKey({ key: 't', code: 'KeyT', ctrlKey: true });
  assert.equal(themeModal.classList.contains('hidden'), true, 'Ctrl+T must not stack over another open modal');
  plModal.classList.add('hidden');

  // 3. Space key-repeat does not flap playback; input[type=submit] and [role=switch] are not hijacked
  const submitInput = createElement('input', h.doc, { type: 'submit' });
  submitInput.focus();
  assert.equal((await h.dispatchKey({ key: ' ', code: 'Space' })).prevented, false);
  assert.equal(h.audioLog.length, 0);

  const switchEl = createElement('div', h.doc, { attrs: { role: 'switch' } });
  switchEl.focus();
  assert.equal((await h.dispatchKey({ key: ' ', code: 'Space' })).prevented, false);
  assert.equal(h.audioLog.length, 0);

  playBtn.focus();
  const spaceRepeat = await h.dispatchKey({ key: ' ', code: 'Space', repeat: true });
  assert.equal(spaceRepeat.prevented, true);
  assert.equal(h.audioLog.length, 0, 'Holding Space (repeat=true) must not repeatedly toggle playback');

  // 4. If compositor drops focus immediately after unshading, rAF fallback focuses searchInput
  btnShade.click();
  await new Promise((r) => setImmediate(r));
  await h.dispatchKey({ key: '/', code: 'Slash' });
  // Simulate compositor resetting activeElement before the next paint frame
  h.doc.activeElement = playBtn;
  h.flushRaf();
  assert.equal(h.doc.activeElement, searchInput, 'rAF fallback must focus searchInput if compositor deferred focus');
});
