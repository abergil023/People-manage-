'use strict';
// Terminal questions. Passwords are read key by key in raw mode and echoed only as '*',
// so no character of them is ever printed (readline redraws could leak the first letters).
const readline = require('node:readline');

function askVisible(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, a => { rl.close(); resolve(a.trim()); });
  });
}

function askHidden(question) {
  const stdin = process.stdin;
  if (!stdin.isTTY) return askVisible(question); // piped input: nothing to hide on screen
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const done = () => { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); process.stdout.write('\n'); };
    function onData(chunk) {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { done(); resolve(value.trim()); return; }
        if (ch === '\u0003') { done(); reject(new Error('בוטל')); return; } // Ctrl+C
        if (ch === '\u0008' || ch === '\u007f') { if (value) { value = value.slice(0, -1); process.stdout.write('\b \b'); } continue; }
        if (ch < ' ') continue; // other control keys
        value += ch;
        process.stdout.write('*');
      }
    }
    stdin.on('data', onData);
  });
}

function ask(question, { hidden = false } = {}) {
  return hidden ? askHidden(question) : askVisible(question);
}

async function yes(question) {
  const a = await ask(question + ' (כ/ל) ');
  return /^(כ|כן|y|yes)$/i.test(a);
}

module.exports = { ask, yes };
