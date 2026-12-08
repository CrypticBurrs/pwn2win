'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const {spawn} = require('node:child_process');
const {WebSocketServer,createWebSocketStream} = require('ws');
const {createMediaStream} = require('./media/stream.cjs');

const [pid, executable, inviteFile, keepInvite] = process.argv.slice(2);
const origin = 'https://pwn2win.com';
const prefix = origin+'/defuse/#';
const previous = keepInvite==='keep' && fs.existsSync(inviteFile) ? fs.readFileSync(inviteFile,'utf8').trim() : '';
const key = previous.startsWith(prefix) && /^[\w-]{43}$/.test(previous.slice(prefix.length)) ? previous.slice(prefix.length) : crypto.randomBytes(32).toString('base64url');
const child = spawn(path.join(__dirname,'GameWindow.exe'),[pid,executable],{windowsHide:true,stdio:['pipe','pipe','ignore']});
const media=createMediaStream({ffmpegPath:path.join(__dirname,'media','ffmpeg.exe'),audioPath:path.join(__dirname,'audio','bin','process-audio.exe'),capturePath:path.join(__dirname,'media','WindowFrames.exe')});
const waiting=[];
readline.createInterface({input:child.stdout}).on('line',line=>waiting.shift()?.(line));
child.on('exit',()=>{media.stop();process.exit(1);});
function command(line){
  if(waiting.length>=16)return Promise.resolve('busy');
  return new Promise(resolve=>{waiting.push(resolve);child.stdin.write(line+'\n');});
}
let guest='',lastSeen=0,socket;
const timeout=20000;
function leave(){
  guest='';socket?.close();socket=undefined;media.stop();
  return command('restore');
}
setInterval(()=>{if(guest && Date.now()-lastSeen>timeout)leave();},2000).unref();
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store, no-transform');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const send=(n,data='')=>{res.writeHead(n,{'Content-Type':'text/plain'});res.end(data);};
  if(req.headers.origin && req.headers.origin!==origin)return send(403);
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Expose-Headers','X-Video-Width,X-Video-Height,X-Video-FPS');
  if(req.method==='OPTIONS'){
    res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Authorization, X-Session');
    res.setHeader('Access-Control-Max-Age','600');return send(204);
  }
  if (req.url==='/' && req.method==='GET') return send(200,'pwn2win game gateway');
  if(req.headers.authorization!=='Bearer '+key)return send(403,'Private invitation required');
  const id=req.headers['x-session'];
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return send(400,'Invalid session');
  if(req.method==='POST' && req.url==='/join'){
    if(guest && guest!==id)return send(409,'Another defuser holds the seat');
    guest=id;lastSeen=Date.now();return send(200,'ok');
  }
  if(id!==guest)return send(409,'Seat expired');
  lastSeen=Date.now();
  try{
    if(req.method!=='POST')return send(405);
    if(req.url==='/heartbeat')return send(200,'ok');
    if(req.url==='/leave'){await leave();return send(200,'ok');}
    if(req.url==='/modes')return send(200,await command('modes'));
    const m=/^\/size\/(\d{3,4}x\d{3,4})$/.exec(req.url);
    if(m){const v=await command('size '+m[1]);return send(v==='ok'?200:409,v);}
    return send(404);
  }catch{if(!res.headersSent)send(503,'Game stream unavailable');else res.destroy();}
});
const wss=new WebSocketServer({noServer:true,maxPayload:256,perMessageDeflate:false});
server.on('upgrade',(req,stream,head)=>{
  if(!['/controls','/media'].includes(req.url)||req.headers.origin!==origin){stream.destroy();return;}
  wss.handleUpgrade(req,stream,head,ws=>wss.emit('connection',ws,req));
});
let focusCheckPending=false;
setInterval(async()=>{
  if(!media.status.active||focusCheckPending)return;
  focusCheckPending=true;
  try{const view=await command('view');if(view==='paused')media.stop();}finally{focusCheckPending=false;}
},400).unref();
function mediaConnection(ws,req){
  const deadline=setTimeout(()=>ws.close(1008),5000);
  ws.on('error',()=>{});
  ws.once('message',async(data,binary)=>{
    clearTimeout(deadline);
    let auth;
    try{auth=JSON.parse(data.toString());}catch{ws.close(1008);return;}
    if(binary||!guest||auth?.id!==guest||auth.key!==key||!['540p','720p','1080p','native'].includes(auth.quality)){ws.close(1008);return;}
    const view=await command('view');
    const rect=/^(\d+) (\d+)x(\d+)$/.exec(view);
    if(!rect||guest!==auth.id||ws.readyState!==1){ws.close(1013,'Game window paused');return;}
    lastSeen=Date.now();
    const output=createWebSocketStream(ws);
    output.on('error',()=>{});
    output.on('data',()=>ws.close(1008));
    output.headersSent=false;
    output.flushHeaders=()=>{};
    output.writeHead=(_,h)=>{
      if(ws.readyState!==1)return;
      output.headersSent=true;
      ws.send(JSON.stringify({width:+h['X-Video-Width'],height:+h['X-Video-Height'],fps:+h['X-Video-FPS']}));
    };
    try{await media.serve(req,output,{pid:Number(pid),exe:executable,hwnd:rect[1],width:+rect[2],height:+rect[3],quality:auth.quality});}catch{output.destroy();}
  });
  ws.once('close',()=>clearTimeout(deadline));
}
wss.on('connection',(ws,req)=>{
  if(req.url==='/media')return mediaConnection(ws,req);
  let authed=false;
  const deadline=setTimeout(()=>{if(!authed)ws.close(1008);},4000);
  ws.on('error',()=>{});
  ws.on('message',data=>{
    const line=data.toString();
    if(!authed){
      if(!guest||line!==key+' '+guest){ws.close(1008);return;}
      socket?.close();socket=ws;authed=true;clearTimeout(deadline);ws.send('ready');return;
    }
    if(ws!==socket||!guest){ws.close(1008);return;}
    lastSeen=Date.now();
    if(line==='ping'){ws.send('pong');return;}
    const m=/^pointer (\d{1,5}) (\d{1,5}) ([0-3])$/.exec(line);
    if(!m||+m[1]>10000||+m[2]>10000){ws.close(1008);return;}
    command(line).then(v=>{if(v!=='ok' && ws.readyState===1)ws.send(v);});
  });
  ws.on('close',()=>{clearTimeout(deadline);if(ws===socket){socket=undefined;command('release');}});
});
server.listen(Number(process.env.DEFUSER_PORT)||41983,'127.0.0.1',()=>fs.writeFileSync(inviteFile,prefix+key));
