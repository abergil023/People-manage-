import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { encrypt, decrypt } = require('../sync/crypto.js');
const { scraperResultToImport, buildImportFile } = require('../sync/normalize.js');
const { xmlToAssets } = require('../sync/parsers/mislaka.js');
const L = require('../app/lib.js');

test('vault: round trip, wrong password and tampering fail', () => {
  const v = { accounts: [{ provider: 'max', label: 'מקס', credentials: { username: 'u', password: 'סוד' } }] };
  const box = encrypt(v, 'correct horse battery');
  assert.ok(!box.includes('סוד') && !box.includes('"u"'));
  assert.deepEqual(decrypt(box, 'correct horse battery'), v);
  assert.throws(() => decrypt(box, 'wrong password!'), /שגויה/);
  const j = JSON.parse(box); j.data = Buffer.from('x' + Buffer.from(j.data, 'base64').toString('binary'), 'binary').toString('base64');
  assert.throws(() => decrypt(JSON.stringify(j), 'correct horse battery'));
});

test('scraper result → import rows the app accepts', () => {
  const res = {
    success: true,
    accounts: [{
      accountNumber: '1234-5678', balance: 4200, balanceDate: '2026-12-01T00:00:00.000Z',
      txns: [
        { type: 'normal', date: '2026-11-03T22:00:00.000Z', processedDate: '2026-12-10T00:00:00.000Z', originalAmount: -254.9, originalCurrency: 'ILS', chargedAmount: -254.9, description: 'שופרסל דיל', status: 'completed', identifier: 991 },
        { type: 'installments', date: '2026-10-01T00:00:00.000Z', processedDate: '2026-12-10T00:00:00.000Z', originalAmount: -3600, originalCurrency: 'ILS', chargedAmount: -300, description: 'מחסני חשמל', status: 'completed', installments: { number: 3, total: 12 } },
        { type: 'normal', date: '2026-11-05T00:00:00.000Z', processedDate: '2026-12-10T00:00:00.000Z', originalAmount: -20, originalCurrency: 'USD', chargedAmount: -75, description: 'AMAZON', status: 'pending' },
        { type: 'normal', date: '2026-11-05T00:00:00.000Z', processedDate: '2026-12-10T00:00:00.000Z', originalAmount: 0, chargedAmount: 0, description: 'zero', status: 'completed' },
      ],
    }],
  };
  const p = scraperResultToImport('max', res, 'מקס של רוני');
  assert.equal(p.transactions.length, 3);
  assert.deepEqual(p.balances, [{ source: 'max', account: '5678', accountLabel: 'מקס של רוני', balance: 4200, date: '2026-12-01' }]);
  assert.ok(p.transactions.every(t => t.accountLabel === 'מקס של רוני'));
  assert.equal(p.transactions[1].installments, '3/12');
  assert.equal(p.transactions[2].pending, true);
  const file = buildImportFile([p]);
  assert.equal(file.kind, 'family-finance');
  const merged = L.mergeTransactions([], file.transactions).merged;
  assert.equal(merged.length, 3);
  assert.ok(merged.every(t => t.month === '2026-12'));
  assert.ok(merged.every(t => t.accountLabel === 'מקס של רוני'));
  assert.throws(() => scraperResultToImport('leumi', res));
});

test('bank rows use the transaction date as month', () => {
  const p = scraperResultToImport('mizrahi', { accounts: [{ accountNumber: '9', txns: [{ date: '2026-11-30T00:00:00.000Z', processedDate: '2026-12-02T00:00:00.000Z', chargedAmount: 9000, description: 'משכורת', status: 'completed' }] }] });
  assert.equal(L.normalizeTx(p.transactions[0]).month, '2026-11');
});

test('mislaka XML best-effort parse', () => {
  const xml = `<?xml version="1.0"?><Mimshak><HeshbonOPolisa>
    <SUG-MUTZAR>2</SUG-MUTZAR><SHEM-YATZRAN>מגדל מקפת</SHEM-YATZRAN><SHEM-TOCHNIT>מגדל מקפת אישית</SHEM-TOCHNIT>
    <SHEM-MASLUL-HASHKAA>מסלול לבני 50 ומטה</SHEM-MASLUL-HASHKAA><TOTAL-CHISACHON-MTZBR>85000.50</TOTAL-CHISACHON-MTZBR>
    <SHIUR-DMEI-NIHUL-TZVIRA>0.15</SHIUR-DMEI-NIHUL-TZVIRA><SHIUR-DMEI-NIHUL-HAFKADA>1.2</SHIUR-DMEI-NIHUL-HAFKADA>
    <TAARICH-ERECH-HATZVIROT>20260930</TAARICH-ERECH-HATZVIROT></HeshbonOPolisa>
    <HeshbonOPolisa><SUG-MUTZAR>4</SUG-MUTZAR><SHEM-YATZRAN>אלטשולר שחם</SHEM-YATZRAN><TOTAL-CHISACHON-MTZBR>30000</TOTAL-CHISACHON-MTZBR></HeshbonOPolisa></Mimshak>`;
  const { assets, error } = xmlToAssets(xml, 'roni');
  assert.equal(error, '');
  assert.equal(assets.length, 2);
  assert.equal(assets[0].type, 'pension');
  assert.equal(assets[0].feeBalance, 0.15);
  assert.equal(assets[0].asOf, '2026-09-30');
  assert.equal(assets[1].type, 'hishtalmut');
  assert.match(xmlToAssets('<x/>', 'roni').error, /לא זוהו/);
});

test('findChrome: user setting first, then installed Chrome, then Edge', () => {
  const { findChrome } = require('../sync/browser.js');
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' };
  const has = list => p => list.includes(p);
  assert.equal(findChrome(Object.assign({ PUPPETEER_EXECUTABLE_PATH: 'X:\\c.exe' }, env), has([])), 'X:\\c.exe');
  assert.equal(findChrome(env, has(['C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'])), 'C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe');
  assert.equal(findChrome(env, has(['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'])), 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
  assert.equal(findChrome(env, has(['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'])), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
  assert.equal(findChrome(env, has([])), undefined);
});
