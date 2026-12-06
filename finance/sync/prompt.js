'use strict';
// Terminal questions, with hidden input for passwords.
const readline = require('node:readline');

function ask(question, { hidden = false } = {}) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = s => { if (s.includes(question)) rl.output.write(s); else if (!/\r|\n/.test(s)) rl.output.write('*'); else rl.output.write(s); };
    }
    rl.question(question, a => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

async function yes(question) {
  const a = await ask(question + ' (כ/ל) ');
  return /^(כ|כן|y|yes)$/i.test(a);
}

module.exports = { ask, yes };
