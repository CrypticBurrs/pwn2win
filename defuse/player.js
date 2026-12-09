// H.264 + AAC fMP4 on an authenticated WebSocket avoids HTTP proxy buffering.
window.GameMediaPlayer = class GameMediaPlayer {
  constructor(video, {url, headers, onStatus = () => {}} = {}) {
    this.video = video; this.url = url; this.headers = headers; this.onStatus = onStatus;
    this.quality = '720p'; this.generation = 0;
  }
  stop() {
    ++this.generation; clearTimeout(this.retry); clearTimeout(this.streamTimeout);
    if (this.socket) {this.socket.onclose = null;this.socket.onerror = null;this.socket.close();this.socket = null;}
    this.video.playbackRate = 1; this.video.pause(); this.video.removeAttribute('src'); this.video.load();
    if (this.objectURL) URL.revokeObjectURL(this.objectURL);
    this.objectURL = null;
  }
  setQuality(quality) {this.quality = quality;return this.start();}
  start() {
    this.stop();
    const generation = this.generation, video = this.video;
    const mime = 'video/mp4; codecs="avc1.42C033, mp4a.40.2"';
    const MediaSourceClass = window.MediaSource || window.ManagedMediaSource;
    if (!MediaSourceClass?.isTypeSupported(mime)) {this.onStatus('This browser cannot play the live stream. Use a current Chrome, Edge, or Safari.');return;}
    video.playsInline = true;video.disableRemotePlayback = true;
    const source = new MediaSourceClass();
    this.objectURL = URL.createObjectURL(source);
    let failed = false;
    const fail = message => {
      if (failed || generation !== this.generation) return;
      failed = true;clearTimeout(this.streamTimeout);this.onStatus(message);
      if (this.socket) {this.socket.onclose = null;this.socket.close();}
      this.retry = setTimeout(() => this.start(),1000);
    };
    source.addEventListener('sourceopen',() => {
      if (generation !== this.generation) return;
      let buffer;
      try {buffer = source.addSourceBuffer(mime);} catch {fail('Video decoder unavailable');return;}
      const queue = [];let queued = 0, started = false, behindSince = 0;
      const pump = () => {
        if (failed || generation !== this.generation || buffer.updating) return;
        try {
          if (buffer.buffered.length) {
            const start = buffer.buffered.start(0), end = buffer.buffered.end(buffer.buffered.length - 1);
            const lag = end - video.currentTime;
            // Ordinary fragment arrivals move the live edge in jumps. Keep audio at
            // its recorded speed; recover only from a sustained, multi-second backlog.
            if (started && !video.paused && lag > 2) {
              if (!behindSince) behindSince=performance.now();
              if (performance.now()-behindSince > 1500) {
                video.currentTime=Math.max(start,end-0.32);
                behindSince=0;
              }
            } else { behindSince=0; }
            if (!started && end-start >= 0.32) {
              started=true;
              video.play().catch(()=>this.onStatus('Tap the sound button to start playback.'));
            }
            if (video.currentTime > 8 && start < video.currentTime - 6) {buffer.remove(0,video.currentTime - 5);return;}
          }
          const chunk = queue.shift();
          if (chunk) {queued -= chunk.byteLength;buffer.appendBuffer(chunk);}
        } catch {fail('Video interrupted. Reconnecting.');}
      };
      buffer.addEventListener('updateend',pump);
      buffer.addEventListener('error',() => fail('Video decoder interrupted'));
      const endpoint = new URL(this.url,location.href);
      if (endpoint.protocol === 'https:') endpoint.protocol = 'wss:';
      else if (endpoint.protocol === 'http:' && endpoint.origin === location.origin) endpoint.protocol = 'ws:';
      if (!['wss:','ws:'].includes(endpoint.protocol) || (endpoint.protocol === 'ws:' && location.protocol === 'https:')) {fail('Invalid stream endpoint');return;}
      const socket = this.socket = new WebSocket(endpoint);
      socket.binaryType = 'arraybuffer';
      // An open socket can stop delivering audio/video without a close event.
      const expectMedia = () => {
        clearTimeout(this.streamTimeout);
        this.streamTimeout = setTimeout(() => fail('Stream stalled. Reconnecting.'),10000);
      };
      expectMedia();
      socket.onopen = () => {
        if (generation !== this.generation) {socket.close();return;}
        const headers = new Headers(typeof this.headers === 'function' ? this.headers() : this.headers);
        socket.send(JSON.stringify({key:(headers.get('Authorization') || '').replace(/^Bearer /i,''),id:headers.get('X-Session'),quality:this.quality}));
      };
      socket.onmessage = event => {
        if (failed || generation !== this.generation) return;
        if (typeof event.data === 'string') {
          try {const info = JSON.parse(event.data);if (info.error) {fail(info.error);return;}this.onStatus(`Live ${info.width} x ${info.height} at ${info.fps} fps`);} catch {fail('Invalid stream metadata');}
          return;
        }
        expectMedia();
        queued += event.data.byteLength;
        if (queued > 4 * 1024 * 1024) {this.quality = '540p';fail('Connection slow. Reducing video size.');return;}
        queue.push(event.data);pump();
      };
      socket.onerror = () => fail('Stream connection interrupted');
      socket.onclose = () => fail('Stream ended. Reconnecting.');
    },{once:true});
    video.src = this.objectURL;
  }
};
