(function () {
  'use strict';

  const { THEMES, DEFAULT_THEME_ID, getThemeById, getNextTheme, getThemeByShortcut } = window.FlowAmpThemes;
  const { EQ_BANDS, listPresets, getPreset, clampDb } = window.FlowAmpEQ;
  const { FLOW_MUSIC_ROUTES, buildFlowSearchUrl, isAllowedInAppNavigation, isSafeExternalUrl } = window.FlowAmpUrlPolicy;
  const { exportM3U } = window.FlowAmpM3U;
  const { getCatalog } = window.FlowAmpCatalog;
  const { searchLibrary } = window.FlowAmpSearch;
  const { PlaylistStore } = window.FlowAmpPlaylistStore;

  const bridge = window.flowamp || createBrowserFallbackBridge();

  function createBrowserFallbackBridge() {
    return {
      getAppInfo: async () => ({ name: 'FlowAmp', version: '0.0.1-alpha', flowRoutes: FLOW_MUSIC_ROUTES }),
      loadState: async () => ({}),
      saveState: async () => true,
      window: {
        minimize: async () => {},
        close: async () => {},
        toggleMaximize: async () => false,
        toggleAlwaysOnTop: async () => false,
        setShade: async (s) => Boolean(s),
        setCompact: async (c) => Boolean(c)
      },
      flow: {
        getAuthStatus: async () => ({ authenticated: false }),
        reportDomAuth: async () => ({ authenticated: false }),
        openAuth: async () => false,
        signOut: async () => ({ authenticated: false }),
        fetchExploreFeed: async () => ({ ok: false, tracks: [], artists: [], playlists: [] }),
        importUrl: async () => ({ ok: false, tracks: [], artists: [], playlists: [] }),
        onAuthChanged: () => () => {},
        onAuthCompleted: () => () => {},
        onExternalAuthOpened: () => () => {}
      },
      files: {
        openAudioFiles: async () => [],
        importPaths: async () => [],
        getPathForFile: () => '',
        exportM3U: async () => ({ saved: false })
      },
      shell: {
        openExternal: async (url) => {
          window.open(url, '_blank', 'noopener');
          return true;
        }
      }
    };
  }

  function formatTime(sec) {
    const safe = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function el(tag, attrs = {}, text = '') {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') node.className = v;
      else if (k.startsWith('data-')) node.setAttribute(k, v);
      else if (k === 'title' || k === 'type' || k === 'id' || k === 'aria-label') node.setAttribute(k, v);
      else node[k] = v;
    }
    if (text) node.textContent = text;
    return node;
  }

  const state = {
    themeId: DEFAULT_THEME_ID,
    activeTab: 'queue',
    searchQuery: '',
    showRemaining: false,
    shaded: false,
    compact: false,
    alwaysOnTop: false,
    eqVisible: true,
    plVisible: true,
    authenticated: false,
    liveFeedCount: 0,
    playbackTarget: 'local', // 'local' | 'live-flow'
    liveFlow: {
      url: FLOW_MUSIC_ROUTES.home,
      playing: false,
      currentTime: 0,
      duration: 0,
      title: '',
      artist: '',
      hasMedia: false,
      domSignedIn: false
    },
    liveCatalog: {
      tracks: [],
      artists: [],
      playlists: []
    },
    baseCatalog: getCatalog(),
    store: null,
    audio: null,
    visualizer: null,
    seeking: false,
    eqState: {
      enabled: true,
      presetId: 'flat',
      preamp: 0,
      gains: EQ_BANDS.map(() => 0)
    }
  };

  // DOM References
  const dom = {
    shell: document.getElementById('app-shell'),
    workspace: document.getElementById('workspace-body'),
    titlebar: document.getElementById('titlebar'),
    btnShadePrev: document.getElementById('btn-shade-prev'),
    btnShadePlay: document.getElementById('btn-shade-play'),
    btnShadeNext: document.getElementById('btn-shade-next'),
    shadeTrackText: document.getElementById('shade-track-text'),
    btnAuthPill: document.getElementById('btn-auth-pill'),
    authLabel: document.getElementById('auth-label'),
    btnThemeQuick: document.getElementById('btn-theme-quick'),
    activeThemeChip: document.getElementById('active-theme-chip'),
    btnPin: document.getElementById('btn-pin'),
    btnShade: document.getElementById('btn-shade'),
    btnMin: document.getElementById('btn-min'),
    btnMax: document.getElementById('btn-max'),
    btnClose: document.getElementById('btn-close'),

    sourceBadge: document.getElementById('playback-source-badge'),
    codecBadge: document.getElementById('track-codec-badge'),
    playStateLed: document.getElementById('play-state-led'),
    ledClock: document.getElementById('led-clock'),
    vizFrame: document.getElementById('viz-frame'),
    vizCanvas: document.getElementById('visualizer-canvas'),
    vizModeTag: document.getElementById('viz-mode-tag'),
    marqueeTrack: document.getElementById('marquee-track'),
    ledKbps: document.getElementById('led-kbps'),
    ledKhz: document.getElementById('led-khz'),
    ledBpm: document.getElementById('led-bpm'),
    ledStereo: document.getElementById('led-stereo'),
    volumeSlider: document.getElementById('volume-slider'),
    volReadout: document.getElementById('vol-readout'),
    balanceSlider: document.getElementById('balance-slider'),
    balReadout: document.getElementById('bal-readout'),
    seekSlider: document.getElementById('seek-slider'),
    timeElapsed: document.getElementById('time-elapsed'),
    timeTotal: document.getElementById('time-total'),

    toggleEq: document.getElementById('toggle-eq'),
    togglePl: document.getElementById('toggle-pl'),
    toggleFlow: document.getElementById('toggle-flow'),
    toggleThemes: document.getElementById('toggle-themes'),
    eqDeck: document.getElementById('eq-deck'),

    btnPrev: document.getElementById('btn-prev'),
    btnPlay: document.getElementById('btn-play'),
    btnPause: document.getElementById('btn-pause'),
    btnStop: document.getElementById('btn-stop'),
    btnNext: document.getElementById('btn-next'),
    btnEject: document.getElementById('btn-eject'),
    btnShuffle: document.getElementById('btn-shuffle'),
    btnRepeat: document.getElementById('btn-repeat'),
    btnFavCurrent: document.getElementById('btn-fav-current'),

    clutterO: document.getElementById('clutter-o'),
    clutterA: document.getElementById('clutter-a'),
    clutterI: document.getElementById('clutter-i'),
    clutterD: document.getElementById('clutter-d'),
    clutterV: document.getElementById('clutter-v'),

    btnEqOn: document.getElementById('btn-eq-on'),
    eqPresetSelect: document.getElementById('eq-preset-select'),
    btnEqReset: document.getElementById('btn-eq-reset'),
    eqPreampSlider: document.getElementById('eq-preamp-slider'),
    eqPreampVal: document.getElementById('eq-preamp-val'),
    eqBandsContainer: document.getElementById('eq-bands-container'),

    themePillsRow: document.getElementById('theme-pills-row'),
    btnPrevTheme: document.getElementById('btn-prev-theme'),
    btnNextTheme: document.getElementById('btn-next-theme'),
    btnOpenSkinStudio: document.getElementById('btn-open-skin-studio'),

    searchInput: document.getElementById('search-input'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    btnSearchLiveFlow: document.getElementById('btn-search-live-flow'),
    stageTabs: Array.from(document.querySelectorAll('.stage-tab')),
    stagePanels: {
      queue: document.getElementById('panel-queue'),
      artists: document.getElementById('panel-artists'),
      playlists: document.getElementById('panel-playlists'),
      favorites: document.getElementById('panel-favorites'),
      'flow-portal': document.getElementById('panel-flow-portal')
    },

    queueTitleLabel: document.getElementById('queue-title-label'),
    queueCountPill: document.getElementById('queue-count-pill'),
    queueDropzone: document.getElementById('queue-dropzone'),
    trackList: document.getElementById('track-list'),
    btnRefreshLiveFeed: document.getElementById('btn-refresh-live-feed'),
    flowImportForm: document.getElementById('flow-import-form'),
    flowImportUrl: document.getElementById('flow-import-url'),
    btnImportFlowUrl: document.getElementById('btn-import-flow-url'),
    btnAddFiles: document.getElementById('btn-add-files'),
    btnSaveQueuePl: document.getElementById('btn-save-queue-pl'),
    btnExportM3u: document.getElementById('btn-export-m3u'),

    artistCountPill: document.getElementById('artist-count-pill'),
    artistsGrid: document.getElementById('artists-grid'),
    btnDiscoverFlowArtists: document.getElementById('btn-discover-flow-artists'),

    playlistCountPill: document.getElementById('playlist-count-pill'),
    playlistsGrid: document.getElementById('playlists-grid'),
    btnNewPlaylist: document.getElementById('btn-new-playlist'),

    favCountPill: document.getElementById('fav-count-pill'),
    favoritesList: document.getElementById('favorites-list'),
    btnPlayFavorites: document.getElementById('btn-play-favorites'),

    flowWebview: document.getElementById('flow-webview'),
    flowNavBack: document.getElementById('flow-nav-back'),
    flowNavReload: document.getElementById('flow-nav-reload'),
    flowQuickRoutes: Array.from(document.querySelectorAll('.flow-quick-route')),
    btnFlowSignIn: document.getElementById('btn-flow-signin'),
    btnFlowSignOut: document.getElementById('btn-flow-signout'),
    btnFlowExternal: document.getElementById('btn-flow-external'),
    flowStatusText: document.getElementById('flow-status-text'),
    btnSyncLiveCatalog: document.getElementById('btn-sync-live-catalog'),

    statusMessage: document.getElementById('status-message'),

    themeModal: document.getElementById('theme-modal'),
    themeStudioGrid: document.getElementById('theme-studio-grid'),
    btnCloseThemeModal: document.getElementById('btn-close-theme-modal'),

    infoModal: document.getElementById('info-modal'),
    infoModalTitle: document.getElementById('info-modal-title'),
    infoModalBody: document.getElementById('info-modal-body'),
    btnCloseInfoModal: document.getElementById('btn-close-info-modal'),

    playlistModal: document.getElementById('playlist-modal'),
    createPlaylistForm: document.getElementById('create-playlist-form'),
    newPlName: document.getElementById('new-pl-name'),
    newPlDesc: document.getElementById('new-pl-desc'),
    newPlIncludeQueue: document.getElementById('new-pl-include-queue'),
    btnClosePlModal: document.getElementById('btn-close-pl-modal'),
    btnCancelPl: document.getElementById('btn-cancel-pl')
  };

  function setStatus(msg) {
    dom.statusMessage.textContent = msg;
  }

  function persistAppState() {
    bridge.saveState({
      theme: state.themeId,
      eq: state.eqState,
      volume: Number(dom.volumeSlider.value),
      balance: Number(dom.balanceSlider.value),
      visualizerMode: state.visualizer ? state.visualizer.mode : 'spectrum',
      library: state.store ? state.store.toJSON() : null
    });
  }

  /* ========================================================================
     1. 10 BUILT-IN THEMES ENGINE
     ======================================================================== */
  function applyTheme(themeId, persist = true) {
    const theme = getThemeById(themeId);
    state.themeId = theme.id;
    document.documentElement.setAttribute('data-theme', theme.id);
    dom.activeThemeChip.textContent = theme.shortName;

    if (state.visualizer) {
      state.visualizer.setPalette(theme.visualizer);
    }

    renderThemeStrip();
    renderThemeStudio();
    setStatus(`Skin switched to ${theme.name} (${theme.era})`);
    if (persist) persistAppState();
  }

  function renderThemeStrip() {
    dom.themePillsRow.innerHTML = '';
    for (const theme of THEMES) {
      const btn = el('button', {
        className: `theme-pill-btn${theme.id === state.themeId ? ' active' : ''}`,
        title: `${theme.name} (${theme.era}) — Ctrl+${theme.shortcut}`
      });
      const dot = el('span', { className: 'swatch-dot' });
      dot.style.background = theme.preview[2];
      btn.appendChild(dot);
      btn.appendChild(document.createTextNode(theme.shortName));
      btn.addEventListener('click', () => applyTheme(theme.id));
      dom.themePillsRow.appendChild(btn);
    }
  }

  function renderThemeStudio() {
    dom.themeStudioGrid.innerHTML = '';
    for (const theme of THEMES) {
      const card = el('button', {
        className: `theme-card${theme.id === state.themeId ? ' active' : ''}`
      });

      const mockup = el('div', { className: 'theme-mockup' });
      mockup.style.background = `linear-gradient(135deg, ${theme.preview[0]} 0%, ${theme.preview[1]} 100%)`;

      const ledMini = el('span', {}, `Ctrl+${theme.shortcut}`);
      ledMini.style.fontFamily = 'monospace';
      ledMini.style.fontSize = '10px';
      ledMini.style.fontWeight = '700';
      ledMini.style.color = theme.preview[2];

      const bars = el('div', { className: 'theme-mockup-bars' });
      const heights = [45, 82, 60, 95, 70, 48, 88, 55];
      heights.forEach((h, idx) => {
        const bar = el('span');
        bar.style.height = `${h}%`;
        bar.style.background = theme.preview[2 + (idx % 3)] || theme.preview[2];
        bars.appendChild(bar);
      });

      mockup.appendChild(ledMini);
      mockup.appendChild(bars);

      const head = el('div', { className: 'theme-card-head' });
      head.appendChild(el('span', { className: 'theme-card-name' }, theme.name));
      head.appendChild(el('span', { className: 'theme-card-era' }, theme.era));

      const desc = el('p', { className: 'theme-card-desc' }, theme.description);

      card.appendChild(mockup);
      card.appendChild(head);
      card.appendChild(desc);

      card.addEventListener('click', () => {
        applyTheme(theme.id);
      });

      dom.themeStudioGrid.appendChild(card);
    }
  }

  /* ========================================================================
     2. 10-BAND GRAPHIC EQUALIZER UI
     ======================================================================== */
  const eqBandInputs = [];
  const eqBandReadouts = [];

  function initEqualizerUi() {
    dom.eqPresetSelect.innerHTML = '';
    for (const preset of listPresets()) {
      const opt = el('option', { value: preset.id }, preset.name);
      dom.eqPresetSelect.appendChild(opt);
    }

    dom.eqBandsContainer.innerHTML = '';
    eqBandInputs.length = 0;
    eqBandReadouts.length = 0;

    EQ_BANDS.forEach((band, idx) => {
      const col = el('div', { className: 'eq-band-col' });
      const valLabel = el('span', { className: 'eq-db-val' }, '0');
      const slider = el('input', {
        type: 'range',
        className: 'eq-vertical',
        'aria-label': `${band.label} Hz EQ`
      });
      slider.min = '-12';
      slider.max = '12';
      slider.step = '0.5';
      slider.value = String(state.eqState.gains[idx] || 0);

      slider.addEventListener('input', () => {
        const db = clampDb(slider.value);
        state.eqState.gains[idx] = db;
        valLabel.textContent = db > 0 ? `+${db}` : String(db);
        state.audio.setBandGain(idx, db);
      });
      slider.addEventListener('change', () => persistAppState());

      const hzLbl = el('span', { className: 'eq-band-lbl' }, band.label);
      col.appendChild(valLabel);
      col.appendChild(slider);
      col.appendChild(hzLbl);
      dom.eqBandsContainer.appendChild(col);

      eqBandInputs.push(slider);
      eqBandReadouts.push(valLabel);
    });

    dom.eqPreampSlider.addEventListener('input', () => {
      const db = clampDb(dom.eqPreampSlider.value);
      state.eqState.preamp = db;
      dom.eqPreampVal.textContent = `${db > 0 ? '+' : ''}${db}dB`;
      state.audio.setPreamp(db);
    });
    dom.eqPreampSlider.addEventListener('change', () => persistAppState());

    dom.btnEqOn.addEventListener('click', () => {
      state.eqState.enabled = !state.eqState.enabled;
      syncEqUi();
      persistAppState();
      setStatus(`10-Band Equalizer ${state.eqState.enabled ? 'ENABLED' : 'BYPASSED'}`);
    });

    dom.eqPresetSelect.addEventListener('change', () => {
      const preset = getPreset(dom.eqPresetSelect.value);
      state.eqState.presetId = preset.id;
      state.eqState.preamp = preset.preamp;
      state.eqState.gains = preset.gains.slice();
      syncEqUi();
      persistAppState();
      setStatus(`EQ Preset loaded: ${preset.name}`);
    });

    dom.btnEqReset.addEventListener('click', () => {
      const flat = getPreset('flat');
      state.eqState.presetId = 'flat';
      state.eqState.preamp = 0;
      state.eqState.gains = flat.gains.slice();
      syncEqUi();
      persistAppState();
      setStatus('Equalizer reset to Flat (0 dB)');
    });

    syncEqUi();
  }

  function syncEqUi() {
    dom.btnEqOn.classList.toggle('active', state.eqState.enabled);
    dom.btnEqOn.textContent = state.eqState.enabled ? 'ON' : 'OFF';
    dom.eqPresetSelect.value = state.eqState.presetId || 'flat';
    dom.eqPreampSlider.value = String(state.eqState.preamp);
    dom.eqPreampVal.textContent = `${state.eqState.preamp > 0 ? '+' : ''}${state.eqState.preamp}dB`;

    state.eqState.gains.forEach((db, idx) => {
      if (eqBandInputs[idx]) eqBandInputs[idx].value = String(db);
      if (eqBandReadouts[idx]) eqBandReadouts[idx].textContent = db > 0 ? `+${db}` : String(db);
    });

    if (state.audio) {
      state.audio.setEqEnabled(state.eqState.enabled);
      state.audio.setAllEq(state.eqState.preamp, state.eqState.gains);
    }
  }

  /* ========================================================================
     3. PLAYBACK & DECK DISPLAY SYNC
     ======================================================================== */
  function updateDeckDisplay() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      const lf = state.liveFlow;
      const label = `${lf.artist || 'Google Flow Music'} — ${lf.title || 'Live Stream'}`;
      dom.sourceBadge.textContent = 'LIVE FLOW MUSIC';
      dom.marqueeTrack.textContent = `⚡ LIVE FLOW MUSIC: ${label.toUpperCase()}  ★★★  FLOWMUSIC.GOOGLE`;
      dom.shadeTrackText.textContent = `${lf.playing ? '▶' : '⏸'} ${label}`;
      dom.btnShadePlay.textContent = lf.playing ? '⏸' : '▶';
      dom.playStateLed.textContent = lf.playing ? '▶' : '⏸';
      dom.ledKbps.textContent = 'WEB';
      dom.ledKhz.textContent = '48';
      dom.ledBpm.textContent = 'LIVE';
      dom.codecBadge.textContent = 'GOOGLE FLOW STREAM · STEREO';
      updateTimeReadout(lf.currentTime, lf.duration);
      return;
    }

    const track = state.store.getCurrentTrack();
    if (!track) {
      dom.sourceBadge.textContent = 'IDLE';
      dom.marqueeTrack.textContent = 'FLOWAMP READY — SELECT AN ARTIST, PLAYLIST, OR SIGN IN TO GOOGLE FLOW MUSIC';
      dom.shadeTrackText.textContent = 'FLOWAMP — READY';
      dom.btnShadePlay.textContent = '▶';
      dom.playStateLed.textContent = '■';
      updateTimeReadout(0, 0);
      return;
    }

    const sourceTag =
      track.sourceType === 'file'
        ? 'LOCAL AUDIO'
        : track.sourceType === 'stream'
        ? 'AUDIO STREAM'
        : track.sourceType === 'live-flow'
        ? 'FLOW PORTAL'
        : 'FLOW SHOWCASE';

    dom.sourceBadge.textContent = sourceTag;
    dom.ledKbps.textContent = String(track.bitrate || 320);
    dom.ledKhz.textContent = String(track.sampleRate || 48);
    dom.ledBpm.textContent = String(track.bpm || 110);
    dom.codecBadge.textContent = `${track.bitrate || 320} kbps · ${track.sampleRate || 48} kHz · STEREO`;

    const displayLine = `${track.artist} — ${track.title} [${track.genre}]`;
    dom.marqueeTrack.textContent = `★ ${displayLine.toUpperCase()}  (${formatTime(track.duration)})  ★  GOOGLE FLOW MUSIC EDITION`;
    dom.shadeTrackText.textContent = `${state.audio.playing ? '▶' : '⏸'} ${displayLine}`;
    dom.btnShadePlay.textContent = state.audio.playing ? '⏸' : '▶';
    dom.playStateLed.textContent = state.audio.playing ? '▶' : state.audio.currentTime > 0 ? '⏸' : '■';

    const fav = state.store.isFavorite(track.id);
    dom.btnFavCurrent.classList.toggle('active', fav);
    dom.btnFavCurrent.textContent = fav ? '♥' : '♡';

    dom.btnShuffle.classList.toggle('active', state.store.shuffle);
    dom.btnRepeat.classList.toggle('active', state.store.repeat !== 'off');
    dom.btnRepeat.textContent = `REP: ${state.store.repeat.toUpperCase()}`;
  }

  function updateTimeReadout(current, duration) {
    const dur = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const cur = Number.isFinite(current) && current > 0 ? Math.min(current, dur || current) : 0;
    const clockSec = state.showRemaining && dur > 0 ? Math.max(0, dur - cur) : cur;
    dom.ledClock.textContent = `${state.showRemaining && dur > 0 ? '-' : ''}${formatTime(clockSec)}`;
    dom.timeElapsed.textContent = formatTime(cur);
    dom.timeTotal.textContent = formatTime(dur);

    if (!state.seeking) {
      dom.seekSlider.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : '0';
    }
  }

  function playTrack(track) {
    if (!track) return;
    if (track.sourceType === 'live-flow' && track.flowUrl) {
      openFlowUrlInPortal(track.flowUrl);
      setStatus(`Opened live Google Flow Music track: ${track.title}`);
      return;
    }

    state.playbackTarget = 'local';
    // Pause live webview audio if playing so sources never clash
    if (state.liveFlow.playing) {
      sendFlowCommand({ action: 'pause' });
    }
    state.audio.loadTrack(track, true);
    updateDeckDisplay();
    renderAllViews();
    setStatus(`Playing: ${track.artist} — ${track.title}`);
  }

  function handleTransportPlay() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      sendFlowCommand({ action: 'play' });
      return;
    }
    const track = state.store.getCurrentTrack();
    if (!track) return;
    if (state.audio.currentTrack && state.audio.currentTrack.id === track.id) {
      state.audio.play();
    } else {
      playTrack(track);
    }
  }

  function handleTransportPause() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      sendFlowCommand({ action: 'pause' });
      return;
    }
    state.audio.pause();
  }

  function handleTransportStop() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      sendFlowCommand({ action: 'pause' });
      sendFlowCommand({ action: 'seek', time: 0 });
      return;
    }
    state.audio.stop(true);
    updateDeckDisplay();
  }

  function handleTransportNext() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      sendFlowCommand({ action: 'next' });
      return;
    }
    const next = state.store.nextTrack();
    if (next) playTrack(next);
    else {
      state.audio.stop(true);
      setStatus('Reached end of queue.');
    }
  }

  function handleTransportPrev() {
    if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
      sendFlowCommand({ action: 'prev' });
      return;
    }
    if (state.audio.currentTime > 3) {
      state.audio.seek(0);
      return;
    }
    const prev = state.store.prevTrack();
    if (prev) playTrack(prev);
  }

  /* ========================================================================
     4. UNIFIED SEARCH, QUEUE, ARTISTS, PLAYLISTS & FAVORITES RENDERING
     ======================================================================== */
  function getSearchResults() {
    return searchLibrary(
      {
        tracks: state.store.getAllTracks(),
        artists: state.baseCatalog.artists,
        playlists: state.store.playlists,
        liveTracks: state.liveCatalog.tracks,
        liveArtists: state.liveCatalog.artists,
        livePlaylists: state.liveCatalog.playlists
      },
      state.searchQuery,
      { scope: 'all' }
    );
  }

  function clearSearchFilter() {
    if (!state.searchQuery) return;
    state.searchQuery = '';
    dom.searchInput.value = '';
  }

  function renderAllViews() {
    const results = getSearchResults();
    renderQueueView(results);
    renderArtistsView(results);
    renderPlaylistsView(results);
    renderFavoritesView(results);
    updateDeckDisplay();
  }

  function renderQueueView(results) {
    const hasQuery = Boolean(state.searchQuery.trim());
    const tracksToShow = hasQuery ? results.tracks : state.store.getQueueTracks();
    const activeTrack = state.store.getCurrentTrack();

    dom.queueTitleLabel.textContent = hasQuery
      ? `SEARCH RESULTS FOR "${state.searchQuery.trim().toUpperCase()}"`
      : 'ACTIVE PLAYLIST QUEUE';
    dom.queueCountPill.textContent = `${tracksToShow.length} track${tracksToShow.length === 1 ? '' : 's'}`;

    dom.trackList.innerHTML = '';
    if (tracksToShow.length === 0) {
      dom.trackList.appendChild(
        el(
          'li',
          { className: 'empty-state' },
          hasQuery
            ? 'No local/showcase tracks matched. Click "Search Flow Live" to query Google Flow Music directly!'
            : 'Queue is empty. Add tracks from Artists, Playlists, or drop audio files here.'
        )
      );
      return;
    }

    tracksToShow.forEach((track, idx) => {
      const isCurrent = activeTrack && activeTrack.id === track.id && state.playbackTarget === 'local';
      const row = el('li', {
        className: `track-row${isCurrent ? ' playing' : ''}`,
        draggable: !hasQuery
      });

      row.appendChild(el('span', { className: 'track-idx' }, isCurrent ? '▶' : String(idx + 1).padStart(2, '0')));

      const info = el('div', { className: 'track-info-col' });
      info.appendChild(el('span', { className: 'track-title-line' }, track.title));
      info.appendChild(el('span', { className: 'track-sub-line' }, `${track.artist} · ${track.album || 'Flow Music'}`));
      row.appendChild(info);

      row.appendChild(el('span', { className: 'track-genre-tag' }, track.genre || 'Flow'));
      row.appendChild(el('span', { className: 'track-dur' }, formatTime(track.duration)));

      const actions = el('div', { className: 'track-row-actions' });

      const favBtn = el(
        'button',
        {
          className: `row-icon-btn${state.store.isFavorite(track.id) ? ' fav-active' : ''}`,
          title: 'Toggle Favorite'
        },
        state.store.isFavorite(track.id) ? '♥' : '♡'
      );
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.store.registerTrack(track);
        state.store.toggleFavorite(track.id);
        persistAppState();
        renderAllViews();
      });

      const infoBtn = el('button', { className: 'row-icon-btn', title: 'Track Info / Open on Flow Music' }, 'ℹ');
      infoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openTrackInspector(track);
      });

      actions.appendChild(favBtn);
      actions.appendChild(infoBtn);

      if (!hasQuery) {
        const delBtn = el('button', { className: 'row-icon-btn', title: 'Remove from Queue' }, '✕');
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasCurrent = idx === state.store.currentIndex;
          const wasPlaying = state.playbackTarget === 'local' && state.audio && state.audio.playing;
          state.store.removeFromQueue(idx);
          if (wasCurrent && state.playbackTarget === 'local') {
            const replacement = state.store.getCurrentTrack();
            if (replacement && wasPlaying) {
              playTrack(replacement);
            } else if (replacement) {
              state.audio.loadTrack(replacement, false);
            } else {
              state.audio.loadTrack(null, false);
            }
          }
          persistAppState();
          renderAllViews();
        });
        actions.appendChild(delBtn);

        row.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/flowamp-queue-idx', String(idx));
        });
        row.addEventListener('dragover', (e) => e.preventDefault());
        row.addEventListener('drop', (e) => {
          const fromRaw = e.dataTransfer.getData('text/flowamp-queue-idx');
          if (fromRaw !== '') {
            e.preventDefault();
            e.stopPropagation();
            const fromIdx = Number.parseInt(fromRaw, 10);
            if (state.store.moveQueueItem(fromIdx, idx)) {
              persistAppState();
              renderAllViews();
            }
          }
        });
      }

      row.appendChild(actions);

      row.addEventListener('click', () => {
        if (hasQuery) {
          state.store.enqueueTrack(track, true);
          persistAppState();
        } else {
          state.store.selectQueueIndex(idx);
        }
        playTrack(track);
      });

      dom.trackList.appendChild(row);
    });
  }

  function renderArtistsView(results) {
    const artists = results.artists;
    dom.artistCountPill.textContent = `${artists.length} artist${artists.length === 1 ? '' : 's'}`;
    dom.artistsGrid.innerHTML = '';

    if (artists.length === 0) {
      dom.artistsGrid.appendChild(
        el('div', { className: 'empty-state' }, 'No matching artists in showcase. Click "Search Flow Live" to explore all Google Flow Music creators!')
      );
      return;
    }

    for (const artist of artists) {
      const card = el('article', { className: 'media-card' });

      const top = el('div', { className: 'card-top' });
      const initials = artist.name
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      const avatar = el('div', { className: 'artist-avatar' }, initials);
      avatar.style.background = `linear-gradient(135deg, ${artist.accent || '#4285f4'}, #1e1b4b)`;

      const meta = el('div');
      meta.appendChild(el('div', { className: 'card-title' }, `${artist.name}${artist.verified ? ' ✓' : ''}`));
      meta.appendChild(el('div', { className: 'card-sub' }, `${artist.handle} · ${artist.role}`));
      top.appendChild(avatar);
      top.appendChild(meta);

      const desc = el('p', { className: 'card-desc' }, artist.bio || 'Google Flow Music creator.');

      const tags = el('div', { className: 'tag-row' });
      (artist.genres || []).forEach((g) => tags.appendChild(el('span', { className: 'mini-tag' }, g)));

      const actions = el('div', { className: 'card-actions' });
      const playArtistBtn = el('button', { className: 'tool-btn primary' }, '▶ Play Tracks');
      playArtistBtn.addEventListener('click', () => {
        const artistTracks = state.store
          .getAllTracks()
          .filter((t) => t.artistId === artist.id || t.artist.toLowerCase() === artist.name.toLowerCase());
        if (artistTracks.length > 0) {
          clearSearchFilter();
          state.store.setQueue(
            artistTracks.map((t) => t.id),
            0
          );
          persistAppState();
          switchTab('queue');
          playTrack(artistTracks[0]);
        } else if (artist.flowUrl) {
          openFlowUrlInPortal(artist.flowUrl);
        }
      });

      const liveBtn = el('button', { className: 'tool-btn' }, 'Flow Page');
      liveBtn.addEventListener('click', () => {
        openFlowUrlInPortal(artist.flowUrl || buildFlowSearchUrl(artist.name));
      });

      actions.appendChild(playArtistBtn);
      actions.appendChild(liveBtn);

      card.appendChild(top);
      card.appendChild(desc);
      card.appendChild(tags);
      card.appendChild(actions);
      dom.artistsGrid.appendChild(card);
    }
  }

  function renderPlaylistsView(results) {
    const playlists = results.playlists;
    dom.playlistCountPill.textContent = `${playlists.length} playlist${playlists.length === 1 ? '' : 's'}`;
    dom.playlistsGrid.innerHTML = '';

    if (playlists.length === 0) {
      dom.playlistsGrid.appendChild(el('div', { className: 'empty-state' }, 'No matching playlists. Click "+ New Playlist" to build your own!'));
      return;
    }

    for (const pl of playlists) {
      const card = el('article', { className: 'media-card' });

      const top = el('div', { className: 'card-top' });
      const avatar = el('div', { className: 'artist-avatar' }, pl.custom ? '★' : '♫');
      avatar.style.background = pl.custom
        ? 'linear-gradient(135deg, #ff5e3a, #a142f4)'
        : 'linear-gradient(135deg, #4285f4, #34a853)';

      const meta = el('div');
      meta.appendChild(el('div', { className: 'card-title' }, pl.name));
      meta.appendChild(
        el('div', { className: 'card-sub' }, `${pl.curator || 'FlowAmp'} · ${pl.trackIds ? pl.trackIds.length : 0} tracks`)
      );
      top.appendChild(avatar);
      top.appendChild(meta);

      const desc = el('p', { className: 'card-desc' }, pl.description || 'Curated Google Flow Music playlist.');

      const tags = el('div', { className: 'tag-row' });
      (pl.tags || []).forEach((t) => tags.appendChild(el('span', { className: 'mini-tag' }, `#${t}`)));

      const actions = el('div', { className: 'card-actions' });
      const loadBtn = el('button', { className: 'tool-btn primary' }, '▶ Play Queue');
      loadBtn.addEventListener('click', () => {
        if (pl.flowUrl && (!pl.trackIds || pl.trackIds.length === 0)) {
          openFlowUrlInPortal(pl.flowUrl);
          return;
        }
        clearSearchFilter();
        const first = state.store.loadPlaylistIntoQueue(pl.id);
        persistAppState();
        switchTab('queue');
        if (first) playTrack(first);
        else {
          renderAllViews();
          setStatus(`Playlist "${pl.name}" has no tracks yet.`);
        }
      });
      actions.appendChild(loadBtn);

      if (pl.custom) {
        const delBtn = el('button', { className: 'tool-btn' }, 'Delete');
        delBtn.addEventListener('click', () => {
          state.store.deletePlaylist(pl.id);
          persistAppState();
          renderAllViews();
          setStatus(`Deleted playlist "${pl.name}"`);
        });
        actions.appendChild(delBtn);
      }

      card.appendChild(top);
      card.appendChild(desc);
      card.appendChild(tags);
      card.appendChild(actions);
      dom.playlistsGrid.appendChild(card);
    }
  }

  function renderFavoritesView(results) {
    const hasQuery = Boolean(state.searchQuery.trim());
    const allFavs = state.store.getFavoriteTracks();
    const matchedIds = hasQuery && results ? new Set(results.tracks.map((t) => t.id)) : null;
    const favs = matchedIds ? allFavs.filter((t) => matchedIds.has(t.id)) : allFavs;
    const activeTrack = state.store.getCurrentTrack();

    dom.favCountPill.textContent = `${favs.length} saved`;
    dom.favoritesList.innerHTML = '';

    if (favs.length === 0) {
      dom.favoritesList.appendChild(
        el(
          'li',
          { className: 'empty-state' },
          hasQuery
            ? 'No favorite tracks matched your search.'
            : 'No favorite tracks yet. Click ♡ next to any track to save it here.'
        )
      );
      return;
    }

    favs.forEach((track, idx) => {
      const isCurrent = activeTrack && activeTrack.id === track.id && state.playbackTarget === 'local';
      const row = el('li', { className: `track-row${isCurrent ? ' playing' : ''}` });
      row.appendChild(el('span', { className: 'track-idx' }, isCurrent ? '▶' : String(idx + 1).padStart(2, '0')));
      const info = el('div', { className: 'track-info-col' });
      info.appendChild(el('span', { className: 'track-title-line' }, track.title));
      info.appendChild(el('span', { className: 'track-sub-line' }, track.artist));
      row.appendChild(info);
      row.appendChild(el('span', { className: 'track-genre-tag' }, track.genre || 'Flow'));
      row.appendChild(el('span', { className: 'track-dur' }, formatTime(track.duration)));

      const unfav = el('button', { className: 'row-icon-btn fav-active', title: 'Remove Favorite' }, '♥');
      unfav.addEventListener('click', (e) => {
        e.stopPropagation();
        state.store.toggleFavorite(track.id);
        persistAppState();
        renderAllViews();
      });
      row.appendChild(unfav);

      row.addEventListener('click', () => {
        state.store.enqueueTrack(track, true);
        persistAppState();
        playTrack(track);
      });
      dom.favoritesList.appendChild(row);
    });
  }

  /* ========================================================================
     5. GOOGLE FLOW MUSIC LIVE AUTH & WEBVIEW PORTAL
     ======================================================================== */
  function updateAuthUi(authenticated) {
    state.authenticated = Boolean(authenticated);
    const liveConnected = state.authenticated || state.liveFeedCount > 0;
    dom.btnAuthPill.classList.toggle('authenticated', liveConnected);
    if (state.authenticated) {
      dom.authLabel.textContent = 'Flow Music · Signed In';
    } else if (state.liveFeedCount > 0) {
      dom.authLabel.textContent = `Flow Live · ${state.liveFeedCount} Tracks`;
    } else {
      dom.authLabel.textContent = 'Account Login (Browser)';
    }
    dom.btnFlowSignIn.textContent = 'Account Login (Browser)';
    dom.btnFlowSignOut.classList.toggle('hidden', !state.authenticated);
  }

  function mergeLiveFeedPayload(payload, options = {}) {
    if (!payload || !payload.ok) return 0;
    const tracks = Array.isArray(payload.tracks) ? payload.tracks : [];
    const artists = Array.isArray(payload.artists) ? payload.artists : [];
    const playlists = Array.isArray(payload.playlists) ? payload.playlists : [];

    for (const track of tracks) {
      state.store.registerTrack(track);
    }
    for (const pl of playlists) {
      state.store.upsertPlaylist(pl);
    }

    const mergeUnique = (existing, incoming) => {
      const map = new Map();
      for (const item of incoming) {
        if (item && item.id) map.set(item.id, item);
      }
      for (const item of existing) {
        if (item && item.id && !map.has(item.id)) map.set(item.id, item);
      }
      return Array.from(map.values());
    };

    state.liveCatalog.tracks = mergeUnique(state.liveCatalog.tracks, tracks);
    state.liveCatalog.artists = mergeUnique(state.liveCatalog.artists, artists);
    state.liveCatalog.playlists = mergeUnique(state.liveCatalog.playlists, playlists);
    state.liveFeedCount = state.liveCatalog.tracks.length;
    updateAuthUi(state.authenticated);

    if (tracks.length > 0 && options.replaceQueue) {
      clearSearchFilter();
      state.store.setQueue(
        tracks.map((t) => t.id),
        0
      );
      if (options.autoPlay) {
        switchTab('queue');
        playTrack(tracks[0]);
      } else {
        renderAllViews();
      }
    } else if (tracks.length > 0 && options.enqueueAndPlay) {
      clearSearchFilter();
      let first = null;
      for (const t of tracks) {
        const added = state.store.enqueueTrack(t, false);
        if (!first) first = added;
      }
      persistAppState();
      switchTab('queue');
      if (first) {
        state.store.enqueueTrack(first, true);
        playTrack(first);
      }
    } else {
      renderAllViews();
    }

    return tracks.length;
  }

  async function loadLiveExploreFeed(options = {}) {
    if (!bridge.flow || typeof bridge.flow.fetchExploreFeed !== 'function') return 0;
    if (!options.silent) {
      setStatus('Loading live featured tracks from Google Flow Music (www.flowmusic.app/explore)...');
    }
    const res = await bridge.flow.fetchExploreFeed();
    if (!res || !res.ok || !Array.isArray(res.tracks) || res.tracks.length === 0) {
      if (!options.silent) {
        setStatus((res && res.error) || 'Could not load live Google Flow Music feed — offline Showcase tracks remain ready.');
      }
      updateAuthUi(state.authenticated);
      return 0;
    }

    const count = mergeLiveFeedPayload(res, {
      replaceQueue: Boolean(options.replaceQueue),
      autoPlay: Boolean(options.autoPlay)
    });
    setStatus(`Loaded ${count} real Google Flow Music tracks from www.flowmusic.app/explore (10-band EQ + visualizer ready!).`);
    return count;
  }

  function sendFlowCommand(payload) {
    try {
      if (dom.flowWebview && typeof dom.flowWebview.send === 'function') {
        dom.flowWebview.send('flow-bridge:command', payload);
      }
    } catch {
      // webview not ready yet
    }
  }

  function openFlowUrlInPortal(url, options = {}) {
    if (!isAllowedInAppNavigation(url)) {
      if (isSafeExternalUrl(url)) {
        bridge.shell.openExternal(url);
        setStatus(`Opened external link in system browser: ${url}`);
      } else {
        setStatus('Blocked unsafe URL navigation.');
      }
      return;
    }

    switchTab('flow-portal');
    try {
      if (dom.flowWebview && typeof dom.flowWebview.loadURL === 'function') {
        const currentUrl = typeof dom.flowWebview.getURL === 'function' ? dom.flowWebview.getURL() : '';
        if (options.forceReload && currentUrl && currentUrl.replace(/\/$/, '') === url.replace(/\/$/, '')) {
          if (typeof dom.flowWebview.reloadIgnoringCache === 'function') {
            dom.flowWebview.reloadIgnoringCache();
          } else {
            dom.flowWebview.reload();
          }
        } else {
          dom.flowWebview.loadURL(url);
        }
      } else if (dom.flowWebview) {
        dom.flowWebview.src = url;
      }
      dom.flowStatusText.textContent = `Loading ${url}...`;
    } catch {
      bridge.shell.openExternal(url);
    }
  }

  function initFlowWebviewBridge() {
    const wv = dom.flowWebview;
    if (!wv) return;

    wv.addEventListener('did-start-loading', () => {
      dom.flowStatusText.textContent = 'Connecting to Google Flow Music...';
    });

    wv.addEventListener('did-finish-load', () => {
      try {
        const currentUrl = wv.getURL();
        state.liveFlow.url = currentUrl;
        dom.flowStatusText.textContent = `Connected: ${currentUrl}`;
      } catch {
        dom.flowStatusText.textContent = 'Connected to Google Flow Music';
      }
    });

    wv.addEventListener('did-fail-load', (e) => {
      if (e.errorCode === -3) return; // Aborted navigation
      dom.flowStatusText.textContent = `Offline or blocked (${e.errorDescription || 'network error'}). Showcase & local audio remain 100% playable!`;
    });

    wv.addEventListener('ipc-message', (event) => {
      if (event.channel === 'flow-bridge:state' && event.args && event.args[0]) {
        const payload = event.args[0];
        state.liveFlow = { ...state.liveFlow, ...payload };
        if (typeof payload.domSignedIn === 'boolean' && payload.domSignedIn !== state.authenticated) {
          updateAuthUi(payload.domSignedIn);
          if (bridge.flow && typeof bridge.flow.reportDomAuth === 'function') {
            bridge.flow.reportDomAuth(payload.domSignedIn);
          }
        }
        if (payload.playing) {
          if (state.audio && state.audio.playing) {
            state.audio.pause();
          }
          state.playbackTarget = 'live-flow';
        }
        if (state.playbackTarget === 'live-flow') {
          updateDeckDisplay();
        }
      } else if (event.channel === 'flow-bridge:catalog' && event.args && event.args[0]) {
        const data = event.args[0];
        state.liveCatalog.tracks = Array.isArray(data.liveTracks) ? data.liveTracks : [];
        state.liveCatalog.artists = Array.isArray(data.liveArtists) ? data.liveArtists : [];
        state.liveCatalog.playlists = Array.isArray(data.livePlaylists) ? data.livePlaylists : [];
        const total =
          state.liveCatalog.tracks.length + state.liveCatalog.artists.length + state.liveCatalog.playlists.length;
        if (total > 0) {
          setStatus(`Synced ${total} live items from Google Flow Music into FlowAmp Search!`);
          renderAllViews();
        } else if (data.manualSync) {
          setStatus('No artist/playlist links detected on this page yet — browse Explore or Search on flowmusic.app.');
        }
      }
    });

    bridge.flow.getAuthStatus().then((res) => updateAuthUi(res && res.authenticated));
    bridge.flow.onAuthChanged((res) => updateAuthUi(res && res.authenticated));
    bridge.flow.onAuthCompleted((res) => {
      updateAuthUi(res && res.authenticated);
      setStatus('Signed in to Google Flow Music! Reloading live portal...');
      const target = res && res.url && isAllowedInAppNavigation(res.url) ? res.url : FLOW_MUSIC_ROUTES.home;
      openFlowUrlInPortal(target, { forceReload: true });
    });
    if (typeof bridge.flow.onExternalAuthOpened === 'function') {
      bridge.flow.onExternalAuthOpened(() => {
        setStatus(
          'Opened Google Flow Music login in your system browser (Google blocks embedded webview OAuth). Paste any public Flow song/playlist URL into FlowAmp to stream with EQ!'
        );
      });
    }
  }

  /* ========================================================================
     6. MODALS, TABS, INSPECTOR & DRAG-AND-DROP
     ======================================================================== */
  function switchTab(tabId) {
    state.activeTab = tabId;
    dom.stageTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    Object.entries(dom.stagePanels).forEach(([key, panel]) => {
      if (panel) panel.classList.toggle('active', key === tabId);
    });
    dom.toggleFlow.classList.toggle('active', tabId === 'flow-portal');
  }

  function openTrackInspector(track) {
    const t = track || state.store.getCurrentTrack();
    if (!t) return;
    dom.infoModalTitle.textContent = `${t.artist} — ${t.title}`;
    dom.infoModalBody.innerHTML = '';

    if (t.coverUrl && isSafeExternalUrl(t.coverUrl)) {
      const img = el('img', { className: 'inspector-cover', src: t.coverUrl, alt: t.title });
      dom.infoModalBody.appendChild(img);
    }

    const sourceLabel =
      t.sourceType === 'file'
        ? 'Local File'
        : t.sourceType === 'stream' && t.id.startsWith('flow-live-')
        ? 'Live Google Flow Music Stream (EQ Active)'
        : t.sourceType === 'stream'
        ? 'Audio Stream'
        : t.sourceType === 'live-flow'
        ? 'Live Google Flow Music'
        : 'Flow Showcase Synth';

    const rows = [
      ['Artist', t.artist],
      ['Album / Session', t.album || 'Google Flow Music'],
      ['Genre', t.genre || 'Electronic'],
      ['Duration', formatTime(t.duration)],
      ['Audio Spec', `${t.bitrate || 320} kbps · ${t.sampleRate || 48} kHz · ${t.bpm || 110} BPM`],
      ['Source', sourceLabel],
      ['Tags', (t.tags || []).join(', ') || 'flow-music']
    ];
    if (t.playCount || t.favoriteCount) {
      rows.push(['Community', `${Number(t.playCount || 0).toLocaleString()} plays · ${Number(t.favoriteCount || 0).toLocaleString()} likes`]);
    }
    if (t.soundPrompt) {
      rows.push(['Style Prompt', t.soundPrompt]);
    }

    rows.forEach(([label, val]) => {
      const row = el('div', { className: 'card-sub' });
      const strong = el('strong', {}, `${label}: `);
      row.appendChild(strong);
      row.appendChild(document.createTextNode(val));
      dom.infoModalBody.appendChild(row);
    });

    if (t.lyrics) {
      dom.infoModalBody.appendChild(el('pre', { className: 'inspector-lyrics' }, t.lyrics));
    }

    const btnRow = el('div', { className: 'card-actions' });
    const searchBtn = el('button', { className: 'primary-action-btn' }, 'Open on Google Flow Music');
    searchBtn.addEventListener('click', () => {
      dom.infoModal.classList.add('hidden');
      openFlowUrlInPortal(t.flowUrl || buildFlowSearchUrl(t.artist));
    });
    btnRow.appendChild(searchBtn);
    dom.infoModalBody.appendChild(btnRow);

    dom.infoModal.classList.remove('hidden');
  }

  function bindUiEvents() {
    // Window controls
    dom.btnMin.addEventListener('click', () => bridge.window.minimize());
    dom.btnMax.addEventListener('click', () => bridge.window.toggleMaximize());
    dom.btnClose.addEventListener('click', () => bridge.window.close());

    const togglePin = async () => {
      state.alwaysOnTop = await bridge.window.toggleAlwaysOnTop();
      dom.btnPin.classList.toggle('active', state.alwaysOnTop);
      dom.clutterA.classList.toggle('active', state.alwaysOnTop);
      setStatus(`Always on Top: ${state.alwaysOnTop ? 'ON' : 'OFF'}`);
    };
    dom.btnPin.addEventListener('click', togglePin);
    dom.clutterA.addEventListener('click', togglePin);

    const modals = [dom.themeModal, dom.infoModal, dom.playlistModal];
    const isModalOpen = (modal) => Boolean(modal && !modal.classList.contains('hidden'));
    const isAnyModalOpen = () => modals.some(isModalOpen);
    const closeAllModals = () => {
      modals.forEach((modal) => {
        if (modal) modal.classList.add('hidden');
      });
    };

    const setShadeMode = async (nextShaded) => {
      try {
        state.shaded = await bridge.window.setShade(Boolean(nextShaded));
      } catch {
        state.shaded = Boolean(nextShaded);
      }
      dom.shell.classList.toggle('shaded', state.shaded);
      dom.btnShade.classList.toggle('active', state.shaded);
      return state.shaded;
    };

    const openThemeModal = async () => {
      if (state.shaded || dom.shell.classList.contains('shaded')) {
        await setShadeMode(false);
      }
      dom.infoModal.classList.add('hidden');
      dom.playlistModal.classList.add('hidden');
      dom.themeModal.classList.remove('hidden');
    };

    const toggleThemeModal = async () => {
      if (isModalOpen(dom.themeModal)) {
        dom.themeModal.classList.add('hidden');
        return;
      }
      if (isAnyModalOpen()) return;
      await openThemeModal();
    };

    const toggleShade = () => setShadeMode(!state.shaded);
    dom.btnShade.addEventListener('click', toggleShade);
    dom.titlebar.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      toggleShade();
    });

    // Clutterbar buttons
    dom.clutterO.addEventListener('click', () => openThemeModal());
    dom.clutterI.addEventListener('click', () => openTrackInspector());
    dom.clutterD.addEventListener('click', async () => {
      state.compact = await bridge.window.setCompact(!state.compact);
      dom.clutterD.classList.toggle('active', state.compact);
      setStatus(`Deck Size: ${state.compact ? 'Compact Winamp' : 'Wide Studio'}`);
    });
    dom.clutterV.addEventListener('click', cycleVisualizerMode);
    dom.vizFrame.addEventListener('click', cycleVisualizerMode);

    // LED Clock toggle elapsed / remaining
    dom.ledClock.addEventListener('click', () => {
      state.showRemaining = !state.showRemaining;
      if (state.playbackTarget === 'live-flow') {
        updateTimeReadout(state.liveFlow.currentTime, state.liveFlow.duration);
      } else {
        updateTimeReadout(state.audio.currentTime, state.audio.duration);
      }
    });

    // Deck Toggles
    dom.toggleEq.addEventListener('click', () => {
      state.eqVisible = !state.eqVisible;
      dom.eqDeck.classList.toggle('hidden', !state.eqVisible);
      dom.toggleEq.classList.toggle('active', state.eqVisible);
    });

    dom.togglePl.addEventListener('click', () => {
      state.plVisible = !state.plVisible;
      dom.workspace.classList.toggle('pl-hidden', !state.plVisible);
      dom.togglePl.classList.toggle('active', state.plVisible);
    });

    dom.toggleFlow.addEventListener('click', () => {
      if (!state.plVisible) {
        state.plVisible = true;
        dom.workspace.classList.remove('pl-hidden');
        dom.togglePl.classList.add('active');
      }
      switchTab(state.activeTab === 'flow-portal' ? 'queue' : 'flow-portal');
    });

    dom.toggleThemes.addEventListener('click', () => openThemeModal());
    dom.btnThemeQuick.addEventListener('click', () => openThemeModal());
    dom.btnOpenSkinStudio.addEventListener('click', () => openThemeModal());
    dom.btnCloseThemeModal.addEventListener('click', () => dom.themeModal.classList.add('hidden'));
    dom.btnCloseInfoModal.addEventListener('click', () => dom.infoModal.classList.add('hidden'));
    dom.btnPrevTheme.addEventListener('click', () => applyTheme(getNextTheme(state.themeId, -1).id));
    dom.btnNextTheme.addEventListener('click', () => applyTheme(getNextTheme(state.themeId, 1).id));

    // Transport buttons (Main Deck + Windowshade Bar)
    const handleTogglePlayPause = () => {
      if (state.playbackTarget === 'live-flow' && state.liveFlow.hasMedia) {
        sendFlowCommand({ action: 'toggle' });
      } else if (state.audio.playing) {
        handleTransportPause();
      } else {
        handleTransportPlay();
      }
    };
    dom.btnPlay.addEventListener('click', handleTransportPlay);
    dom.btnPause.addEventListener('click', handleTransportPause);
    dom.btnStop.addEventListener('click', handleTransportStop);
    dom.btnNext.addEventListener('click', handleTransportNext);
    dom.btnPrev.addEventListener('click', handleTransportPrev);
    dom.btnShadePrev.addEventListener('click', handleTransportPrev);
    dom.btnShadePlay.addEventListener('click', handleTogglePlayPause);
    dom.btnShadeNext.addEventListener('click', handleTransportNext);

    const openFiles = async () => {
      const files = await bridge.files.openAudioFiles();
      if (!files || files.length === 0) return;
      clearSearchFilter();
      let firstAdded = null;
      for (const f of files) {
        const added = state.store.enqueueTrack(f, false);
        if (!firstAdded) firstAdded = added;
      }
      persistAppState();
      renderAllViews();
      if (firstAdded) {
        state.store.enqueueTrack(firstAdded, true);
        playTrack(firstAdded);
      }
      setStatus(`Added ${files.length} audio item(s) to queue.`);
    };
    dom.btnEject.addEventListener('click', openFiles);
    dom.btnAddFiles.addEventListener('click', openFiles);

    dom.btnShuffle.addEventListener('click', () => {
      const on = state.store.toggleShuffle();
      persistAppState();
      updateDeckDisplay();
      setStatus(`Shuffle: ${on ? 'ON' : 'OFF'}`);
    });

    dom.btnRepeat.addEventListener('click', () => {
      const mode = state.store.cycleRepeat();
      persistAppState();
      updateDeckDisplay();
      setStatus(`Repeat mode: ${mode.toUpperCase()}`);
    });

    dom.btnFavCurrent.addEventListener('click', () => {
      const track = state.store.getCurrentTrack();
      if (!track) return;
      const saved = state.store.toggleFavorite(track.id);
      persistAppState();
      renderAllViews();
      setStatus(saved ? `Saved "${track.title}" to Favorites` : `Removed "${track.title}" from Favorites`);
    });

    // Volume, Balance & Seek
    dom.volumeSlider.addEventListener('input', () => {
      const v = Number(dom.volumeSlider.value) / 100;
      dom.volReadout.textContent = `${dom.volumeSlider.value}%`;
      state.audio.setVolume(v);
      if (state.liveFlow.hasMedia) {
        sendFlowCommand({ action: 'volume', volume: v });
      }
    });
    dom.volumeSlider.addEventListener('change', () => persistAppState());

    dom.balanceSlider.addEventListener('input', () => {
      const val = Number(dom.balanceSlider.value);
      dom.balReadout.textContent = val === 0 ? 'CENTER' : val < 0 ? `${Math.abs(val)}% L` : `${val}% R`;
      state.audio.setBalance(val / 100);
    });
    dom.balanceSlider.addEventListener('change', () => persistAppState());

    dom.seekSlider.addEventListener('input', () => {
      state.seeking = true;
      const dur = state.playbackTarget === 'live-flow' ? state.liveFlow.duration : state.audio.duration;
      const target = (Number(dom.seekSlider.value) / 1000) * (dur || 0);
      dom.timeElapsed.textContent = formatTime(target);
      const clockSec = state.showRemaining && dur > 0 ? Math.max(0, dur - target) : target;
      dom.ledClock.textContent = `${state.showRemaining && dur > 0 ? '-' : ''}${formatTime(clockSec)}`;
    });
    const finishSeek = () => {
      if (!state.seeking) return;
      const dur = state.playbackTarget === 'live-flow' ? state.liveFlow.duration : state.audio.duration;
      const target = (Number(dom.seekSlider.value) / 1000) * (dur || 0);
      state.seeking = false;
      if (state.playbackTarget === 'live-flow') {
        sendFlowCommand({ action: 'seek', time: target });
      } else {
        state.audio.seek(target);
      }
    };
    dom.seekSlider.addEventListener('change', finishSeek);
    dom.seekSlider.addEventListener('pointerup', finishSeek);
    dom.seekSlider.addEventListener('blur', () => {
      state.seeking = false;
    });

    // Search & Tabs
    dom.searchInput.addEventListener('input', () => {
      state.searchQuery = dom.searchInput.value;
      renderAllViews();
    });

    dom.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        triggerLiveFlowSearch();
      }
    });

    dom.btnClearSearch.addEventListener('click', () => {
      dom.searchInput.value = '';
      state.searchQuery = '';
      renderAllViews();
    });

    dom.btnSearchLiveFlow.addEventListener('click', triggerLiveFlowSearch);
    dom.btnDiscoverFlowArtists.addEventListener('click', () => openFlowUrlInPortal(FLOW_MUSIC_ROUTES.explore));

    dom.stageTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Playlist Modal & M3U Export
    const openNewPlModal = (includeQueue = true) => {
      dom.newPlName.value = '';
      dom.newPlDesc.value = '';
      dom.newPlIncludeQueue.checked = includeQueue;
      dom.playlistModal.classList.remove('hidden');
      dom.newPlName.focus();
    };
    dom.btnNewPlaylist.addEventListener('click', () => openNewPlModal(true));
    dom.btnSaveQueuePl.addEventListener('click', () => openNewPlModal(true));
    dom.btnClosePlModal.addEventListener('click', () => dom.playlistModal.classList.add('hidden'));
    dom.btnCancelPl.addEventListener('click', () => dom.playlistModal.classList.add('hidden'));

    dom.createPlaylistForm.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const ids = dom.newPlIncludeQueue.checked ? state.store.queue.slice() : [];
        const created = state.store.createPlaylist(dom.newPlName.value, ids, dom.newPlDesc.value);
        persistAppState();
        dom.playlistModal.classList.add('hidden');
        switchTab('playlists');
        renderAllViews();
        setStatus(`Created playlist "${created.name}" (${created.trackIds.length} tracks)`);
      } catch (err) {
        setStatus(err.message);
      }
    });

    dom.btnExportM3u.addEventListener('click', async () => {
      const tracks = state.store.getQueueTracks();
      const content = exportM3U(tracks, 'FlowAmp Queue');
      const res = await bridge.files.exportM3U('flowamp-queue.m3u8', content);
      if (res && res.saved) {
        setStatus(`Exported playlist to ${res.filePath}`);
      }
    });

    dom.btnPlayFavorites.addEventListener('click', () => {
      const favs = state.store.getFavoriteTracks();
      if (favs.length === 0) return;
      clearSearchFilter();
      state.store.setQueue(
        favs.map((t) => t.id),
        0
      );
      persistAppState();
      switchTab('queue');
      playTrack(favs[0]);
    });

    // Live Public Google Flow Music Feed & URL Importer
    dom.btnRefreshLiveFeed.addEventListener('click', () => {
      loadLiveExploreFeed({ replaceQueue: true, autoPlay: false });
    });

    dom.flowImportForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = dom.flowImportUrl.value.trim();
      if (!raw) return;
      dom.btnImportFlowUrl.disabled = true;
      setStatus(`Importing public Google Flow Music link: ${raw}...`);
      try {
        const res = await bridge.flow.importUrl(raw);
        if (!res || !res.ok || !Array.isArray(res.tracks) || res.tracks.length === 0) {
          setStatus(
            (res && res.error) ||
              'No public playable tracks found at that link (make sure it is a public flowmusic.app /song/ or /playlist/ URL).'
          );
          return;
        }
        const count = mergeLiveFeedPayload(res, { enqueueAndPlay: true });
        dom.flowImportUrl.value = '';
        setStatus(`Imported & playing ${count} live Google Flow Music track${count === 1 ? '' : 's'}!`);
      } finally {
        dom.btnImportFlowUrl.disabled = false;
      }
    });

    // Auth & Flow Portal Controls
    const openAuthFlow = () => {
      bridge.flow.openAuth();
      setStatus('Opened Google Flow Music login in your system browser (Brave/Chrome).');
    };
    dom.btnAuthPill.addEventListener('click', async () => {
      if (state.liveFeedCount > 0 || state.authenticated) {
        if (state.shaded || dom.shell.classList.contains('shaded')) {
          await setShadeMode(false);
        }
        if (!state.plVisible || dom.workspace.classList.contains('pl-hidden')) {
          state.plVisible = true;
          dom.workspace.classList.remove('pl-hidden');
          dom.togglePl.classList.add('active');
        }
        switchTab('flow-portal');
      } else {
        openAuthFlow();
      }
    });
    dom.btnFlowSignIn.addEventListener('click', openAuthFlow);
    dom.btnFlowSignOut.addEventListener('click', async () => {
      await bridge.flow.signOut();
      updateAuthUi(false);
      state.liveCatalog = { tracks: [], artists: [], playlists: [] };
      state.liveFlow = {
        url: FLOW_MUSIC_ROUTES.home,
        playing: false,
        currentTime: 0,
        duration: 0,
        title: '',
        artist: '',
        hasMedia: false,
        domSignedIn: false
      };
      if (state.playbackTarget === 'live-flow') {
        state.playbackTarget = 'local';
      }
      renderAllViews();
      setStatus('Signed out of Google Flow Music session.');
      openFlowUrlInPortal(FLOW_MUSIC_ROUTES.home);
    });

    dom.flowNavBack.addEventListener('click', () => {
      try {
        if (dom.flowWebview && dom.flowWebview.canGoBack()) dom.flowWebview.goBack();
      } catch {
        // ignore
      }
    });
    dom.flowNavReload.addEventListener('click', () => {
      try {
        if (dom.flowWebview) dom.flowWebview.reload();
      } catch {
        // ignore
      }
    });
    dom.flowQuickRoutes.forEach((btn) => {
      btn.addEventListener('click', () => {
        const route = FLOW_MUSIC_ROUTES[btn.dataset.route] || FLOW_MUSIC_ROUTES.home;
        openFlowUrlInPortal(route);
      });
    });
    dom.btnFlowExternal.addEventListener('click', () => {
      bridge.shell.openExternal(state.liveFlow.url || FLOW_MUSIC_ROUTES.home);
    });
    dom.btnSyncLiveCatalog.addEventListener('click', () => {
      sendFlowCommand({ action: 'scrape' });
      setStatus('Scanning active Google Flow Music page for artists & playlists...');
    });

    // Drag & Drop local audio files and .m3u/.m3u8 playlists into Queue
    dom.queueDropzone.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        dom.queueDropzone.classList.add('drag-over');
      }
    });
    dom.queueDropzone.addEventListener('dragleave', () => {
      dom.queueDropzone.classList.remove('drag-over');
    });
    dom.queueDropzone.addEventListener('drop', async (e) => {
      dom.queueDropzone.classList.remove('drag-over');
      if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();

      const droppedFiles = Array.from(e.dataTransfer.files);
      const nativePaths = [];
      const browserOnlyFiles = [];

      for (const file of droppedFiles) {
        const resolvedPath =
          (bridge.files && typeof bridge.files.getPathForFile === 'function' && bridge.files.getPathForFile(file)) ||
          file.path ||
          '';
        if (resolvedPath) {
          nativePaths.push(resolvedPath);
        } else {
          browserOnlyFiles.push(file);
        }
      }

      const importedTracks = [];
      if (nativePaths.length > 0 && bridge.files && typeof bridge.files.importPaths === 'function') {
        const res = await bridge.files.importPaths(nativePaths);
        if (Array.isArray(res)) importedTracks.push(...res);
      }

      for (const file of browserOnlyFiles) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '');
        importedTracks.push({
          id: `drop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          artist: 'Dropped Audio',
          album: 'Local Audio',
          genre: 'AUDIO',
          duration: 0,
          sourceType: 'file',
          sourceUrl: URL.createObjectURL(file)
        });
      }

      if (importedTracks.length === 0) {
        setStatus('No supported audio files or .m3u8 playlists found in drop.');
        return;
      }

      clearSearchFilter();
      let first = null;
      for (const item of importedTracks) {
        const added = state.store.enqueueTrack(item, false);
        if (!first) first = added;
      }
      persistAppState();
      renderAllViews();
      if (first) {
        state.store.enqueueTrack(first, true);
        playTrack(first);
      }
      setStatus(`Added ${importedTracks.length} dropped audio item(s) to queue.`);
    });

    // Modal backdrop close on outside click
    modals.forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      });
    });

    const focusSearchBar = async () => {
      if (state.shaded || dom.shell.classList.contains('shaded')) {
        await setShadeMode(false);
      }
      if (isAnyModalOpen() || state.shaded) return;
      if (!state.plVisible || dom.workspace.classList.contains('pl-hidden')) {
        state.plVisible = true;
        dom.workspace.classList.remove('pl-hidden');
        dom.togglePl.classList.add('active');
      }
      dom.searchInput.focus();
      dom.searchInput.select();
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          if (!state.shaded && !isAnyModalOpen() && document.activeElement !== dom.searchInput) {
            dom.searchInput.focus();
            dom.searchInput.select();
          }
        });
      }
    };

    // Global Winamp Keyboard Shortcuts
    function isTextInputElement(node) {
      if (!node) return false;
      const tag = node.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (node.isContentEditable) return true;
      if (tag === 'INPUT') {
        const type = String(node.type || 'text').toLowerCase();
        return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
      }
      return false;
    }

    function isSpaceInteractiveElement(node) {
      if (!node) return false;
      if (isTextInputElement(node)) return true;
      if (node.tagName === 'INPUT') {
        const type = String(node.type || 'text').toLowerCase();
        return ['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
      }
      const role = typeof node.getAttribute === 'function' ? node.getAttribute('role') : null;
      return role === 'checkbox' || role === 'radio' || role === 'switch';
    }

    window.addEventListener('keydown', (e) => {
      const activeEl = document.activeElement;
      const inTextInput = isTextInputElement(activeEl) || isTextInputElement(e.target);
      const modalOpen = isAnyModalOpen();

      if (e.key === 'Escape') {
        closeAllModals();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const theme = getThemeByShortcut(e.key);
        if (theme) applyTheme(theme.id);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleThemeModal();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
        if (modalOpen) return;
        e.preventDefault();
        toggleShade();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (modalOpen) return;
        e.preventDefault();
        focusSearchBar();
        return;
      }

      // Never hijack standard modifier combos (Ctrl+C, Ctrl+V, Ctrl+R, etc.), open modals, or typing in text fields
      if (modalOpen || inTextInput || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (isSpaceInteractiveElement(activeEl) || isSpaceInteractiveElement(e.target)) return;
        e.preventDefault();
        if (!e.repeat) {
          handleTogglePlayPause();
        }
      } else if (e.key === '/') {
        e.preventDefault();
        focusSearchBar();
      } else if (e.key === '[') {
        applyTheme(getNextTheme(state.themeId, -1).id);
      } else if (e.key === ']') {
        applyTheme(getNextTheme(state.themeId, 1).id);
      } else if (e.key.toLowerCase() === 'z') {
        handleTransportPrev();
      } else if (e.key.toLowerCase() === 'x') {
        handleTransportPlay();
      } else if (e.key.toLowerCase() === 'c') {
        handleTransportPause();
      } else if (e.key.toLowerCase() === 'v') {
        handleTransportStop();
      } else if (e.key.toLowerCase() === 'b') {
        handleTransportNext();
      } else if (e.key.toLowerCase() === 'l') {
        openFiles();
      } else if (e.key.toLowerCase() === 'a') {
        togglePin();
      } else if (e.key.toLowerCase() === 's') {
        dom.btnShuffle.click();
      } else if (e.key.toLowerCase() === 'r') {
        dom.btnRepeat.click();
      }
    });
  }

  function triggerLiveFlowSearch() {
    const q = dom.searchInput.value.trim();
    const url = buildFlowSearchUrl(q);
    openFlowUrlInPortal(url);
    setTimeout(() => {
      if (q) sendFlowCommand({ action: 'search', query: q });
    }, 1100);
    setStatus(q ? `Searching Google Flow Music live for "${q}"...` : 'Opened Google Flow Music Explore');
  }

  function cycleVisualizerMode() {
    if (!state.visualizer) return;
    const mode = state.visualizer.cycleMode();
    dom.vizModeTag.textContent = mode.toUpperCase();
    persistAppState();
    setStatus(`Visualizer mode: ${mode.toUpperCase()}`);
  }

  /* ========================================================================
     7. BOOTSTRAP
     ======================================================================== */
  async function init() {
    const saved = await bridge.loadState();
    const savedLib = saved && saved.library ? saved.library : {};

    const initialTracks = [
      ...state.baseCatalog.tracks,
      ...(Array.isArray(savedLib.customTracks) ? savedLib.customTracks : [])
    ];
    const initialPlaylists = [
      ...(Array.isArray(savedLib.customPlaylists) ? savedLib.customPlaylists : []),
      ...state.baseCatalog.playlists
    ];

    state.store = new PlaylistStore({
      tracks: initialTracks,
      playlists: initialPlaylists,
      favorites: savedLib.favorites || ['flow-trk-01', 'flow-trk-02'],
      queue: savedLib.queue,
      currentIndex: savedLib.currentIndex,
      shuffle: savedLib.shuffle,
      repeat: savedLib.repeat || 'all'
    });

    if (saved && saved.eq) {
      state.eqState = {
        enabled: saved.eq.enabled !== false,
        presetId: saved.eq.presetId || 'flat',
        preamp: clampDb(saved.eq.preamp || 0),
        gains: EQ_BANDS.map((_, i) => clampDb(saved.eq.gains?.[i] ?? 0))
      };
    }

    state.audio = new window.FlowAudioEngine({
      onTimeUpdate: (cur, dur) => {
        if (state.playbackTarget === 'local') {
          updateTimeReadout(cur, dur);
        }
      },
      onMetadata: (dur) => {
        const curTrack = state.store.getCurrentTrack();
        if (curTrack && Number.isFinite(dur) && dur > 0 && Math.round(dur) !== curTrack.duration) {
          curTrack.duration = Math.round(dur);
          renderAllViews();
        }
      },
      onStateChange: () => {
        updateDeckDisplay();
      },
      onEnded: () => {
        const next = state.store.nextTrack();
        if (next) playTrack(next);
        else updateDeckDisplay();
      },
      onError: (msg) => setStatus(msg)
    });

    const vol = Number.isFinite(Number(saved?.volume)) ? Number(saved.volume) : 78;
    const bal = Number.isFinite(Number(saved?.balance)) ? Number(saved.balance) : 0;
    dom.volumeSlider.value = String(vol);
    dom.volReadout.textContent = `${vol}%`;
    dom.balanceSlider.value = String(bal);
    dom.balReadout.textContent = bal === 0 ? 'CENTER' : bal < 0 ? `${Math.abs(bal)}% L` : `${bal}% R`;
    state.audio.setVolume(vol / 100);
    state.audio.setBalance(bal / 100);

    const activeTheme = getThemeById(saved?.theme || DEFAULT_THEME_ID);
    state.visualizer = new window.FlowVisualizer(dom.vizCanvas, {
      mode: saved?.visualizerMode || 'spectrum',
      palette: activeTheme.visualizer,
      getAudioState: (freqArr, timeArr) => {
        if (state.playbackTarget === 'live-flow') {
          return { playing: state.liveFlow.playing, liveFallback: true };
        }
        if (state.audio.isDirectStream()) {
          return { playing: state.audio.playing, liveFallback: true };
        }
        const ok = state.audio.getFrequencyData(freqArr);
        state.audio.getTimeDomainData(timeArr);
        return { playing: ok && state.audio.playing, liveFallback: false };
      }
    });
    dom.vizModeTag.textContent = state.visualizer.mode.toUpperCase();
    state.visualizer.start();

    initEqualizerUi();
    bindUiEvents();
    initFlowWebviewBridge();
    applyTheme(activeTheme.id, false);
    renderAllViews();

    // Auto-load real public Google Flow Music Explore streams in background (non-blocking)
    const hasSavedCustomTracks =
      Array.isArray(savedLib.queue) &&
      savedLib.queue.some((id) => !String(id).startsWith('flow-trk-'));
    loadLiveExploreFeed({
      replaceQueue: !hasSavedCustomTracks,
      autoPlay: false,
      silent: true
    });
  }

  window.addEventListener('DOMContentLoaded', init);
})();
