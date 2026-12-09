'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');

function createSeatCodeService(file, url) {
  let activeCode;
  let lastCode;
  let failures = [];
  function publish(code) {
    fs.writeFileSync(file + '.tmp', JSON.stringify({url, code}), {mode: 0o600});
    fs.renameSync(file + '.tmp', file);
    activeCode = code;
  }
  function open() {
    let code;
    do {
      code = String(crypto.randomInt(1_000_000)).padStart(6, '0');
    } while (code === lastCode);
    publish(code);
    lastCode = code;
    failures = [];
  }
  function claim(code) {
    const now = Date.now();
    failures = failures.filter(t => now - t < 60_000);
    if (failures.length >= 10)
      throw Object.assign(Error('Too many attempts. Try again in a minute.'), {status: 429, retryAfter: 60});
    if (!activeCode || typeof code !== 'string' || !/^[0-9]{6}$/.test(code) ||
        !crypto.timingSafeEqual(Buffer.from(activeCode), Buffer.from(code))) {
      failures.push(now);
      throw Object.assign(Error('Incorrect seat code. Ask the host for the current invitation.'), {status: 403});
    }
    publish(null);
  }
  return {open, claim};
}
module.exports = {createSeatCodeService};
