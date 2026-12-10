'use strict';
const el=id=>document.getElementById(id);
const video=el('screen'), statusText=el('status'), resolution=el('resolution'), quality=el('quality');
const key=location.hash.slice(1)||sessionStorage.getItem('invite');
if(location.hash){sessionStorage.setItem('invite',key);history.replaceState(null,'',location.pathname);}
const headers={Authorization:'Bearer '+key,'X-Session':crypto.randomUUID()};
let gateway='',transport='',active=false,ws,player,heartbeat,retryControl,resizeTimer;
let sizes=[],applied='',buttons=0,pos=null,moveFrame=0,changing=false,changeQueued=false;
const post=(route,data)=>fetch(gateway+route,{method:'POST',headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',redirect:'error'});
const invited=/^[\w-]{43}$/.test(key||'');
let scoreRows=[];
async function getGateway(){
  if(gateway)return;
  const response=await fetch('endpoint.json',{cache:'no-store',redirect:'error'});
  const config=await response.json(),endpoint=new URL(config.origin);
  if(endpoint.protocol!=='https:'||!(/^[a-z0-9-]+\.trycloudflare\.com$/.test(endpoint.hostname)||endpoint.hostname==='defuse.hakc.dev'))throw Error('Invalid event endpoint');
  gateway=endpoint.origin;transport=config.transport||'';
}
function icon(id,label,symbol){
  const button=el(id);button.title=label;button.setAttribute('aria-label',label);
  button.querySelector('use').setAttribute('href','#'+symbol);
}
function groupKey(row){return JSON.stringify([row.mission,row.settings]);}
function groupLabel(row){
  const [seconds,strikes,front]=row.settings.split('/');
  return (row.label||row.mission)+' · '+Math.floor(seconds/60)+':'+String(Number(seconds)%60).padStart(2,'0')+' · '+strikes+' strikes'+(front==='True'?' · front face':'');
}
function showTimes(){
  const group=el('mission').value;
  const items=scoreRows.filter(row=>groupKey(row)===group).sort((a,b)=>a.elapsedMs-b.elapsedMs).slice(0,10).map(row=>{
    const li=document.createElement('li'),time=document.createElement('time');
    const ms=Math.round(row.elapsedMs),sec=Math.floor(ms/1000);
    time.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+'.'+String(Math.floor(ms%1000/10)).padStart(2,'0');
    li.append(document.createTextNode(row.handle),time);return li;
  });
  el('scores').replaceChildren(...items);
}
async function refreshTimes(){
  if(!invited)return;
  try{
    await getGateway();
    const response=await post('/scores');if(response.status===403){el('scores-note').textContent='Verify your seat to see recorded times.';el('scores').replaceChildren();el('mission-label').hidden=true;return;}if(!response.ok)throw Error();
    const data=await response.json();scoreRows=data.rows;
    const previous=el('mission').value,groups=new Map(scoreRows.map(row=>[groupKey(row),groupLabel(row)]));
    const options=[...groups].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,label])=>new Option(label,key));
    el('mission').replaceChildren(...options);
    if(groups.has(previous))el('mission').value=previous;
    el('mission-label').hidden=!groups.size;
    el('scores-note').textContent=data.error?'The host cannot read game records right now.':groups.size?'Best recorded time per handle.':'No recorded defusals yet. The game can save results when the next round starts.';showTimes();
  }catch{el('scores-note').textContent='Times are unavailable while the game host is offline.';}
}
el('mission').onchange=showTimes;
if(invited)el('handle').value=localStorage.getItem('defuser-handle')||'';


