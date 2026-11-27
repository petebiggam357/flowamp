#!/usr/bin/env node
'use strict';

/**
 * Packages FlowAmp into real, standalone Linux desktop executables:
 *   1. dist/flowamp-linux-x64/flowamp             (Native ELF Electron binary + resources/app/)
 *   2. dist/FlowAmp-0.0.1-alpha-linux-x64.run     (Single-file self-contained desktop executable!)
 *   3. dist/flowamp_0.0.1-alpha_amd64.deb         (Debian / Ubuntu / Pop!_OS installer with .desktop entry)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = PKG.version;
const DIST_DIR = path.join(ROOT, 'dist');
const PORTABLE_DIR = path.join(DIST_DIR, 'flowamp-linux-x64');
const PORTABLE_ONLY = process.argv.includes('--portable-only');

function findElectronSource() {
  const envDir = process.env.ELECTRON_DIST_DIR;
  if (envDir && fs.existsSync(path.join(envDir, 'electron'))) {
    return { type: 'dir', path: envDir };
  }

  const globalDist = '/usr/local/lib/node_modules/electron/dist';
  if (fs.existsSync(path.join(globalDist, 'electron'))) {
    return { type: 'dir', path: globalDist };
  }

  const localDist = path.join(ROOT, 'node_modules', 'electron', 'dist');
  if (fs.existsSync(path.join(localDist, 'electron'))) {
    return { type: 'dir', path: localDist };
  }

  const cacheDir = path.join(os.homedir(), '.cache', 'electron');
  if (fs.existsSync(cacheDir)) {
    const zips = fs
      .readdirSync(cacheDir)
      .filter((name) => /^electron-v.*-linux-x64\.zip$/.test(name))
      .sort()
      .reverse();
    if (zips.length > 0) {
      return { type: 'zip', path: path.join(cacheDir, zips[0]) };
    }
  }

  throw new Error(
    'No Electron Linux x64 runtime found. Install electron globally or set ELECTRON_DIST_DIR.'
  );
}

function copyRecursive(src, dest) {
  const stat = fs.lstatSync(src);
  if (stat.isSymbolicLink()) {
    const linkTarget = fs.readlinkSync(src);
    fs.symlinkSync(linkTarget, dest);
    return;
  }
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
    return;
  }
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, stat.mode);
}

function stagePortableBundle(source) {
  console.log(`[1/3] Staging standalone Electron bundle from ${source.path}...`);
  fs.rmSync(PORTABLE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PORTABLE_DIR, { recursive: true });

  if (source.type === 'dir') {
    copyRecursive(source.path, PORTABLE_DIR);
  } else {
    execFileSync('unzip', ['-q', '-o', source.path, '-d', PORTABLE_DIR], { stdio: 'inherit' });
  }

  // Rename native Electron ELF binary -> flowamp
  const origBin = path.join(PORTABLE_DIR, 'electron');
  const namedBin = path.join(PORTABLE_DIR, 'flowamp');
  if (fs.existsSync(origBin)) {
    fs.renameSync(origBin, namedBin);
    fs.chmodSync(namedBin, 0o755);
  }

  // Remove default Electron demo app
  const defaultAsar = path.join(PORTABLE_DIR, 'resources', 'default_app.asar');
  if (fs.existsSync(defaultAsar)) {
    fs.rmSync(defaultAsar, { force: true });
  }

  // Copy FlowAmp application files into resources/app/
  const appDest = path.join(PORTABLE_DIR, 'resources', 'app');
  fs.mkdirSync(appDest, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(appDest, 'package.json'));
  copyRecursive(path.join(ROOT, 'src'), path.join(appDest, 'src'));
  if (fs.existsSync(path.join(ROOT, 'assets'))) {
    copyRecursive(path.join(ROOT, 'assets'), path.join(appDest, 'assets'));
  }

  // Add convenient launcher script next to native binary
  const launcherPath = path.join(PORTABLE_DIR, 'launch-flowamp.sh');
  const launcherScript = `#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
EXTRA_ARGS=()
if [[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" == "1" ]] || [[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" == "0" ]]; then
  EXTRA_ARGS+=(--no-sandbox)
fi
exec "\${HERE}/flowamp" "\${EXTRA_ARGS[@]}" "\$@"
`;
  fs.writeFileSync(launcherPath, launcherScript, { mode: 0o755 });

  console.log(`      -> Built portable executable: ${namedBin}`);
  return namedBin;
}

function buildSingleFileRunExecutable() {
  console.log('[2/3] Building single-file self-contained desktop executable (.run)...');
  const tarPath = path.join(DIST_DIR, '.flowamp-payload.tar.gz');
  const runPath = path.join(DIST_DIR, `FlowAmp-${VERSION}-linux-x64.run`);

  fs.rmSync(tarPath, { force: true });
  execFileSync('tar', ['-czf', tarPath, '-C', PORTABLE_DIR, '.'], { stdio: 'inherit' });

  const payload = fs.readFileSync(tarPath);
  const hash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);

  const stub = `#!/usr/bin/env bash
# FlowAmp v${VERSION} — Self-Contained Standalone Linux Desktop Executable
set -euo pipefail
if [[ "\${1:-}" == "--version" ]]; then
  echo "FlowAmp ${VERSION} (linux-x64)"
  exit 0
fi
if [[ "\${1:-}" == "--help" || "\${1:-}" == "-h" ]]; then
  echo "FlowAmp ${VERSION} — Winamp-inspired Desktop Player for Google Flow Music"
  echo "Usage: \$0 [--version | --help | --extract-only | <electron flags>]"
  exit 0
fi

APP_HASH="${hash}"
RUNTIME_DIR="\${FLOWAMP_RUNTIME_DIR:-\${XDG_DATA_HOME:-\$HOME/.local/share}/flowamp-runtime/${VERSION}-\${APP_HASH}}"
STAMP="\${RUNTIME_DIR}/.ready"

if [[ ! -f "\${STAMP}" ]]; then
  PARENT_DIR="$(dirname "\${RUNTIME_DIR}")"
  mkdir -p "\${PARENT_DIR}"
  TMP_DIR="\${RUNTIME_DIR}.tmp.$$"
  rm -rf "\${TMP_DIR}"
  mkdir -p "\${TMP_DIR}"
  trap 'rm -rf "\${TMP_DIR}"' ERR INT TERM
  ARCHIVE_LINE="$(LC_ALL=C awk '/^__FLOWAMP_ARCHIVE_BELOW__$/ {print NR + 1; exit 0;}' "\$0")"
  tail -n "+\${ARCHIVE_LINE}" "\$0" | tar -xzf - -C "\${TMP_DIR}"
  chmod +x "\${TMP_DIR}/flowamp"
  touch "\${TMP_DIR}/.ready"
  if [[ -d "\${RUNTIME_DIR}" && ! -f "\${STAMP}" ]]; then
    rm -rf "\${RUNTIME_DIR}"
  fi
  if [[ ! -d "\${RUNTIME_DIR}" ]]; then
    mv "\${TMP_DIR}" "\${RUNTIME_DIR}"
  else
    rm -rf "\${TMP_DIR}"
  fi
  trap - ERR INT TERM
fi

if [[ "\${1:-}" == "--extract-only" ]]; then
  echo "\${RUNTIME_DIR}"
  exit 0
fi

EXTRA_ARGS=()
if [[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" == "1" ]] || [[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" == "0" ]]; then
  EXTRA_ARGS+=(--no-sandbox)
fi

exec "\${RUNTIME_DIR}/flowamp" "\${EXTRA_ARGS[@]}" "\$@"
exit 0
__FLOWAMP_ARCHIVE_BELOW__
`;

  const outStream = fs.openSync(runPath, 'w', 0o755);
  try {
    fs.writeSync(outStream, Buffer.from(stub, 'utf8'));
    fs.writeSync(outStream, payload);
  } finally {
    fs.closeSync(outStream);
  }
  fs.chmodSync(runPath, 0o755);
  fs.rmSync(tarPath, { force: true });

  const sizeMb = (fs.statSync(runPath).size / (1024 * 1024)).toFixed(1);
  console.log(`      -> Built single-file executable: ${runPath} (${sizeMb} MB)`);
  return runPath;
}

function buildDebianPackage() {
  console.log('[3/3] Building Debian / Ubuntu / Pop!_OS .deb installer package...');
  const stageDir = path.join(DIST_DIR, '.deb-stage');
  const debPath = path.join(DIST_DIR, `flowamp_${VERSION}_amd64.deb`);

  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(stageDir, 'DEBIAN'), { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'opt', 'flowamp'), { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'usr', 'bin'), { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'usr', 'share', 'applications'), { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'usr', 'share', 'icons', 'hicolor', '256x256', 'apps'), { recursive: true });

  copyRecursive(PORTABLE_DIR, path.join(stageDir, 'opt', 'flowamp'));

  const wrapper = `#!/usr/bin/env bash
EXTRA_ARGS=()
if [[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" == "1" ]] || [[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" == "0" ]]; then
  EXTRA_ARGS+=(--no-sandbox)
fi
exec /opt/flowamp/flowamp "\${EXTRA_ARGS[@]}" "$@"
`;
  fs.writeFileSync(path.join(stageDir, 'usr', 'bin', 'flowamp'), wrapper, { mode: 0o755 });

  const desktopEntry = `[Desktop Entry]
Name=FlowAmp
Comment=Winamp-inspired Google Flow Music Desktop Player with 10 Built-in Themes
Exec=/usr/bin/flowamp %U
Icon=flowamp
Terminal=false
Type=Application
Categories=AudioVideo;Audio;Player;Music;
StartupWMClass=flowamp
`;
  fs.writeFileSync(path.join(stageDir, 'usr', 'share', 'applications', 'flowamp.desktop'), desktopEntry, { mode: 0o644 });

  const iconSrc = path.join(ROOT, 'assets', 'icon.png');
  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(stageDir, 'usr', 'share', 'icons', 'hicolor', '256x256', 'apps', 'flowamp.png'));
  }

  const control = `Package: flowamp
Version: ${VERSION}
Section: sound
Priority: optional
Architecture: amd64
Maintainer: FlowAmp Contributors <dev@flowamp.local>
Depends: libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libuuid1, libsecret-1-0
Description: Winamp-inspired desktop player for Google Flow Music
 FlowAmp brings the iconic modular Winamp desktop player experience to
 Google Flow Music with 10 built-in retro-to-modern skins, a real-time
 10-band graphic equalizer, 4-mode audio visualizer, Google Sign-In,
 and unified artist & playlist search.
`;
  fs.writeFileSync(path.join(stageDir, 'DEBIAN', 'control'), control, { mode: 0o644 });

  execFileSync('dpkg-deb', ['--build', '--root-owner-group', stageDir, debPath], { stdio: 'inherit' });
  fs.rmSync(stageDir, { recursive: true, force: true });

  const sizeMb = (fs.statSync(debPath).size / (1024 * 1024)).toFixed(1);
  console.log(`      -> Built .deb package: ${debPath} (${sizeMb} MB)`);
  return debPath;
}

function main() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const source = findElectronSource();
  stagePortableBundle(source);

  if (!PORTABLE_ONLY) {
    buildSingleFileRunExecutable();
    try {
      buildDebianPackage();
    } catch (err) {
      console.warn(`Skipping .deb build (${err.message})`);
    }
  }

  console.log('\nBuild complete! Executables are ready in dist/.');
}

main();
