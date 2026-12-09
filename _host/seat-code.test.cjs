'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createSeatCodeService} = require('./seat-code.cjs');

test('seat claim consumes the current code and release publishes a different code', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seat-test-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const file = path.join(dir, 'invitation.json');
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const seats = createSeatCodeService(file, 'test-invite');
  seats.open();
  const first = read();
  assert.match(first.code, /^\d{6}$/);
  seats.claim(first.code);
  assert.deepEqual(read(), {url:first.url,code:null});
  seats.open();
  assert.notEqual(read().code, first.code);
  for(let i=0;i<10;i++)assert.throws(()=>seats.claim(first.code), {status:403});
  assert.throws(()=>seats.claim(first.code), {status:429});
});
