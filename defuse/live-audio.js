// Optional AAC-LC audio for the direct picture path. Construct only when opted in.
// push() takes one raw AAC access unit, with timestamp/duration in microseconds.
(function () {
  const config = {
    codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2,
    description: new Uint8Array([0x11, 0x90])
  };
  class LiveAudioPlayer {
    static async supported() {
      try {
        return !!(window.AudioContext && window.AudioDecoder &&
          (await AudioDecoder.isConfigSupported(config)).supported);
      } catch (_) { return false; }
    }

    constructor({ onActive = () => {}, onFallback = () => {} } = {}) {
      this.onActive = onActive;
      this.onFallback = onFallback;
      this.sources = new Set();
      this.muted = false;
      this.active = false;
      this.playing = false;
      this.generation = 0;
    }

    // Call directly in the trusted click handler, before any await.
    async play() {
      const generation = ++this.generation;
      try {
        if (!window.AudioContext || !window.AudioDecoder) throw new Error('AAC unavailable');
        if (!this.context || this.context.state === 'closed') {
          this.context = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
          this.gain = this.context.createGain();
          this.gain.connect(this.context.destination);
          this.gain.gain.value = this.muted ? 0 : 1;
          this.context.onstatechange = () => {
            if (this.playing && this.context.state !== 'running') this.fail();
          };
        }
        const resumed = this.context.resume();
        const supported = LiveAudioPlayer.supported();
        await resumed;
        if (generation !== this.generation) return false;
        if (!(await supported) || this.context.state !== 'running') throw new Error('AAC unavailable');
        if (generation !== this.generation) return false;
        this.playing = true;
        this.reset();
        return true;
      } catch (_) {
        if (generation === this.generation) this.fail();
        return false;
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.gain) this.gain.gain.value = this.muted ? 0 : 1;
    }

    clearSources() {
      for (const source of this.sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      this.sources.clear();
      this.origin = null;
      this.end = 0;
    }

    reset() {
      clearInterval(this.watchdog);
      this.clearSources();
      if (this.decoder && this.decoder.state !== 'closed') this.decoder.close();
      this.decoder = null;
      if (this.active) {
        this.active = false;
        this.onFallback();
      }
      if (!this.playing) return;
      const decoder = new AudioDecoder({
        output: frame => {
          if (this.decoder !== decoder || !this.playing) { frame.close(); return; }
          this.output(frame);
        },
        error: () => { if (this.decoder === decoder) this.fail(); }
      });
      this.decoder = decoder;
      decoder.configure(config);
      this.watchdog = setInterval(() => {
        if (this.active && this.context.currentTime > this.end + 0.1) this.fail();
      }, 100);
    }

    push({ data, timestamp, duration }) {
      if (!this.playing || !this.decoder || this.context.state !== 'running') return;
      // Bound untrusted input and queued work. AAC frames here are 1024 samples.
      if (!(data instanceof Uint8Array) || !data.byteLength || data.byteLength > 65536 ||
          !Number.isSafeInteger(timestamp) || timestamp < 0 ||
          !Number.isFinite(duration) || duration <= 0 || duration > 100000) {
        this.fail();
        return;
      }
      try {
        if (this.decoder.decodeQueueSize > 8) this.reset();
        this.decoder.decode(new EncodedAudioChunk({ type: 'key', data, timestamp, duration }));
      } catch (_) { this.fail(); }
    }

    output(frame) {
      try {
        if (frame.sampleRate !== 48000 || frame.numberOfChannels !== 2 ||
            frame.numberOfFrames > 8192) throw new Error('Unexpected AAC format');
        const now = this.context.currentTime;
        const timestamp = frame.timestamp / 1000000;
        // Network packets can arrive in bursts. Schedule consecutive PCM blocks
        // back-to-back so a late packet never truncates audio already playing.
        const discontinuity = this.origin !== null && Math.abs(this.origin + timestamp - this.end) > 0.25;
        // A sender running persistently ahead of the audio device needs the
        // native player's pitch-preserving clock. Avoid trimming audible PCM.
        if (discontinuity || this.end > now + 0.40) { this.fail(); return; }
        const start = this.end > now + 0.004 ? this.end : now + 0.12;
        this.origin = start - timestamp;
        const buffer = this.context.createBuffer(2, frame.numberOfFrames, frame.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          frame.copyTo(buffer.getChannelData(channel), { planeIndex: channel, format: 'f32-planar' });
        }
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.gain);
        source.onended = () => { this.sources.delete(source); source.disconnect(); };
        this.sources.add(source);
        source.start(start);
        this.end = start + buffer.duration;
        if (!this.active) {
          this.active = true;
          this.onActive();
        }
      } catch (_) { this.fail(); }
      finally { frame.close(); }
    }

    fail() {
      const wasActive = this.active;
      this.stop();
      if (!wasActive) this.onFallback();
    }

    stop() {
      ++this.generation;
      this.playing = false;
      this.reset();
      if (this.context) {
        this.context.onstatechange = null;
        this.context.close().catch(() => {});
        this.context = null;
        this.gain = null;
      }
    }

    destroy() { this.stop(); }
  }
  window.LiveAudioPlayer = LiveAudioPlayer;
})();
