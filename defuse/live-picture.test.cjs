// Run: NODE_PATH=<directory containing playwright> node defuse/live-picture.test.cjs <fMP4>
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const http=require('node:http');
(async()=>{
 const server=http.createServer((req,res)=>res.end('<!doctype html><title>decoder test</title>'));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.setContent('<div style="position:relative"><video id="screen" style="width:640px;height:360px;transform:scale(2);transform-origin:20% 30%"></video></div>');
  await page.addScriptTag({path:__dirname+'/live-picture.js'});
  const supported=await page.evaluate(()=>!!window.VideoDecoder);assert(supported,'WebCodecs available');
  await page.evaluate(()=>{window.picture=new LivePicture(document.querySelector('video'));window.audioSamples=0;picture.onAudio=()=>audioSamples++;});
  const bytes=fs.readFileSync(process.argv[2]);let p=0,frames=0;
  while(p+8<=bytes.length && frames<12) {
   const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);
   if(n<8 || p+n>bytes.length)break;
   // Exercise fragmented network delivery, including split box headers.
   for(const chunk of [bytes.subarray(p,p+3),bytes.subarray(p+3,p+n)]) {
    await page.evaluate(a=>picture.push(new Uint8Array(a).buffer),Array.from(chunk));
   }
   p+=n;
   if(type==='mdat') {await page.waitForTimeout(110);frames=await page.evaluate(()=>picture.frames);}
   assert.equal(await page.evaluate(()=>picture.stopped),false,'supported stream remains direct');
  }
  const state=await page.evaluate(()=>({frames:picture.frames,audioSamples,active:picture.active,pointer:getComputedStyle(picture.canvas).pointerEvents,transform:picture.canvas.style.transform,origin:picture.canvas.style.transformOrigin}));
  assert(state.frames>=12);assert(state.audioSamples>0);assert.equal(state.pointer,'none');assert.equal(state.transform,'matrix(2, 0, 0, 2, 0, 0)');
  console.log('real fMP4 decoded:',JSON.stringify(state));
  await page.waitForTimeout(1300);
  assert(await page.evaluate(()=>picture.stopped && !document.querySelector('.live-picture')));console.log('stalled frames: native fallback, overlay removed');
  await page.evaluate(()=>{window.picture=new LivePicture(document.querySelector('video'));picture.push(new Uint8Array(8).buffer);});
  assert(await page.evaluate(()=>picture.stopped && !document.querySelector('.live-picture')));console.log('malformed box: native fallback, overlay removed');
  await page.evaluate(()=>{window.VideoDecoder=undefined;window.picture=new LivePicture(document.querySelector('video'));});
  assert(await page.evaluate(()=>picture.stopped));console.log('unsupported WebCodecs: native fallback');
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
