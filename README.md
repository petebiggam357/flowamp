# FlowAmp (`v0.0.1-alpha`)

**A Winamp-inspired desktop music player for [Google Flow Music](https://flowmusic.google) with 10 built-in retro-to-modern themes, a real-time 10-band graphic equalizer, 4-mode audio visualizer, Google Sign-In, and unified artist & playlist search.**

---

## Key Features

- **Classic Modular Winamp Desktop UX**: Frameless draggable titlebar, **Windowshade collapse mode** (`Ctrl+W` or double-click titlebar), **Always-on-Top pin** (`A`), Clutterbar (`O / A / I / D / V`), scrolling LED marquee, elapsed/remaining LED clock, seek bar, volume & stereo balance sliders, shuffle, and repeat (`Off / All / One`).
- **10 Distinct Built-In Themes (Retro to Modern)**: Each skin transforms chassis geometry, bevels/glass/scanlines, typography, slider feel, and Canvas 2D visualizer palettes.
- **Live Public Google Flow Music Streaming + Browser Account Login**: Automatically loads real public featured tracks, creators, cover art, style prompts, and lyrics from `https://www.flowmusic.app/explore` and streams their direct CORS-enabled `.m4a` audio natively through FlowAmp's 10-band EQ & 60fps visualizer. Paste any public `flowmusic.app` `/song/` or `/playlist/` link to play it immediately; Google Account sign-in opens safely in your system browser (complying with Google's RFC 8252 Use Secure Browsers policy).
- **Unified Artist, Track & Playlist Search**: Instantly search across curated Google Flow Music Sessions artists, custom playlists, local audio files, and live discovered Flow Music items—or click **Search Flow Live** to query `www.flowmusic.app` directly.
- **Real 10-Band Graphic Equalizer**: Web Audio API `BiquadFilterNode` 10-band EQ (`60Hz` – `16kHz`) with Preamp, bypass toggle, and 10 studio presets (*Flat*, *Bass Boost*, *Club*, *Dance / House*, *Lyria Electronic*, *Full Bass & Treble*, *Flow Session Live*, *Pop*, *Rock / Indie*, *Vocal Clarity*).
- **4-Mode 60fps Audio Visualizer**: Click the display or press `V` on the Clutterbar to switch between **Spectrum Analyzer (with falling peaks)**, **Oscilloscope Waveform**, **Aurora Radial Pulse**, and **Dual Stereo VU Meters**.
- **Built-In Flow Showcase Synth + Local Audio & M3U8 Support**: Immediately listen to Flow Music Sessions showcase grooves with live EQ & FFT visuals even offline, drag-and-drop `.mp3 / .wav / .ogg / .flac / .m4a` files into the queue, create custom playlists, and import/export `.m3u8` playlists.

---

## 10 Built-In Themes

| Shortcut | Theme ID | Theme Name | Era / Vibe |
| :--- | :--- | :--- | :--- |
| `Ctrl+1` | `winamp-classic` | **Winamp 2.91 Classic** | 1998 Retro Gunmetal & Green Phosphor LED |
| `Ctrl+2` | `cyber-neon` | **Cyberpunk 2099** | Neo-Retro Chamfered Neon Magenta/Cyan + Scanlines |
| `Ctrl+3` | `frutiger-aero` | **Aero Glass 2007** | Y2K Aqua Glassmorphism & Glossy Pill Controls |
| `Ctrl+4` | `vaporwave-95` | **Vaporwave '95** | Windows 95 3D Bevels + Sunset Synth Gradients |
| `Ctrl+5` | `modern-obsidian` | **Obsidian Studio** | 2026 Minimalist Dark Console & Coral Accents |
| `Ctrl+6` | `apple-hi-fi` | **Brushed Hi-Fi Deck** | 2004 Machined Brushed Aluminum & Amber LCD |
| `Ctrl+7` | `synthwave-cassette` | **Cassette Deck 1984** | Analog Walnut Side Rails & Orange VFD Display |
| `Ctrl+8` | `terminal-matrix` | **Phosphor Terminal** | CRT Monochrome Green Hacker Terminal + Scanlines |
| `Ctrl+9` | `nordic-paper` | **Nordic Daylight** | Modern Light Dieter Rams Studio Ergonomics |
| `Ctrl+0` | `flow-aurora` | **Google Flow Aurora** | AI-Native Cosmic Frosted Glass & Lyria Gradients |

