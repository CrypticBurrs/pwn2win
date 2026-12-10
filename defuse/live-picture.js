// Optional direct picture path. The caller keeps feeding MSE for audio/fallback.
// Only the bounded, default-base-is-moof AVC/AAC fragments emitted by FFmpeg
// are accepted. Unknown layouts fail closed to the native video element.
(() => {
  const LIMIT = 4 * 1024 * 1024;
  const view = b => new DataView(b.buffer,b.byteOffset,b.byteLength);
  const u32 = (b,p) => view(b).getUint32(p);
  const i32 = (b,p) => view(b).getInt32(p);
  const type = (b,p) => String.fromCharCode(...b.subarray(p,p+4));
  function boxes(b,start=0,end=b.length) {
    const result=[];
    while (start < end) {
      if (result.length > 1024 || start+8 > end) throw Error('box bounds');
      const size=u32(b,start);
      if (size<8 || size>LIMIT || start+size>end) throw Error('box size');
      result.push({type:type(b,start+4),start,data:start+8,end:start+size});start+=size;
    }
    return result;
  }
  function child(b,parent,name,skip=0) {
    const found=boxes(b,parent.data+skip,parent.end).find(box=>box.type===name);
    if (!found) throw Error('missing box');
    return found;
  }
  window.LivePicture = class LivePicture {
    constructor(video,{onAudio=()=>{},onFallback=()=>{}}={}) {
      this.video=video;this.onAudio=onAudio;this.onFallback=onFallback;
      this.pending=new Uint8Array();this.tracks=new Map();this.active=false;
      this.frames=0;this.lastFrameAt=0;this.stopped=false;
      if (!window.VideoDecoder || !window.EncodedVideoChunk) {this.stop();return;}
      this.canvas=document.createElement('canvas');this.canvas.className='live-picture';
      this.canvas.setAttribute('aria-hidden','true');
      this.canvas.style.cssText='position:absolute;pointer-events:none;display:none;z-index:1;';
      video.after(this.canvas);
      this.context=this.canvas.getContext('2d',{alpha:false,desynchronized:true});
      if (!this.context) {this.stop();return;}
      this.decoder=new VideoDecoder({output:frame=>this.output(frame),error:()=>this.stop()});
      this.watchdog=setInterval(()=>{
        if (this.lastFrameAt && performance.now()-this.lastFrameAt>1000) this.stop();
        else if (this.firstSampleAt && !this.active && performance.now()-this.firstSampleAt>1500) this.stop();
      },250);
    }
    stop() {
      if (this.stopped) return;
      this.stopped=true;this.active=false;
      clearInterval(this.watchdog);
      this.resizeObserver?.disconnect();
      this.geometryObserver?.disconnect();
      try {if (this.decoder?.state!=='closed') this.decoder?.close();} catch {}
      this.canvas?.remove();this.pending=new Uint8Array();this.fragment=null;
      this.onFallback();
    }
    push(data) {
      if (this.stopped) return;
      try {
        if (!(data instanceof ArrayBuffer) || this.pending.length+data.byteLength>LIMIT) throw Error('input size');
        const joined=new Uint8Array(this.pending.length+data.byteLength);
        joined.set(this.pending);joined.set(new Uint8Array(data),this.pending.length);
        let p=0;
        while (p+8<=joined.length) {
          const size=u32(joined,p);
          if (size<8 || size>LIMIT) throw Error('box size');
          if (p+size>joined.length) break;
          const b=joined.subarray(p,p+size),name=type(b,4);
          if (name==='moov') this.init(b);
          else if (name==='moof') {if (this.fragment) throw Error('missing media');this.fragment=b.slice();}
          else if (name==='mdat') {if (!this.fragment) throw Error('missing fragment');this.media(this.fragment,b);this.fragment=null;}
          p+=size;
        }
        this.pending=joined.slice(p);
      } catch {this.stop();}
    }
    init(b) {
      if (this.tracks.size) throw Error('duplicate initialization');
      for (const trak of boxes(b,8).filter(box=>box.type==='trak')) {
        const tkhd=child(b,trak,'tkhd'),mdia=child(b,trak,'mdia'),mdhd=child(b,mdia,'mdhd');
        const id=u32(b,tkhd.data+(b[tkhd.data]===1?20:12));
        const timescale=u32(b,mdhd.data+(b[mdhd.data]===1?20:12));
        if (!timescale) throw Error('timescale');
        const stsd=child(b,child(b,child(b,mdia,'minf'),'stbl'),'stsd');
        const entries=boxes(b,stsd.data+8,stsd.end);
        if (entries.length!==1) throw Error('sample entries');
        const entry=entries[0];
        if (entry.type==='avc1') {
          const config=child(b,entry,'avcC',78),description=b.slice(config.data,config.end);
          if (description.length<7 || description[0]!==1) throw Error('AVC configuration');
          const codec='avc1.'+Array.from(description.subarray(1,4),n=>n.toString(16).padStart(2,'0')).join('');
          this.decoder.configure({codec,description,optimizeForLatency:true});
          this.tracks.set(id,{timescale,video:true});
        } else if (entry.type==='mp4a') {
          if (timescale!==48000 || view(b).getUint16(entry.data+16)!==2 || u32(b,entry.data+24)!==48000*65536) throw Error('AAC format');
          this.tracks.set(id,{timescale,video:false});
        }
        else throw Error('unsupported track');
      }
      if (![...this.tracks.values()].some(t=>t.video)) throw Error('missing video');
    }
    media(moof,mdat) {
      for (const traf of boxes(moof,8).filter(box=>box.type==='traf')) {
        const tfhd=child(moof,traf,'tfhd'),tfdt=child(moof,traf,'tfdt');
        const flags=u32(moof,tfhd.data)&0xffffff,track=this.tracks.get(u32(moof,tfhd.data+4));
        if (!track || !(flags&0x20000) || flags&~0x2003a) throw Error('track layout');
        let p=tfhd.data+8;
        if (flags&2) p+=4;
        const duration=flags&8?u32(moof,p):0;p+=flags&8?4:0;
        const size=flags&16?u32(moof,p):0;p+=flags&16?4:0;
        const sampleFlags=flags&32?u32(moof,p):0;p+=flags&32?4:0;
        if(p!==tfhd.end) throw Error('track header');
        let time=bTime(moof,tfdt);
        for (const run of boxes(moof,traf.data,traf.end).filter(box=>box.type==='trun')) {
          const f=u32(moof,run.data)&0xffffff,count=u32(moof,run.data+4);
          if (!(f&1) || f&~0xf05 || count>2048) throw Error('sample layout');
          let cursor=run.data+8,offset=i32(moof,cursor)-moof.length;cursor+=4;
          const firstFlags=f&4?u32(moof,cursor):sampleFlags;cursor+=f&4?4:0;
          for(let i=0;i<count;i++) {
            const d=f&0x100?u32(moof,cursor):duration;cursor+=f&0x100?4:0;
            const n=f&0x200?u32(moof,cursor):size;cursor+=f&0x200?4:0;
            const sf=f&0x400?u32(moof,cursor):(i===0?firstFlags:sampleFlags);cursor+=f&0x400?4:0;
            const cts=f&0x800?(moof[run.data]===1?i32(moof,cursor):u32(moof,cursor)):0;cursor+=f&0x800?4:0;
            if (cursor>run.end || !d || !n || offset<8 || offset+n>mdat.length) throw Error('sample bounds');
            const data=mdat.subarray(offset,offset+n),timestamp=Math.round((time+cts)*1e6/track.timescale),us=Math.round(d*1e6/track.timescale);
            if (track.video) {
              if (this.decoder.decodeQueueSize>12) throw Error('decoder backlog');
              this.firstSampleAt ||= performance.now();
              this.decoder.decode(new EncodedVideoChunk({type:sf&0x10000?'delta':'key',timestamp,duration:us,data}));
            } else if (this.active) this.onAudio(data,timestamp,us);
            time+=d;offset+=n;
          }
          if(cursor!==run.end) throw Error('sample table');
        }
      }
    }
    output(frame) {
      if(this.stopped) {frame.close();return;}
      this.lastFrameAt=performance.now();
      try {
        if(this.canvas.width!==frame.displayWidth) this.canvas.width=frame.displayWidth;
        if(this.canvas.height!==frame.displayHeight) this.canvas.height=frame.displayHeight;
        this.context.drawImage(frame,0,0);
        this.frames++;
        if (!this.active) {
          this.active=true;
          this.syncGeometry();
          this.resizeObserver=new ResizeObserver(()=>this.syncGeometry());
          this.resizeObserver.observe(this.video);
          this.geometryObserver=new MutationObserver(()=>this.syncGeometry());
          const attributes={attributes:true,attributeFilter:['class','style']};
          this.geometryObserver.observe(this.video,attributes);
          this.geometryObserver.observe(this.video.parentElement,attributes);
        }
      } catch {this.stop();}
      finally {frame.close();}
    }
    syncGeometry() {
      if(this.stopped)return;
      const video=this.video,s=getComputedStyle(video);
      // Read all layout values before updating the overlay.
      const left=video.offsetLeft,top=video.offsetTop,width=video.offsetWidth,height=video.offsetHeight;
      Object.assign(this.canvas.style,{
        left:left+'px',top:top+'px',width:width+'px',height:height+'px',
        transform:s.transform,transformOrigin:s.transformOrigin,objectFit:s.objectFit,
        objectPosition:s.objectPosition,borderRadius:s.borderRadius,display:s.display
      });
    }
  };
  function bTime(b,box) {
    const version=b[box.data];
    if(version>1 || box.end-box.data!==(version===1?12:8)) throw Error('decode time');
    const value=version===1?Number(view(b).getBigUint64(box.data+4)):u32(b,box.data+4);
    if(!Number.isSafeInteger(value)) throw Error('decode time range');
    return value;
  }
})();
