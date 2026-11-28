'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, ipcMain, session, dialog, shell, Menu, protocol } = require('electron');

const {
  FLOW_MUSIC_ORIGIN,
  FLOW_MUSIC_ROUTES,
  isAllowedInAppNavigation,
  isSafeExternalUrl,
  isFlowMusicUrl,
  isGoogleAuthUrl,
  isFlowAuthIntermediateUrl,
  buildChromeUserAgent
} = require('./shared/url-policy');
const { DEFAULT_THEME_ID, isValidTheme } = require('./shared/themes');
const { parseM3U } = require('./shared/m3u');
const { parseFlowMusicPageHtml } = require('./shared/flow-feed');
const {
  LocalMediaRegistry,
  parseFilenameMetadata,
  parseByteRange,
  fileUrlToLocalPath
} = require('./shared/local-media');

const FLOW_PARTITION = 'persist:flowmusic';
const DEFAULT_WIDTH = 1040;
const DEFAULT_HEIGHT = 720;
const SHADE_HEIGHT = 44;

const mediaRegistry = new LocalMediaRegistry();

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'flowamp-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
]);

let mainWindow = null;
let authWindow = null;
let savedBoundsBeforeShade = null;
let isShaded = false;
let resizeSaveTimer = null;
let flowDomSignedIn = false;

function clampWindowSize(width, height) {
  const w = Number.isFinite(Number(width)) ? Math.max(460, Math.min(3840, Math.round(Number(width)))) : DEFAULT_WIDTH;
  const h = Number.isFinite(Number(height)) ? Math.max(420, Math.min(2160, Math.round(Number(height)))) : DEFAULT_HEIGHT;
  return { width: w, height: h };
}

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'flowamp-state.json');
}

function hydratePersistedLocalTracks(state) {
  const customTracks = state?.library?.customTracks;
  if (!Array.isArray(customTracks)) return;
  for (const track of customTracks) {
    if (!track || track.sourceType !== 'file') continue;
    const candidatePath = track.localPath || fileUrlToLocalPath(track.sourceUrl);
    if (!candidatePath) continue;
    const reg = mediaRegistry.registerFile(candidatePath);
    if (reg) {
      track.localPath = reg.localPath;
      track.sourceUrl = reg.mediaUrl;
    }
  }
}

function readPersistedState() {
  try {
    const filePath = getStateFilePath();
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    hydratePersistedLocalTracks(parsed);
    return parsed;
  } catch {
    return {};
  }
}

function writePersistedState(partialState) {
  try {
    const filePath = getStateFilePath();
    const existing = readPersistedState();
    const merged = { ...existing, ...partialState, updatedAt: new Date().toISOString() };
    if (merged.theme && !isValidTheme(merged.theme)) {
      merged.theme = DEFAULT_THEME_ID;
    }
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function registerMediaProtocol() {
  protocol.handle('flowamp-media', (request) => {
    const method = String(request?.method || 'GET').toUpperCase();
    const isHead = method === 'HEAD';
    try {
      if (method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
            'Access-Control-Allow-Headers': 'Range'
          }
        });
      }
      if (method !== 'GET' && !isHead) {
        return new Response('Method Not Allowed', {
          status: 405,
          headers: {
            Allow: 'GET, HEAD, OPTIONS',
            'Access-Control-Allow-Origin': '*'
          }
        });
      }

      const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
      const parsed = new URL(request.url);
      if (parsed.hostname !== 'local') {
        return new Response(isHead ? null : 'Forbidden', { status: 403, headers: corsHeaders });
      }
      const token = parsed.pathname.replace(/^\/+/, '');
      const entry = mediaRegistry.resolveToken(token);
      if (!entry) {
        return new Response(isHead ? null : 'Not Found', { status: 404, headers: corsHeaders });
      }

      const rangeHeader = request.headers?.get?.('range') ?? null;
      const hasRangeHeader = typeof rangeHeader === 'string' && rangeHeader.trim().length > 0;

      if (entry.size === 0 && !hasRangeHeader) {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': entry.mimeType,
            'Content-Length': '0',
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store'
          }
        });
      }

      const range = parseByteRange(rangeHeader, entry.size);
      if (!range.valid) {
        return new Response(isHead ? null : 'Range Not Satisfiable', {
          status: 416,
          headers: {
            'Content-Range': `bytes */${entry.size}`,
            'Access-Control-Allow-Origin': '*'
          }
        });
      }

      const headers = {
        'Content-Type': entry.mimeType,
        'Content-Length': String(range.length),
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      };

      if (range.partial) {
        headers['Content-Range'] = `bytes ${range.start}-${range.end}/${entry.size}`;
      }

      if (isHead) {
        return new Response(null, {
          status: range.partial ? 206 : 200,
          headers
        });
      }

      const nodeStream = fs.createReadStream(entry.filePath, {
        start: range.start,
        end: range.end
      });
      const webStream = Readable.toWeb(nodeStream);
      return new Response(webStream, {
        status: range.partial ? 206 : 200,
        headers
      });
    } catch {
      return new Response(isHead ? null : 'Internal Media Error', {
        status: 500,
        headers: { 'Access-Control-Allow-Origin': '*' }
      });
    }
  });
}

