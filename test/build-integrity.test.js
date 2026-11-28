'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('package.json stays pinned at 0.0.1-alpha and points to existing main entry', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.0.1-alpha');
  assert.ok(fs.existsSync(path.join(ROOT, pkg.main)));
});

test('every JS file in src/ and scripts/ compiles cleanly without syntax errors', () => {
  const collectJs = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectJs(full));
      else if (entry.name.endsWith('.js')) out.push(full);
    }
    return out;
  };

  const files = [...collectJs(path.join(ROOT, 'src')), ...collectJs(path.join(ROOT, 'scripts'))];
  assert.ok(files.length >= 12);
  for (const file of files) {
    let code = fs.readFileSync(file, 'utf8');
    if (code.startsWith('#!')) {
      code = code.slice(code.indexOf('\n'));
    }
    assert.doesNotThrow(() => new vm.Script(code, { filename: file }), `Syntax error in ${file}`);
  }
});

test('every document.getElementById reference in app.js exists in index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  const idRegex = /document\.getElementById\(['"]([^'"]+)['"]\)/g;
  const missing = [];
  let match;
  let checked = 0;
  while ((match = idRegex.exec(appJs)) !== null) {
    checked++;
    const id = match[1];
    const hasId = html.includes(`id="${id}"`) || html.includes(`id='${id}'`);
    if (!hasId) missing.push(id);
  }
  assert.ok(checked >= 50, `Expected >= 50 DOM ID lookups in app.js, found ${checked}`);
  assert.deepEqual(missing, [], `Missing DOM IDs in index.html: ${missing.join(', ')}`);
});

