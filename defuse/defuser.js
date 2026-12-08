'use strict';
const el=id=>document.getElementById(id);
const video=el('screen'), statusText=el('status'), resolution=el('resolution'), quality=el('quality');
const key=location.hash.slice(1)||sessionStorage.getItem('invite');
if(location.hash){sessionStorage.setItem('invite',key);history.replaceState(null,'',location.pathname);}
const headers={Authorization:'Bearer '+key,'X-Session':crypto.randomUUID()};
let gateway='',active=false,ws,player,heartbeat,retryControl,resizeTimer;
let sizes=[],applied='',rightMode=false,buttons=0,pos=null,moveFrame=0,changing=false,changeQueued=false;
const post=route=>fetch(gateway+route,{method:'POST',headers,cache:'no-store',redirect:'error'});
const say=text=>{statusText.textContent=text;};
if(!/^[\w-]{43}$/.test(key||'')){
  el('join').disabled=true;say('Ask the host for your private invitation.');
  el('help').innerHTML='Experts can find the manual on <a href="/">pwn2win.com</a>.';
}
function targetSize(){
  if(resolution.value!=='auto')return resolution.value;
  const dpr=Math.min(devicePixelRatio||1,2), w=Math.max(1,el('stage').clientWidth)*dpr,h=Math.max(1,innerHeight-134)*dpr;
  const cost=s=>{const [x,y]=s.split('x').map(Number);return Math.abs(Math.log(x/w))+Math.abs(Math.log(y/h));};
  return sizes.reduce((best,s)=>cost(s)<cost(best)?s:best);
}
async function resize(restart){
  if(!active||!sizes.length)return;
  changeQueued=true;if(changing)return;changing=true;
  try{while(active&&changeQueued){changeQueued=false;const wanted=targetSize();
    if(wanted!==applied){const r=await post('/size/'+wanted);if(!r.ok)throw Error('Keep the game window in front on the host.');applied=wanted;if(restart)player?.start();}
  }}finally{changing=false;}
}
function controls(){
  if(!active)return;
  const url=new URL('/controls',gateway);url.protocol='wss:';
  const channel=ws=new WebSocket(url);
  channel.onopen=()=>channel.send(key+' '+headers['X-Session']);
  channel.onmessage=e=>{if(e.data==='paused')say('Waiting for the host to focus the game');};
  channel.onclose=()=>{if(ws===channel&&active){buttons=0;retryControl=setTimeout(controls,1000);}};
}
function pointer(){
  if(active&&pos&&ws?.readyState===WebSocket.OPEN)ws.send('pointer '+pos.join(' ')+' '+buttons);
}
function locate(e){
  const r=video.getBoundingClientRect();
  pos=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(n=>Math.round(Math.max(0,Math.min(1,n))*10000));
}
video.oncontextmenu=e=>e.preventDefault();
video.onpointerdown=e=>{if(!e.isPrimary||![0,2].includes(e.button))return;e.preventDefault();locate(e);video.setPointerCapture(e.pointerId);buttons=rightMode?2:e.buttons&3;pointer();};
video.onpointermove=e=>{if(!e.isPrimary)return;locate(e);if(!moveFrame)moveFrame=requestAnimationFrame(()=>{moveFrame=0;pointer();});};
video.onpointerup=e=>{if(e.isPrimary){locate(e);buttons=0;pointer();}};
function release(){buttons=0;pointer();}
video.onpointercancel=release;window.addEventListener('blur',release);
setInterval(()=>{if(buttons)pointer();},500);
function end(){
  active=false;buttons=0;clearInterval(heartbeat);clearTimeout(retryControl);clearTimeout(resizeTimer);
  ws?.close();player?.stop();player=undefined;applied='';resolution.disabled=true;
  el('join').disabled=false;el('leave').disabled=true;el('sound').disabled=true;el('dimensions').textContent='';
}
el('join').onclick=async()=>{
  el('join').disabled=true;say('Connecting…');
  try{
    const conf=await fetch('endpoint.json',{cache:'no-store',redirect:'error'}).then(r=>r.json());
    const endpoint=new URL(conf.origin);
    if(endpoint.protocol!=='https:'||!(/^[a-z0-9-]+\.trycloudflare\.com$/.test(endpoint.hostname)||endpoint.hostname==='defuse.hakc.dev')||endpoint.origin!==conf.origin)throw Error('Invalid event endpoint');
    gateway=endpoint.origin;
    const joined=await post('/join');if(!joined.ok)throw Error(joined.status===409?'Another defuser holds the seat':joined.status===403?'Ask the host for a current invitation.':'Game host unavailable');
    active=true;el('leave').disabled=false;el('sound').disabled=false;
    const r=await post('/modes');if(!r.ok)throw Error('Game host unavailable');
    sizes=(await r.text()).split(',').filter(s=>/^\d{3,4}x\d{3,4}$/.test(s));resolution.length=1;
    for(const mode of sizes)resolution.add(new Option(mode.replace('x',' × '),mode));
    resolution.disabled=!sizes.length;const pref=localStorage.getItem('kt-resolution');resolution.value=sizes.includes(pref)?pref:'auto';
    await resize(false);
    controls();
    heartbeat=setInterval(async()=>{if(!active)return;try{const h=await post('/heartbeat');if(h.status===409||h.status===403){end();say('Seat expired. Rejoin with your private invitation.');}}catch{say('Reconnecting to the game…');}},4000);
    player=new GameMediaPlayer(video,{url:gateway+'/media',headers:()=>headers,onStatus:say});
    player.quality=quality.value;
    player.start();
  }catch(e){if(active)await post('/leave').catch(()=>{});end();say(e.message||'Could not reach the host');}
};
el('leave').onclick=async()=>{end();try{await post('/leave');}finally{say('Seat released');}};
quality.onchange=()=>player?.setQuality(quality.value);
resolution.onchange=()=>{localStorage.setItem('kt-resolution',resolution.value);resize(true).catch(e=>say(e.message));};
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(resolution.value==='auto')resize(true).catch(e=>say(e.message));},500);});
el('sound').onclick=async()=>{if(video.paused){video.muted=false;await video.play();}else video.muted=!video.muted;el('sound').textContent=video.muted?'Enable sound':'Mute game';};
video.onplaying=()=>{el('sound').textContent=video.muted?'Enable sound':'Mute game';};
video.onresize=()=>{if(video.videoWidth)el('dimensions').textContent=video.videoWidth+' × '+video.videoHeight;};
const defaultHelp=el('help').textContent;
el('right').onclick=e=>{
  release();rightMode=!rightMode;
  e.currentTarget.setAttribute('aria-pressed',String(rightMode));
  e.currentTarget.textContent='Right mouse mode: '+(rightMode?'on':'off');
  el('help').textContent=rightMode?'Drag with one finger or the left mouse button to rotate. Turn this mode off to press buttons again.':defaultHelp;
};
el('fullscreen').hidden=!document.fullscreenEnabled;
el('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.addEventListener('fullscreenchange',()=>{el('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
