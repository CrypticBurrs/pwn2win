'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const {spawn} = require('node:child_process');
const [pid, executable, publicOrigin, inviteFile] = process.argv.slice(2);
const key = crypto.randomBytes(32).toString('base64url');
const origin = new URL(publicOrigin).origin;
const page = fs.readFileSync(path.join(__dirname, 'guest.html'));
const child = spawn(path.join(__dirname, 'GameWindow.exe'), [pid, executable], {windowsHide:true,stdio:['pipe','pipe','ignore']});
const waiting = [];
readline.createInterface({input:child.stdout}).on('line', line => waiting.shift()?.(line));
child.on('exit', () => process.exit(1));
function command(line) {
  if (waiting.length >= 8) return Promise.resolve('busy');
  return new Promise(resolve => { waiting.push(resolve); child.stdin.write(line+'\n'); });
}
let guest = '', lastSeen = 0;
const sessionTimeout = 15000;
setInterval(()=>{if(guest && Date.now()-lastSeen>=sessionTimeout){guest='';command('restore');}},2000).unref();
const server = http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  function send(status,data,type='text/plain') {res.writeHead(status,{'Content-Type':type});res.end(data);}
  if (req.method==='GET' && req.url==='/') return send(200,page,'text/html; charset=utf-8');
  const auth = req.headers.authorization;
  if (auth!=='Bearer '+key || (req.headers.origin && req.headers.origin!==origin)) return send(403,'Private invitation required');
  const id=req.headers['x-session'];
  if (typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id)) return send(400,'Invalid session');
  if (req.method!=='POST') return send(405,'');
  if (guest && id!==guest && Date.now()-lastSeen<sessionTimeout) return send(409,'Defuser seat occupied');
  if (id!==guest) {guest=id; lastSeen=Date.now(); await command('release');}
  lastSeen=Date.now();
  if (req.url==='/frame') {
    const frame=await command('frame');
    if(frame.length<20) return send(503,'Game window paused');
    return send(200,Buffer.from(frame,'base64'),'image/jpeg');
  }
  if (req.url==='/leave') {guest='';await command('restore');return send(200,'ok');}
  if (req.url==='/modes') return send(200, await command('modes'));
  const mode=/^\/size\/(\d{3,4}x\d{3,4})$/.exec(req.url);
  if(mode) {
    const result=await command('size '+mode[1]);
    return send(result==='ok'?200:409,result);
  }
  const match=/^\/pointer\/(\d{1,5})\/(\d{1,5})\/([0-3])$/.exec(req.url);
  if (!match || Number(match[1])>10000 || Number(match[2])>10000) return send(400,'Invalid control');
  const result=await command('pointer '+match.slice(1).join(' '));
  send(result==='ok'?200:503,result);
});
server.listen(41983,'127.0.0.1',()=>fs.writeFileSync(inviteFile,'https://pwn2win.com/defuse/#'+key));
