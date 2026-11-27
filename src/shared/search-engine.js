(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpSearch = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function tokenize(query) {
    const clean = normalizeText(query);
    if (!clean) return [];
    return clean.split(/[\s,/_-]+/).filter(Boolean);
  }

  function scoreField(fieldText, queryNorm, tokens, weight) {
    const text = normalizeText(fieldText);
    if (!text) return 0;
    if (text === queryNorm) return weight * 4;
    if (text.startsWith(queryNorm)) return weight * 3;
    if (text.includes(queryNorm)) return weight * 2;

    let tokenHits = 0;
    for (const token of tokens) {
      if (text.includes(token)) {
        tokenHits += 1;
      }
    }
    if (tokenHits === 0) return 0;
    const ratio = tokenHits / tokens.length;
    return weight * (0.5 + ratio);
  }

  function scoreTrack(track, queryNorm, tokens) {
    if (!queryNorm) return 1;
    let score = 0;
    score += scoreField(track.title, queryNorm, tokens, 10);
    score += scoreField(track.artist, queryNorm, tokens, 8);
    score += scoreField(track.album, queryNorm, tokens, 4);
    score += scoreField(track.genre, queryNorm, tokens, 5);
    if (Array.isArray(track.tags)) {
      for (const tag of track.tags) {
        score += scoreField(tag, queryNorm, tokens, 3);
      }
    }
    if (track.sourceType === 'live-flow') {
      score *= 1.15;
    }
    return score;
  }

  function scoreArtist(artist, queryNorm, tokens) {
    if (!queryNorm) return 1;
    let score = 0;
    score += scoreField(artist.name, queryNorm, tokens, 12);
    score += scoreField(artist.handle, queryNorm, tokens, 7);
    score += scoreField(artist.role, queryNorm, tokens, 3);
    score += scoreField(artist.bio, queryNorm, tokens, 2);
    if (Array.isArray(artist.genres)) {
      for (const g of artist.genres) {
        score += scoreField(g, queryNorm, tokens, 5);
      }
    }
    return score;
  }

  function scorePlaylist(playlist, trackMap, queryNorm, tokens) {
    if (!queryNorm) return 1;
    let score = 0;
    score += scoreField(playlist.name, queryNorm, tokens, 11);
    score += scoreField(playlist.curator, queryNorm, tokens, 5);
    score += scoreField(playlist.description, queryNorm, tokens, 3);
    if (Array.isArray(playlist.tags)) {
      for (const tag of playlist.tags) {
        score += scoreField(tag, queryNorm, tokens, 4);
      }
    }
    if (Array.isArray(playlist.trackIds)) {
      for (const id of playlist.trackIds) {
        const t = trackMap.get(id);
        if (t) {
          score += scoreField(t.artist, queryNorm, tokens, 1.5);
          score += scoreField(t.title, queryNorm, tokens, 1.5);
        }
      }
    }
    return score;
  }

  function mergeUniqueById(primary, secondary) {
    const map = new Map();
    for (const item of Array.isArray(primary) ? primary : []) {
      if (item && item.id) map.set(item.id, item);
    }
    for (const item of Array.isArray(secondary) ? secondary : []) {
      if (item && item.id && !map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  }

  function searchLibrary(library, query, options = {}) {
    const lib = library && typeof library === 'object' ? library : {};
    const scope = options.scope || 'all'; // all | tracks | artists | playlists
    const queryNorm = normalizeText(query);
    const tokens = tokenize(query);

    const allTracks = mergeUniqueById(lib.liveTracks, lib.tracks);
    const allArtists = mergeUniqueById(lib.liveArtists, lib.artists);
    const allPlaylists = mergeUniqueById(lib.livePlaylists, lib.playlists);
    const trackMap = new Map(allTracks.map((t) => [t.id, t]));

    const rank = (items, scorer) => {
      if (!queryNorm) return items.slice();
      return items
        .map((item) => ({ item, score: scorer(item) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);
    };

    return {
      query: typeof query === 'string' ? query.trim() : '',
      tracks: scope === 'all' || scope === 'tracks' ? rank(allTracks, (t) => scoreTrack(t, queryNorm, tokens)) : [],
      artists: scope === 'all' || scope === 'artists' ? rank(allArtists, (a) => scoreArtist(a, queryNorm, tokens)) : [],
      playlists:
        scope === 'all' || scope === 'playlists'
          ? rank(allPlaylists, (p) => scorePlaylist(p, trackMap, queryNorm, tokens))
          : []
    };
  }

  return {
    normalizeText,
    tokenize,
    searchLibrary
  };
});
