(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpPlaylistStore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const REPEAT_MODES = Object.freeze(['off', 'all', 'one']);

  class PlaylistStore {
    constructor(initialData = {}) {
      this.tracks = new Map();
      this.playlists = [];
      this.queue = [];
      this.currentIndex = -1;
      this.favorites = new Set();
      this.shuffle = Boolean(initialData.shuffle);
      this.repeat = REPEAT_MODES.includes(initialData.repeat) ? initialData.repeat : 'off';
      this.history = [];

      if (Array.isArray(initialData.tracks)) {
        for (const track of initialData.tracks) {
          this.registerTrack(track);
        }
      }
      if (Array.isArray(initialData.playlists)) {
        for (const pl of initialData.playlists) {
          if (pl && pl.id && pl.name) {
            this.playlists.push({
              id: String(pl.id),
              name: String(pl.name),
              curator: pl.curator || 'User',
              description: pl.description || '',
              custom: Boolean(pl.custom),
              tags: Array.isArray(pl.tags) ? pl.tags.slice() : [],
              trackIds: Array.isArray(pl.trackIds) ? pl.trackIds.filter((id) => this.tracks.has(id)) : []
            });
          }
        }
      }
      if (Array.isArray(initialData.favorites)) {
        for (const id of initialData.favorites) {
          if (this.tracks.has(id)) this.favorites.add(id);
        }
      }
      if (Array.isArray(initialData.queue) && initialData.queue.length > 0) {
        this.queue = initialData.queue.filter((id) => this.tracks.has(id));
        this.currentIndex = this.queue.length > 0 ? Math.min(Math.max(0, Number(initialData.currentIndex) || 0), this.queue.length - 1) : -1;
      } else if (this.tracks.size > 0) {
        this.queue = Array.from(this.tracks.keys());
        this.currentIndex = 0;
      }
    }

    registerTrack(track) {
      if (!track || !track.id) return null;
      const normalized = {
        id: String(track.id),
        title: String(track.title || 'Untitled Track'),
        artist: String(track.artist || 'Flow Artist'),
        artistId: track.artistId || null,
        album: track.album || 'Flow Music',
        genre: track.genre || 'Electronic',
        bpm: Number.isFinite(Number(track.bpm)) ? Number(track.bpm) : 110,
        bitrate: Number.isFinite(Number(track.bitrate)) ? Number(track.bitrate) : 320,
        sampleRate: Number.isFinite(Number(track.sampleRate)) ? Number(track.sampleRate) : 48,
        duration: Number.isFinite(Number(track.duration)) && Number(track.duration) >= 0 ? Number(track.duration) : 180,
        tags: Array.isArray(track.tags) ? track.tags.slice() : [],
        sourceType: track.sourceType || 'synth-preview',
        sourceUrl: track.sourceUrl || null,
        localPath: track.localPath || null,
        flowUrl: track.flowUrl || null,
        coverUrl: track.coverUrl || null,
        lyrics: track.lyrics || '',
        soundPrompt: track.soundPrompt || '',
        playCount: Number.isFinite(Number(track.playCount)) ? Number(track.playCount) : 0,
        favoriteCount: Number.isFinite(Number(track.favoriteCount)) ? Number(track.favoriteCount) : 0,
        artistHandle: track.artistHandle || null,
        artistFlowUrl: track.artistFlowUrl || null,
        synth: track.synth || null
      };
      this.tracks.set(normalized.id, normalized);
      return normalized;
    }

    getTrack(id) {
      return this.tracks.get(id) || null;
    }

    getAllTracks() {
      return Array.from(this.tracks.values());
    }

    getQueueTracks() {
      return this.queue.map((id) => this.tracks.get(id)).filter(Boolean);
    }

    getCurrentTrack() {
      if (this.currentIndex < 0 || this.currentIndex >= this.queue.length) return null;
      return this.tracks.get(this.queue[this.currentIndex]) || null;
    }

    setQueue(trackIds, startIndex = 0) {
      const valid = (Array.isArray(trackIds) ? trackIds : []).filter((id) => this.tracks.has(id));
      this.queue = valid;
      if (valid.length === 0) {
        this.currentIndex = -1;
      } else {
        this.currentIndex = Math.max(0, Math.min(startIndex, valid.length - 1));
      }
      return this.getCurrentTrack();
    }

    enqueueTrack(trackOrId, playNow = false) {
      let id = null;
      if (typeof trackOrId === 'string') {
        id = this.tracks.has(trackOrId) ? trackOrId : null;
      } else if (trackOrId && trackOrId.id) {
        this.registerTrack(trackOrId);
        id = String(trackOrId.id);
      }
      if (!id) return null;

      const existingIdx = this.queue.indexOf(id);
      if (existingIdx !== -1) {
        if (playNow) this.currentIndex = existingIdx;
        return this.tracks.get(id);
      }

      this.queue.push(id);
      if (playNow || this.currentIndex === -1) {
        this.currentIndex = this.queue.length - 1;
      }
      return this.tracks.get(id);
    }

    removeFromQueue(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.queue.length) return false;
      this.queue.splice(index, 1);
      if (this.queue.length === 0) {
        this.currentIndex = -1;
      } else if (index < this.currentIndex) {
        this.currentIndex -= 1;
      } else if (this.currentIndex >= this.queue.length) {
        this.currentIndex = this.queue.length - 1;
      }
      return true;
    }

    moveQueueItem(fromIndex, toIndex) {
      if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= this.queue.length ||
        toIndex >= this.queue.length ||
        fromIndex === toIndex
      ) {
        return false;
      }
      const [moved] = this.queue.splice(fromIndex, 1);
      this.queue.splice(toIndex, 0, moved);
      if (this.currentIndex === fromIndex) {
        this.currentIndex = toIndex;
      } else if (fromIndex < this.currentIndex && toIndex >= this.currentIndex) {
        this.currentIndex -= 1;
      } else if (fromIndex > this.currentIndex && toIndex <= this.currentIndex) {
        this.currentIndex += 1;
      }
      return true;
    }

    selectQueueIndex(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.queue.length) return null;
      this.currentIndex = index;
      const track = this.getCurrentTrack();
      if (track) this._recordHistory(track.id);
      return track;
    }

    nextTrack(randomFn = Math.random) {
      if (this.queue.length === 0) return null;
      if (this.repeat === 'one' && this.currentIndex >= 0) {
        return this.getCurrentTrack();
      }
      if (this.shuffle && this.queue.length > 1) {
        let pick = this.currentIndex;
        let guard = 0;
        while (pick === this.currentIndex && guard < 10) {
          pick = Math.floor(randomFn() * this.queue.length);
          guard++;
        }
        if (pick === this.currentIndex) {
          pick = (this.currentIndex + 1) % this.queue.length;
        }
        this.currentIndex = pick;
        const track = this.getCurrentTrack();
        if (track) this._recordHistory(track.id);
        return track;
      }

      if (this.currentIndex + 1 < this.queue.length) {
        this.currentIndex += 1;
      } else if (this.repeat === 'all') {
        this.currentIndex = 0;
      } else {
        return null;
      }
      const track = this.getCurrentTrack();
      if (track) this._recordHistory(track.id);
      return track;
    }

    prevTrack() {
      if (this.queue.length === 0) return null;
      if (this.repeat === 'one' && this.currentIndex >= 0) {
        return this.getCurrentTrack();
      }
      if (this.currentIndex > 0) {
        this.currentIndex -= 1;
      } else if (this.repeat === 'all') {
        this.currentIndex = this.queue.length - 1;
      } else {
        this.currentIndex = 0;
      }
      const track = this.getCurrentTrack();
      if (track) this._recordHistory(track.id);
      return track;
    }

    toggleShuffle() {
      this.shuffle = !this.shuffle;
      return this.shuffle;
    }

    cycleRepeat() {
      const idx = REPEAT_MODES.indexOf(this.repeat);
      this.repeat = REPEAT_MODES[(idx + 1) % REPEAT_MODES.length];
      return this.repeat;
    }

    toggleFavorite(trackId) {
      if (!this.tracks.has(trackId)) return false;
      if (this.favorites.has(trackId)) {
        this.favorites.delete(trackId);
        return false;
      }
      this.favorites.add(trackId);
      return true;
    }

    isFavorite(trackId) {
      return this.favorites.has(trackId);
    }

    getFavoriteTracks() {
      return Array.from(this.favorites).map((id) => this.tracks.get(id)).filter(Boolean);
    }

    createPlaylist(name, trackIds = [], description = '') {
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        throw new Error('Playlist name cannot be empty');
      }
      const id = `pl-user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const pl = {
        id,
        name: cleanName,
        curator: 'My Flow Library',
        description: String(description || '').trim(),
        custom: true,
        tags: ['custom'],
        trackIds: Array.isArray(trackIds) ? trackIds.filter((tid) => this.tracks.has(tid)) : []
      };
      this.playlists.unshift(pl);
      return pl;
    }

    deletePlaylist(playlistId) {
      const idx = this.playlists.findIndex((p) => p.id === playlistId && p.custom);
      if (idx === -1) return false;
      this.playlists.splice(idx, 1);
      return true;
    }

    addTrackToPlaylist(playlistId, trackId) {
      const pl = this.playlists.find((p) => p.id === playlistId);
      if (!pl || !this.tracks.has(trackId)) return false;
      if (!pl.trackIds.includes(trackId)) {
        pl.trackIds.push(trackId);
      }
      return true;
    }

    upsertPlaylist(playlist) {
      if (!playlist || !playlist.id || !playlist.name) return null;
      const normalized = {
        id: String(playlist.id),
        name: String(playlist.name),
        curator: playlist.curator || 'Google Flow Music',
        description: String(playlist.description || ''),
        custom: Boolean(playlist.custom),
        tags: Array.isArray(playlist.tags) ? playlist.tags.slice() : [],
        flowUrl: playlist.flowUrl || null,
        trackIds: Array.isArray(playlist.trackIds) ? playlist.trackIds.filter((tid) => this.tracks.has(tid)) : []
      };
      const idx = this.playlists.findIndex((p) => p.id === normalized.id);
      if (idx !== -1) {
        this.playlists[idx] = normalized;
      } else {
        this.playlists.unshift(normalized);
      }
      return normalized;
    }

    loadPlaylistIntoQueue(playlistId) {
      const pl = this.playlists.find((p) => p.id === playlistId);
      if (!pl) return null;
      return this.setQueue(pl.trackIds, 0);
    }

    _recordHistory(trackId) {
      this.history.unshift(trackId);
      if (this.history.length > 50) {
        this.history.length = 50;
      }
    }

    toJSON() {
      const isPersistable = (track) => {
        if (!track) return false;
        if (typeof track.sourceUrl === 'string' && track.sourceUrl.startsWith('blob:')) return false;
        return true;
      };
      const persistableIds = new Set(
        Array.from(this.tracks.values())
          .filter(isPersistable)
          .map((t) => t.id)
      );
      const savedQueue = this.queue.filter((id) => persistableIds.has(id));
      const activeId = this.currentIndex >= 0 && this.currentIndex < this.queue.length ? this.queue[this.currentIndex] : null;
      const savedIndex = activeId ? savedQueue.indexOf(activeId) : -1;

      return {
        customTracks: Array.from(this.tracks.values()).filter(
          (t) => t.sourceType !== 'synth-preview' && isPersistable(t)
        ),
        customPlaylists: this.playlists
          .filter((p) => p.custom)
          .map((p) => ({
            ...p,
            trackIds: p.trackIds.filter((id) => persistableIds.has(id))
          })),
        favorites: Array.from(this.favorites).filter((id) => persistableIds.has(id)),
        queue: savedQueue,
        currentIndex: savedIndex >= 0 ? savedIndex : savedQueue.length > 0 ? 0 : -1,
        shuffle: this.shuffle,
        repeat: this.repeat
      };
    }
  }

  return {
    REPEAT_MODES,
    PlaylistStore
  };
});
