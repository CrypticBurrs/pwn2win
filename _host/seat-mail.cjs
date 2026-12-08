"use strict";
const {spawn} = require('node:child_process');
const path = require('node:path');
function sendSeatMail(payload) {
  return new Promise((resolve, reject) => {
    const windows = process.platform === 'win32';
    // WSL reads this script on the same Windows drive; credentials remain in WSL.
    const local = path.join(__dirname, 'seat-mail.py');
    const script = windows ? local.replace(/^([A-Za-z]):/, (_, drive) => '/mnt/' + drive.toLowerCase()).replaceAll('\\', '/') : local;
    const args = windows ? ['-d', process.env.DEFUSER_WSL_DISTRO || 'Ubuntu-24.04', '-u', 'hakcer', '-e', 'python3', script] : [script];
    const child = spawn(windows ? 'wsl.exe' : 'python3', args, {windowsHide: true, stdio: ['pipe', 'ignore', 'ignore']});
    const timer = setTimeout(() => {child.kill(); reject(new Error('Owner mail transport unavailable'));}, 45_000);
    child.on('error', () => {clearTimeout(timer); reject(new Error('Owner mail transport unavailable'));});
    child.on('exit', code => {clearTimeout(timer); code === 0 ? resolve() : reject(new Error('Owner mail transport unavailable'));});
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}
module.exports = {sendSeatMail};
