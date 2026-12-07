import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../app/lib.js');

const tx = (o) => L.normalizeTx(Object.assign({ source: 'isracard', date: '2026-11-05', amount: -100, description: 'שופרסל דיל' }, o));
const prep = (list, rules) => L.markRecurring(L.applyCategories(L.mergeTransactions([], list).merged, rules));

test('categorize: defaults, word boundaries, sign and bank-only rules', () => {
  const c = (d, amount = -50, source = 'isracard') => L.categorize({ description: d, amount, source }, []);
  assert.equal(c('שופרסל דיל קרית ביאליק'), 'groceries');
  assert.equal(c('סופר-פארם הקריון'), 'health');
  assert.equal(c('הראל ביטוח רכב'), 'insurance');
  assert.equal(c('ביטוח לאומי', 1500, 'mizrahi'), 'income');
  assert.equal(c('ביט העברה', -200), 'transfers');
  assert.equal(c('HOTEL TEL AVIV'), 'other');            // "hot" must not match "hotel"
  assert.equal(c('HOT MOBILE'), 'bills');
  assert.equal(c('ישראכרט', -4200, 'mizrahi'), 'cardpay'); // card bill inside the bank account
  assert.equal(c('ישראכרט', -4200, 'isracard'), 'other');  // but not on the card itself
  assert.equal(c('משכורת משרד החינוך', 9000, 'mizrahi'), 'income');
  assert.equal(c('בלי שם', 300, 'mizrahi'), 'income');
  assert.equal(c('רמי לוי זיכוי', 80), 'groceries');      // card refund keeps its category
  assert.equal(c('בלי שם', 80), 'other');
});

test('user rules override defaults, ruleFromFix builds a merchant rule', () => {
  const t = { description: 'שופרסל דיל 123', amount: -80, source: 'max' };
  const r = L.ruleFromFix(t, 'kids');
  assert.equal(L.categorize(t, [r]), 'kids');
  assert.equal(L.categorize({ description: 'שופרסל דיל 999', amount: -10, source: 'max' }, [r]), 'kids');
});

test('merge: dedupe by id, keeps user edits, settles pending rows', () => {
  const a = tx({ identifier: '1', pending: true });
  let { merged, added } = L.mergeTransactions([], [a, a]);
  assert.equal(added, 1);
  merged = merged.map(t => Object.assign({}, t, { category: 'kids', manualCategory: true, note: 'מתנה' }));
  const r = L.mergeTransactions(merged, [Object.assign({}, a, { pending: false })]);
  assert.equal(r.updated, 1);
  assert.equal(r.merged[0].category, 'kids');
  assert.equal(r.merged[0].pending, false);
  assert.equal(L.mergeTransactions(r.merged, [a]).added, 0);
});

test('month summary: card payment in bank is not double counted, refunds reduce, savings separate', () => {
  const list = [
    { source: 'mizrahi', date: '2026-11-01', amount: 12000, description: 'משכורת' },
    { source: 'mizrahi', date: '2026-11-10', amount: -3000, description: 'ישראכרט' },
    { source: 'mizrahi', date: '2026-11-10', amount: -5200, description: 'משכנתא טפחות' },
    { source: 'mizrahi', date: '2026-11-11', amount: -1000, description: 'הפקדה לקופת גמל' },
    { source: 'isracard', date: '2026-11-03', amount: -2500, description: 'רמי לוי' },
    { source: 'isracard', date: '2026-11-04', amount: 500, description: 'רמי לוי זיכוי' },
  ];
  const txs = prep(list);
  const s = L.monthSummary(txs, '2026-11');
  assert.equal(s.income, 12000);
  assert.equal(s.expense, 5200 + 2000);
  assert.equal(s.saving, 1000);
  assert.equal(s.net, 12000 - 7200 - 1000);
  assert.equal(s.byCat.groceries, 2000);
  assert.equal(s.byCat.cardpay, undefined);
  assert.ok(Math.abs(s.savingsRate - (12000 - 7200) / 12000) < 1e-9);
});

test('card export month follows the charge date', () => {
  const t = L.normalizeTx({ source: 'max', date: '2026-10-28', processedDate: '2026-11-10', amount: -50, description: 'x' });
  assert.equal(t.month, '2026-11');
});

