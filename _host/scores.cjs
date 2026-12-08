'use strict';
const fs=require('node:fs');
const path=require('node:path');
function validateHandle(value){
  if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 _.-]{1,23}$/.test(value))throw new Error('Use 2-24 letters, numbers, spaces, underscores, dots or hyphens.');
  return value;
}
// Read only the game's XmlSerializer format. Reject entities and malformed/truncated saves.
function parseRecords(xml){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<\/ArrayOfGameRecord>\s*$/.test(xml))throw new Error('Incomplete records save');
  const field=(s,k)=>{const m=s.match(new RegExp('<'+k+'>([^<]*)</'+k+'>'));return m?.[1];};
  return [...xml.matchAll(/<GameRecord>([\s\S]*?)<\/GameRecord>/g)].map(([,s])=>({
    id:Number(field(s,'RecordID')),seed:Number(field(s,'Seed')),mission:field(s,'MissionID'),result:field(s,'Result'),
    elapsedMs:Math.round(Number(field(s,'RealTimeElapsed'))*1000),
    freeplay:/<FreeplaySettings(?:\s[^>]*)?>[\s\S]*?<\/FreeplaySettings>/.test(s)
  })).filter(r=>Number.isSafeInteger(r.id)&&r.id>0&&Number.isInteger(r.seed)&&/^[a-zA-Z0-9_-]{1,100}$/.test(r.mission||''));
}
function createScores({logFile,recordsFile,storeFile}){
  let state={version:1,rows:[]};
  if(fs.existsSync(storeFile)){
    state=JSON.parse(fs.readFileSync(storeFile,'utf8'));
    if(state.version!==1||!Array.isArray(state.rows))throw new Error('Invalid scoreboard store');
  }
  let seat=null,active=null,pending=[],previous='',healthy=false,error=null,logStamp='';
  const seenSeeds=new Set(),seenRecords=new Set(state.rows.map(r=>r.record));
  function persist(){
    fs.mkdirSync(path.dirname(storeFile),{recursive:true});
    fs.writeFileSync(storeFile+'.tmp',JSON.stringify(state),{mode:0o600});
    fs.renameSync(storeFile+'.tmp',storeFile);
  }
  function lines(text,historical){
    for(const line of text.split('\n')){
      let m=line.match(/^\[BombGenerator\] Generating bomb with seed (-?\d+)/);
      if(m){
        const seed=Number(m[1]);
        if(seenSeeds.has(seed))pending=pending.filter(p=>p.seed!==seed);
        active={seed,owner:!historical&&healthy&&!seenSeeds.has(seed)&&seat?{...seat}:null};
        seenSeeds.add(seed);continue;
      }
      m=line.match(/^\[BombGenerator\] Generator settings: Time: ([\d.]+), NumStrikes: (\d+), FrontFaceOnly: (True|False)/);
      if(m&&active){active.settings=m.slice(1).join('/');continue;}
      m=line.match(/^\[PaceMaker\] Round start! Mission: (.+) Pacing Enabled: (True|False)/);
      if(m&&active){active.mission=m[1];active.started=true;continue;}
      if(/^\[Bomb\] A winner is you!!/.test(line)&&active){
        if(active.owner&&active.started&&active.settings)pending.push(active);
        active=null;continue;
      }
      if(/^\[Bomb\] Boom|^\[State\] OnRoundEnd\(\)|^\[State\] Exit GameplayState/.test(line))active=null;
    }
  }
  function poll(){
    try{
      const stat=fs.statSync(logFile),stamp=[stat.ino,stat.size,stat.mtimeMs].join(':');
      const log=stamp===logStamp?previous:fs.readFileSync(logFile,'utf8');
      const complete=log.slice(0,log.lastIndexOf('\n')+1);
      logStamp=stamp;
      if(!complete.startsWith(previous)||!healthy){
        // Never reconnect an old/rotated game to a current browser seat.
        active=null;pending=[];seenSeeds.clear();lines(complete,true);
      }else lines(complete.slice(previous.length),false);
      previous=complete;healthy=true;
      let records=[];
      try{records=parseRecords(fs.readFileSync(recordsFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
      let changed=false;
      for(const r of records){
        const record=r.id+':'+r.seed+':'+r.mission;
        if(seenRecords.has(record))continue;
        const matches=pending.filter(p=>p.seed===r.seed);
        if(matches.length===1){
          const p=matches[0];pending=pending.filter(v=>v!==p);
          if(r.result==='Defused'&&!r.freeplay&&r.mission!=='freeplay'&&Number.isSafeInteger(r.elapsedMs)&&r.elapsedMs>0&&r.elapsedMs<=86400000){
            state.rows.push({record,mission:r.mission,label:p.mission,settings:p.settings,handle:p.owner.handle,elapsedMs:r.elapsedMs,completedAt:new Date().toISOString()});changed=true;
          }
        }
        seenRecords.add(record);
      }
      if(changed)persist();
      error=null;
    }catch(e){healthy=false;active=null;pending=[];error=e.code==='ENOENT'?'Game log unavailable':'Score source unavailable';}
  }
  poll();
  return {
    assign(session,handle){handle=validateHandle(handle);poll();if(seat?.session!==session||seat?.handle!==handle){if(active)active.owner=null;seat={session,handle};}return handle;},
    leave(session){poll();if(seat?.session===session){seat=null;if(active)active.owner=null;}},
    poll,
    snapshot(){poll();const best=new Map();for(const r of state.rows){const key=JSON.stringify([r.mission,r.settings,r.handle.toLowerCase()]);if(!best.has(key)||best.get(key).elapsedMs>r.elapsedMs)best.set(key,r);}return {rows:[...best.values()].sort((a,b)=>a.mission.localeCompare(b.mission)||a.elapsedMs-b.elapsedMs).map(({record,...r})=>r),error};}
  };
}
module.exports={createScores,validateHandle,parseRecords};
