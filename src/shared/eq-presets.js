(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpEQ = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EQ_BANDS = Object.freeze([
    { hz: 60, label: '60' },
    { hz: 170, label: '170' },
    { hz: 310, label: '310' },
    { hz: 600, label: '600' },
    { hz: 1000, label: '1K' },
    { hz: 3000, label: '3K' },
    { hz: 6000, label: '6K' },
    { hz: 12000, label: '12K' },
    { hz: 14000, label: '14K' },
    { hz: 16000, label: '16K' }
  ]);

  const MIN_DB = -12;
  const MAX_DB = 12;

  const EQ_PRESETS = Object.freeze({
    flat: {
      id: 'flat',
      name: 'Flat (Default)',
      preamp: 0,
      gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    bassBoost: {
      id: 'bassBoost',
      name: 'Bass Boost',
      preamp: 1,
      gains: [7, 5.5, 4, 2, 0, -0.5, 0, 1, 1.5, 2]
    },
    club: {
      id: 'club',
      name: 'Club',
      preamp: 0,
      gains: [0, 0, 3.5, 4.5, 4.5, 4.5, 2.5, 0, 0, 0]
    },
    dance: {
      id: 'dance',
      name: 'Dance / House',
      preamp: 1,
      gains: [6, 4.5, 1.5, 0, 0, -2.5, -3.5, -3.5, 0, 1]
    },
    electronic: {
      id: 'electronic',
      name: 'Lyria Electronic',
      preamp: 0.5,
      gains: [5, 4, 1.5, 0, -1.5, 2, 1.5, 3, 4.5, 5.5]
    },
    fullBassTreble: {
      id: 'fullBassTreble',
      name: 'Full Bass & Treble',
      preamp: -1,
      gains: [5, 4, 0, -3.5, -2.5, 1, 5, 6.5, 7, 7.5]
    },
    live: {
      id: 'live',
      name: 'Flow Session Live',
      preamp: 0,
      gains: [-2.5, 0, 2.5, 3.5, 4, 4, 2.5, 2, 1.5, 1.5]
    },
    pop: {
      id: 'pop',
      name: 'Pop',
      preamp: 0,
      gains: [-1.5, 2.5, 4.5, 4.5, 3, -1, -1.5, -1.5, -1, -1]
    },
    rock: {
      id: 'rock',
      name: 'Rock / Indie',
      preamp: 0,
      gains: [5, 3, -3, -4.5, -2, 2.5, 5.5, 6.5, 6.5, 6.5]
    },
    vocalClarity: {
      id: 'vocalClarity',
      name: 'Vocal Clarity',
      preamp: 0.5,
      gains: [-3, -2, -1, 2, 4.5, 5.5, 4, 2, 0.5, -1]
    }
  });

  function clampDb(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    const clamped = Math.max(MIN_DB, Math.min(MAX_DB, Math.round(num * 10) / 10));
    return clamped === 0 ? 0 : clamped;
  }

  function normalizeGains(gains) {
    const arr = Array.isArray(gains) ? gains : [];
    return EQ_BANDS.map((_, idx) => clampDb(arr[idx] ?? 0));
  }

  function getPreset(presetId) {
    const found = EQ_PRESETS[presetId] || EQ_PRESETS.flat;
    return {
      id: found.id,
      name: found.name,
      preamp: clampDb(found.preamp),
      gains: found.gains.slice()
    };
  }

  function listPresets() {
    return Object.values(EQ_PRESETS).map((p) => ({
      id: p.id,
      name: p.name,
      preamp: p.preamp,
      gains: p.gains.slice()
    }));
  }

  return {
    EQ_BANDS,
    MIN_DB,
    MAX_DB,
    EQ_PRESETS,
    clampDb,
    normalizeGains,
    getPreset,
    listPresets
  };
});
