const {spawn} = require('node:child_process');
const net = require('node:net');
const {randomUUID} = require('node:crypto');
const path = require('node:path');

const MIME = 'video/mp4; codecs="avc1.42C033, mp4a.40.2"';
function dimensions(width = 1280, height = 720, quality = '720p') {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 320 || height < 240 || width > 2560 || height > 1600) throw Error('Invalid source dimensions');
  const limits = {'540p':540, '720p':720, '1080p':1080, native:1600};
  if (!Object.hasOwn(limits,quality)) throw Error('Invalid quality');
  const cap = limits[quality];
  const scale = Math.min(1, cap / height);
  return {width:Math.floor(width * scale / 2) * 2, height:Math.floor(height * scale / 2) * 2};
}
function encoderArgs(width, height, audioInput, hwnd) {
  const input = hwnd ? ['-f','lavfi','-i',`gfxcapture=hwnd=${hwnd}:max_framerate=30:width=${width}:height=${height}:resize_mode=scale:capture_cursor=0,hwdownload,format=bgra,format=yuv420p`] : ['-f','rawvideo','-pixel_format','bgra','-video_size',`${width}x${height}`,'-framerate','30','-i','pipe:0'];
  const codec = hwnd ? ['-c:v','h264_nvenc','-preset','p1','-tune','ull','-b:v','4M','-zerolatency','1','-rc-lookahead','0'] : ['-c:v','libx264','-preset','ultrafast','-tune','zerolatency','-crf','23'];
  return ['-hide_banner','-loglevel','warning','-nostdin',...input,
    '-probesize','32','-analyzeduration','1','-f','s16le','-ar','48000','-ac','2','-i',audioInput,
    '-map','0:v:0','-map','1:a:0',...codec,'-r','30','-fps_mode','cfr',
    '-profile:v','baseline','-level:v','5.1','-pix_fmt','yuv420p','-maxrate','8M','-bufsize','1M',
    '-g','30','-keyint_min','30','-sc_threshold','0','-bf','0',
    '-c:a','aac','-b:a','128k','-ar','48000','-af','aresample=async=1:first_pts=0',
    '-movflags','+frag_keyframe+empty_moov+default_base_moof','-frag_duration','66667',
    '-flush_packets','1','-f','mp4','pipe:1'];
}
// Trust boundary: host authorizes each request and supplies its verified game PID/path.
// Guest data never controls executable paths, capture targets, or encoder arguments.
function createMediaStream({ffmpegPath, audioPath, capturePath = path.join(__dirname,'WindowFrames.exe')}) {
  let active, lastError;
  function stop() { active?.stop(); }
  async function serve(req, res, {pid, exe, hwnd, width = 1280, height = 720, quality = '720p'}) {
    if (!Number.isInteger(pid) || pid < 1 || typeof exe !== 'string' || !path.isAbsolute(exe)) throw Error('Invalid game process');
    if (hwnd !== undefined && (!/^[1-9][0-9]{0,15}$/.test(String(hwnd)) || !Number.isSafeInteger(Number(hwnd)))) throw Error('Invalid game window');
    const size = dimensions(width, height, quality);
    stop();
    const children = [], sockets = [];
    const state = {bytes:0, framesPerSecond:30, ...size, quality, startedAt:new Date().toISOString(), stopped:false};
    const pipeName = process.platform === 'win32' ? String.raw`\\.\pipe\kt-audio-${randomUUID()}` : `/tmp/kt-audio-${randomUUID()}.sock`;
    const pipe = net.createServer();
    let timer, stallTimer;
    state.stop = () => {
      if (state.stopped) return;
      state.stopped = true;
      clearTimeout(timer); clearInterval(stallTimer);
      for (const socket of sockets) socket.destroy();
      pipe.close();
      for (const child of children) { child.stdout?.unpipe(); child.kill(); }
      if (!res.destroyed) res.destroy();
      if (active === state) active = undefined;
    };
    active = state;
    res.once('close',state.stop);
    const fail = error => { if (state.stopped) return; lastError = state.diagnostic || String(error || 'Media process ended'); state.stop(); };
    function run(file,args) {
      const child = spawn(file,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});
      children.push(child);
      child.on('error',fail); child.on('exit',(code) => fail(`${path.basename(file)} exited ${code}`));
      child.stdin.on('error',fail); child.stdout.on('error',fail);
      // Retain bounded diagnostics server-side only; never return host paths to guests.
      child.stderr.on('data',chunk => { state.diagnostic = String(chunk).slice(-1000); });
      return child;
    }
    try {
      await new Promise((resolve,reject) => {pipe.once('error',reject);pipe.listen(pipeName,resolve);});
      if (state.stopped) { pipe.close(); return; }
      pipe.on('error',fail);
      let accepted = false;
      pipe.on('connection',socket => {
        if (accepted || state.stopped) {socket.destroy();return;}
        accepted = true; sockets.push(socket); socket.on('error',fail);
        const audio = run(audioPath,['--pid',String(pid)]);
        audio.stdout.pipe(socket);
      });
      const encoder = run(ffmpegPath,encoderArgs(size.width,size.height,pipeName,hwnd));
      if (!hwnd) {
        const capture = run(capturePath,[String(pid),exe,String(size.width),String(size.height)]);
        capture.stdout.pipe(encoder.stdin);
      }
      timer = setTimeout(fail,15000);
      let blockedAt = 0;
      res.on('drain',() => {blockedAt = 0;encoder.stdout.resume();});
      encoder.stdout.on('data',chunk => {
        clearTimeout(timer);
        if (!res.headersSent) {
          res.writeHead(200,{'Content-Type':MIME,'Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','X-Video-Width':String(size.width),'X-Video-Height':String(size.height),'X-Video-FPS':'30'});
          res.flushHeaders();
        }
        state.bytes += chunk.length;
        if (!res.write(chunk)) { blockedAt = Date.now();encoder.stdout.pause(); }
      });
      // A slow receiver must reconnect, not build seconds of stale game frames.
      stallTimer = setInterval(() => { if (blockedAt && Date.now() - blockedAt > 1500) fail(); },500);
    } catch(error) { fail(error); }
  }
  return {serve,stop,get status() {if (!active) return {active:false,diagnostic:lastError};const {width,height,quality,bytes,startedAt,diagnostic} = active;return {active:true,width,height,quality,bytes,startedAt,diagnostic};}};
}
module.exports = {createMediaStream,encoderArgs,dimensions,MIME};
