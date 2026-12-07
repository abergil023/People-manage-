'use strict';
// npm run pension                       – opens a browser at Har HaKesef / the providers' sites; you log in, the script collects the reports
// npm run pension -- --file report.xlsx --owner roni   – parse a report you already downloaded
const fs = require('node:fs');
const path = require('node:path');
const { ask } = require('./prompt');
const { xmlToAssets, tagNames } = require('./parsers/mislaka');
const { buildImportFile } = require('./normalize');
const L = require('../app/lib.js');
const { findChrome } = require('./browser');

const OUT = path.join(__dirname, 'out');
const DL = path.join(OUT, 'pension-downloads');
const CONFIG = path.join(__dirname, 'pension.config.json');
const DEFAULT_SITES = [
  { name: 'הר הכסף (משרד האוצר)', url: 'https://itur.mof.gov.il/' },
  { name: 'מגדל – אזור אישי', url: 'https://www.migdal.co.il/' },
];

const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] || true; };

function parseFile(file, owner) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.xml') {
    const xml = fs.readFileSync(file, 'utf8');
    if (arg('debug')) console.log('תגיות בקובץ:', tagNames(xml).join(' '));
    return xmlToAssets(xml, owner);
  }
  if (['.xlsx', '.xls', '.csv'].includes(ext)) {
    let XLSX;
    try { XLSX = require('xlsx'); } catch { return { assets: [], error: 'הספרייה xlsx לא מותקנת. הריצו: npm install' }; }
    const wb = XLSX.readFile(file, { cellDates: true });
    const all = [];
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      const r = L.rowsToAssets(rows, owner);
      all.push(...r.assets);
    }
    return { assets: all, error: all.length ? '' : 'לא זוהו בקובץ עמודות של יתרה וחברה מנהלת.' };
  }
  return { assets: [], error: `סוג קובץ ${ext} לא נתמך. נסו להוריד את הדוח כ־Excel או כ־XML. מקובץ PDF מזינים ידנית באפליקציה.` };
}

async function askOwner(file) {
  for (;;) {
    const a = await ask(`  של מי הקובץ ${path.basename(file)}? (ש = שליו, ר = רוני): `);
    if (/^ש/.test(a)) return 'shalev';
    if (/^ר/.test(a)) return 'roni';
  }
}

function save(assets) {
  if (!assets.length) { console.log('לא נאספו נתונים.'); return; }
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `pension-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(file, JSON.stringify(buildImportFile([{ assets }])), { mode: 0o600 });
  console.log(`\nנשמר: ${file}\nבאפליקציה: "ייבוא" ← גררו את הקובץ.`);
}

async function fromFile() {
  const file = arg('file');
  const owner = arg('owner') === 'roni' ? 'roni' : arg('owner') === 'shalev' ? 'shalev' : await askOwner(file);
  const r = parseFile(file, owner);
  if (r.error) console.log(r.error);
  r.assets.forEach(a => console.log(`  ${L.TYPE_LABEL[a.type]} | ${a.provider} | ${a.track} | ₪${a.balance}`));
  save(r.assets);
}

async function assisted() {
  let puppeteer;
  try { puppeteer = require('puppeteer'); } catch { console.error('הריצו קודם: npm install'); process.exit(1); }
  const sites = fs.existsSync(CONFIG) ? JSON.parse(fs.readFileSync(CONFIG, 'utf8')).sites : DEFAULT_SITES;
  fs.mkdirSync(DL, { recursive: true });
  const seen = new Set(fs.readdirSync(DL));

  const chrome = findChrome();
  const browser = await puppeteer.launch({ headless: false, defaultViewport: null, userDataDir: path.join(OUT, 'browser-profile'), ...(chrome ? { executablePath: chrome } : {}) });
  const pages = await browser.pages();
  for (let i = 0; i < sites.length; i++) {
    const page = i === 0 && pages[0] ? pages[0] : await browser.newPage();
    const cdp = await page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
    page.goto(sites[i].url).catch(() => {});
  }

  console.log('\nנפתח דפדפן עם האתרים:');
  sites.forEach(s => console.log(`  • ${s.name}: ${s.url}`));
  console.log(`
מה עושים:
  1. מתחברים בעצמכם (ת"ז + קוד SMS). את ההזדהות הממשלתית אסור ואי אפשר לעקוף.
  2. מורידים את דוח המוצרים או דוח המסלקה (עדיף Excel או XML).
  3. חוזרים לכאן ולוחצים Enter. הסקריפט יאסוף את הקובץ ויפענח אותו.
  4. אחר כך עושים את אותו הדבר עם הפרטים של רוני.
  כשמסיימים, מקלידים "סיום".
`);
  const assets = [];
  for (;;) {
    const a = await ask('Enter = לאסוף קבצים חדשים, "סיום" = לסיים: ');
    const fresh = fs.readdirSync(DL).filter(f => !seen.has(f) && !/\.(crdownload|tmp)$/.test(f));
    for (const f of fresh) {
      seen.add(f);
      const full = path.join(DL, f);
      const owner = await askOwner(full);
      const r = parseFile(full, owner);
      if (r.error) console.log('  ' + r.error);
      r.assets.forEach(x => console.log(`  ✓ ${L.TYPE_LABEL[x.type]} | ${x.provider} | ${x.track || '-'} | ₪${x.balance}`));
      assets.push(...r.assets);
    }
    if (!fresh.length && a !== 'סיום') console.log('  לא נמצאו קבצים חדשים בתיקיית ההורדות.');
    if (a === 'סיום') break;
  }
  await browser.close();
  save(assets);
}

(arg('file') ? fromFile() : assisted()).catch(e => { console.error('שגיאה: ' + e.message); process.exit(1); });
