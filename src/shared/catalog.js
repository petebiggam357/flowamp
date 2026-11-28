(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpCatalog = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Curated Google Flow Music Showcase catalog.
   * Highlights featured Google Flow Music Sessions producers & Lyria 3 showcase styles.
   * Each showcase track carries a real Web Audio synthesis recipe so users can listen,
   * test the 10-band graphic EQ, and enjoy reactive audio visuals immediately, while
   * also linking directly to live Google Flow Music search/explore once signed in.
   */
  const ARTISTS = Object.freeze([
    {
      id: 'artist-khris-riddick-tynes',
      name: 'Khris Riddick-Tynes',
      handle: '@khrisriddicktynes',
      role: 'Flow Music Sessions Producer',
      genres: ['R&B', 'Neo-Soul', 'Warm Keys'],
      verified: true,
      bio: 'Grammy-winning record producer & songwriter featured in Google Flow Music Sessions, blending lush Rhodes chords with crisp pocket drums.',
      flowUrl: 'https://www.flowmusic.app/search?q=Khris%20Riddick-Tynes',
      accent: '#ff8c42'
    },
    {
      id: 'artist-tushar-apte',
      name: 'Tushar Apte',
      handle: '@tusharapte',
      role: 'Flow Music Sessions Songwriter',
      genres: ['Pop', 'Electronic', 'Melodic House'],
      verified: true,
      bio: 'Multi-platinum songwriter and producer collaborating in Google Flow Music Sessions with shimmering vocal chops and kinetic synth grooves.',
      flowUrl: 'https://www.flowmusic.app/search?q=Tushar%20Apte',
      accent: '#4285f4'
    },
    {
      id: 'artist-goshfather',
      name: 'Goshfather',
      handle: '@goshfather',
      role: 'Flow Music Sessions Artist',
      genres: ['House', 'Club', 'Bass'],
      verified: true,
      bio: 'Electronic producer featured in Flow Music Sessions crafting sunlit house anthems, rolling sub-basslines, and late-night club percussion.',
      flowUrl: 'https://www.flowmusic.app/search?q=Goshfather',
      accent: '#00f5ff'
    },
    {
      id: 'artist-max-vehuni',
      name: 'Max Vehuni',
      handle: '@maxvehuni',
      role: 'Flow Music Sessions Producer',
      genres: ['Synthwave', 'Indie', 'Ambient'],
      verified: true,
      bio: 'Genre-bending producer featured in Google Flow Music Sessions exploring analog synth textures, nostalgic tape warmth, and cinematic Spaces.',
      flowUrl: 'https://www.flowmusic.app/search?q=Max%20Vehuni',
      accent: '#a142f4'
    },
    {
      id: 'artist-lyria-collective',
      name: 'Lyria Spaces Collective',
      handle: '@lyriaspaces',
      role: 'Google Labs Showcase',
      genres: ['Lo-Fi', 'Ambient', 'Chillhop'],
      verified: true,
      bio: 'Experimental Google Labs sound designers showcasing custom interactive Spaces, generative ambient beds, and warm midnight beat tapes.',
      flowUrl: 'https://www.flowmusic.app/explore',
      accent: '#34a853'
    },
    {
      id: 'artist-neon-horizon',
      name: 'Neon Horizon',
      handle: '@neonhorizon',
      role: 'Flow Community Creator',
      genres: ['Cyberpunk', 'Retrowave', 'Synthpop'],
      verified: false,
      bio: 'Independent Google Flow Music creator pairing driving 80s arpeggiators with modern sub-bass and crisp gated snares.',
      flowUrl: 'https://www.flowmusic.app/search?q=synthwave',
      accent: '#ff00aa'
    },
    {
      id: 'artist-velvet-circuit',
      name: 'Velvet Circuit',
      handle: '@velvetcircuit',
      role: 'Flow Community Creator',
      genres: ['Jazzhop', 'Downtempo', 'Rhodes'],
      verified: false,
      bio: 'Late-night dusty Rhodes, vinyl warmth, and mellow upright bass grooves sculpted conversationally with Gemini Producer.',
      flowUrl: 'https://www.flowmusic.app/search?q=lofi%20rhodes',
      accent: '#fbbf24'
    },
    {
      id: 'artist-prism-pulse',
      name: 'Prism Pulse',
      handle: '@prismpulse',
      role: 'Flow Community Creator',
      genres: ['Drum & Bass', 'Liquid', 'Electronic'],
      verified: false,
      bio: 'High-energy liquid drum & bass and glistening breakbeats engineered for deep focus and late-night coding sessions.',
      flowUrl: 'https://www.flowmusic.app/search?q=liquid%20dnb',
      accent: '#38d9ff'
    }
  ]);

  const TRACKS = Object.freeze([
    {
      id: 'flow-trk-01',
      title: 'Midnight Velvet Pocket',
      artistId: 'artist-khris-riddick-tynes',
      artist: 'Khris Riddick-Tynes',
      album: 'Flow Sessions: Velvet Tape',
      genre: 'Neo-Soul',
      bpm: 92,
      bitrate: 320,
      sampleRate: 48,
      duration: 194,
      tags: ['rhodes', 'neo-soul', 'sessions', 'chill', 'warm'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=Khris%20Riddick-Tynes',
      synth: {
        tempo: 92,
        rootMidi: 53,
        chords: [
          [53, 57, 60, 64],
          [50, 53, 57, 60],
          [55, 58, 62, 65],
          [48, 52, 55, 58]
        ],
        leadWave: 'triangle',
        padWave: 'sine',
        bassWave: 'triangle',
        drumStyle: 'neosoul',
        arpPattern: [0, 2, 3, 1, 2, 3, 1, 0]
      }
    },
    {
      id: 'flow-trk-02',
      title: 'Sunlit Espresso (7AM House)',
      artistId: 'artist-goshfather',
      artist: 'Goshfather',
      album: 'Flow Sessions: Morning Club',
      genre: 'Melodic House',
      bpm: 122,
      bitrate: 320,
      sampleRate: 48,
      duration: 218,
      tags: ['house', 'sunlit', 'club', 'upbeat', 'sessions'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=sunlit%20house',
      synth: {
        tempo: 122,
        rootMidi: 57,
        chords: [
          [57, 60, 64, 67],
          [53, 57, 60, 64],
          [55, 59, 62, 67],
          [52, 55, 59, 64]
        ],
        leadWave: 'sawtooth',
        padWave: 'triangle',
        bassWave: 'sawtooth',
        drumStyle: 'house',
        arpPattern: [0, 1, 2, 3, 2, 1, 3, 2]
      }
    },
    {
      id: 'flow-trk-03',
      title: 'Aurora Glass Horizon',
      artistId: 'artist-tushar-apte',
      artist: 'Tushar Apte',
      album: 'Flow Sessions: Prism Pop',
      genre: 'Electronic Pop',
      bpm: 112,
      bitrate: 320,
      sampleRate: 44,
      duration: 186,
      tags: ['pop', 'electronic', 'melodic', 'sessions', 'bright'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=Tushar%20Apte',
      synth: {
        tempo: 112,
        rootMidi: 60,
        chords: [
          [60, 64, 67, 71],
          [57, 60, 64, 67],
          [53, 57, 60, 65],
          [55, 59, 62, 67]
        ],
        leadWave: 'triangle',
        padWave: 'sawtooth',
        bassWave: 'sine',
        drumStyle: 'pop',
        arpPattern: [0, 2, 1, 3, 2, 3, 1, 2]
      }
    },
    {
      id: 'flow-trk-04',
      title: 'Tape Ghost in the Space',
      artistId: 'artist-max-vehuni',
      artist: 'Max Vehuni',
      album: 'Analog Spaces Vol. 1',
      genre: 'Synthwave',
      bpm: 106,
      bitrate: 320,
      sampleRate: 48,
      duration: 232,
      tags: ['synthwave', 'analog', 'retro', 'sessions', 'cassette'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=Max%20Vehuni',
      synth: {
        tempo: 106,
        rootMidi: 50,
        chords: [
          [50, 53, 57, 60],
          [46, 50, 53, 57],
          [48, 52, 55, 60],
          [45, 48, 52, 57]
        ],
        leadWave: 'sawtooth',
        padWave: 'sawtooth',
        bassWave: 'square',
        drumStyle: 'synthwave',
        arpPattern: [0, 1, 2, 3, 0, 2, 1, 3]
      }
    },
    {
      id: 'flow-trk-05',
      title: 'Rain Over Mountain View',
      artistId: 'artist-lyria-collective',
      artist: 'Lyria Spaces Collective',
      album: 'Lyria 3 Late Night Study',
      genre: 'Lo-Fi',
      bpm: 82,
      bitrate: 256,
      sampleRate: 44,
      duration: 168,
      tags: ['lofi', 'study', 'ambient', 'rain', 'focus'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/explore',
      synth: {
        tempo: 82,
        rootMidi: 55,
        chords: [
          [55, 59, 62, 66],
          [52, 55, 59, 62],
          [57, 60, 64, 67],
          [50, 54, 57, 60]
        ],
        leadWave: 'sine',
        padWave: 'triangle',
        bassWave: 'sine',
        drumStyle: 'lofi',
        arpPattern: [0, 2, 3, 2, 1, 2, 3, 1]
      }
    },
    {
      id: 'flow-trk-06',
      title: 'Chrome Overdrive 2099',
      artistId: 'artist-neon-horizon',
      artist: 'Neon Horizon',
      album: 'Neon Freeway',
      genre: 'Cyberpunk',
      bpm: 128,
      bitrate: 320,
      sampleRate: 48,
      duration: 205,
      tags: ['cyberpunk', 'retrowave', 'neon', 'driving', 'arcade'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=cyberpunk%20synthwave',
      synth: {
        tempo: 128,
        rootMidi: 52,
        chords: [
          [52, 55, 59, 64],
          [48, 52, 55, 60],
          [50, 54, 57, 62],
          [47, 50, 54, 59]
        ],
        leadWave: 'square',
        padWave: 'sawtooth',
        bassWave: 'sawtooth',
        drumStyle: 'synthwave',
        arpPattern: [0, 3, 2, 1, 0, 2, 3, 1]
      }
    },
    {
      id: 'flow-trk-07',
      title: 'Warm Rhodes & Espresso',
      artistId: 'artist-velvet-circuit',
      artist: 'Velvet Circuit',
      album: 'Sunday Vinyl Loops',
      genre: 'Jazzhop',
      bpm: 86,
      bitrate: 256,
      sampleRate: 44,
      duration: 175,
      tags: ['jazzhop', 'rhodes', 'chill', 'downtempo', 'vinyl'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=jazzhop%20rhodes',
      synth: {
        tempo: 86,
        rootMidi: 58,
        chords: [
          [58, 62, 65, 69],
          [55, 58, 62, 65],
          [53, 57, 60, 64],
          [51, 55, 58, 62]
        ],
        leadWave: 'triangle',
        padWave: 'sine',
        bassWave: 'triangle',
        drumStyle: 'lofi',
        arpPattern: [0, 1, 3, 2, 1, 0, 2, 3]
      }
    },
    {
      id: 'flow-trk-08',
      title: 'Liquid Starlight Break',
      artistId: 'artist-prism-pulse',
      artist: 'Prism Pulse',
      album: 'Zero-G Breaks',
      genre: 'Liquid DnB',
      bpm: 168,
      bitrate: 320,
      sampleRate: 48,
      duration: 244,
      tags: ['dnb', 'liquid', 'focus', 'coding', 'energetic'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=liquid%20dnb',
      synth: {
        tempo: 168,
        rootMidi: 54,
        chords: [
          [54, 57, 61, 64],
          [50, 54, 57, 61],
          [52, 56, 59, 64],
          [49, 52, 56, 59]
        ],
        leadWave: 'triangle',
        padWave: 'sine',
        bassWave: 'sine',
        drumStyle: 'dnb',
        arpPattern: [0, 2, 1, 3, 2, 0, 3, 1]
      }
    },
    {
      id: 'flow-trk-09',
      title: 'Golden Hour Bassline',
      artistId: 'artist-goshfather',
      artist: 'Goshfather',
      album: 'Flow Sessions: Sunset Terrace',
      genre: 'Deep House',
      bpm: 120,
      bitrate: 320,
      sampleRate: 48,
      duration: 210,
      tags: ['deep house', 'sunset', 'groove', 'bass', 'sessions'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/search?q=Goshfather',
      synth: {
        tempo: 120,
        rootMidi: 56,
        chords: [
          [56, 59, 63, 66],
          [52, 56, 59, 63],
          [54, 58, 61, 66],
          [51, 54, 58, 61]
        ],
        leadWave: 'triangle',
        padWave: 'triangle',
        bassWave: 'sawtooth',
        drumStyle: 'house',
        arpPattern: [0, 2, 1, 2, 3, 2, 1, 0]
      }
    },
    {
      id: 'flow-trk-10',
      title: 'Gemini Studio Sketch #42',
      artistId: 'artist-lyria-collective',
      artist: 'Lyria Spaces Collective',
      album: 'Google Labs Open Spaces',
      genre: 'Ambient Electronic',
      bpm: 98,
      bitrate: 320,
      sampleRate: 48,
      duration: 201,
      tags: ['ambient', 'lyria', 'gemini', 'spaces', 'dreamy'],
      sourceType: 'synth-preview',
      flowUrl: 'https://www.flowmusic.app/explore',
      synth: {
        tempo: 98,
        rootMidi: 62,
        chords: [
          [62, 66, 69, 73],
          [59, 62, 66, 69],
          [57, 61, 64, 69],
          [55, 59, 62, 66]
        ],
        leadWave: 'sine',
        padWave: 'triangle',
        bassWave: 'sine',
        drumStyle: 'neosoul',
        arpPattern: [0, 1, 2, 3, 3, 2, 1, 0]
      }
    }
  ]);

  const CURATED_PLAYLISTS = Object.freeze([
    {
      id: 'pl-flow-sessions',
      name: 'Google Flow Music Sessions',
      curator: 'Google Labs',
      description: 'Spotlight producers and signature grooves from Flow Music Sessions.',
      tags: ['sessions', 'featured', 'producers'],
      trackIds: ['flow-trk-01', 'flow-trk-02', 'flow-trk-03', 'flow-trk-04', 'flow-trk-09']
    },
    {
      id: 'pl-retro-winamp-drive',
      name: 'Midnight Retro Synth Drive',
      curator: 'FlowAmp Curated',
      description: 'Neon synthwave, analog tape textures, and high-speed liquid breaks.',
      tags: ['retro', 'synthwave', 'cyberpunk', 'night'],
      trackIds: ['flow-trk-04', 'flow-trk-06', 'flow-trk-08', 'flow-trk-02']
    },
    {
      id: 'pl-deep-focus-spaces',
      name: 'Lyria Deep Focus Spaces',
      curator: 'Lyria Spaces',
      description: 'Warm Rhodes, lo-fi rain textures, and dreamy ambient studio loops.',
      tags: ['focus', 'lofi', 'ambient', 'study'],
      trackIds: ['flow-trk-05', 'flow-trk-07', 'flow-trk-10', 'flow-trk-01']
    },
    {
      id: 'pl-club-pulse',
      name: 'Sunlit Club & Liquid Pulse',
      curator: 'Flow Community',
      description: 'High-energy house grooves and shimmering electronic pop for instant lift.',
      tags: ['house', 'dance', 'electronic', 'upbeat'],
      trackIds: ['flow-trk-02', 'flow-trk-03', 'flow-trk-09', 'flow-trk-08', 'flow-trk-06']
    }
  ]);

  function getCatalog() {
    return {
      artists: ARTISTS.map((a) => ({ ...a, genres: a.genres.slice() })),
      tracks: TRACKS.map((t) => ({
        ...t,
        tags: t.tags.slice(),
        synth: t.synth ? { ...t.synth, chords: t.synth.chords.map((c) => c.slice()), arpPattern: t.synth.arpPattern.slice() } : null
      })),
      playlists: CURATED_PLAYLISTS.map((p) => ({
        ...p,
        tags: p.tags.slice(),
        trackIds: p.trackIds.slice()
      }))
    };
  }

  return {
    ARTISTS,
    TRACKS,
    CURATED_PLAYLISTS,
    getCatalog
  };
});
