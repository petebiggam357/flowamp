(function (root) {
  'use strict';

  const VISUALIZER_MODES = ['spectrum', 'oscilloscope', 'aurora', 'vu'];

  class FlowVisualizer {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mode = options.mode || 'spectrum';
      this.palette = options.palette || {
        bg: '#060a08',
        grid: 'rgba(0,255,65,0.08)',
        barStops: ['#00ff41', '#d8ff00', '#ff2e2e'],
        peak: '#ffffff',
        wave: '#00ff41',
        glow: 'rgba(0,255,65,0.55)',
        segmented: true
      };
      this.getAudioState = options.getAudioState || (() => ({ playing: false, liveFallback: false }));
      this.freqData = new Uint8Array(128);
      this.timeData = new Uint8Array(128);
      this.peaks = new Float32Array(28);
      this.vuL = 0;
      this.vuR = 0;
      this.phase = 0;
      this._rafId = null;
    }

    setPalette(palette) {
      if (palette) this.palette = palette;
    }

    setMode(mode) {
      if (VISUALIZER_MODES.includes(mode)) {
        this.mode = mode;
      }
    }

    cycleMode() {
      const idx = VISUALIZER_MODES.indexOf(this.mode);
      this.mode = VISUALIZER_MODES[(idx + 1) % VISUALIZER_MODES.length];
      return this.mode;
    }

    start() {
      if (this._rafId) return;
      const tick = () => {
        this._renderFrame();
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    stop() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _resizeIfNeeded() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const targetW = Math.max(120, Math.floor(rect.width * dpr));
      const targetH = Math.max(48, Math.floor(rect.height * dpr));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      return { w: this.canvas.width, h: this.canvas.height, dpr };
    }

    _populateSyntheticLiveData() {
      this.phase += 0.085;
      for (let i = 0; i < this.freqData.length; i++) {
        const norm = i / this.freqData.length;
        const bass = Math.max(0, 1 - norm * 2.8) * (155 + 85 * Math.sin(this.phase * 2.1));
        const mid = Math.sin(this.phase * 1.4 + i * 0.28) * 55 + 85 * (1 - norm);
        const hi = Math.cos(this.phase * 3.1 + i * 0.5) * 28;
        this.freqData[i] = Math.max(0, Math.min(255, Math.round(bass + mid + hi)));
        this.timeData[i] = Math.max(
          0,
          Math.min(255, Math.round(128 + Math.sin(this.phase * 2.2 + i * 0.25) * 62 * Math.sin(norm * Math.PI)))
        );
      }
    }

    _renderFrame() {
      if (document.hidden) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const { w, h, dpr } = this._resizeIfNeeded();
      const ctx = this.ctx;
      const pal = this.palette;

      const state = this.getAudioState(this.freqData, this.timeData);
      if (state.liveFallback && state.playing) {
        this._populateSyntheticLiveData();
      } else if (!state.playing) {
        this.phase += 0.025;
        for (let i = 0; i < this.freqData.length; i++) {
          this.freqData[i] = Math.max(0, Math.floor(this.freqData[i] * 0.82));
          this.timeData[i] = 128;
        }
      }

      // Background
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle display grid
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = Math.max(1, dpr * 0.75);
      const step = Math.round(12 * dpr);
      ctx.beginPath();
      for (let x = step; x < w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = step; y < h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      if (this.mode === 'spectrum') {
        this._drawSpectrum(ctx, w, h, dpr, pal);
      } else if (this.mode === 'oscilloscope') {
        this._drawOscilloscope(ctx, w, h, dpr, pal, state.playing);
      } else if (this.mode === 'aurora') {
        this._drawAurora(ctx, w, h, dpr, pal, state.playing);
      } else {
        this._drawVU(ctx, w, h, dpr, pal);
      }
    }

    _drawSpectrum(ctx, w, h, dpr, pal) {
      const barCount = this.peaks.length;
      const padX = 6 * dpr;
      const gap = Math.max(2 * dpr, 2);
      const usableW = w - padX * 2;
      const barW = Math.max(3, (usableW - gap * (barCount - 1)) / barCount);

      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, pal.barStops[0]);
      grad.addColorStop(0.62, pal.barStops[1] || pal.barStops[0]);
      grad.addColorStop(1, pal.barStops[2] || pal.barStops[1] || pal.barStops[0]);

      const segH = Math.max(3 * dpr, 3);
      const segGap = Math.max(1.5 * dpr, 1.5);

      for (let i = 0; i < barCount; i++) {
        const binStart = Math.floor((i / barCount) * 56);
        const binEnd = Math.max(binStart + 1, Math.floor(((i + 1) / barCount) * 56));
        let sum = 0;
        for (let b = binStart; b < binEnd; b++) sum += this.freqData[b] || 0;
        const avg = sum / (binEnd - binStart);
        const norm = Math.min(1, avg / 235);
        const barH = norm * (h - 10 * dpr);

        if (barH >= this.peaks[i]) {
          this.peaks[i] = barH;
        } else {
          this.peaks[i] = Math.max(0, this.peaks[i] - 1.3 * dpr);
        }

        const x = padX + i * (barW + gap);
        ctx.fillStyle = grad;

        if (pal.segmented) {
          const segs = Math.floor(barH / (segH + segGap));
          for (let s = 0; s < segs; s++) {
            const y = h - 4 * dpr - (s + 1) * (segH + segGap);
            ctx.fillRect(x, y, barW, segH);
          }
        } else {
          ctx.save();
          ctx.shadowColor = pal.glow;
          ctx.shadowBlur = 8 * dpr;
          ctx.fillRect(x, h - 4 * dpr - barH, barW, Math.max(1, barH));
          ctx.restore();
        }

        // Classic falling peak cap
        if (this.peaks[i] > 2 * dpr) {
          ctx.fillStyle = pal.peak;
          ctx.fillRect(x, h - 5 * dpr - this.peaks[i], barW, Math.max(2 * dpr, 2));
        }
      }
    }

    _drawOscilloscope(ctx, w, h, dpr, pal, playing) {
      ctx.save();
      ctx.strokeStyle = pal.wave;
      ctx.lineWidth = Math.max(2, 1.8 * dpr);
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 10 * dpr;
      ctx.beginPath();

      const len = this.timeData.length;
      for (let i = 0; i < len; i++) {
        const x = (i / (len - 1)) * w;
        const v = playing ? (this.timeData[i] - 128) / 128 : Math.sin(this.phase + i * 0.14) * 0.06;
        const y = h * 0.5 + v * (h * 0.42);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawAurora(ctx, w, h, dpr, pal, playing) {
      let energy = 0;
      for (let i = 0; i < 32; i++) energy += this.freqData[i];
      const normEnergy = playing ? energy / (32 * 255) : 0.08;
      this.phase += 0.03 + normEnergy * 0.08;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.min(w, h) * 0.44;

      for (let ring = 0; ring < 3; ring++) {
        const color = pal.barStops[ring % pal.barStops.length];
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = (2.2 - ring * 0.4) * dpr;
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 12 * dpr;
        ctx.beginPath();
        const pts = 36;
        for (let i = 0; i <= pts; i++) {
          const angle = (i / pts) * Math.PI * 2 + this.phase * (ring % 2 === 0 ? 1 : -0.7);
          const bin = this.freqData[(i * 2 + ring * 5) % 48] / 255;
          const r = maxR * (0.35 + ring * 0.24) + bin * maxR * 0.38;
          const x = cx + Math.cos(angle) * r * 1.45;
          const y = cy + Math.sin(angle) * r * 0.85;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawVU(ctx, w, h, dpr, pal) {
      let leftSum = 0;
      let rightSum = 0;
      for (let i = 0; i < 24; i++) leftSum += this.freqData[i];
      for (let i = 24; i < 48; i++) rightSum += this.freqData[i];
      const targetL = Math.min(1, leftSum / (24 * 210));
      const targetR = Math.min(1, rightSum / (24 * 195));

      this.vuL = targetL > this.vuL ? targetL : this.vuL * 0.88;
      this.vuR = targetR > this.vuR ? targetR : this.vuR * 0.88;

      const drawChannel = (label, value, yCenter) => {
        const padL = 24 * dpr;
        const padR = 10 * dpr;
        const barH = Math.max(10 * dpr, h * 0.24);
        const totalW = w - padL - padR;
        const segs = 22;
        const segW = (totalW - (segs - 1) * 2 * dpr) / segs;

        ctx.fillStyle = pal.wave;
        ctx.font = `bold ${Math.round(10 * dpr)}px monospace`;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 8 * dpr, yCenter);

        const activeSegs = Math.round(value * segs);
        for (let s = 0; s < segs; s++) {
          const ratio = s / (segs - 1);
          const color =
            ratio < 0.62 ? pal.barStops[0] : ratio < 0.84 ? pal.barStops[1] || pal.barStops[0] : pal.barStops[2] || '#ff3b30';
          ctx.fillStyle = s < activeSegs ? color : pal.grid;
          ctx.fillRect(padL + s * (segW + 2 * dpr), yCenter - barH / 2, segW, barH);
        }
      };

      drawChannel('L', this.vuL, h * 0.34);
      drawChannel('R', this.vuR, h * 0.68);
    }
  }

  root.FlowVisualizer = FlowVisualizer;
  root.FLOW_VISUALIZER_MODES = VISUALIZER_MODES;
})(typeof globalThis !== 'undefined' ? globalThis : this);
