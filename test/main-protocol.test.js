'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');

const MAIN_PATH = path.join(__dirname, '..', 'src', 'main.js');
const { exportM3U } = require('../src/shared/m3u');

async function loadMainHarness() {
  const protocolHandlers = new Map();
  const ipcHandlers = new Map();
  let createReadStreamCalls = 0;

  const wrappedFs = {
    ...fs,
    createReadStream(...args) {
      createReadStreamCalls++;
      return fs.createReadStream(...args);
    }
  };

  class MockBrowserWindow {
    constructor() {
      this.webContents = {
        on() {},
        setWindowOpenHandler() {},
        setUserAgent() {},
        send() {}
      };
    }
    on() {}
    loadFile() {}
    loadURL() {}
    isDestroyed() {
      return false;
    }
    isMaximized() {
      return false;
    }
    static getAllWindows() {
      return [];
    }
  }

  let readyResolve;
  const readyPromise = new Promise((resolve) => {
    readyResolve = resolve;
  });

  const mockElectron = {
    app: {
      userAgentFallback: 'Mozilla/5.0 Electron/30.0.0 Chrome/124.0.0.0 Safari/537.36',
      getPath: () => os.tmpdir(),
      getVersion: () => '0.0.1-alpha',
      whenReady: () => readyPromise,
      on() {},
      quit() {}
    },
    BrowserWindow: MockBrowserWindow,
    ipcMain: {
      handle(channel, fn) {
        ipcHandlers.set(channel, fn);
      }
    },
    session: {
      fromPartition() {
        return {
          setUserAgent() {},
          setPermissionRequestHandler() {},
          cookies: { get: async () => [] },
          clearStorageData: async () => {}
        };
      }
    },
    dialog: {},
    shell: { openExternal() {} },
    Menu: { setApplicationMenu() {} },
    protocol: {
      registerSchemesAsPrivileged() {},
      handle(scheme, fn) {
        protocolHandlers.set(scheme, fn);
      }
    }
  };

  const fakeRequire = (mod) => {
    if (mod === 'electron') return mockElectron;
    if (mod === 'node:fs') return wrappedFs;
    if (mod === 'node:path') return path;
    if (mod === 'node:stream') return { Readable };
    if (mod === 'node:url') return { pathToFileURL };
    if (mod.startsWith('./')) {
      return require(path.resolve(path.dirname(MAIN_PATH), mod));
    }
    return require(mod);
  };

  const sandbox = {
    require: fakeRequire,
    __dirname: path.dirname(MAIN_PATH),
    __filename: MAIN_PATH,
    process,
    Buffer,
    URL,
    Response,
    Headers,
    Set,
    Map,
    Date,
    setTimeout,
    clearTimeout,
    console
  };

  const code = fs.readFileSync(MAIN_PATH, 'utf8');
  vm.runInNewContext(code, sandbox, { filename: MAIN_PATH });
  readyResolve();
  await new Promise((r) => setImmediate(r));

  return {
    mediaHandler: protocolHandlers.get('flowamp-media'),
    ipcHandlers,
    getCreateReadStreamCalls: () => createReadStreamCalls,
    resetCreateReadStreamCalls: () => {
      createReadStreamCalls = 0;
    }
  };
}

