(function (root) {
  'use strict';

  const { EQ_BANDS, clampDb } = root.FlowAmpEQ;

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  class FlowAudioEngine {
    constructor(callbacks = {}) {
      this.onTimeUpdate = callbacks.onTimeUpdate || (() => {});
      this.onMetadata = callbacks.onMetadata || (() => {});
      this.onEnded = callbacks.onEnded || (() => {});
      this.onStateChange = callbacks.onStateChange || (() => {});
      this.onError = callbacks.onError || (() => {});

      this.ctx = null;
      this.preampNode = null;
      this.eqFilters = [];
      this.pannerNode = null;
      this.masterGain = null;
      this.analyser = null;
      this.synthBus = null;

      this.htmlAudio = new Audio();
      this.htmlAudio.crossOrigin = 'anonymous';
      this.mediaSourceNode = null;

      // Fallback element without crossOrigin for external http(s) streams that lack CORS headers
      this.directAudio = new Audio();
      this._triedDirectFallback = false;

      this.eqEnabled = true;
      this.preampDb = 0;
      this.eqGains = EQ_BANDS.map(() => 0);
      this.volume = 0.78;
      this.balance = 0;

      this.mode = 'idle'; // idle | synth | html | html-direct
      this.currentTrack = null;
      this.playing = false;
      this.currentTime = 0;
      this.duration = 0;

      // Synth scheduler state
      this._synthTimer = null;
      this._clockTimer = null;
      this._stepIndex = 0;
      this._lastTickAt = 0;
      this._noiseBuffer = null;

      this._bindHtmlAudioEvents();
    }

    _getActiveHtmlElement() {
      return this.mode === 'html-direct' ? this.directAudio : this.htmlAudio;
    }

    isDirectStream() {
      return this.mode === 'html-direct';
    }

    _ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();

        this.preampNode = this.ctx.createGain();
        this.eqFilters = EQ_BANDS.map((band) => {
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'peaking';
          filter.frequency.value = band.hz;
          filter.Q.value = 1.4;
          filter.gain.value = 0;
          return filter;
        });

        this.pannerNode = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
        this.masterGain = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.78;

        this.synthBus = this.ctx.createGain();
        this.synthBus.gain.value = 0.85;

        // Wire chain: source -> preamp -> 10-band EQ -> panner -> masterGain -> analyser -> destination
        let node = this.preampNode;
        for (const f of this.eqFilters) {
          node.connect(f);
          node = f;
        }
        if (this.pannerNode) {
          node.connect(this.pannerNode);
          node = this.pannerNode;
        }
        node.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.synthBus.connect(this.preampNode);

        this._noiseBuffer = this._createNoiseBuffer();
        this._applyAudioParams();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    _createNoiseBuffer() {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.25));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    _ensureHtmlAudioSource() {
      this._ensureContext();
      if (!this.mediaSourceNode) {
        try {
          this.mediaSourceNode = this.ctx.createMediaElementSource(this.htmlAudio);
          this.mediaSourceNode.connect(this.preampNode);
        } catch {
          // Fallback if already attached
        }
      }
    }

    _bindHtmlAudioEvents() {
      const wire = (audioEl, expectedMode) => {
        audioEl.addEventListener('loadedmetadata', () => {
          if (this.mode !== expectedMode) return;
          if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
            this.duration = audioEl.duration;
            this.onMetadata(this.duration);
            this.onTimeUpdate(this.currentTime, this.duration);
          }
        });

        audioEl.addEventListener('timeupdate', () => {
          if (this.mode !== expectedMode) return;
          this.currentTime = audioEl.currentTime || 0;
          this.duration = Number.isFinite(audioEl.duration)
            ? audioEl.duration
            : (this.currentTrack?.duration || 0);
          this.onTimeUpdate(this.currentTime, this.duration);
        });

        audioEl.addEventListener('ended', () => {
          if (this.mode !== expectedMode) return;
          this.playing = false;
          this.onStateChange(false);
          this.onEnded();
        });

        audioEl.addEventListener('error', () => {
          if (this.mode !== expectedMode) return;
          // If a remote http(s) stream failed under CORS, retry once via non-CORS directAudio
          if (
            expectedMode === 'html' &&
            !this._triedDirectFallback &&
            this.currentTrack &&
            typeof this.currentTrack.sourceUrl === 'string' &&
            /^https?:\/\//i.test(this.currentTrack.sourceUrl)
          ) {
            this._triedDirectFallback = true;
            this.mode = 'html-direct';
            this.directAudio.volume = Math.max(0, Math.min(1, this.volume));
            this.directAudio.src = this.currentTrack.sourceUrl;
            this.directAudio.currentTime = 0;
            this.play();
            return;
          }
          this.playing = false;
          this.onStateChange(false);
          this.onError('Could not play audio file or stream.');
        });
      };

      wire(this.htmlAudio, 'html');
      wire(this.directAudio, 'html-direct');
    }

    _applyAudioParams() {
      this.directAudio.volume = Math.max(0, Math.min(1, this.volume));
      this.htmlAudio.volume = this.mediaSourceNode ? 1 : Math.max(0, Math.min(1, this.volume));
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const preampLinear = this.eqEnabled ? Math.pow(10, clampDb(this.preampDb) / 20) : 1;
      this.preampNode.gain.setTargetAtTime(preampLinear, now, 0.015);
      for (let i = 0; i < this.eqFilters.length; i++) {
        const gainVal = this.eqEnabled ? clampDb(this.eqGains[i]) : 0;
        this.eqFilters[i].gain.setTargetAtTime(gainVal, now, 0.015);
      }
      if (this.pannerNode) {
        this.pannerNode.pan.setTargetAtTime(Math.max(-1, Math.min(1, this.balance)), now, 0.015);
      }
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, this.volume)), now, 0.015);
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val) || 0));
      this._applyAudioParams();
    }

    setBalance(val) {
      this.balance = Math.max(-1, Math.min(1, Number(val) || 0));
      this._applyAudioParams();
    }

    setEqEnabled(enabled) {
      this.eqEnabled = Boolean(enabled);
      this._applyAudioParams();
    }

    setPreamp(db) {
      this.preampDb = clampDb(db);
      this._applyAudioParams();
    }

    setBandGain(index, db) {
      if (index < 0 || index >= this.eqGains.length) return;
      this.eqGains[index] = clampDb(db);
      this._applyAudioParams();
    }

    setAllEq(preamp, gains) {
      this.preampDb = clampDb(preamp);
      this.eqGains = EQ_BANDS.map((_, i) => clampDb(gains[i] ?? 0));
      this._applyAudioParams();
    }

    loadTrack(track, autoPlay = true) {
      this.stop(false);
      this.currentTrack = track || null;
      this.currentTime = 0;
      this._triedDirectFallback = false;

      if (!track) {
        this.mode = 'idle';
        this.duration = 0;
        return;
      }

      if ((track.sourceType === 'file' || track.sourceType === 'stream') && track.sourceUrl) {
        this.duration = Number(track.duration) > 0 ? Number(track.duration) : 0;
        // Raw file:// URLs cannot pass CORS with crossOrigin='anonymous'; play directly unless served via flowamp-media:// or blob:
        if (track.sourceUrl.startsWith('file://')) {
          this.mode = 'html-direct';
          this.directAudio.volume = Math.max(0, Math.min(1, this.volume));
          this.directAudio.src = track.sourceUrl;
          this.directAudio.currentTime = 0;
        } else {
          this.mode = 'html';
          this._ensureHtmlAudioSource();
          this._applyAudioParams();
          this.htmlAudio.src = track.sourceUrl;
          this.htmlAudio.currentTime = 0;
        }
        if (autoPlay) {
          this.play();
        }
      } else {
        this.mode = 'synth';
        this.duration = Number(track.duration) > 0 ? Number(track.duration) : 180;
        this._stepIndex = 0;
        if (autoPlay) {
          this.play();
        }
      }
    }

    play() {
      if (!this.currentTrack) return;

      if (this.mode === 'html' || this.mode === 'html-direct') {
        if (this.mode === 'html') this._ensureContext();
        const audioEl = this._getActiveHtmlElement();
        audioEl
          .play()
          .then(() => {
            this.playing = true;
            this.onStateChange(true);
          })
          .catch(() => {
            this.playing = false;
            this.onStateChange(false);
            this.onError('Playback blocked or unsupported audio format.');
          });
      } else if (this.mode === 'synth') {
        this._ensureContext();
        if (this.playing) return;
        this.playing = true;
        this._lastTickAt = performance.now();
        this._startSynthLoop();
        this.onStateChange(true);
      }
    }

    pause() {
      if (this.mode === 'html' || this.mode === 'html-direct') {
        this._getActiveHtmlElement().pause();
      } else if (this.mode === 'synth') {
        this._stopSynthTimers();
      }
      this.playing = false;
      this.onStateChange(false);
    }

    stop(emit = true) {
      this.htmlAudio.pause();
      this.directAudio.pause();
      try {
        this.htmlAudio.currentTime = 0;
      } catch {
        // ignore
      }
      try {
        this.directAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this._stopSynthTimers();
      this.playing = false;
      this.currentTime = 0;
      this._stepIndex = 0;
      if (emit) {
        this.onTimeUpdate(0, this.duration);
        this.onStateChange(false);
      }
    }

    seek(seconds) {
      const target = Math.max(0, Math.min(this.duration || 0, Number(seconds) || 0));
      this.currentTime = target;
      if (this.mode === 'html' || this.mode === 'html-direct') {
        try {
          this._getActiveHtmlElement().currentTime = target;
        } catch {
          // ignore
        }
      } else if (this.mode === 'synth') {
        const tempo = Math.max(40, Math.min(240, Number(this.currentTrack?.synth?.tempo) || 110));
        const stepSec = 60 / tempo / 2;
        this._stepIndex = Math.floor(target / stepSec);
      }
      this.onTimeUpdate(this.currentTime, this.duration);
    }

    getFrequencyData(targetArray) {
      if (!this.analyser || !this.playing || this.mode === 'html-direct') {
        targetArray.fill(0);
        return false;
      }
      this.analyser.getByteFrequencyData(targetArray);
      return true;
    }

    getTimeDomainData(targetArray) {
      if (!this.analyser || !this.playing || this.mode === 'html-direct') {
        targetArray.fill(128);
        return false;
      }
      this.analyser.getByteTimeDomainData(targetArray);
      return true;
    }

    _stopSynthTimers() {
      if (this._synthTimer) {
        clearInterval(this._synthTimer);
        this._synthTimer = null;
      }
      if (this._clockTimer) {
        clearInterval(this._clockTimer);
        this._clockTimer = null;
      }
    }

    _startSynthLoop() {
      this._stopSynthTimers();
      const recipe = this.currentTrack?.synth || {
        tempo: 108,
        chords: [
          [57, 60, 64, 67],
          [53, 57, 60, 64],
          [55, 59, 62, 67],
          [52, 55, 59, 64]
        ],
        leadWave: 'triangle',
        padWave: 'sine',
        bassWave: 'triangle',
        drumStyle: 'neosoul',
        arpPattern: [0, 1, 2, 3, 2, 1, 3, 2]
      };

      const safeTempo = Math.max(40, Math.min(240, Number(recipe.tempo) || 108));
      const safeRecipe = { ...recipe, tempo: safeTempo };
      const stepMs = Math.max(60, Math.round((60 / safeTempo / 2) * 1000)); // 8th-note groove
      this._triggerSynthStep(safeRecipe, this._stepIndex++);

      this._synthTimer = setInterval(() => {
        if (!this.playing) return;
        this._triggerSynthStep(safeRecipe, this._stepIndex++);
      }, stepMs);

      this._clockTimer = setInterval(() => {
        if (!this.playing) return;
        const now = performance.now();
        const delta = (now - this._lastTickAt) / 1000;
        this._lastTickAt = now;
        this.currentTime += delta;
        if (this.currentTime >= this.duration) {
          this.currentTime = this.duration;
          this.onTimeUpdate(this.currentTime, this.duration);
          this.stop(false);
          this.onStateChange(false);
          this.onEnded();
          return;
        }
        this.onTimeUpdate(this.currentTime, this.duration);
      }, 150);
    }

    _triggerSynthStep(recipe, step) {
      if (!this.ctx || !this.synthBus) return;
      const now = this.ctx.currentTime + 0.015;
      const barIndex = Math.floor(step / 8) % recipe.chords.length;
      const beatInBar = step % 8;
      const chord = recipe.chords[barIndex];
      const stepSec = 60 / recipe.tempo / 2;

      // 1. Lush Pad Chord on bar start (step 0 of every 8-step bar)
      if (beatInBar === 0) {
        this._playPadChord(chord, recipe.padWave, now, stepSec * 7.8);
      }

      // 2. Warm Bassline
      const bassSteps = recipe.drumStyle === 'house' ? [0, 2, 4, 6] : [0, 3, 4, 6];
      if (bassSteps.includes(beatInBar)) {
        const bassMidi = chord[0] - 12 + (beatInBar === 6 ? 7 : 0);
        this._playBass(midiToFreq(bassMidi), recipe.bassWave, now, stepSec * 1.4);
      }

      // 3. Melodic Lead / Arp Accent
      const arpIdx = recipe.arpPattern[beatInBar % recipe.arpPattern.length] % chord.length;
      if (beatInBar % 2 === 0 || recipe.drumStyle === 'synthwave' || recipe.drumStyle === 'dnb') {
        const octaveLift = beatInBar === 6 ? 24 : 12;
        const freq = midiToFreq(chord[arpIdx] + octaveLift);
        this._playPluck(freq, recipe.leadWave, now, stepSec * 0.9);
      }

      // 4. Drum Groove
      this._playDrums(recipe.drumStyle, beatInBar, now);
    }

    _playPadChord(midiNotes, wave, startTime, dur) {
      const safeDur = Math.max(0.12, dur);
      const attack = Math.min(0.16, safeDur * 0.3);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, startTime);
      filter.frequency.exponentialRampToValueAtTime(1900, startTime + safeDur * 0.4);
      filter.frequency.exponentialRampToValueAtTime(750, startTime + safeDur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.11, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + safeDur);

      filter.connect(gain);
      gain.connect(this.synthBus);

      midiNotes.forEach((m, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = wave || 'sine';
        osc.frequency.setValueAtTime(midiToFreq(m), startTime);
        osc.detune.setValueAtTime((idx - 1.5) * 4.5, startTime);
        osc.connect(filter);
        osc.start(startTime);
        osc.stop(startTime + safeDur + 0.05);
      });
    }

    _playBass(freq, wave, startTime, dur) {
      const safeDur = Math.max(0.08, dur);
      const osc = this.ctx.createOscillator();
      osc.type = wave || 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, startTime);
      filter.frequency.exponentialRampToValueAtTime(140, startTime + safeDur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.24, startTime + Math.min(0.02, safeDur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + safeDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthBus);

      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.04);
    }

    _playPluck(freq, wave, startTime, dur) {
      const safeDur = Math.max(0.06, dur);
      const osc = this.ctx.createOscillator();
      osc.type = wave || 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, startTime);
      filter.frequency.exponentialRampToValueAtTime(650, startTime + safeDur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.09, startTime + Math.min(0.012, safeDur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + safeDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthBus);

      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.04);
    }

    _playDrums(style, beat, startTime) {
      const kickPattern =
        style === 'house'
          ? [0, 2, 4, 6]
          : style === 'dnb'
          ? [0, 5]
          : style === 'lofi'
          ? [0, 3]
          : [0, 4];
      const snarePattern = style === 'dnb' ? [2, 6, 7] : style === 'lofi' ? [4] : [2, 6];
      const hatPattern = style === 'house' ? [1, 3, 5, 7] : [0, 1, 2, 3, 4, 5, 6, 7];

      if (kickPattern.includes(beat)) {
        this._playKick(startTime);
      }
      if (snarePattern.includes(beat)) {
        this._playSnare(startTime, style === 'dnb' && beat === 7 ? 0.05 : 0.11);
      }
      if (hatPattern.includes(beat)) {
        this._playHat(startTime, beat % 2 === 1 ? 0.055 : 0.03);
      }
    }

    _playKick(startTime) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(145, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);

      gain.gain.setValueAtTime(0.32, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);

      osc.connect(gain);
      gain.connect(this.synthBus);
      osc.start(startTime);
      osc.stop(startTime + 0.2);
    }

    _playSnare(startTime, level = 0.11) {
      if (!this._noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.12);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthBus);
      src.start(startTime);
      src.stop(startTime + 0.14);
    }

    _playHat(startTime, level) {
      if (!this._noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7200;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.045);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.synthBus);
      src.start(startTime);
      src.stop(startTime + 0.055);
    }
  }

  root.FlowAudioEngine = FlowAudioEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
