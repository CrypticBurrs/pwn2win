const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {dimensions,encoderArgs} = require('./stream.cjs');
assert.deepEqual(dimensions(2560,1600,'720p'),{width:1152,height:720});
assert.deepEqual(dimensions(2560,1600,'native'),{width:2560,height:1600});
for (const args of [[2560,1600,'../../desktop'],[9000,9000,'native'],[1280,720,'toString']]) assert.throws(()=>dimensions(...args));
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'kt-media-check-'));
try {
  const output = path.join(dir,'sample.mp4');
  const args = encoderArgs(640,360,'unused');
  const codecArgs = args.slice(args.indexOf('-map'),-1);
  const result = spawnSync(process.argv[2] || 'ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=640x360:rate=30','-f','lavfi','-i','sine=frequency=1000:sample_rate=48000','-t','2',...codecArgs,output],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const probe = spawnSync(process.argv[3] || 'ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,sample_rate','-of','json',output],{encoding:'utf8'});
  assert.equal(probe.status,0,probe.stderr);
  const streams = JSON.parse(probe.stdout).streams;
  assert.equal(streams[0].codec_name,'h264');assert.equal(streams[0].width,640);assert.equal(streams[1].codec_name,'aac');
  const file=fs.readFileSync(output);
  assert.ok(file.includes(Buffer.from('moof')));assert.ok(file.includes(Buffer.from('avcC')));
  console.log('PASS: dimensions reject invalid input; encoded H.264 + AAC fragmented MP4 decodes');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