test('all script and stylesheet references in index.html exist on disk', () => {
  const htmlPath = path.join(ROOT, 'src', 'renderer', 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const dir = path.dirname(htmlPath);

  const refs = [];
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = m[1];
    if (!/^https?:\/\//i.test(ref)) refs.push(ref);
  }
  assert.ok(refs.length >= 10);
  for (const ref of refs) {
    const resolved = path.resolve(dir, ref);
    assert.ok(fs.existsSync(resolved), `Missing referenced asset: ${ref} (${resolved})`);
  }
});

test('generated icon.png (512x512) and icon.ico have valid headers when built', () => {
  const iconPath = path.join(ROOT, 'assets', 'icon.png');
  assert.ok(fs.existsSync(iconPath), 'Expected assets/icon.png to exist');
  const buf = fs.readFileSync(iconPath);
  assert.deepEqual(Array.from(buf.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(buf.readUInt32BE(16), 512, 'Expected 512px PNG width for AppImage/macOS');
  assert.equal(buf.readUInt32BE(20), 512, 'Expected 512px PNG height for AppImage/macOS');
  assert.ok(buf.length > 2000);

  const icoPath = path.join(ROOT, 'assets', 'icon.ico');
  assert.ok(fs.existsSync(icoPath), 'Expected assets/icon.ico to exist for Windows .exe');
  const ico = fs.readFileSync(icoPath);
  assert.deepEqual(Array.from(ico.subarray(0, 4)), [0, 0, 1, 0], 'Expected valid ICO header');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const linuxTargets = (pkg.build?.linux?.target || []).map((t) => (typeof t === 'string' ? t : t.target));
  const winTargets = (pkg.build?.win?.target || []).map((t) => (typeof t === 'string' ? t : t.target));
  const macTargets = (pkg.build?.mac?.target || []).map((t) => (typeof t === 'string' ? t : t.target));
  assert.ok(linuxTargets.includes('AppImage'), 'Expected Linux AppImage target');
  assert.ok(winTargets.includes('nsis') && winTargets.includes('portable'), 'Expected Windows .exe targets');
  assert.ok(macTargets.includes('dmg'), 'Expected macOS .dmg target');
});

test('packaged portable ELF executable embeds FlowAmp app without default_app.asar', () => {
  const binPath = path.join(ROOT, 'dist', 'flowamp-linux-x64', 'flowamp');
  if (!fs.existsSync(binPath)) return;

  const stat = fs.statSync(binPath);
  assert.ok((stat.mode & 0o111) !== 0, 'flowamp binary must be executable');

  const fd = fs.openSync(binPath, 'r');
  const header = Buffer.alloc(4);
  fs.readSync(fd, header, 0, 4, 0);
  fs.closeSync(fd);
  assert.deepEqual(Array.from(header), [0x7f, 0x45, 0x4c, 0x46], 'Expected valid ELF magic bytes');

  assert.ok(fs.existsSync(path.join(ROOT, 'dist', 'flowamp-linux-x64', 'resources', 'app', 'src', 'main.js')));
  assert.equal(
    fs.existsSync(path.join(ROOT, 'dist', 'flowamp-linux-x64', 'resources', 'default_app.asar')),
    false
  );
});

test('packaged single-file .run executable and .deb installer have valid headers and payloads', () => {
  const runPath = path.join(ROOT, 'dist', 'FlowAmp-0.0.1-alpha-linux-x64.run');
  if (fs.existsSync(runPath)) {
    const stat = fs.statSync(runPath);
    assert.ok((stat.mode & 0o111) !== 0, '.run file must be executable');

    const fd = fs.openSync(runPath, 'r');
    const head = Buffer.alloc(2048);
    fs.readSync(fd, head, 0, 2048, 0);
    fs.closeSync(fd);

    const headText = head.toString('latin1');
    assert.ok(headText.startsWith('#!/usr/bin/env bash\n'));
    const marker = '__FLOWAMP_ARCHIVE_BELOW__\n';
    const markerIdx = headText.indexOf(marker);
    assert.ok(markerIdx > 0, 'Expected archive marker in .run stub');
    const gzOffset = markerIdx + marker.length;
    assert.equal(head[gzOffset], 0x1f, 'Expected gzip magic byte 0x1f after marker');
    assert.equal(head[gzOffset + 1], 0x8b, 'Expected gzip magic byte 0x8b after marker');
  }

  const debPath = path.join(ROOT, 'dist', 'flowamp_0.0.1-alpha_amd64.deb');
  if (fs.existsSync(debPath)) {
    const fd = fs.openSync(debPath, 'r');
    const magic = Buffer.alloc(8);
    fs.readSync(fd, magic, 0, 8, 0);
    fs.closeSync(fd);
    assert.equal(magic.toString('ascii'), '!<arch>\n', 'Expected valid Debian ar archive header');
  }
});

test('main.js enforces will-navigate across mainWindow, authWindow, and webview and registers flowamp-media protocol', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.ok(mainSrc.includes("mainWindow.webContents.on('will-navigate'"), 'Expected mainWindow will-navigate guard');
  assert.ok(mainSrc.includes("winContents.on('will-navigate'"), 'Expected shared popup/auth/webview will-navigate guard');
  assert.ok(mainSrc.includes("winContents.on('will-redirect'"), 'Expected shared popup/auth/webview will-redirect guard');
  assert.ok(mainSrc.includes('attachInAppPopupGuards(authWindow.webContents'), 'Expected authWindow guard');
  assert.ok(mainSrc.includes('attachInAppPopupGuards(webviewContents'), 'Expected webview guard');
  assert.ok(mainSrc.includes('attachInAppPopupGuards(childWindow.webContents'), 'Expected child popup guard');
  assert.ok(mainSrc.includes("protocol.handle('flowamp-media'"), 'Expected flowamp-media protocol handler in main.js');
  assert.equal(mainSrc.includes("url.includes('accounts.google.com')"), false, 'Must not use unsafe substring URL check');
  assert.ok(mainSrc.includes('isGoogleAuthUrl(url)'), 'Expected isGoogleAuthUrl(url) check');
});

test('renderer CSS avoids deprecated slider-vertical appearance and defines dark-LCD contrast overrides', () => {
  const baseCss = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles', 'base.css'), 'utf8');
  const themesCss = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles', 'themes.css'), 'utf8');
  assert.equal(baseCss.includes('-webkit-appearance: slider-vertical'), false, 'Deprecated slider-vertical should be removed');
  assert.ok(baseCss.includes('--text-lcd-muted'), 'Expected --text-lcd-muted variable in base.css');
  assert.ok(themesCss.includes('html[data-theme="nordic-paper"] .viz-mode-tag'), 'Expected light-theme viz-mode-tag override');
});
