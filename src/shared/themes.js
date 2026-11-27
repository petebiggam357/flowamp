(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpThemes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const THEMES = Object.freeze([
    {
      id: 'winamp-classic',
      name: 'Winamp 2.91 Classic',
      shortName: 'Classic 98',
      era: '1998 Retro',
      category: 'Retro',
      shortcut: '1',
      description: 'Gunmetal bevels, phosphor green LEDs, and classic green-yellow-red peak bars.',
      preview: ['#1e222a', '#2e3440', '#00ff41', '#f5d300', '#ff3b30'],
      visualizer: {
        bg: '#060a08',
        grid: 'rgba(0, 255, 65, 0.08)',
        barStops: ['#00ff41', '#d8ff00', '#ff2e2e'],
        peak: '#ffffff',
        wave: '#00ff41',
        glow: 'rgba(0, 255, 65, 0.55)',
        segmented: true
      }
    },
    {
      id: 'cyber-neon',
      name: 'Cyberpunk 2099',
      shortName: 'Cyber 2099',
      era: 'Neo-Retro',
      category: 'Neon',
      shortcut: '2',
      description: 'Pitch-black obsidian chassis, chamfered corners, CRT scanlines, and electric magenta/cyan plasma.',
      preview: ['#070410', '#160b29', '#ff00aa', '#00f5ff', '#ffe600'],
      visualizer: {
        bg: '#05020b',
        grid: 'rgba(0, 245, 255, 0.12)',
        barStops: ['#00f5ff', '#a855f7', '#ff00aa'],
        peak: '#ffe600',
        wave: '#ff00aa',
        glow: 'rgba(255, 0, 170, 0.7)',
        segmented: false
      }
    },
    {
      id: 'frutiger-aero',
      name: 'Aero Glass 2007',
      shortName: 'Aero Glass',
      era: 'Y2K Gloss',
      category: 'Y2K',
      shortcut: '3',
      description: 'Translucent sky-aqua glassmorphism, glossy top sheen bars, and luminous aurora gradients.',
      preview: ['#0d2c4a', '#1b5d8a', '#38d9ff', '#5cffb0', '#e6f9ff'],
      visualizer: {
        bg: '#081e33',
        grid: 'rgba(56, 217, 255, 0.12)',
        barStops: ['#19b5fe', '#38f9d7', '#c2ffe9'],
        peak: '#ffffff',
        wave: '#5cffb0',
        glow: 'rgba(56, 217, 255, 0.55)',
        segmented: false
      }
    },
    {
      id: 'vaporwave-95',
      name: "Vaporwave '95",
      shortName: "Vapor '95",
      era: '1995 Aesthetic',
      category: 'Retro',
      shortcut: '4',
      description: 'Chunky Windows 95 3D bevels fused with sunset magenta-to-teal titlebars and synth pastel flair.',
      preview: ['#c0c0c0', '#008080', '#ff6ec7', '#7b2ff7', '#00f0ff'],
      visualizer: {
        bg: '#140826',
        grid: 'rgba(255, 110, 199, 0.16)',
        barStops: ['#00f0ff', '#ff6ec7', '#ffd166'],
        peak: '#ffffff',
        wave: '#00f0ff',
        glow: 'rgba(255, 110, 199, 0.65)',
        segmented: true
      }
    },
    {
      id: 'modern-obsidian',
      name: 'Obsidian Studio',
      shortName: 'Obsidian',
      era: '2026 Modern',
      category: 'Modern',
      shortcut: '5',
      description: 'Ultra-clean matte dark studio console with hairline borders and warm signal-coral accents.',
      preview: ['#0f1115', '#181b22', '#ff5e3a', '#ff9f43', '#f1f5f9'],
      visualizer: {
        bg: '#0b0d11',
        grid: 'rgba(255, 255, 255, 0.05)',
        barStops: ['#ff5e3a', '#ff8c42', '#ffd166'],
        peak: '#f8fafc',
        wave: '#ff5e3a',
        glow: 'rgba(255, 94, 58, 0.45)',
        segmented: false
      }
    },
    {
      id: 'apple-hi-fi',
      name: 'Brushed Hi-Fi Deck',
      shortName: 'Brushed Alu',
      era: '2004 Industrial',
      category: 'Industrial',
      shortcut: '6',
      description: 'Machined silver brushed-aluminum faceplate with recessed amber-backlit LCD and tactile chrome keys.',
      preview: ['#cfd4da', '#9aa3ad', '#262b30', '#ffb020', '#2563eb'],
      visualizer: {
        bg: '#1c211d',
        grid: 'rgba(255, 176, 32, 0.12)',
        barStops: ['#f59e0b', '#fbbf24', '#fef08a'],
        peak: '#ffffff',
        wave: '#fbbf24',
        glow: 'rgba(245, 158, 11, 0.5)',
        segmented: true
      }
    },
    {
      id: 'synthwave-cassette',
      name: 'Cassette Deck 1984',
      shortName: 'Cassette 84',
      era: '1984 Analog',
      category: 'Analog',
      shortcut: '7',
      description: 'Matte hi-fi black & walnut wood side cheeks, warm orange vacuum fluorescent display, and mechanical tape keys.',
      preview: ['#1b1714', '#5c3a21', '#ff8c24', '#ffd07b', '#ff3d00'],
      visualizer: {
        bg: '#120d09',
        grid: 'rgba(255, 140, 36, 0.11)',
        barStops: ['#ff7b00', '#ffaa00', '#ff2a00'],
        peak: '#fff3d6',
        wave: '#ff9e2c',
        glow: 'rgba(255, 140, 36, 0.6)',
        segmented: true
      }
    },
    {
      id: 'terminal-matrix',
      name: 'Phosphor Terminal',
      shortName: 'CRT Matrix',
      era: 'CRT Hacker',
      category: 'Terminal',
      shortcut: '8',
      description: 'Pure CRT black with zero-radius monospace ASCII frames, phosphor bloom, and scanline shimmer.',
      preview: ['#020804', '#081c0e', '#33ff66', '#00cc44', '#b8ffcc'],
      visualizer: {
        bg: '#010602',
        grid: 'rgba(51, 255, 102, 0.14)',
        barStops: ['#0d7a2d', '#1fd655', '#8cffad'],
        peak: '#d8ffe2',
        wave: '#33ff66',
        glow: 'rgba(51, 255, 102, 0.65)',
        segmented: true
      }
    },
    {
      id: 'nordic-paper',
      name: 'Nordic Daylight',
      shortName: 'Nordic Light',
      era: 'Modern Light',
      category: 'Modern',
      shortcut: '9',
      description: 'Warm alabaster matte surface inspired by Dieter Rams hi-fi ergonomics with signal-orange precision accents.',
      preview: ['#f6f4ef', '#e7e3da', '#18181b', '#e85d04', '#2b9348'],
      visualizer: {
        bg: '#ece8df',
        grid: 'rgba(24, 24, 27, 0.08)',
        barStops: ['#18181b', '#52525b', '#e85d04'],
        peak: '#e85d04',
        wave: '#18181b',
        glow: 'rgba(232, 93, 4, 0.3)',
        segmented: false
      }
    },
    {
      id: 'flow-aurora',
      name: 'Google Flow Aurora',
      shortName: 'Flow Aurora',
      era: 'AI Native',
      category: 'AI Native',
      shortcut: '0',
      description: 'Cosmic indigo frosted glass alive with Google Labs Lyria aurora gradients in blue, violet, coral, and mint.',
      preview: ['#0b0f1f', '#171f3b', '#4285f4', '#a142f4', '#34a853'],
      visualizer: {
        bg: '#070b18',
        grid: 'rgba(161, 66, 244, 0.12)',
        barStops: ['#4285f4', '#a142f4', '#34a853'],
        peak: '#fbbc05',
        wave: '#8ab4f8',
        glow: 'rgba(66, 133, 244, 0.6)',
        segmented: false
      }
    }
  ]);

  const DEFAULT_THEME_ID = 'winamp-classic';

  function getThemes() {
    return THEMES.slice();
  }

  function isValidTheme(id) {
    return typeof id === 'string' && THEMES.some((t) => t.id === id);
  }

  function getThemeById(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function getNextTheme(currentId, direction = 1) {
    const idx = THEMES.findIndex((t) => t.id === currentId);
    const base = idx === -1 ? 0 : idx;
    const step = direction >= 0 ? 1 : -1;
    const nextIdx = (base + step + THEMES.length) % THEMES.length;
    return THEMES[nextIdx];
  }

  function getThemeByShortcut(key) {
    const normalized = String(key);
    return THEMES.find((t) => t.shortcut === normalized) || null;
  }

  return {
    THEMES,
    DEFAULT_THEME_ID,
    getThemes,
    isValidTheme,
    getThemeById,
    getNextTheme,
    getThemeByShortcut
  };
});
