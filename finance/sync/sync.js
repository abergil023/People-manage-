'use strict';
// npm run sync [-- --months 6] [-- --show]
// Reads transactions (read-only) from every saved account and writes one file to upload to the app.
const fs = require('node:fs');
const path = require('node:path');
const { ask } = require('./prompt');
const { readVault } = require('./crypto');
const { scraperResultToImport, buildImportFile } = require('./normalize');
const { findChrome } = require('./browser');

const VAULT = path.join(__dirname, 'credentials.enc');
const STATE = path.join(__dirname, 'out', 'state.json');
const OUT = path.join(__dirname, 'out');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };

async function main() {
  if (!fs.existsSync(VAULT)) { console.error('אין פרטי התחברות. הריצו קודם: npm run setup'); process.exit(1); }
  let createScraper;
  try { ({ createScraper } = require('israeli-bank-scrapers')); }
  catch { console.error('הספרייה לא מותקנת. הריצו: npm install'); process.exit(1); }

  const vault = readVault(VAULT, await ask('סיסמת־אב: ', { hidden: true }));
  fs.mkdirSync(OUT, { recursive: true });
  const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
  const months = +arg('months', 6);
  const show = !!arg('show', false);
  const full = !!arg('full', false);
  const chrome = findChrome();
  if (chrome) console.log('דפדפן: ' + chrome);
  if (full) console.log('מושך מחדש את כל התקופה (' + months + ' חודשים).');

  const parts = [];
  const failures = [];
  for (const acc of vault.accounts) {
    const key = acc.provider + ':' + acc.label;
    // overlap the last sync by 10 days so late-posted rows are caught; the app drops duplicates
    const start = state[key] && !full ? new Date(Date.parse(state[key]) - 10 * 864e5) : new Date(new Date().setMonth(new Date().getMonth() - months));
    process.stdout.write(`• ${acc.label}: מושך מ־${start.toLocaleDateString('he-IL')}... `);
    if (acc.provider === 'max') process.stdout.write('(אם בחלון של מקס מופיע "אני לא רובוט", סמנו אותו) ');
    const scraper = createScraper({
      companyId: acc.provider,
      startDate: start,
      combineInstallments: false,
      // Max shows an "I'm not a robot" check to hidden browsers, so its window is always visible
      showBrowser: show || acc.provider === 'max',
      futureMonthsToScrape: 1,
      defaultTimeout: 60000,
      verbose: false,
      ...(chrome ? { executablePath: chrome } : {}),
    });
    try {
      const res = await scraper.scrape(acc.credentials);
      if (!res.success) throw new Error(`${res.errorType || ''} ${res.errorMessage || ''}`.trim());
      const p = scraperResultToImport(acc.provider, res, acc.label);
      parts.push(p);
      state[key] = new Date().toISOString();
      console.log(`${p.transactions.length} תנועות ✓`);
    } catch (e) {
      failures.push(acc.label);
      console.log('נכשל: ' + e.message);
      if (/CHANGE_PASSWORD/.test(e.message)) console.log('  האתר מבקש להחליף סיסמה. החליפו אותה באתר, ואז הריצו: npm run setup');
      if (/Could not find Chrome|Failed to launch/i.test(e.message)) { console.log('  לא נמצא דפדפן. התקינו Google Chrome רגיל מ־google.com/chrome והריצו שוב.'); break; }
      if (/TIMEOUT|TWO_FACTOR|OTP/i.test(e.message)) console.log('  נסו שוב עם חלון גלוי, כדי להקליד קוד SMS: npm run sync -- --show');
    }
  }

  if (!parts.length) { console.error('\nלא נמשכו נתונים.'); process.exit(1); }
  const d = new Date(), p2 = n => String(n).padStart(2, '0');
  const file = path.join(OUT, `finance-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.json`);
  fs.writeFileSync(file, JSON.stringify(buildImportFile(parts)), { mode: 0o600 });
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
  console.log(`\nנשמר: ${file}`);
  console.log('פתחו את האפליקציה ← "ייבוא" ← גררו את הקובץ.');
  if (failures.length) console.log('לא סונכרנו: ' + failures.join(', '));
}

main().catch(e => { console.error('שגיאה: ' + e.message); process.exit(1); });