function importLocalPaths(filePaths) {
  const imported = [];
  if (!Array.isArray(filePaths)) return imported;

  for (const rawPath of filePaths) {
    if (typeof rawPath !== 'string' || !rawPath.trim()) continue;
    const filePath = path.resolve(rawPath.trim());
    const ext = path.extname(filePath).toLowerCase();

    if (ext === '.m3u' || ext === '.m3u8') {
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = parseM3U(raw);
        for (const item of parsed) {
          if (item.sourceType === 'file') {
            const rawLocal = fileUrlToLocalPath(item.sourceUrl) || item.sourceUrl;
            const resolved = path.isAbsolute(rawLocal)
              ? rawLocal
              : path.resolve(path.dirname(filePath), rawLocal);
            const reg = mediaRegistry.registerFile(resolved);
            if (!reg) continue;
            item.localPath = reg.localPath;
            item.sourceUrl = reg.mediaUrl;
            imported.push(item);
          } else if (item.sourceType === 'stream' && isSafeExternalUrl(item.sourceUrl)) {
            imported.push(item);
          }
        }
      } catch {
        // Skip unreadable playlist
      }
      continue;
    }

    const reg = mediaRegistry.registerFile(filePath);
    if (!reg) continue;

    const meta = parseFilenameMetadata(reg.localPath);
    imported.push({
      id: `local-${reg.token.slice(0, 12)}`,
      title: meta.title,
      artist: meta.artist,
      album: 'Local Library',
      genre: meta.genre,
      duration: 0,
      bitrate: 320,
      sampleRate: 44,
      sourceType: 'file',
      localPath: reg.localPath,
      sourceUrl: reg.mediaUrl
    });
  }

  return imported;
}

function configureFlowSession() {
  const flowSession = session.fromPartition(FLOW_PARTITION);
  const chromeUa = buildChromeUserAgent(app.userAgentFallback);
  flowSession.setUserAgent(chromeUa);

  flowSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = new Set(['media', 'audioCapture', 'mediaKeySystem', 'fullscreen']);
    callback(allowed.has(permission));
  });

  return { flowSession, chromeUa };
}

function isFlowSessionCookie(cookie) {
  if (!cookie || !cookie.name || !cookie.value || cookie.value.length < 8) return false;
  const name = String(cookie.name);
  if (/^sb-.*-auth-token(\.\d+)?$/i.test(name)) return true;
  if (/^sb-(access|refresh)-token$/i.test(name)) return true;
  if (/^(flowmusic|producer).*session/i.test(name)) return true;
  if (name === '__session' && /flowmusic\.(app|google)$/i.test(String(cookie.domain || ''))) return true;
  return false;
}

