'use strict';
const el=id=>document.getElementById(id);
const video=el('screen'), statusText=el('status'), resolution=el('resolution'), quality=el('quality');
const key=location.hash.slice(1)||sessionStorage.getItem('invite');
if(location.hash){sessionStorage.setItem('invite',key);history.replaceState(null,'',location.pathname);}
const headers={Authorization:'Bearer '+key,'X-Session':crypto.randomUUID()};
let gateway='',active=false,ws,player,heartbeat,retryControl,resizeTimer;
let sizes=[],applied='',rightMode=false,buttons=0,pos=null,moveFrame=0,changing=false,changeQueued=false;
const post=(route,data)=>fetch(gateway+route,{method:'POST',headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',redirect:'error'});
const invited=/^[\w-]{43}$/.test(key||'');
let challenge='', challengeExpiry=0, scoreRows=[];
async function getGateway(){
  if(gateway)return;
  const response=await fetch('endpoint.json',{cache:'no-store',redirect:'error'});
  const endpoint=new URL((await response.json()).origin);
  if(endpoint.protocol!=='https:'||!(/^[a-z0-9-]+\.trycloudflare\.com$/.test(endpoint.hostname)||endpoint.hostname==='defuse.hakc.dev'))throw Error('Invalid event endpoint');
  gateway=endpoint.origin;
}
function icon(id,label,symbol){
  const button=el(id);button.title=label;button.setAttribute('aria-label',label);
  button.querySelector('use').setAttribute('href','#'+symbol);
}
function resetCode(){
  challenge='';challengeExpiry=0;el('code-row').hidden=true;el('seat-code').required=false;
  el('seat-code').value='';el('handle').readOnly=false;el('join').querySelector('span').textContent='Request seat code';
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
el('edit-request').onclick=()=>{resetCode();say('Standby');el('handle').focus();};

const say=text=>{statusText.textContent=text;};
if(!invited){
  el('admission').hidden=true;
  document.querySelector('.seat-info').textContent='Open the private defuser link from your host to enter your handle and request a seat code.';
  el('join').disabled=true;say('Ask the host for your private invitation.');
  el('help').innerHTML='Experts can find the manual on <a href="/">pwn2win.com</a>.';
}
function targetSize(){
  if(resolution.value!=='auto')return resolution.value;
  const dpr=Math.min(devicePixelRatio||1,2), w=Math.max(1,el('stage').clientWidth)*dpr,h=Math.max(1,el('stage').clientHeight)*dpr;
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
  resetCode();el('role').textContent='Defuser';el('join').disabled=!invited;el('leave').disabled=true;el('sound').disabled=true;el('dimensions').textContent='';
}
el('admission').onsubmit=async event=>{
  event.preventDefault();if(!invited||active||el('join').disabled)return;
  const handle=el('handle').value.trim();
  if(!handle){el('handle').focus();return;}
  el('join').disabled=true;
  try{
    await getGateway();
    if(challenge && Date.now()>=challengeExpiry)resetCode();
    if(!challenge){
      say('Requesting a code…');
      const r=await post('/seat-code',{handle});
      if(!r.ok)throw Error(await r.text()||'Could not request a seat code.');
      const result=await r.json();
      challenge=result.challengeId;challengeExpiry=result.expiresAt;
      el('handle').readOnly=true;el('code-row').hidden=false;el('seat-code').required=true;
      el('join').querySelector('span').textContent='Join with sound';
      say('Ask the host for the code sent for '+handle+'.');
      el('join').disabled=false;el('seat-code').focus();return;
    }
    say('Checking seat code…');
    const joined=await post('/join',{handle,challengeId:challenge,code:el('seat-code').value});
    if(!joined.ok){
      if([404,410,429].includes(joined.status))resetCode();
      throw Error(await joined.text()||'Could not verify the code.');
    }
    localStorage.setItem('defuser-handle',handle);el('seat-code').value='';
    active=true;el('role').textContent='Defuser · '+handle;refreshTimes();el('leave').disabled=false;el('sound').disabled=false;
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
  }catch(e){
    if(active){await post('/leave').catch(()=>{});end();}
    else el('join').disabled=!invited;
    say(e.message||'Could not reach the host');
  }
};
el('leave').onclick=async()=>{end();try{await post('/leave');}finally{say('Seat released');refreshTimes();}};
setInterval(()=>{if(active&&!document.hidden)refreshTimes();},20000);
quality.onchange=()=>player?.setQuality(quality.value);
resolution.onchange=()=>{localStorage.setItem('kt-resolution',resolution.value);resize(true).catch(e=>say(e.message));};
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(resolution.value==='auto')resize(true).catch(e=>say(e.message));},500);});
function soundLabel(){
  const enable=video.muted||video.paused;
  icon('sound',enable?'Enable game sound':'Mute game',enable?'muted':'volume');
}
el('sound').onclick=async()=>{if(video.paused){video.muted=false;await video.play();}else video.muted=!video.muted;soundLabel();};
video.onplaying=soundLabel;
video.onresize=()=>{if(video.videoWidth)el('dimensions').textContent=video.videoWidth+' × '+video.videoHeight;};
const defaultHelp=el('help').textContent;
el('right').onchange=()=>{
  release();rightMode=el('right').checked;
  if(invited)el('help').textContent=rightMode?'Drag with one finger or the left mouse button to rotate. Turn this off to press buttons again.':defaultHelp;
};
el('fullscreen').hidden=!document.fullscreenEnabled;
el('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.addEventListener('fullscreenchange',()=>icon('fullscreen',document.fullscreenElement?'Exit full screen':'Full screen',document.fullscreenElement?'collapse':'expand'));
