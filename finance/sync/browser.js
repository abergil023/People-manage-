'use strict';
// Find a Chrome (or Edge) already installed on this computer, so the scrapers do not need
// puppeteer's own Chrome download (new npm versions block that install step, and antivirus
// sometimes removes the downloaded chrome.exe).
const fs = require('node:fs');
const path = require('node:path');

function candidates(env = process.env) {
  const list = [];
  const add = (base, ...rest) => { if (base) list.push(path.win32.join(base, ...rest)); };
  for (const base of [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]) add(base, 'Google', 'Chrome', 'Application', 'chrome.exe');
  for (const base of [env['ProgramFiles(x86)'], env.ProgramFiles]) add(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
  list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium');
  return list;
}

// returns a path, or undefined to let puppeteer use its own download
function findChrome(env = process.env, exists = p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) {
  if (env.PUPPETEER_EXECUTABLE_PATH) return env.PUPPETEER_EXECUTABLE_PATH;
  return candidates(env).find(exists);
}

module.exports = { findChrome, candidates };
