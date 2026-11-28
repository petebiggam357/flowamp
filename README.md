<div align="center">
  <img src="assets/icon.svg" alt="FlowAmp Logo" width="112" height="112" />

  <h1>⚡ FlowAmp</h1>

  <p>
    <strong>The Winamp-inspired desktop music player for <a href="https://www.flowmusic.app">Google Flow Music</a></strong><br />
    10 built-in retro-to-modern themes · Real 10-band Web Audio EQ · 4-mode 60fps visualizer · Live Flow Music streaming
  </p>

  <p>
    <a href="https://github.com/petebiggam357/flowamp/releases/tag/v0.0.1-alpha">
      <img src="https://img.shields.io/badge/release-v0.0.1--alpha-ff5e3a?style=for-the-badge" alt="Release v0.0.1-alpha" />
    </a>
    <a href="https://github.com/petebiggam357/flowamp/actions/workflows/release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/petebiggam357/flowamp/release.yml?style=for-the-badge&label=builds" alt="Build Status" />
    </a>
    <img src="https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS-4285f4?style=for-the-badge" alt="Platforms" />
    <img src="https://img.shields.io/badge/themes-10%20Built--In-a142f4?style=for-the-badge" alt="10 Built-In Themes" />
    <img src="https://img.shields.io/badge/tests-54%20passing-34a853?style=for-the-badge" alt="54 Tests Passing" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-00c896?style=for-the-badge" alt="MIT License" />
    </a>
  </p>

  <p>
    <a href="#-download"><strong>Download (.AppImage / .exe / .dmg)</strong></a> ·
    <a href="#-10-built-in-themes"><strong>10 Themes</strong></a> ·
    <a href="#-features"><strong>Features</strong></a> ·
    <a href="#-keyboard-shortcuts"><strong>Shortcuts</strong></a> ·
    <a href="#-build-from-source"><strong>Build From Source</strong></a>
  </p>
</div>

---

## 📦 Download

