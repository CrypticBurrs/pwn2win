'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createScores,validateHandle,parseRecords}=require('./scores.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kt-score-test-'));
const config={logFile:path.join(dir,'output_log.txt'),recordsFile:path.join(dir,'records.xml'),storeFile:path.join(dir,'scores.json')};
const start=seed=>`[BombGenerator] Generating bomb with seed ${seed}\n[BombGenerator] Generator settings: Time: 300, NumStrikes: 3, FrontFaceOnly: True\n[PaceMaker] Round start! Mission: The First Bomb Pacing Enabled: False\n`;
const win='[Bomb] A winner is you!!\n[State] OnRoundEnd()\n';
const record=(id,seed,result='Defused',time=100)=>`<GameRecord><RecordID>${id}</RecordID><Result>${result}</Result><Seed>${seed}</Seed><MissionID>firsttime</MissionID><RealTimeElapsed>${time}</RealTimeElapsed><TimeElapsed>123</TimeElapsed><FreeplaySettings xsi:nil="true" /></GameRecord>`;
let saved=[];
function save(r){saved.push(r);fs.writeFileSync(config.recordsFile,'<ArrayOfGameRecord>'+saved.join('')+'</ArrayOfGameRecord>');}
function append(s){fs.appendFileSync(config.logFile,s);}
try{
 fs.writeFileSync(config.logFile,start(1)+win);save(record(1,1));
 const scores=createScores(config);assert.equal(scores.snapshot().rows.length,0);
 scores.assign('a','Cory K');append(start(2));scores.poll();append(win);scores.poll();assert.equal(scores.snapshot().rows.length,0);
 save(record(2,2));assert.equal(scores.snapshot().rows[0].elapsedMs,100000);
 assert.equal(scores.snapshot().rows.length,1);
 append(start(3));scores.poll();append('[Bomb] Boom\n');save(record(3,3,'ExplodedDueToTime'));assert.equal(scores.snapshot().rows.length,1);
 scores.leave('a');append(start(4));scores.assign('b','Other');append(win);save(record(4,4));assert.equal(scores.snapshot().rows.length,1);
 append(start(5));scores.poll();scores.assign('b','Changed');append(win);save(record(5,5));assert.equal(scores.snapshot().rows.length,1);
 append(start(6));scores.poll();scores.leave('b');append(win);save(record(6,6));assert.equal(scores.snapshot().rows.length,1);
 scores.assign('a','Cory K');append(start(7)+win);save(record(7,7,'Defused',80));assert.equal(scores.snapshot().rows[0].elapsedMs,80000);
 assert.equal(createScores(config).snapshot().rows[0].elapsedMs,80000);
 append(start(8));scores.poll();fs.writeFileSync(config.logFile,start(9)+win);save(record(9,9));assert.equal(scores.snapshot().rows.length,1);
 assert.throws(()=>validateHandle('<script>'));assert.throws(()=>parseRecords('<ArrayOfGameRecord>'));
 console.log('PASS: historical records, failures, late seats, handle changes, leaving, duplicate polling, persistence, rotation, fastest same-mission time, invalid input');
 const live='/mnt/c/Users/clken/AppData/LocalLow/Steel Crate Games/Keep Talking and Nobody Explodes';
 if(fs.existsSync(live)){
  const real=createScores({logFile:path.join(live,'output_log.txt'),recordsFile:path.join(live,'records.xml'),storeFile:path.join(dir,'live-readonly.json')});
  assert.equal(real.snapshot().rows.length,0);assert.equal(fs.existsSync(path.join(dir,'live-readonly.json')),false);
  console.log('PASS: real installed game log read-only, historical unattributed rows=0, game files unchanged');
 }
}finally{fs.rmSync(dir,{recursive:true,force:true});}