test('recurring detection and new-recurring insight', () => {
  const list = [];
  for (const m of ['07', '08', '09', '10', '11']) {
    list.push({ source: 'max', date: `2026-${m}-02`, amount: -55, description: 'NETFLIX.COM' });
    list.push({ source: 'mizrahi', date: `2026-${m}-01`, amount: 10000, description: 'משכורת' });
  }
  for (const m of ['09', '10', '11']) list.push({ source: 'max', date: `2026-${m}-15`, amount: -120, description: 'GYM PRO 77' });
  const txs = prep(list);
  assert.ok(txs.filter(t => /NETFLIX/.test(t.description)).every(t => t.recurring));
  const ins = L.flowInsights(txs, '2026-11', {}, {});
  assert.ok(ins.some(i => i.area === 'recurring' && /GYM/.test(i.title)));
  assert.ok(!ins.some(i => i.area === 'recurring' && /NETFLIX/.test(i.title)));
});

test('flow insights: budget, negative month, spike, unusual, duplicate, fx, emergency', () => {
  const list = [];
  for (const m of ['08', '09', '10']) {
    list.push({ source: 'mizrahi', date: `2026-${m}-01`, amount: 10000, description: 'משכורת' });
    list.push({ source: 'isracard', date: `2026-${m}-05`, amount: -500, description: 'וולט' });
    for (let d = 10; d < 16; d++) list.push({ source: 'isracard', date: `2026-${m}-${d}`, amount: -150, description: 'שופרסל ' + d });
  }
  list.push({ source: 'mizrahi', date: '2026-11-01', amount: 10000, description: 'משכורת' });
  list.push({ source: 'isracard', date: '2026-11-05', amount: -1400, description: 'וולט' });
  list.push({ source: 'isracard', date: '2026-11-06', amount: -9000, description: 'מחסני חשמל מקרר' });
  list.push({ source: 'isracard', date: '2026-11-07', amount: -320, description: 'רמי לוי' });
  list.push({ source: 'isracard', date: '2026-11-08', amount: -320, description: 'רמי לוי' });
  for (let i = 0; i < 3; i++) list.push({ source: 'max', date: `2026-11-1${i}`, amount: -100, description: 'AMAZON ' + i, originalCurrency: 'USD', originalAmount: -27 });
  list.push({ source: 'mizrahi', date: '2026-11-20', amount: -45, description: 'עמלת פעולה' });
  const txs = prep(list);
  const ins = L.flowInsights(txs, '2026-11', { dining: 800, groceries: 700 }, { liquidSavings: 5000 });
  const areas = ins.map(i => i.area);
  for (const a of ['budget', 'flow', 'spike', 'unusual', 'duplicate', 'fees', 'emergency']) assert.ok(areas.includes(a), 'missing ' + a);
  assert.ok(ins.some(i => i.area === 'budget' && i.level === 'bad' && /מסעדות/.test(i.title)));
  assert.ok(ins.some(i => i.area === 'budget' && i.level === 'warn' && /סופר/.test(i.title)));
  assert.equal(ins[0].level, 'bad'); // sorted: problems first
});

test('excel rows: max card export and mizrahi bank export', () => {
  const max = [
    ['כל המשתמשים (1)'],
    ['תאריך עסקה', 'שם בית העסק', 'קטגוריה', '4 ספרות אחרונות של כרטיס האשראי', 'סוג עסקה', 'סכום חיוב', 'מטבע חיוב', 'סכום עסקה מקורי', 'מטבע עסקה מקורי', 'תאריך חיוב', 'הערות'],
    ['03-11-2026', 'שופרסל דיל', 'מזון', '1234', 'רגילה', '254.90', '₪', '254.90', '₪', '10-12-2026', ''],
    ['04-11-2026', 'AMAZON', 'שונות', '1234', 'רגילה', '100', '₪', '27', 'USD', '10-12-2026', ''],
    ['', 'סה"כ', '', '', '', '354.90'],
  ];
  const r = L.rowsToTransactions(max, 'max');
  assert.equal(r.error, '');
  assert.equal(r.txs.length, 2);
  assert.equal(r.txs[0].amount, -254.9);
  assert.equal(r.txs[0].account, '1234');
  assert.equal(L.normalizeTx(r.txs[0]).month, '2026-12');
  const bank = [['תאריך', 'סוג תנועה', 'זכות', 'חובה', 'יתרה', 'אסמכתא'], ['01/11/26', 'משכורת', '9,800.00', '', '12,000', '55'], ['02/11/26', 'ישראכרט', '', '3,100.50', '8,899.5', '56']];
  const b = L.rowsToTransactions(bank, 'mizrahi');
  assert.deepEqual(b.txs.map(t => t.amount), [9800, -3100.5]);
  assert.equal(L.rowsToTransactions([['a', 'b']], 'max').txs.length, 0);
});