const say=text=>{statusText.textContent=text;if(active&&/tap.*sound|enable.*sound/i.test(text))el('play-sound').hidden=false;el('lobby-status').textContent=active?'':text;};
function setMenu(open){
  el('rail').hidden=el('shade').hidden=!open;
  el('menu').setAttribute('aria-expanded',String(open));
  if(open)el('close-menu').focus();else if(active)el('menu').focus();
}
el('menu').onclick=()=>setMenu(el('rail').hidden);
el('shade').onclick=el('close-menu').onclick=()=>setMenu(false);
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!el('rail').hidden)setMenu(false);});
if(!invited){
  el('admission').hidden=true;
  document.querySelector('.seat-info').textContent='Open the private defuser link from your host to enter your handle and seat code.';
  el('join').disabled=true;say('Ask the host for your private invitation.');
  el('help').innerHTML='Experts can find the manual on <a href="/">pwn2win.com</a>.';
}
function targetSize(){
  if(resolution.value!=='auto')return resolution.value;
  const dpr=Math.min(devicePixelRatio||1,2), w=Math.max(1,el('stage').clientWidth)*dpr,h=Math.max(1,el('stage').clientHeight)*dpr;
  const cost=s=>{const [x,y]=s.split('x').map(Number);return 4*Math.abs(Math.log((x/y)/(w/h)))+Math.abs(Math.log(y/h));};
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
let lastPointerAt=-Infinity;
function pointer(){
  cancelAnimationFrame(moveFrame);moveFrame=0;lastPointerAt=performance.now();
  if(active&&pos&&ws?.readyState===WebSocket.OPEN)ws.send('pointer '+pos.join(' ')+' '+buttons);
}
const stage=el('stage'), zoom=el('zoom');
let selectingZoom=false, zoomPointer=null;
function resetZoom(){
  selectingZoom=false;zoomPointer=null;stage.classList.remove('aiming','magnified');
  zoom.textContent='Magnify';zoom.setAttribute('aria-pressed','false');
}
zoom.onclick=()=>{
  setMenu(false);
  if(selectingZoom||stage.classList.contains('magnified')){resetZoom();return;}
  selectingZoom=true;stage.classList.add('aiming');zoom.textContent='Cancel zoom';
  zoom.setAttribute('aria-pressed','true');say('Tap the module to magnify it.');
};
function locate(e,clamp){
  const r=video.getBoundingClientRect();
  if((!video.videoWidth&&!player?.picture?.active)||!r.width||!r.height)return false;
  const w=r.width,h=r.height;
  const x=(e.clientX-r.left-(r.width-w)/2)/w,y=(e.clientY-r.top-(r.height-h)/2)/h;
  if(!clamp&&(x<0||x>1||y<0||y>1))return false;
  pos=[x,y].map(n=>Math.round(Math.max(0,Math.min(1,n))*10000));return true;
}
let wheelDelta=0,lastWheel=0;
video.addEventListener('wheel',event=>{
  if(!active)return;
  event.preventDefault();
  if(!locate(event,false)||ws?.readyState!==WebSocket.OPEN)return;
  const now=performance.now();
  if(now-lastWheel>200)wheelDelta=0;
  lastWheel=now;
  wheelDelta+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  if(Math.abs(wheelDelta)>=12){
    ws.send('wheel '+pos.join(' ')+' '+(wheelDelta<0?1:-1));
    wheelDelta=0;
  }
},{passive:false});
video.oncontextmenu=e=>e.preventDefault();
video.onpointerdown=e=>{
  if(!e.isPrimary||![0,2].includes(e.button)||!locate(e,false))return;
  e.preventDefault();video.setPointerCapture(e.pointerId);
  if(selectingZoom){
    const r=video.getBoundingClientRect();
    video.style.transformOrigin=((e.clientX-r.left)/r.width*100)+'% '+((e.clientY-r.top)/r.height*100)+'%';
    selectingZoom=false;zoomPointer=e.pointerId;stage.classList.remove('aiming');stage.classList.add('magnified');
    zoom.textContent='Zoom out';say('Magnified 2×');return;
  }
  buttons=e.buttons&3;pointer();
};
video.onpointermove=e=>{
  if(!e.isPrimary||selectingZoom||e.pointerId===zoomPointer||!locate(e,!!buttons))return;
  if(ws?.readyState!==WebSocket.OPEN)return;
  if(!ws.bufferedAmount&&performance.now()-lastPointerAt>=12){pointer();return;}
  if(!moveFrame)moveFrame=requestAnimationFrame(flushMove);
};
function flushMove(){
  moveFrame=0;
  if(!active||ws?.readyState!==WebSocket.OPEN)return;
  if(ws.bufferedAmount){moveFrame=requestAnimationFrame(flushMove);return;}
  pointer();
}
video.onpointerup=e=>{
  if(!e.isPrimary)return;
  if(e.pointerId===zoomPointer){zoomPointer=null;return;}
  if(buttons){locate(e,true);buttons=0;pointer();}
};
function release(){buttons=0;pointer();}
video.onpointercancel=release;window.addEventListener('blur',release);
setInterval(()=>{if(buttons)pointer();},500);
function end(){
  setMenu(false);el('play-sound').hidden=true;el('menu').hidden=true;resetZoom();zoom.disabled=true;
  active=false;buttons=0;clearInterval(heartbeat);clearTimeout(retryControl);clearTimeout(resizeTimer);
  ws?.close();player?.stop();player=undefined;applied='';resolution.disabled=true;
  el('seat-code').value='';el('role').textContent='Defuser';el('join').disabled=!invited;el('leave').disabled=true;el('sound').disabled=true;el('dimensions').textContent='';
}
el('admission').onsubmit=async event=>{
  event.preventDefault();if(!invited||active||el('join').disabled)return;
  const handle=el('handle').value.trim();
  if(!handle){el('handle').focus();return;}
  el('join').disabled=true;
  try{
    player=new GameMediaPlayer(video,{headers:()=>headers,onStatus:say});
    player.prepareSound();
    await getGateway();
    say('Checking seat code…');
    const joined=await post('/join',{handle,code:el('seat-code').value});
    if(!joined.ok){
      throw Error(await joined.text()||'Could not verify the code.');
    }
    localStorage.setItem('defuser-handle',handle);el('seat-code').value='';
    if(transport==='moonlight'){
      active=true;
      const response=await post('/moonlight/start');
      if(!response.ok)throw Error('Game stream unavailable. Try joining again.');
      const target=new URL((await response.json()).url,gateway);
      const sameOrigin='Origin' in globalThis?Origin.from(target).isSameOrigin(Origin.from(gateway)):target.origin!=='null'&&target.origin===gateway;
      if(!sameOrigin||target.username||target.password||target.pathname!=='/moonlight/enter'||target.search||!/^#[\w-]{43}$/.test(target.hash))throw Error('Invalid game stream handoff.');
      player.stop();
      location.assign(target.href);
      return;
    }
    active=true;el('menu').hidden=false;zoom.disabled=false;el('role').textContent='Defuser · '+handle;refreshTimes();el('leave').disabled=false;el('sound').disabled=false;
    const r=await post('/modes');if(!r.ok)throw Error('Game host unavailable');
    sizes=(await r.text()).split(',').filter(s=>/^\d{3,4}x\d{3,4}$/.test(s));resolution.length=1;
    for(const mode of sizes)resolution.add(new Option(mode.replace('x',' × '),mode));
    resolution.disabled=!sizes.length;resolution.value='auto';quality.value='720p';
    await resize(false);
    controls();
    heartbeat=setInterval(async()=>{if(!active)return;try{const h=await post('/heartbeat');if(h.status===409||h.status===403){end();say('Seat expired. Rejoin with your private invitation.');}}catch{say('Reconnecting to the game…');}},4000);
    player.url=gateway+'/media';
    player.quality=quality.value;
    player.start();
  }catch(e){
    if(active){await post('/leave').catch(()=>{});end();}
    else {player?.stop();player=undefined;el('join').disabled=!invited;}
    say(e.message||'Could not reach the host');
  }
};
el('leave').onclick=async()=>{end();try{await post('/leave');}finally{say('Seat released');refreshTimes();}};
setInterval(()=>{if(active&&!document.hidden)refreshTimes();},20000);
quality.onchange=()=>player?.setQuality(quality.value);
resolution.onchange=()=>{resize(true).catch(e=>say(e.message));};
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(resolution.value==='auto')resize(true).catch(e=>say(e.message));},500);});
function soundLabel(){
  const enable=(player?.muted??video.muted)||(video.paused&&!player?.directSound);
  icon('sound',enable?'Enable game sound':'Mute game',enable?'muted':'volume');
}
el('sound').onclick=el('play-sound').onclick=async event=>{
  try{
    if(!player)return;
    if((video.paused&&!player.directSound)||event.currentTarget===el('play-sound')){
      player.setMuted(false);player.prepareSound();await video.play();
    }else player.setMuted(!player.muted);
    el('play-sound').hidden=true;
  }catch{say('Tap Enable sound to resume playback.');el('play-sound').hidden=false;}
  soundLabel();
};
video.onplaying=soundLabel;
video.onresize=()=>{if(video.videoWidth)el('dimensions').textContent=video.videoWidth+' × '+video.videoHeight;};
el('fullscreen').hidden=!document.fullscreenEnabled;
el('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.addEventListener('fullscreenchange',()=>icon('fullscreen',document.fullscreenElement?'Exit full screen':'Full screen',document.fullscreenElement?'collapse':'expand'));