Grab the latest pre-built installer for your OS from the [**`v0.0.1-alpha` GitHub Release**](https://github.com/petebiggam357/flowamp/releases/tag/v0.0.1-alpha):

| Platform | Package | Artifact | Quick Start |
| :--- | :--- | :--- | :--- |
| **Linux (Universal)** | **AppImage** | [`FlowAmp-0.0.1-alpha-linux-x64.AppImage`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-linux-x64.AppImage) | `chmod +x FlowAmp-0.0.1-alpha-linux-x64.AppImage && ./FlowAmp-0.0.1-alpha-linux-x64.AppImage` |
| **Ubuntu / Pop!_OS / Debian** | **`.deb` Package** | [`FlowAmp-0.0.1-alpha-linux-x64.deb`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-linux-x64.deb) | `sudo dpkg -i FlowAmp-0.0.1-alpha-linux-x64.deb && flowamp` |
| **Windows (64-bit)** | **Installer `.exe`** | [`FlowAmp-0.0.1-alpha-win-x64-setup.exe`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-win-x64-setup.exe) | Double-click to install with Desktop & Start Menu shortcuts |
| **Windows (Portable)** | **Standalone `.exe`** | [`FlowAmp-0.0.1-alpha-win-x64-portable.exe`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-win-x64-portable.exe) | Run directly from any folder — zero install required |
| **macOS (Apple Silicon)** | **`.dmg` (M1–M4)** | [`FlowAmp-0.0.1-alpha-mac-arm64.dmg`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-mac-arm64.dmg) | Open `.dmg` and drag **FlowAmp** to `/Applications` |
| **macOS (Intel)** | **`.dmg` (x64)** | [`FlowAmp-0.0.1-alpha-mac-x64.dmg`](https://github.com/petebiggam357/flowamp/releases/download/v0.0.1-alpha/FlowAmp-0.0.1-alpha-mac-x64.dmg) | Open `.dmg` and drag **FlowAmp** to `/Applications` |

> **Pre-release (`0.0.1-alpha`) OS notes:**
> - **Linux AppImage**: If Ubuntu/Pop!_OS restricts unprivileged user namespaces, run with `--no-sandbox`.
> - **Windows**: Because alpha builds are not Authenticode-signed yet, click **More info → Run anyway** if SmartScreen prompts.
> - **macOS**: Because alpha builds are ad-hoc signed, run `xattr -cr /Applications/FlowAmp.app` once if Gatekeeper blocks first launch.

---

## ✨ Features

- **🎛️ Iconic Modular Winamp Desktop UX**: Frameless draggable titlebar, **Windowshade collapse bar** (`Ctrl+W` or double-click titlebar) with mini transport controls, **Always-on-Top pin** (`A`), Clutterbar (`O / A / I / D / V`), scrolling LED marquee, elapsed/remaining LED clock, seek bar, volume & stereo balance sliders, shuffle, and repeat (`Off / All / One`).
- **🎨 10 Distinct Built-In Skins (Retro → Modern)**: Every skin completely transforms window chassis geometry, bevels/glass/CRT scanlines, typography, sliders, and Canvas 2D visualizer palettes—switch instantaneously with `Ctrl+1`..`Ctrl+0` or `[` / `]`.
- **⚡ Live Public Google Flow Music Streaming**: Automatically fetches featured public tracks, creators, cover art, style prompts, and lyrics from `https://www.flowmusic.app/explore` and streams their CORS-enabled `.m4a` audio **natively through the 10-band Web Audio EQ and 60fps visualizer**.
- **🔗 Paste Any Public Flow Music URL**: Paste any public `https://www.flowmusic.app/song/...` or `/playlist/...` link right into the queue bar to stream it immediately with EQ, cover art, and scrollable lyrics in the Track Inspector (`I`).
- **🔎 Unified Search across Artists, Tracks & Playlists**: Instant weighted search across live Google Flow Music tracks & creators, curated showcase sessions, custom playlists, favorites, and local audio files—plus an embedded **Live Explore** browser tab.
- **🎚️ Real 10-Band Graphic Equalizer**: Hardware-style Web Audio API `BiquadFilterNode` 10-band EQ (`60Hz` – `16kHz`) with Preamp, bypass toggle, and **10 studio presets** (*Flat*, *Bass Boost*, *Club*, *Dance / House*, *Lyria Electronic*, *Full Bass & Treble*, *Flow Session Live*, *Pop*, *Rock / Indie*, *Vocal Clarity*).
- **📊 4-Mode 60fps Audio Visualizer**: Click the visualizer or press `V` on the Clutterbar to cycle between **Spectrum Analyzer (with falling peaks)**, **Oscilloscope Waveform**, **Aurora Radial Pulse**, and **Dual Stereo VU Meters**.
- **💿 Local Audio, Drag-and-Drop & `.m3u8` Playlists**: Drag and drop `.mp3`, `.wav`, `.ogg`, `.flac`, `.m4a`, `.aac`, `.opus`, `.webm`, or `.m3u8` files directly onto the queue. Served through an allowlisted `flowamp-media://` HTTP `206` byte-range protocol so local files get full Web Audio EQ + FFT visuals. Includes an offline-playable **Flow Showcase Synth** engine when disconnected.

---

## 🎨 10 Built-In Themes

Switch instantly with **`Ctrl+1`–`Ctrl+0`**, cycle with **`[` / `]`**, or open the visual **10-Theme Skin Studio** with **`Ctrl+T`**.

| Shortcut | Theme ID | Theme Name | Era / Vibe | Signature Palette |
| :---: | :--- | :--- | :--- | :--- |
| `Ctrl+1` | `winamp-classic` | **Winamp 2.91 Classic** | 1998 Retro Gunmetal & Green Phosphor LED | `#1e222a` · `#00ff41` · `#f5d300` |
| `Ctrl+2` | `cyber-neon` | **Cyberpunk 2099** | Neo-Retro Chamfered Neon Magenta/Cyan + Scanlines | `#070410` · `#ff00aa` · `#00f5ff` |
| `Ctrl+3` | `frutiger-aero` | **Aero Glass 2007** | Y2K Aqua Glassmorphism & Glossy Pill Controls | `#0d2c4a` · `#38d9ff` · `#5cffb0` |
| `Ctrl+4` | `vaporwave-95` | **Vaporwave '95** | Windows 95 3D Bevels + Sunset Synth Gradients | `#c0c0c0` · `#ff6ec7` · `#00f0ff` |
| `Ctrl+5` | `modern-obsidian` | **Obsidian Studio** | 2026 Minimalist Dark Console & Coral Accents | `#0f1115` · `#ff5e3a` · `#ff9f43` |
| `Ctrl+6` | `apple-hi-fi` | **Brushed Hi-Fi Deck** | 2004 Machined Brushed Aluminum & Amber LCD | `#cfd4da` · `#ffb020` · `#2563eb` |
| `Ctrl+7` | `synthwave-cassette` | **Cassette Deck 1984** | Analog Walnut Side Rails & Orange VFD Display | `#1b1714` · `#5c3a21` · `#ff8c24` |
| `Ctrl+8` | `terminal-matrix` | **Phosphor Terminal** | CRT Monochrome Green Hacker Terminal + Scanlines | `#020804` · `#33ff66` · `#b8ffcc` |
| `Ctrl+9` | `nordic-paper` | **Nordic Daylight** | Modern Light Dieter Rams Studio Ergonomics | `#f6f4ef` · `#18181b` · `#e85d04` |
| `Ctrl+0` | `flow-aurora` | **Google Flow Aurora** | AI-Native Cosmic Frosted Glass & Lyria Gradients | `#0b0f1f` · `#4285f4` · `#a142f4` |

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `Z` / `X` / `C` / `V` / `B` | Classic Winamp Transport: Previous / Play / Pause / Stop / Next |
| `L` | Open Local Audio files or `.m3u` / `.m3u8` playlists |
| `A` | Toggle Always-on-Top window pin |
| `S` / `R` | Toggle Shuffle / Cycle Repeat (`Off → All → One`) |
| `Ctrl+F` / `/` | Focus Unified Search bar (automatically exits Windowshade & expands Library) |
| `Ctrl+1` .. `Ctrl+0` | Switch directly to Theme 1–10 |
| `[` / `]` | Cycle Previous / Next Theme |
| `Ctrl+T` | Toggle **10-Theme Skin Studio** modal |
| `Ctrl+W` | Toggle **Winamp Windowshade** bar mode (with mini transport controls) |
| `Esc` | Close active modal |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Main["Electron Main Process (src/main.js)"]
    IPC["IPC Handlers & State Persistence"]
    Feed["Public Flow Feed & URL Importer\n(src/shared/flow-feed.js)"]
    Media["flowamp-media:// Protocol\n(HTTP 206 Byte-Range + CORS)"]
    Guard["HTTPS Navigation & OAuth Guards\n(src/shared/url-policy.js)"]
  end

  subgraph Renderer["Context-Isolated Renderer (src/renderer/)"]
    UI["Winamp Modular Decks & 10 Skins\n(app.js · base.css · themes.css)"]
    Audio["Web Audio Engine\n(10-Band EQ · Preamp · Stereo Pan · Synth)"]
    Viz["60fps Canvas 2D Visualizer\n(Spectrum · Scope · Aurora · VU)"]
    WV["Embedded Live Explore Webview\n(src/flow-bridge.js)"]
  end

  FlowCloud["www.flowmusic.app\n(Public Explore & storage.googleapis.com)"]
  Browser["System Browser\n(Google OAuth Login)"]

  UI <--> IPC
  Feed --> FlowCloud
  Media --> Audio
  FlowCloud --> Audio
  Audio --> Viz
  WV <--> FlowCloud
  Guard --> Browser
```

```text
src/
├── main.js                   # Electron main process, flowamp-media:// protocol, live Flow feed & security guards
├── preload.js                # Context-isolated window.flowamp IPC bridge + Electron webUtils file-path bridge
├── flow-bridge.js            # Preload bridge injected into embedded www.flowmusic.app <webview> (Shadow DOM aware)
├── shared/
│   ├── themes.js             # 10 theme definitions, shortcuts, and visualizer palettes
│   ├── eq-presets.js         # 10-band EQ frequencies, gain clamping, and 10 presets
│   ├── catalog.js            # Curated Google Flow Music Sessions artists, playlists & synth recipes
│   ├── flow-feed.js          # Parser for public www.flowmusic.app Explore/Song/Playlist streams, lyrics & creators
│   ├── search-engine.js      # Weighted search across artists, tracks, playlists, and live Flow items
│   ├── playlist-store.js     # Queue, shuffle, repeat, favorites, custom playlist CRUD & persistence
│   ├── m3u.js                # Standard M3U / M3U8 parser (BOM-safe) and exporter
│   ├── local-media.js        # Allowlisted local audio token registry, MIME resolver & HTTP 206 byte-range parser
│   └── url-policy.js         # Strict HTTPS allowlist for Google Flow Music & auth domains
└── renderer/
    ├── index.html            # Modular Winamp multi-deck shell, URL importer & Windowshade mini bar
    ├── styles/base.css       # Structural layout, sliders, LED console, modals
    ├── styles/themes.css     # All 10 distinct theme styles
    ├── audio-engine.js       # Web Audio 10-band EQ, panner, analyser, CORS/direct playback & synth engine
    ├── visualizer.js         # 60fps Canvas 2D visualizer (Spectrum / Oscilloscope / Aurora / VU)
    └── app.js                # UI controller, live Flow feed sync & Track Inspector
```

---

## 🛠️ Build From Source

Requires **Node.js 18+** (Node 20 recommended).

```bash
# 1. Clone and install dependencies
git clone https://github.com/petebiggam357/flowamp.git
cd flowamp
npm install

# 2. Run in development mode
npm start

# 3. Run the automated test suite (54 tests)
npm test
```

### Packaging Native Desktop Installers (`dist/`)

```bash
# Linux: AppImage + .deb (via electron-builder)
npm run dist:linux

# Windows: NSIS Setup .exe + Portable .exe (run on Windows or via GitHub Actions)
npm run dist:win

# macOS: Apple Silicon arm64 .dmg + Intel x64 .dmg (run on macOS or via GitHub Actions)
npm run dist:mac

# Linux offline/zero-network standalone bundle (.run + portable ELF + .deb)
npm run build
```

Multi-platform release binaries (`.AppImage`, `.deb`, `.exe`, and `.dmg`) are also built automatically via [`.github/workflows/release.yml`](.github/workflows/release.yml) whenever a `v*` tag is pushed or triggered manually via **Actions → Build & Release Desktop Installers**.

---

## 🔒 Security, Privacy & Google Sign-In Policy

- **Strict Process Isolation**: The renderer runs with `contextIsolation: true` and `nodeIntegration: false`; only explicit IPC channels in [`src/preload.js`](src/preload.js) are exposed, and all dynamic UI strings render via safe DOM text nodes (`textContent`) instead of raw `innerHTML`.
- **RFC 8252 Google OAuth Compliance**: Google blocks Google Account OAuth sign-in inside embedded Electron webviews under its *Use Secure Browsers* policy. FlowAmp respects this policy by routing **Account Login** cleanly to your real system browser (Chrome, Brave, Firefox, Safari) while streaming public Google Flow Music tracks natively inside FlowAmp with full 10-band Web Audio EQ.
- **Allowlisted Local Media Protocol**: Imported local audio files are served via `flowamp-media://local/<token>` with HTTP `206 Partial Content` seeking and CORS headers—never exposing arbitrary filesystem paths or disabling Chromium's `webSecurity`.

---

## 📄 License

Released under the [MIT License](LICENSE). FlowAmp is an independent open-source desktop player and is not affiliated with or endorsed by Google or Nullsoft/Winamp.