test('assets: table import and insights', () => {
  const rows = [
    ['סוג מוצר', 'שם החברה המנהלת', 'שם המוצר', 'מסלול השקעה', 'יתרה', 'הפקדה חודשית', 'דמי ניהול מצבירה', 'דמי ניהול מהפקדה', 'תאריך נכונות', 'תאריך הפקדה אחרונה', 'סטטוס'],
    ['קרן פנסיה מקיפה', 'מגדל', 'מגדל מקפת', 'מסלול לבני 50 ומטה', '85,000', '1,800', '0.5%', '2.0%', '30/09/2026', '15/11/2026', 'פעיל'],
    ['קרן פנסיה מקיפה', 'הראל', 'הראל פנסיה', 'מסלול כללי', '12,000', '0', '0.22', '1.5', '30/09/2026', '01/02/2023', 'לא פעיל'],
    ['קופת גמל', 'אלטשולר', 'גמל', 'מסלול אג"ח', '20,000', '0', '0.6', '0', '30/09/2026', '', 'פעיל'],
  ];
  const { assets, error } = L.rowsToAssets(rows, 'shalev');
  assert.equal(error, '');
  assert.equal(assets.length, 3);
  assert.equal(assets[0].type, 'pension');
  assert.equal(assets[2].type, 'gemel');
  assert.equal(assets[1].active, false);
  const ins = L.assetInsights(assets, { shalev: { name: 'שליו', age: 27 }, roni: { name: 'רוני' } }, {}, '2026-12-06');
  const t = ins.map(i => i.title).join(' | ');
  assert.match(t, /דמי ניהול גבוהים: קרן פנסיה מגדל/);
  assert.match(t, /דמי ניהול מהפקדה/);
  assert.match(t, /2 קרנות פנסיה/);
  assert.match(t, /קופה לא פעילה/);
  assert.match(t, /מסלול סולידי/);
  assert.match(t, /אין קרן השתלמות לשליו/);
  assert.match(t, /אין עדיין נתונים של רוני/);
});

test('dates and amounts', () => {
  assert.equal(L.parseDate('5/1/26'), '2026-01-05');
  assert.equal(L.parseDate(46000), '2025-12-09');
  assert.equal(L.parseAmount('1,234.50-'), -1234.5);
  assert.equal(L.parseAmount('(20)'), -20);
  assert.equal(L.addMonths('2026-01', -1), '2025-12');
});

test('per-card breakdown keeps two Max cards apart; label does not change the id', () => {
  const base = { source: 'max', date: '2026-11-03', amount: -100, description: 'שופרסל' };
  const txs = prep([
    Object.assign({}, base, { accountLabel: 'מקס של שליו', identifier: 1 }),
    Object.assign({}, base, { accountLabel: 'מקס של רוני', identifier: 2, amount: -40 }),
    { source: 'isracard', account: '1234', date: '2026-11-04', amount: -10, description: 'וולט' },
  ]);
  const s = L.monthSummary(txs, '2026-11');
  assert.deepEqual(s.byAccount, { 'מקס של שליו': 100, 'מקס של רוני': 40, 'ישראכרט 1234': 10 });
  assert.equal(s.bySource.max, 140);
  const a = L.normalizeTx(Object.assign({}, base, { accountLabel: 'x' })), b = L.normalizeTx(base);
  assert.equal(a.id, b.id);
  assert.equal(L.accountName({ source: 'mizrahi', account: '99' }), 'מזרחי-טפחות');
});

test('one Max login with two cards: names by last 4 digits override the login label', () => {
  const rows = [
    { source: 'max', account: '1111', accountLabel: 'מקס שליו', date: '2026-11-03', amount: -100, description: 'שופרסל' },
    { source: 'max', account: '2222', accountLabel: 'מקס שליו', date: '2026-11-04', amount: -40, description: 'שילב' },
  ];
  const names = { 'max|2222': 'מקס של רוני' };
  const txs = prep(rows).map(t => Object.assign({}, t, { accountDisplay: L.accountName(t, names) }));
  assert.deepEqual(L.monthSummary(txs, '2026-11').byAccount, { 'מקס שליו 1111': 100, 'מקס של רוני': 40 });
  assert.equal(L.accountName({ source: 'mizrahi', account: '99', accountLabel: 'עו"ש משותף' }, names), 'עו"ש משותף');
});
