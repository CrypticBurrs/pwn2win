"use strict";
const crypto = require('node:crypto');
const OWNER = 'cory@darkcode.ai';
const TTL = 5 * 60_000;
function failure(status, code, retryAfter) {
  return Object.assign(new Error(code), {status, code, ...(retryAfter ? {retryAfter} : {})});
}
function binding({sessionId, inviteId, handle}) {
  if (typeof sessionId !== 'string' || !/^[a-f0-9-]{36}$/.test(sessionId) ||
      typeof inviteId !== 'string' || !inviteId || inviteId.length > 128 ||
      typeof handle !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 _.-]{1,23}$/.test(handle))
    throw failure(400, 'Invalid seat request');
  return JSON.stringify([sessionId, inviteId, handle]);
}
function createSeatCodeService({sendMail, now = Date.now}) {
  if (typeof sendMail !== 'function') throw new TypeError('sendMail required');
  const challenges = new Map(), sessions = new Map();
  let sent = [];
  function prune(time) {
    for (const [id, c] of challenges) if (c.expiresAt <= time) challenges.delete(id);
    for (const [id, s] of sessions) if (s.started <= time - 3600_000) sessions.delete(id);
    sent = sent.filter(t => t > time - 3600_000);
  }
  return {
    async issue(input) {
      const bound = binding(input), time = now();
      prune(time);
      const sessionKey = JSON.stringify([input.sessionId, input.inviteId]);
      const s = sessions.get(sessionKey) || {started: time, last: -Infinity, count: 0};
      if (time - s.last < 60_000) throw failure(429, 'Please wait before requesting another code', Math.ceil((60_000 - time + s.last) / 1000));
      if (s.count >= 5 || sent.length >= 20) throw failure(429, 'Code request limit reached', 3600);
      // Reserve limits before awaiting SMTP so concurrent requests cannot bypass them.
      s.last = time; s.count++; sessions.set(sessionKey, s); sent.push(time);
      for (const [id, c] of challenges) if (c.sessionKey === sessionKey) challenges.delete(id);
      const challengeId = crypto.randomBytes(24).toString('base64url');
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const expiresAt = time + TTL;
      const digest = crypto.createHash('sha256').update(challengeId + code).digest();
      const challenge = {bound, sessionKey, digest, expiresAt, attempts: 0, ready: false};
      challenges.set(challengeId, challenge);
      try {
        await sendMail({to: OWNER, subject: 'pwn2win seat code', text: `Handle: ${input.handle}\nCode: ${code}\nExpires: ${new Date(expiresAt).toISOString()}`});
      } catch {
        challenges.delete(challengeId);
        throw failure(503, 'Code delivery unavailable');
      }
      challenge.ready = true;
      return {challengeId, expiresAt, retryAfter: 60};
    },
    verify(input) {
      const bound = binding(input), time = now();
      prune(time);
      const c = challenges.get(input.challengeId);
      if (!c || !c.ready || c.bound !== bound) throw failure(403, 'Invalid or expired code');
      c.attempts++;
      const supplied = typeof input.code === 'string' && /^\d{6}$/.test(input.code) ? input.code : '';
      const matches = supplied && crypto.timingSafeEqual(c.digest, crypto.createHash('sha256').update(input.challengeId + supplied).digest());
      if (matches || c.attempts >= 5) challenges.delete(input.challengeId);
      if (!matches) throw failure(403, 'Invalid or expired code');
      return {ok: true};
    }
  };
}
module.exports = {createSeatCodeService};