async function inspectWebContentsFlowSession(wc) {
  if (!wc || wc.isDestroyed()) return false;
  try {
    const currentUrl = wc.getURL();
    if (!isFlowMusicUrl(currentUrl)) return false;
    const found = await wc.executeJavaScript(`(() => {
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i) || '';
          if (/^sb-.*-auth-token$/i.test(k) || k === 'supabase.auth.token') {
            const raw = window.localStorage.getItem(k);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            const sessionObj = parsed && (parsed.access_token ? parsed : parsed.currentSession);
            if (sessionObj && (sessionObj.access_token || sessionObj.refresh_token || (sessionObj.user && sessionObj.user.id))) {
              return true;
            }
          }
        }
      } catch {}
      try {
        if (/(?:^|;\\s*)sb-[^=;]*-auth-token(?:\\.\\d+)?=[^;]{8,}/i.test(document.cookie || '')) {
          return true;
        }
      } catch {}
      return false;
    })()`, true);
    return Boolean(found);
  } catch {
    return false;
  }
}

async function checkGoogleAuthStatus() {
  const flowSession = session.fromPartition(FLOW_PARTITION);
  try {
    const [flowAppCookies, flowAppRootCookies, sbCookies, flowGoogleCookies, googleCookies, accountsCookies] =
      await Promise.all([
        flowSession.cookies.get({ url: FLOW_MUSIC_ORIGIN }),
        flowSession.cookies.get({ domain: '.flowmusic.app' }),
        flowSession.cookies.get({ url: 'https://sb.flowmusic.app' }),
        flowSession.cookies.get({ url: 'https://flowmusic.google' }),
        flowSession.cookies.get({ domain: '.google.com' }),
        flowSession.cookies.get({ url: 'https://accounts.google.com' })
      ]);
    const nowSec = Date.now() / 1000;
    const allFlow = [...flowAppCookies, ...flowAppRootCookies, ...sbCookies, ...flowGoogleCookies].filter(
      (c) => !c.expirationDate || c.expirationDate > nowSec
    );
    const allGoogle = [...googleCookies, ...accountsCookies].filter(
      (c) => !c.expirationDate || c.expirationDate > nowSec
    );
    const all = [...allFlow, ...allGoogle];

    const hasFlowCookie = allFlow.some((c) => isFlowSessionCookie(c));

    const googleAuthCookieNames = new Set([
      'SID',
      'HSID',
      'SSID',
      'APISID',
      'SAPISID',
      '__Secure-1PSID',
      '__Secure-3PSID',
      '__Secure-1PAPISID',
      '__Secure-3PAPISID'
    ]);
    const matchedGoogleNames = new Set();
    for (const c of allGoogle) {
      if (googleAuthCookieNames.has(c.name) && c.value && c.value.length > 8) {
        matchedGoogleNames.add(c.name);
      }
    }

    return {
      authenticated: Boolean(hasFlowCookie || flowDomSignedIn),
      hasFlowSession: Boolean(hasFlowCookie || flowDomSignedIn),
      hasGoogleCookies: matchedGoogleNames.size >= 2,
      cookieCount: all.length,
      origin: FLOW_MUSIC_ORIGIN
    };
  } catch {
    return {
      authenticated: Boolean(flowDomSignedIn),
      hasFlowSession: Boolean(flowDomSignedIn),
      hasGoogleCookies: false,
      cookieCount: 0,
      origin: FLOW_MUSIC_ORIGIN
    };
  }
}

function notifyAuthStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  checkGoogleAuthStatus().then((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('flow:auth-changed', status);
    }
  });
}