Use `[` and `]` to cycle themes forward/backward at any time, or press `Ctrl+T` to open the **10-Theme Skin Studio**.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `Z` / `X` / `C` / `V` / `B` | Classic Winamp Transport: Previous / Play / Pause / Stop / Next |
| `L` | Open Local Audio files or `.m3u` / `.m3u8` playlists |
| `A` | Toggle Always-on-Top window pin |
| `S` / `R` | Toggle Shuffle / Cycle Repeat (`Off → All → One`) |
| `Ctrl+F` / `/` | Focus Unified Search bar |
| `Ctrl+1` .. `Ctrl+0` | Switch directly to Theme 1–10 |
| `[` / `]` | Previous / Next Theme |
| `Ctrl+T` | Toggle 10-Theme Skin Studio modal |
| `Ctrl+W` | Toggle Winamp Windowshade bar mode (with mini transport controls) |
| `Esc` | Close active modal |

---

## Desktop Executable Artifacts (`dist/`)

Building via `npm run build` produces three ready-to-run Linux x64 desktop artifacts:

1. **Single-File Standalone Executable**: `dist/FlowAmp-0.0.1-alpha-linux-x64.run`
   ```bash
   ./dist/FlowAmp-0.0.1-alpha-linux-x64.run
   ```
2. **Portable Native ELF Directory**: `dist/flowamp-linux-x64/flowamp`
   ```bash
   ./dist/flowamp-linux-x64/flowamp
   ```
3. **Debian / Ubuntu / Pop!_OS Package**: `dist/flowamp_0.0.1-alpha_amd64.deb`
   ```bash
   sudo dpkg -i dist/flowamp_0.0.1-alpha_amd64.deb
   flowamp
   ```

---

## Architecture

```text
src/
├── main.js                   # Electron main process, flowamp-media:// protocol, Google Auth window, IPC & persistence
├── preload.js                # Context-isolated window.flowamp IPC bridge + Electron webUtils file-path bridge
├── flow-bridge.js            # Preload bridge injected into embedded www.flowmusic.app <webview> (Shadow DOM & session aware)
├── shared/
│   ├── themes.js             # 10 theme definitions, shortcuts, and visualizer palettes
│   ├── eq-presets.js         # 10-band EQ frequencies, gain clamping, and 10 presets
│   ├── catalog.js            # Curated Google Flow Music Sessions artists, playlists & synth recipes
│   ├── flow-feed.js          # Parser for public www.flowmusic.app Explore/Song/Playlist streams, lyrics & creators
│   ├── search-engine.js      # Weighted search across artists, tracks, playlists, and live Flow items
│   ├── playlist-store.js     # Queue, shuffle, repeat, favorites, custom playlist CRUD & persistence
│   ├── m3u.js                # Standard M3U / M3U8 parser (BOM-safe) and exporter
│   ├── local-media.js        # Allowlisted local audio token registry, MIME resolver & HTTP 206 byte-range parser
│   └── url-policy.js         # Strict HTTPS allowlist for Google Auth and Google Flow Music domains
└── renderer/
    ├── index.html            # Modular Winamp multi-deck shell + Windowshade mini transport bar
    ├── styles/base.css       # Structural layout, sliders, LED console, modals
    ├── styles/themes.css     # All 10 distinct theme styles
    ├── audio-engine.js       # Web Audio 10-band EQ, panner, analyser, CORS/direct local & stream playback + synth engine
    ├── visualizer.js         # 60fps Canvas 2D visualizer (Spectrum / Oscilloscope / Aurora / VU)
    └── app.js                # UI controller & live Google Flow Music webview sync
```

---

## Development & Testing

```bash
# Run the desktop app in development mode
npm start

# Run automated unit and integrity tests (54 tests)
npm test

# Rebuild icon and all standalone desktop executables into dist/
npm run build
```

---

## Security Notes

- The main renderer runs with `contextIsolation: true` and `nodeIntegration: false`; only explicit IPC channels in `src/preload.js` are exposed.
- Google blocks OAuth sign-in inside embedded Electron webviews under its **Use Secure Browsers** (RFC 8252) policy. FlowAmp respects this policy by routing Google Account login cleanly to your real system browser while streaming public Google Flow Music Explore/Song/Playlist tracks natively with full Web Audio EQ and strict `will-navigate` / `will-redirect` / `setWindowOpenHandler` guards (`src/shared/url-policy.js`).
- Local audio files imported via file dialog, `.m3u8`, or drag-and-drop are served through an allowlisted `flowamp-media://local/<token>` protocol with HTTP `206 Partial Content` byte-range streaming and CORS headers so the 10-band Web Audio EQ and 60fps FFT visualizer work cleanly without relaxing Chromium's `webSecurity`.
- All UI rendering uses safe DOM text nodes (`textContent`) rather than raw `innerHTML` for scraped or user-supplied strings.