test('flowamp-media:// handles HEAD, Range, OPTIONS, and error statuses without opening unused read streams', async () => {
  const harness = await loadMainHarness();
  assert.equal(typeof harness.mediaHandler, 'function', 'Expected flowamp-media protocol handler');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowamp-proto-test-'));
  try {
    const audioPath = path.join(tmpDir, 'Max Vehuni - Tape Ghost.mp3');
    const payload = Buffer.from('0123456789ABCDEF0123456789ABCDEF');
    fs.writeFileSync(audioPath, payload);

    const importPaths = harness.ipcHandlers.get('files:import-paths');
    const imported = importPaths({}, [audioPath]);
    assert.equal(imported.length, 1);
    const mediaUrl = imported[0].sourceUrl;
    assert.ok(mediaUrl.startsWith('flowamp-media://local/'));

    // 1. Full HEAD request returns headers with null body and does NOT open a read stream
    const headFull = harness.mediaHandler({
      method: 'HEAD',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(headFull.status, 200);
    assert.equal(headFull.headers.get('content-type'), 'audio/mpeg');
    assert.equal(headFull.headers.get('content-length'), String(payload.length));
    assert.equal(headFull.headers.get('accept-ranges'), 'bytes');
    assert.equal(headFull.headers.get('access-control-allow-origin'), '*');
    assert.equal(headFull.body, null);
    assert.equal(harness.getCreateReadStreamCalls(), 0, 'HEAD must not open fs.createReadStream');

    // 2. Partial Range HEAD request returns 206 + Content-Range + null body and zero read streams
    const headRange = harness.mediaHandler({
      method: 'HEAD',
      url: mediaUrl,
      headers: new Headers({ range: 'bytes=4-11' })
    });
    assert.equal(headRange.status, 206);
    assert.equal(headRange.headers.get('content-range'), `bytes 4-11/${payload.length}`);
    assert.equal(headRange.headers.get('content-length'), '8');
    assert.equal(headRange.body, null);
    assert.equal(harness.getCreateReadStreamCalls(), 0, 'Ranged HEAD must not open fs.createReadStream');

    // 3. Invalid Range HEAD request returns 416 + null body and zero read streams
    const headBadRange = harness.mediaHandler({
      method: 'HEAD',
      url: mediaUrl,
      headers: new Headers({ range: 'bytes=999-1000' })
    });
    assert.equal(headBadRange.status, 416);
    assert.equal(headBadRange.headers.get('content-range'), `bytes */${payload.length}`);
    assert.equal(headBadRange.body, null);
    assert.equal(harness.getCreateReadStreamCalls(), 0);

    // 4. Error statuses on HEAD return null body, CORS header, and zero read streams
    const head403 = harness.mediaHandler({
      method: 'HEAD',
      url: 'flowamp-media://evil/deadbeefdeadbeefdeadbeef',
      headers: new Headers()
    });
    assert.equal(head403.status, 403);
    assert.equal(head403.headers.get('access-control-allow-origin'), '*');
    assert.equal(head403.body, null);

    const head404 = harness.mediaHandler({
      method: 'HEAD',
      url: 'flowamp-media://local/deadbeefdeadbeefdeadbeef',
      headers: new Headers()
    });
    assert.equal(head404.status, 404);
    assert.equal(head404.headers.get('access-control-allow-origin'), '*');
    assert.equal(head404.body, null);

    // 5. OPTIONS preflight returns 204 and POST returns 405 without opening streams
    const optRes = harness.mediaHandler({
      method: 'OPTIONS',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-origin'), '*');

    const postRes = harness.mediaHandler({
      method: 'POST',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(postRes.status, 405);
    assert.equal(harness.getCreateReadStreamCalls(), 0);

    // 6. GET partial byte-range opens a read stream and returns exact slice
    const getRange = harness.mediaHandler({
      method: 'GET',
      url: mediaUrl,
      headers: new Headers({ range: 'bytes=4-11' })
    });
    assert.equal(getRange.status, 206);
    assert.equal(harness.getCreateReadStreamCalls(), 1);
    assert.equal(await getRange.text(), '456789AB');

    // 7. GET full file opens a read stream and returns complete payload
    const getFull = harness.mediaHandler({
      method: 'GET',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(getFull.status, 200);
    assert.equal(harness.getCreateReadStreamCalls(), 2);
    assert.equal(await getFull.text(), payload.toString('utf8'));

    // 8. End-to-end M3U8 export of imported local track re-imports cleanly via main.js files:import-paths
    const m3uContent = exportM3U(imported, 'Roundtrip Test');
    const m3uFile = path.join(tmpDir, 'exported.m3u8');
    fs.writeFileSync(m3uFile, m3uContent, 'utf8');

    const reimported = importPaths({}, [m3uFile]);
    assert.equal(reimported.length, 1);
    assert.equal(reimported[0].localPath, audioPath);
    assert.equal(reimported[0].sourceUrl, mediaUrl);
    assert.equal(reimported[0].artist, 'Max Vehuni');
    assert.equal(reimported[0].title, 'Tape Ghost');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('flowamp-media:// handles 0-byte audio files cleanly on non-range HEAD/GET and returns 416 on Range', async () => {
  const harness = await loadMainHarness();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowamp-proto-empty-'));
  try {
    const emptyAudio = path.join(tmpDir, 'Empty Track.mp3');
    fs.writeFileSync(emptyAudio, Buffer.alloc(0));

    const importPaths = harness.ipcHandlers.get('files:import-paths');
    const imported = importPaths({}, [emptyAudio]);
    assert.equal(imported.length, 1);
    const mediaUrl = imported[0].sourceUrl;

    const headEmpty = harness.mediaHandler({
      method: 'HEAD',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(headEmpty.status, 200);
    assert.equal(headEmpty.headers.get('content-length'), '0');
    assert.equal(headEmpty.headers.get('access-control-allow-origin'), '*');
    assert.equal(headEmpty.body, null);

    const getEmpty = harness.mediaHandler({
      method: 'GET',
      url: mediaUrl,
      headers: new Headers()
    });
    assert.equal(getEmpty.status, 200);
    assert.equal(getEmpty.headers.get('content-length'), '0');
    assert.equal(getEmpty.body, null);

    const rangeEmpty = harness.mediaHandler({
      method: 'GET',
      url: mediaUrl,
      headers: new Headers({ range: 'bytes=0-10' })
    });
    assert.equal(rangeEmpty.status, 416);
    assert.equal(rangeEmpty.headers.get('content-range'), 'bytes */0');
    assert.equal(harness.getCreateReadStreamCalls(), 0, '0-byte file responses must never open fs.createReadStream');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