function normalizeFlowInputUrl(rawInput) {
  if (typeof rawInput !== 'string') return null;
  let candidate = rawInput.trim();
  if (!candidate) return null;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate.replace(/^\/+/, '')}`;
  }
  return isFlowMusicUrl(candidate) ? candidate : null;
}

async function fetchFlowPublicPage(rawUrl) {
  const targetUrl = normalizeFlowInputUrl(rawUrl);
  if (!targetUrl) {
    return {
      ok: false,
      error: 'Please enter a valid https://www.flowmusic.app (or flowmusic.google) URL.',
      tracks: [],
      artists: [],
      playlists: []
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': buildChromeUserAgent(app.userAgentFallback)
      }
    });
    if (!res.ok) {
      return {
        ok: false,
        error: `Google Flow Music returned HTTP ${res.status}.`,
        tracks: [],
        artists: [],
        playlists: []
      };
    }
    const finalUrl = res.url || targetUrl;
    if (!isFlowMusicUrl(finalUrl)) {
      return {
        ok: false,
        error: 'URL redirected outside Google Flow Music.',
        tracks: [],
        artists: [],
        playlists: []
      };
    }
    const html = await res.text();
    const parsed = parseFlowMusicPageHtml(html, finalUrl);
    return { ok: true, ...parsed };
  } catch (err) {
    return {
      ok: false,
      error: err && err.name === 'AbortError' ? 'Timed out connecting to Google Flow Music.' : 'Could not reach Google Flow Music (offline or network unavailable).',
      tracks: [],
      artists: [],
      playlists: []
    };
  } finally {
    clearTimeout(timer);
  }
}

function openExternalFlowLogin(url) {
  const target = url && isSafeExternalUrl(url) ? url : FLOW_MUSIC_ROUTES.login;
  shell.openExternal(target);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('flow:external-auth-opened', { url: target });
  }
}

function attachInAppPopupGuards(winContents, chromeUa, options = {}) {
  winContents.setUserAgent(chromeUa);

  const guardNavigation = (event, url) => {
    if (options.redirectOAuthToBrowser && (isGoogleAuthUrl(url) || isFlowAuthIntermediateUrl(url))) {
      event.preventDefault();
      openExternalFlowLogin(FLOW_MUSIC_ROUTES.login);
      return;
    }
    if (!isAllowedInAppNavigation(url)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
    }
  };

  winContents.on('will-navigate', guardNavigation);
  winContents.on('will-redirect', guardNavigation);
}

function openGoogleAuthWindow(targetUrl) {
  if (authWindow && !authWindow.isDestroyed()) {
    if (targetUrl && isAllowedInAppNavigation(targetUrl)) {
      authWindow.loadURL(targetUrl);
    }
    authWindow.focus();
    return;
  }

  const { chromeUa } = configureFlowSession();
  const startUrl =
    targetUrl && isAllowedInAppNavigation(targetUrl)
      ? targetUrl
      : FLOW_MUSIC_ROUTES.login;

  authWindow = new BrowserWindow({
    width: 560,
    height: 720,
    minWidth: 420,
    minHeight: 540,
    title: 'Sign in — Google Flow Music',
    parent: mainWindow || undefined,
    autoHideMenuBar: true,
    backgroundColor: '#0b0f1f',
    icon: getIconPath(),
    webPreferences: {
      partition: FLOW_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  attachInAppPopupGuards(authWindow.webContents, chromeUa);

  authWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInAppNavigation(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            partition: FLOW_PARTITION,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  authWindow.webContents.on('did-create-window', (childWindow) => {
    attachInAppPopupGuards(childWindow.webContents, chromeUa);
  });

  let authCompleted = false;
  let pollTimer = null;

  const checkAuthCompletion = async (navUrl) => {
    if (authCompleted || !authWindow || authWindow.isDestroyed()) return;
    const url = navUrl || authWindow.webContents.getURL();
    const hasLocalSession = await inspectWebContentsFlowSession(authWindow.webContents);
    if (hasLocalSession) {
      flowDomSignedIn = true;
    }

    const status = await checkGoogleAuthStatus();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('flow:auth-changed', status);
    }

    // Only finish once OAuth /auth callback has completed and navigated onto the Flow Music app itself
    if (status.authenticated && isFlowMusicUrl(url) && !isFlowAuthIntermediateUrl(url)) {
      authCompleted = true;
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('flow:auth-completed', { url, ...status });
      }
      setTimeout(() => {
        if (authWindow && !authWindow.isDestroyed()) {
          authWindow.close();
        }
      }, 500);
    }
  };

  authWindow.webContents.on('did-navigate', (_e, url) => checkAuthCompletion(url));
  authWindow.webContents.on('did-navigate-in-page', (_e, url) => checkAuthCompletion(url));
  authWindow.webContents.on('did-finish-load', () => checkAuthCompletion());

  pollTimer = setInterval(() => {
    checkAuthCompletion();
  }, 1000);

  authWindow.on('closed', () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    authWindow = null;
    notifyAuthStatus();
  });

  authWindow.loadURL(startUrl);
}

function getIconPath() {
  const pngPath = path.join(__dirname, '..', 'assets', 'icon.png');
  return fs.existsSync(pngPath) ? pngPath : undefined;
}

function createMainWindow() {
  const persisted = readPersistedState();
  const { width, height } = clampWindowSize(persisted.windowWidth, persisted.windowHeight);
  const { chromeUa } = configureFlowSession();

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 460,
    minHeight: SHADE_HEIGHT,
    frame: false,
    transparent: false,
    backgroundColor: '#111318',
    title: 'FlowAmp — Google Flow Music Player',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);

  // Prevent accidental navigation of the main Electron shell (e.g. dragging a link/HTML onto the window)
  const indexHref = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== indexHref && !url.startsWith(`${indexHref}#`) && !url.startsWith(`${indexHref}?`)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Enforce safe navigation on embedded Flow Music webviews
  mainWindow.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    if (params.src && !isAllowedInAppNavigation(params.src)) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preloadURL;
    webPreferences.preload = path.join(__dirname, 'flow-bridge.js');
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = false;
    params.partition = FLOW_PARTITION;
    params.useragent = chromeUa;
  });

  mainWindow.webContents.on('did-attach-webview', (_event, webviewContents) => {
    attachInAppPopupGuards(webviewContents, chromeUa, { redirectOAuthToBrowser: true });

    webviewContents.setWindowOpenHandler(({ url }) => {
      if (isGoogleAuthUrl(url) || isFlowAuthIntermediateUrl(url)) {
        openExternalFlowLogin(FLOW_MUSIC_ROUTES.login);
        return { action: 'deny' };
      }
      if (isAllowedInAppNavigation(url)) {
        webviewContents.loadURL(url);
        return { action: 'deny' };
      }
      if (isSafeExternalUrl(url)) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });

    webviewContents.on('did-create-window', (childWindow) => {
      attachInAppPopupGuards(childWindow.webContents, chromeUa, { redirectOAuthToBrowser: true });
    });

    const syncWebviewAuth = async () => {
      const hasLocal = await inspectWebContentsFlowSession(webviewContents);
      if (hasLocal) {
        flowDomSignedIn = true;
      }
      notifyAuthStatus();
    };

    webviewContents.on('did-navigate', syncWebviewAuth);
    webviewContents.on('did-navigate-in-page', syncWebviewAuth);
  });

  mainWindow.on('resize', () => {
    if (isShaded || !mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized()) return;
    if (resizeSaveTimer) clearTimeout(resizeSaveTimer);
    resizeSaveTimer = setTimeout(() => {
      resizeSaveTimer = null;
      if (isShaded || !mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized()) return;
      const [w, h] = mainWindow.getSize();
      if (h > SHADE_HEIGHT + 40) {
        writePersistedState({ windowWidth: w, windowHeight: h });
      }
    }, 250);
  });

  mainWindow.on('closed', () => {
    if (resizeSaveTimer) {
      clearTimeout(resizeSaveTimer);
      resizeSaveTimer = null;
    }
    if (authWindow && !authWindow.isDestroyed()) {
      authWindow.close();
    }
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function registerIpcHandlers() {
  ipcMain.handle('app:get-info', () => ({
    name: 'FlowAmp',
    version: app.getVersion(),
    platform: process.platform,
    flowOrigin: FLOW_MUSIC_ORIGIN,
    flowRoutes: FLOW_MUSIC_ROUTES
  }));

  ipcMain.handle('state:load', () => readPersistedState());
  ipcMain.handle('state:save', (_event, partial) => writePersistedState(partial));

  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (isShaded) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:toggle-always-on-top', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    return next;
  });

  ipcMain.handle('window:set-shade', (_event, shaded) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const nextShaded = Boolean(shaded);
    if (nextShaded === isShaded) return isShaded;

    if (nextShaded) {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      savedBoundsBeforeShade = mainWindow.getBounds();
      isShaded = true;
      mainWindow.setMinimumSize(460, SHADE_HEIGHT);
      mainWindow.setSize(Math.min(Math.max(savedBoundsBeforeShade.width, 520), 780), SHADE_HEIGHT, true);
    } else {
      isShaded = false;
      mainWindow.setMinimumSize(460, 420);
      const restoreW = savedBoundsBeforeShade ? Math.max(savedBoundsBeforeShade.width, 460) : DEFAULT_WIDTH;
      const restoreH = savedBoundsBeforeShade ? Math.max(savedBoundsBeforeShade.height, 560) : DEFAULT_HEIGHT;
      mainWindow.setSize(restoreW, restoreH, true);
    }
    return isShaded;
  });

  ipcMain.handle('window:set-compact', (_event, compact) => {
    if (!mainWindow || mainWindow.isDestroyed() || isShaded) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    if (compact) {
      mainWindow.setSize(520, 680, true);
      return true;
    }
    mainWindow.setSize(DEFAULT_WIDTH, DEFAULT_HEIGHT, true);
    return false;
  });

  ipcMain.handle('flow:get-auth-status', () => checkGoogleAuthStatus());

  ipcMain.handle('flow:report-dom-auth', (_event, signedIn) => {
    flowDomSignedIn = Boolean(signedIn);
    return checkGoogleAuthStatus();
  });

  ipcMain.handle('flow:open-auth', (_event, url) => {
    // Google blocks OAuth inside embedded Electron webviews (RFC 8252 Use Secure Browsers policy);
    // open Google Flow Music login cleanly in the user's real system browser instead.
    openExternalFlowLogin(url || FLOW_MUSIC_ROUTES.login);
    return true;
  });

  ipcMain.handle('flow:fetch-explore-feed', () => fetchFlowPublicPage(FLOW_MUSIC_ROUTES.explore));

  ipcMain.handle('flow:import-url', (_event, url) => fetchFlowPublicPage(url));

  ipcMain.handle('flow:sign-out', async () => {
    flowDomSignedIn = false;
    if (authWindow && !authWindow.isDestroyed()) {
      authWindow.close();
    }
    const flowSession = session.fromPartition(FLOW_PARTITION);
    await flowSession.clearStorageData({
      storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage']
    });
    notifyAuthStatus();
    return { authenticated: false };
  });

  ipcMain.handle('shell:open-external', (_event, url) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });

  ipcMain.handle('dialog:open-audio-files', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Add Audio Files or Playlists to FlowAmp',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Audio & Playlists', extensions: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'webm', 'm3u', 'm3u8'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (result.canceled || !Array.isArray(result.filePaths)) return [];
    return importLocalPaths(result.filePaths);
  });

  ipcMain.handle('files:import-paths', (_event, filePaths) => {
    return importLocalPaths(filePaths);
  });

  ipcMain.handle('dialog:export-m3u', async (_event, { filename, content }) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { saved: false };
    const safeName = String(filename || 'flowamp-playlist.m3u8').replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export FlowAmp Playlist (.m3u8)',
      defaultPath: safeName.endsWith('.m3u8') || safeName.endsWith('.m3u') ? safeName : `${safeName}.m3u8`,
      filters: [{ name: 'M3U Playlist', extensions: ['m3u8', 'm3u'] }]
    });
    if (result.canceled || !result.filePath) return { saved: false };
    fs.writeFileSync(result.filePath, String(content || '#EXTM3U\n'), 'utf8');
    return { saved: true, filePath: result.filePath };
  });
}

app.whenReady().then(() => {
  registerMediaProtocol();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
