/* Family finance – pure logic shared by the page (window.FinLib) and Node (require).
   No DOM, no network. Amounts: negative = money out, positive = money in. */
(function (root) {
  'use strict';

  // ---------- categories ----------
  const CATEGORIES = [
    { id: 'income', label: 'הכנסות', kind: 'income' },
    { id: 'mortgage', label: 'משכנתא והלוואות', kind: 'fixed' },
    { id: 'standing', label: 'הוראות קבע', kind: 'fixed' },
    { id: 'insurance', label: 'ביטוחים', kind: 'fixed' },
    { id: 'bills', label: 'חשבונות הבית', kind: 'fixed' },
    { id: 'subscriptions', label: 'מנויים', kind: 'fixed' },
    { id: 'groceries', label: 'סופר וקניות לבית', kind: 'variable' },
    { id: 'kids', label: 'תהל וילדים', kind: 'variable' },
    { id: 'transport', label: 'רכב ותחבורה', kind: 'variable' },
    { id: 'dining', label: 'מסעדות ומשלוחים', kind: 'variable' },
    { id: 'health', label: 'בריאות ופארם', kind: 'variable' },
    { id: 'shopping', label: 'ביגוד וקניות', kind: 'variable' },
    { id: 'home', label: 'בית ותחזוקה', kind: 'variable' },
    { id: 'leisure', label: 'פנאי וחופשות', kind: 'variable' },
    { id: 'education', label: 'לימודים', kind: 'variable' },
    { id: 'cash', label: 'משיכות מזומן', kind: 'variable' },
    { id: 'fees', label: 'עמלות וריבית', kind: 'variable' },
    { id: 'savings', label: 'הפקדות לחיסכון', kind: 'saving' },
    { id: 'transfers', label: 'העברות', kind: 'variable' },
    { id: 'other', label: 'אחר', kind: 'variable' },
    { id: 'cardpay', label: 'חיוב כרטיס אשראי (לא נספר)', kind: 'ignore' },
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  // keyword → category. sign: 'out' | 'in' limits a rule to expenses / income.
  const DEFAULT_RULES = [
    // credit-card bill lines in the bank account: the detail comes from the card itself
    ...['ישראכרט', 'ישרכארט', 'מקס איט', 'max it', 'לאומי קארד', 'כרטיסי אשראי', 'אמריקן אקספרס', 'כאל', 'דיינרס']
      .map(k => ({ k, c: 'cardpay', sign: 'out', src: 'bank' })),
    ...['משכורת', 'שכר', 'משרד החינוך', 'טכניון', 'מענק', 'החזר מס', 'מילואים'].map(k => ({ k, c: 'income', sign: 'in' })),
    { k: 'ביטוח לאומי', c: 'income', sign: 'in' },
    { k: 'קצבת ילדים', c: 'income', sign: 'in' },
    { k: 'ריבית זכות', c: 'income', sign: 'in' },
    ...['משכנתא', 'הלוואה', 'הלואה', 'החזר הלוואה'].map(k => ({ k, c: 'mortgage', sign: 'out' })),
    ...['הראל', 'מגדל ביטוח', 'כלל ביטוח', 'מנורה', 'הפניקס', 'איילון', 'ביטוח ישיר', 'ליברה', 'wesure', 'aig', 'שומרה', 'ביטוח רכב', 'ביטוח דירה', 'ביטוח חיים', 'ביטוח בריאות', 'ביטוח']
      .map(k => ({ k, c: 'insurance', sign: 'out' })),
    ...['חברת החשמל', 'חברת חשמל', 'מי כרמל', 'תאגיד', 'מים', 'ארנונה', 'עיריית', 'בזק', 'הוט', 'hot', 'פרטנר', 'סלקום', 'גולן טלקום', 'פלאפון', '012', '019', 'סופרגז', 'אמישראגז', 'פזגז', 'ועד בית', 'גז']
      .map(k => ({ k, c: 'bills', sign: 'out' })),
    ...['netflix', 'נטפליקס', 'spotify', 'ספוטיפיי', 'apple.com', 'icloud', 'google', 'disney', 'yes+', 'amazon prime', 'openai', 'chatgpt', 'claude', 'anthropic', 'microsoft', 'adobe', 'youtube', 'חדר כושר', 'הולמס פלייס', 'שפיצר']
      .map(k => ({ k, c: 'subscriptions', sign: 'out' })),
    ...['סופר-פארם', 'סופר פארם', 'super-pharm', 'ניו פארם', 'גוד פארם', 'בית מרקחת', 'מכבי', 'כללית', 'לאומית', 'מאוחדת', 'רופא', 'שיניים', 'אופטיקה']
      .map(k => ({ k, c: 'health', sign: 'out' })),
    ...['שופרסל', 'רמי לוי', 'ויקטורי', 'יוחננוף', 'אושר עד', 'טיב טעם', 'מגה', 'יינות ביתן', 'קרפור', 'carrefour', 'חצי חינם', 'סופר', 'מכולת', 'ירקות', 'פירות', 'מאפיה', 'קצביה', 'am:pm', 'ampm', 'זול ובגדול', 'נתיב החסד', 'קואופ', 'סטופמרקט']
      .map(k => ({ k, c: 'groceries', sign: 'out' })),
    ...['מעון', 'גן ילדים', 'גנון', 'צהרון', 'טיפת חלב', 'שילב', 'בייבי', 'baby', 'toys', 'טויס', 'כפר השעשועים', 'מוצצים', 'חיתולים', 'האגיס', 'פמפרס']
      .map(k => ({ k, c: 'kids', sign: 'out' })),
    ...['פז', 'סונול', 'דלק', 'דור אלון', 'ten', 'yellow', 'ילו', 'רב קו', 'רב-קו', 'gett', 'גט טקסי', 'מוביט', 'moovit', 'כביש 6', 'חניון', 'פנגו', 'סלופארק', 'רכבת ישראל', 'טסט', 'מוסך', 'צמיגים', 'אגד', 'דן']
      .map(k => ({ k, c: 'transport', sign: 'out' })),
    ...['wolt', 'וולט', 'תן ביס', '10bis', 'סיבוס', 'cibus', 'מקדונלד', 'בורגר', 'פיצה', 'ארומה', 'קפה', 'cafe', 'מסעדה', 'שווארמה', 'סושי', 'גרג', 'לנדוור', 'רולדין', 'מאפה']
      .map(k => ({ k, c: 'dining', sign: 'out' })),
    ...['זארה', 'zara', 'h&m', 'קסטרו', 'פוקס', 'fox', 'גולף', 'רנואר', 'אמריקן איגל', 'נייקי', 'adidas', 'aliexpress', 'עלי אקספרס', 'amazon', 'אמזון', 'shein', 'terminal x', 'טרמינל']
      .map(k => ({ k, c: 'shopping', sign: 'out' })),
    ...['איקאה', 'ikea', 'ace', 'הום סנטר', 'טמבור', 'אינסטלטור', 'חשמלאי', 'ניקיון', 'מחסני חשמל', 'ksp', 'באג', 'מחסני', 'ריהוט']
      .map(k => ({ k, c: 'home', sign: 'out' })),
    ...['סינמה', 'יס פלאנט', 'קולנוע', 'מלון', 'booking', 'airbnb', 'אל על', 'ישראייר', 'ארקיע', 'wizz', 'ryanair', 'אטרקציה', 'פארק']
      .map(k => ({ k, c: 'leisure', sign: 'out' })),
    ...['שכר לימוד', 'אגודת הסטודנטים', 'ספרים', 'קורס', 'udemy', 'coursera'].map(k => ({ k, c: 'education', sign: 'out' })),
    ...['משיכת מזומן', 'משיכה מכספומט', 'כספומט', 'atm', 'מזומן'].map(k => ({ k, c: 'cash', sign: 'out' })),
    ...['עמלה', 'עמלת', 'דמי כרטיס', 'ריבית חובה', 'דמי ניהול חשבון', 'עמלות'].map(k => ({ k, c: 'fees', sign: 'out' })),
    ...['קופת גמל', 'קרן השתלמות', 'פיקדון', 'פקדון', 'חיסכון', 'קופה לכל ילד', 'מיטב', 'אלטשולר', 'ilsb', 'ibi', 'אקסלנס', 'interactive brokers']
      .map(k => ({ k, c: 'savings', sign: 'out' })),
    ...['העברה', 'bit', 'ביט', 'paybox', 'פייבוקס', 'pepper'].map(k => ({ k, c: 'transfers' })),
    ...['הו"ק', 'הוראת קבע', 'הו״ק', 'הוק'].map(k => ({ k, c: 'standing', sign: 'out' })),
  ];

  const BANK_SOURCES = new Set(['mizrahi']);
  const SOURCE_LABEL = { mizrahi: 'מזרחי-טפחות', isracard: 'ישראכרט', max: 'מקס', manual: 'ידני', excel: 'קובץ' };

  // ---------- small helpers ----------
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim();
  const round2 = n => Math.round(n * 100) / 100;
  const pad = n => String(n).padStart(2, '0');
  const monthOf = d => String(d || '').slice(0, 7);
  const addMonths = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + pad(m); };
  const daysBetween = (a, b) => Math.abs((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);

  function hash(str) { // FNV-1a 32 bit, twice with different seeds → 16 hex chars
    let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c; h2 = Math.imul(h2, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 13;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  function txId(t) {
    return 't' + hash([t.source, t.account || '', t.date, round2(t.amount).toFixed(2), norm(t.description), t.identifier || '', t.installments || ''].join('|'));
  }

  // merchant key for recurring / duplicate detection: drop digits and punctuation noise
  const merchantKey = d => norm(d).replace(/[0-9*#\-_/\\.,:;'"()]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);

  // ---------- date parsing ----------
  function parseDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial
      const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (m) { let y = +m[3]; if (y < 100) y += 2000; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
    return '';
  }

  function parseAmount(v) {
    if (typeof v === 'number') return v;
    if (v == null) return NaN;
    let s = String(v).replace(/[₪$€\s]|ש"ח|ש״ח|NIS|ILS/gi, '').replace(/,/g, '');
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
    const n = parseFloat(s);
    return isNaN(n) ? NaN : (neg ? -Math.abs(n) : n);
  }

  // ---------- categorization ----------
  // short keys (≤4 chars) must stand as a whole word, so "ביט" does not match "ביטוח" and "hot" not "hotel"
  const LETTER = /[a-z0-9\u05d0-\u05ea]/;
  function hasKey(d, k) {
    if (!k) return false;
    if (k.length > 4) return d.includes(k);
    for (let i = d.indexOf(k); i >= 0; i = d.indexOf(k, i + 1)) {
      if ((i === 0 || !LETTER.test(d[i - 1])) && (i + k.length >= d.length || !LETTER.test(d[i + k.length]))) return true;
    }
    return false;
  }
  function categorize(t, userRules) {
    const d = norm(t.description + ' ' + (t.memo || ''));
    const isBank = BANK_SOURCES.has(t.source);
    const out = t.amount < 0;
    const refund = !out && !isBank; // a plus on a card is a refund: it belongs to the merchant's category
    const tryRules = rules => {
      for (const r of rules || []) {
        if (!r || !r.k) continue;
        if (r.sign === 'out' && !out && !refund) continue;
        if (r.sign === 'in' && (out || refund)) continue;
        if (r.src === 'bank' && !isBank) continue;
        if (hasKey(d, norm(r.k))) return r.c;
      }
      return null;
    };
    // user rules (learned from manual fixes) win over defaults
    const c = tryRules(userRules) || tryRules(DEFAULT_RULES);
    if (c && CAT[c]) return c;
    if (!out && !refund) return 'income';
    return 'other';
  }

  function applyCategories(txs, userRules) {
    return txs.map(t => (t.manualCategory ? t : Object.assign({}, t, { category: categorize(t, userRules) })));
  }

  // a manual fix becomes a rule on the merchant key
  function ruleFromFix(t, category) {
    const k = merchantKey(t.description);
    if (k.length < 2) return null;
    return { k, c: category, sign: t.amount < 0 ? 'out' : 'in' };
  }

  // ---------- import: normalize & merge ----------
  function normalizeTx(raw) {
    const t = {
      source: String(raw.source || 'manual'),
      account: String(raw.account || ''),
      accountLabel: String(raw.accountLabel || '').replace(/[<>]/g, '').trim().slice(0, 40),
      date: parseDate(raw.date),
      month: monthOf(parseDate(raw.processedDate || raw.chargeDate || raw.date)),
      amount: round2(parseAmount(raw.amount)),
      description: String(raw.description || '').slice(0, 200),
      memo: String(raw.memo || '').slice(0, 200),
      originalAmount: raw.originalAmount == null ? null : round2(parseAmount(raw.originalAmount)),
      originalCurrency: String(raw.originalCurrency || 'ILS').slice(0, 5),
      installments: raw.installments ? String(raw.installments).slice(0, 10) : '',
      identifier: raw.identifier == null ? '' : String(raw.identifier).slice(0, 40),
      pending: !!raw.pending,
    };
    if (!t.date || isNaN(t.amount) || t.amount === 0) return null;
    if (!t.month) t.month = monthOf(t.date);
    t.id = raw.id && /^[A-Za-z0-9_-]{4,40}$/.test(raw.id) ? raw.id : txId(t);
    return t;
  }

  // returns {merged, added, skipped}; existing rows keep user edits (category, note, flags)
  function mergeTransactions(existing, incoming) {
    const byId = new Map(existing.map(t => [t.id, t]));
    let added = 0, skipped = 0, updated = 0;
    for (const raw of incoming) {
      const t = normalizeTx(raw);
      if (!t) { skipped++; continue; }
      const old = byId.get(t.id);
      if (old) {
        if (old.pending && !t.pending) { byId.set(t.id, Object.assign({}, t, pick(old, ['category', 'manualCategory', 'note', 'flag']))); updated++; }
        else skipped++;
        continue;
      }
      // a pending row that has now settled under a new id: same source/date/amount/merchant
      byId.set(t.id, t); added++;
    }
    return { merged: [...byId.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), added, skipped, updated };
  }
  const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

  // ---------- Excel / CSV rows → transactions ----------
  const COLS = {
    date: ['תאריך עסקה', 'תאריך רכישה', 'תאריך העסקה', 'תאריך'],
    chargeDate: ['תאריך חיוב', 'מועד חיוב'],
    desc: ['שם בית העסק', 'שם בית עסק', 'בית עסק', 'תיאור', 'תיאור התנועה', 'פרטים', 'סוג תנועה'],
    charge: ['סכום חיוב', 'סכום החיוב', 'סכום בש"ח', 'סכום'],
    orig: ['סכום עסקה מקורי', 'סכום העסקה', 'סכום עסקה', 'סכום מקורי'],
    origCur: ['מטבע עסקה מקורי', 'מטבע מקור', 'מטבע עסקה', 'מטבע'],
    credit: ['זכות', 'בזכות', 'סכום זכות'],
    debit: ['חובה', 'בחובה', 'סכום חובה'],
    card: ['4 ספרות אחרונות של כרטיס האשראי', 'ספרות אחרונות', 'כרטיס'],
    memo: ['הערות', 'פירוט נוסף', 'פרטים נוספים'],
    ref: ['אסמכתא', 'מס\' שובר', 'מספר שובר'],
  };
  const cell = v => norm(v).replace(/["'״׳]/g, '');

  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = (rows[i] || []).map(cell);
      const has = list => list.some(n => r.includes(cell(n)));
      if (has(COLS.date) && (has(COLS.charge) || has(COLS.credit) || has(COLS.debit))) return i;
    }
    return -1;
  }

  function rowsToTransactions(rows, source) {
    const h = findHeader(rows);
    if (h < 0) return { txs: [], error: 'לא נמצאה שורת כותרות (תאריך + סכום). ודאו שזה קובץ פירוט עסקאות או תנועות עו"ש.' };
    const head = rows[h].map(cell);
    const col = key => { for (const n of COLS[key]) { const i = head.indexOf(cell(n)); if (i >= 0) return i; } return -1; };
    const ix = Object.fromEntries(Object.keys(COLS).map(k => [k, col(k)]));
    const isBank = BANK_SOURCES.has(source) || (ix.credit >= 0 || ix.debit >= 0);
    const txs = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const date = parseDate(r[ix.date]);
      if (!date) continue;
      let amount;
      if (ix.credit >= 0 || ix.debit >= 0) {
        const cr = parseAmount(r[ix.credit]); const db = parseAmount(r[ix.debit]);
        amount = (isNaN(cr) ? 0 : Math.abs(cr)) - (isNaN(db) ? 0 : Math.abs(db));
      } else {
        amount = parseAmount(r[ix.charge >= 0 ? ix.charge : ix.orig]);
        if (isNaN(amount)) continue;
        amount = -amount; // card exports list charges as positive numbers; refunds come out positive
      }
      if (!amount) continue;
      txs.push({
        source, account: ix.card >= 0 ? String(r[ix.card] || '').slice(-4) : '',
        date, processedDate: ix.chargeDate >= 0 ? parseDate(r[ix.chargeDate]) : '',
        amount, description: String(r[ix.desc] || '').trim(), memo: ix.memo >= 0 ? String(r[ix.memo] || '') : '',
        originalAmount: ix.orig >= 0 ? parseAmount(r[ix.orig]) : null, originalCurrency: ix.origCur >= 0 ? String(r[ix.origCur] || 'ILS') : 'ILS',
        identifier: ix.ref >= 0 ? r[ix.ref] : '',
      });
    }
    return { txs, isBank, error: txs.length ? '' : 'הכותרות זוהו אבל לא נמצאו שורות עם תאריך וסכום.' };
  }

  // ---------- pension / savings table → assets ----------
  const ACOLS = {
    type: ['סוג מוצר', 'סוג המוצר', 'סוג קופה', 'סוג'],
    provider: ['שם החברה המנהלת', 'חברה מנהלת', 'גוף מנהל', 'שם היצרן', 'יצרן', 'שם הגוף'],
    name: ['שם המוצר', 'שם הקופה', 'שם התוכנית', 'מוצר'],
    track: ['מסלול השקעה', 'שם מסלול', 'מסלול'],
    balance: ['סך הכל חיסכון', 'סה"כ חיסכון', 'סך חיסכון מצטבר', 'יתרה', 'צבירה', 'סך הכל צבירה', 'סכום צבירה', 'יתרה צבורה'],
    deposit: ['הפקדה חודשית', 'הפקדה אחרונה', 'סכום הפקדה אחרונה', 'סך הפקדות'],
    feeBal: ['דמי ניהול מצבירה', 'דמי ניהול מהצבירה', 'דמי ניהול מחיסכון', 'שיעור דמי ניהול מצבירה'],
    feeDep: ['דמי ניהול מהפקדה', 'דמי ניהול מהפקדות', 'שיעור דמי ניהול מהפקדה'],
    asOf: ['תאריך נכונות', 'נכון לתאריך', 'תאריך עדכון', 'תאריך ערך'],
    lastDep: ['תאריך הפקדה אחרונה', 'מועד הפקדה אחרונה'],
    status: ['סטטוס', 'מצב', 'סטטוס חשבון'],
  };
  function assetType(s) {
    const x = norm(s);
    if (x.includes('השתלמות')) return 'hishtalmut';
    if (x.includes('גמל להשקעה')) return 'gemelInvest';
    if (x.includes('גמל')) return 'gemel';
    if (x.includes('פנסי') || x.includes('מנהלים') || x.includes('ביטוח')) return 'pension';
    if (x.includes('מסחר') || x.includes('ני"ע') || x.includes('ניירות')) return 'trade';
    return 'other';
  }
  function rowsToAssets(rows, owner) {
    let h = -1;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = (rows[i] || []).map(cell);
      if (ACOLS.balance.some(n => r.includes(cell(n))) && (ACOLS.provider.some(n => r.includes(cell(n))) || ACOLS.type.some(n => r.includes(cell(n))))) { h = i; break; }
    }
    if (h < 0) return { assets: [], error: 'לא זוהו עמודות של יתרה וחברה מנהלת.' };
    const head = rows[h].map(cell);
    const col = key => { for (const n of ACOLS[key]) { const i = head.indexOf(cell(n)); if (i >= 0) return i; } return -1; };
    const ix = Object.fromEntries(Object.keys(ACOLS).map(k => [k, col(k)]));
    const pct = v => { const n = parseAmount(String(v == null ? '' : v).replace('%', '')); return isNaN(n) ? null : n; };
    const assets = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const balance = parseAmount(r[ix.balance]);
      if (isNaN(balance)) continue;
      const a = {
        owner, type: assetType((ix.type >= 0 ? r[ix.type] : '') + ' ' + (ix.name >= 0 ? r[ix.name] : '')),
        provider: String(ix.provider >= 0 ? r[ix.provider] || '' : '').trim(),
        name: String(ix.name >= 0 ? r[ix.name] || '' : '').trim(),
        track: String(ix.track >= 0 ? r[ix.track] || '' : '').trim(),
        balance: round2(balance),
        monthlyDeposit: ix.deposit >= 0 ? round2(parseAmount(r[ix.deposit]) || 0) : 0,
        feeBalance: ix.feeBal >= 0 ? pct(r[ix.feeBal]) : null,
        feeDeposit: ix.feeDep >= 0 ? pct(r[ix.feeDep]) : null,
        asOf: ix.asOf >= 0 ? parseDate(r[ix.asOf]) : '',
        lastDepositDate: ix.lastDep >= 0 ? parseDate(r[ix.lastDep]) : '',
        active: ix.status >= 0 ? !/לא פעיל|מוקפא|לא-פעיל/.test(String(r[ix.status] || '')) : true,
      };
      a.id = 'a' + hash([owner, a.provider, a.name, a.track, a.type].join('|'));
      assets.push(a);
    }
    return { assets, error: assets.length ? '' : 'הכותרות זוהו אבל לא נמצאו שורות עם יתרה.' };
  }

  // ---------- summaries ----------
  const counted = t => CAT[t.category] && CAT[t.category].kind !== 'ignore';

  function monthSummary(txs, month) {
    const rows = txs.filter(t => t.month === month && counted(t));
    let income = 0, expense = 0, saving = 0, fixed = 0, variable = 0;
    const byCat = {}, bySource = {}, byAccount = {};
    for (const t of rows) {
      const kind = CAT[t.category].kind;
      if (kind === 'income') { income += t.amount; continue; }
      const v = -t.amount; // spend is positive; a refund in an expense category is negative and reduces it
      byCat[t.category] = (byCat[t.category] || 0) + v;
      if (kind === 'saving') { saving += v; continue; }
      expense += v;
      bySource[t.source] = (bySource[t.source] || 0) + v;
      const acc = t.accountDisplay || accountName(t);
      byAccount[acc] = (byAccount[acc] || 0) + v;
      if (kind === 'fixed' || t.recurring) fixed += v; else variable += v;
    }
    const net = income - expense - saving;
    return {
      month, income: round2(income), expense: round2(expense), saving: round2(saving), net: round2(net),
      savingsRate: income > 0 ? (income - expense) / income : null,
      fixed: round2(fixed), variable: round2(variable), byCat, bySource, byAccount, count: rows.length,
    };
  }

  // display name of the card / account a row came from: the label chosen in setup, else source + last 4 digits
  // One login can hold several cards (e.g. Max shows Shalev's and Roni's), so a card is named by
  // source + last 4 digits: the name given in settings, else the login's label with the digits.
  const cardKey = t => t.source + '|' + (t.account || '');
  function accountName(t, names) {
    const named = names && names[cardKey(t)];
    if (named) return named;
    const isCard = !BANK_SOURCES.has(t.source) && t.account;
    const base = t.accountLabel || SOURCE_LABEL[t.source] || t.source;
    return isCard ? `${base} ${t.account}` : base;
  }

  function months(txs) { return [...new Set(txs.map(t => t.month))].filter(Boolean).sort(); }

  // recurring: same merchant in ≥3 of the last 4 months with amounts within 15% of their median
  function markRecurring(txs) {
    const all = months(txs); if (!all.length) return txs;
    const last = all[all.length - 1];
    const window = new Set([0, 1, 2, 3].map(k => addMonths(last, -k)));
    const groups = new Map();
    for (const t of txs) {
      if (t.amount >= 0 || !window.has(t.month) || t.installments) continue;
      const k = t.source + '|' + merchantKey(t.description);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    }
    const rec = new Set();
    for (const [k, list] of groups) {
      const ms = new Set(list.map(t => t.month));
      if (ms.size < 3) continue;
      const amts = list.map(t => -t.amount).sort((a, b) => a - b);
      const med = amts[Math.floor(amts.length / 2)];
      if (amts.every(a => Math.abs(a - med) <= med * 0.15)) rec.add(k);
    }
    return txs.map(t => {
      const r = t.amount < 0 && !t.installments && rec.has(t.source + '|' + merchantKey(t.description));
      return r === !!t.recurring ? t : Object.assign({}, t, { recurring: r });
    });
  }

  // ---------- insights: monthly flow ----------
  const ils = n => '₪' + Math.round(n).toLocaleString('he-IL');

  function flowInsights(txs, month, budgets, settings) {
    settings = settings || {};
    const out = [];
    const s = monthSummary(txs, month);
    if (!s.count) return out;
    const prev = [1, 2, 3].map(k => monthSummary(txs, addMonths(month, -k))).filter(p => p.count);
    const label = id => (CAT[id] ? CAT[id].label : id);

    // 1. budgets
    for (const [cat, lim] of Object.entries(budgets || {})) {
      if (!(lim > 0)) continue;
      const used = s.byCat[cat] || 0;
      if (used > lim) out.push({ level: 'bad', area: 'budget', title: `חריגה בתקציב ${label(cat)}`, text: `הוצאתם ${ils(used)} מתוך ${ils(lim)}, חריגה של ${ils(used - lim)} (${Math.round(used / lim * 100)}%).` });
      else if (used >= lim * 0.8) out.push({ level: 'warn', area: 'budget', title: `${label(cat)}: ${Math.round(used / lim * 100)}% מהתקציב`, text: `נשארו ${ils(lim - used)} עד סוף החודש.` });
    }
    // 2. negative month / low savings rate
    if (s.income > 0 && s.net < 0) out.push({ level: 'bad', area: 'flow', title: 'החודש נסגר במינוס', text: `ההוצאות וההפקדות גבוהות מההכנסות ב־${ils(-s.net)}. בדקו מה מהן לא חוזר כל חודש, ואם זה חוזר, צריך לקצץ או לעדכן את התקציב.` });
    else if (s.savingsRate != null && s.savingsRate < (settings.minSavingsRate || 0.1)) out.push({ level: 'warn', area: 'flow', title: `שיעור חיסכון ${Math.round(s.savingsRate * 100)}%`, text: `היעד הוא לפחות ${Math.round((settings.minSavingsRate || 0.1) * 100)}% מההכנסה נטו. הדרך הכי פשוטה היא הוראת קבע לחיסכון ביום שאחרי המשכורת.` });
    else if (s.savingsRate != null && s.savingsRate >= 0.2) out.push({ level: 'good', area: 'flow', title: `שיעור חיסכון ${Math.round(s.savingsRate * 100)}%`, text: 'מצוין. כדאי לוודא שהעודף לא נשאר בעו"ש בלי תשואה.' });
    if (!(s.income > 0)) out.push({ level: 'info', area: 'flow', title: 'לא נרשמו הכנסות החודש', text: 'אם המשכורת עוד לא נכנסה, זה תקין. אם היא נכנסה ולא סווגה כהכנסה, תקנו את הסיווג שלה.' });

    // 3. category spikes vs 3-month average
    if (prev.length >= 2) {
      for (const [cat, v] of Object.entries(s.byCat)) {
        if (CAT[cat].kind === 'saving') continue;
        const avg = prev.reduce((a, p) => a + (p.byCat[cat] || 0), 0) / prev.length;
        if (avg >= 200 && v > avg * (1 + (settings.spikePct || 0.4)) && v - avg >= 300)
          out.push({ level: 'warn', area: 'spike', title: `קפיצה ב${label(cat)}`, text: `${ils(v)} החודש, לעומת ממוצע של ${ils(avg)} ב־${prev.length} החודשים הקודמים (+${Math.round((v / avg - 1) * 100)}%).` });
      }
    }
    // 4. unusual single transactions: > 3× the category's median and ≥ ₪800
    const hist = txs.filter(t => t.amount < 0 && counted(t) && t.month !== month);
    const medByCat = {};
    for (const t of hist) (medByCat[t.category] = medByCat[t.category] || []).push(-t.amount);
    for (const t of txs) {
      if (t.month !== month || t.amount >= 0 || !counted(t) || ['mortgage', 'savings', 'transfers'].includes(t.category)) continue;
      const arr = (medByCat[t.category] || []).slice().sort((a, b) => a - b);
      const med = arr.length >= 5 ? arr[Math.floor(arr.length / 2)] : null;
      const big = -t.amount >= (settings.bigTx || 2500) || (med && -t.amount >= med * 3 && -t.amount >= 800);
      if (big) out.push({ level: 'warn', area: 'unusual', title: `עסקה חריגה: ${t.description}`, text: `${ils(-t.amount)} ב־${t.date.split('-').reverse().join('/')}${med ? `, כשבדרך כלל עסקה ב${label(t.category)} היא ${ils(med)}` : ''}${t.installments ? ` (תשלום ${t.installments})` : ''}.`, txIds: [t.id] });
    }
    // 5. possible double charge: same merchant, same amount, ≤3 days apart, different id
    const cur = txs.filter(t => t.month === month && t.amount < 0 && !t.installments);
    const seen = new Set();
    for (let i = 0; i < cur.length; i++) for (let j = i + 1; j < cur.length; j++) {
      const a = cur[i], b = cur[j];
      if (a.amount === b.amount && merchantKey(a.description) === merchantKey(b.description) && daysBetween(a.date, b.date) <= 3 && -a.amount >= 50) {
        const key = [a.id, b.id].sort().join();
        if (seen.has(key)) continue; seen.add(key);
        out.push({ level: 'warn', area: 'duplicate', title: `ייתכן חיוב כפול: ${a.description}`, text: `שני חיובים של ${ils(-a.amount)} ב־${a.date.slice(8)}/${a.date.slice(5, 7)} וב־${b.date.slice(8)}/${b.date.slice(5, 7)}. אם זו טעות, פנו לחברת האשראי בהקדם.`, txIds: [a.id, b.id] });
      }
    }
    // 6. new recurring charge this month (recurring now, absent 4+ months ago)
    const older = new Set(txs.filter(t => t.month <= addMonths(month, -4)).map(t => t.source + '|' + merchantKey(t.description)));
    const newRec = new Map();
    for (const t of txs) if (t.month === month && t.recurring && !older.has(t.source + '|' + merchantKey(t.description))) newRec.set(merchantKey(t.description), t);
    for (const t of newRec.values()) out.push({ level: 'info', area: 'recurring', title: `חיוב קבוע חדש: ${t.description}`, text: `${ils(-t.amount)} בחודש, ${ils(-t.amount * 12)} בשנה. ודאו שזה מנוי או הוראת קבע שאתם באמת צריכים.`, txIds: [t.id] });
    // 7. foreign currency fees
    const fx = txs.filter(t => t.month === month && t.amount < 0 && t.originalCurrency && !/^(ILS|ש"ח|₪|NIS)$/i.test(t.originalCurrency));
    if (fx.length >= 3) { const sum = fx.reduce((a, t) => a - t.amount, 0); out.push({ level: 'info', area: 'fees', title: `${fx.length} עסקאות במט"ח`, text: `סה"כ ${ils(sum)}. בכרטיס רגיל עמלת המרה היא בדרך כלל 2% עד 3%, כלומר כ־${ils(sum * 0.025)} החודש. כרטיס או ארנק בלי עמלת המרה חוסך את זה.` }); }
    // 8. bank fees & overdraft interest
    const fees = s.byCat.fees || 0;
    if (fees >= 30) out.push({ level: 'warn', area: 'fees', title: `עמלות וריבית: ${ils(fees)}`, text: 'בקשו מהבנק מסלול עמלות מוזל, או את "מסלול בסיסי" לפי צו הבנקאות. ריבית חובה מעידה על מינוס בעו"ש, שכדאי לסגור אותו מהחיסכון.' });
    // 9. installments load
    const inst = txs.filter(t => t.month === month && t.installments && t.amount < 0);
    if (inst.length) { const sum = inst.reduce((a, t) => a - t.amount, 0); if (s.income > 0 && sum > s.income * 0.1) out.push({ level: 'warn', area: 'installments', title: `תשלומים: ${ils(sum)} החודש`, text: `${inst.length} עסקאות בתשלומים, ${Math.round(sum / s.income * 100)}% מההכנסה. עסקאות בתשלומים מעמיסות על החודשים הבאים, אז כדאי להימנע מעסקאות חדשות כאלה עד שהן נסגרות.` }); }
    // 10. emergency fund
    if (settings.liquidSavings != null && prev.length) {
      const avgExp = (prev.reduce((a, p) => a + p.expense, 0) + s.expense) / (prev.length + 1);
      const monthsCovered = avgExp > 0 ? settings.liquidSavings / avgExp : 99;
      if (monthsCovered < 3) out.push({ level: 'bad', area: 'emergency', title: `קרן חירום: ${monthsCovered.toFixed(1)} חודשים`, text: `החיסכון הנזיל מכסה פחות מ־3 חודשי הוצאות (ממוצע ${ils(avgExp)}). לפני השקעות לטווח ארוך, בנו כרית של 3 עד 6 חודשים, כ־${ils(avgExp * 4)}.` });
      else if (monthsCovered >= 6) out.push({ level: 'good', area: 'emergency', title: `קרן חירום: ${monthsCovered.toFixed(1)} חודשים`, text: 'הכרית מספיקה. אפשר להפנות את מה שמעבר ל־6 חודשים להשקעה לטווח ארוך (גמל להשקעה או השתלמות).' });
    }
    const order = { bad: 0, warn: 1, info: 2, good: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // ---------- insights: pension & savings ----------
  const FEE_LIMITS = { // reasonable negotiated levels (configurable in settings)
    pension: { balance: 0.22, deposit: 1.5 },
    gemel: { balance: 0.7, deposit: 0 },
    gemelInvest: { balance: 0.7, deposit: 0 },
    hishtalmut: { balance: 0.7, deposit: 0 },
  };
  const TYPE_LABEL = { pension: 'קרן פנסיה', gemel: 'קופת גמל', gemelInvest: 'גמל להשקעה', hishtalmut: 'קרן השתלמות', trade: 'תיק מסחר', other: 'אחר' };

  function assetInsights(assets, people, settings, today) {
    settings = settings || {}; people = people || {};
    const out = [];
    const t0 = today || new Date().toISOString().slice(0, 10);
    for (const owner of Object.keys(people)) {
      const name = people[owner].name || owner;
      const mine = assets.filter(a => a.owner === owner);
      if (!mine.length) { out.push({ level: 'info', owner, title: `אין עדיין נתונים של ${name}`, text: 'ייבאו את דוח המסלקה או הוסיפו קופות ידנית.' }); continue; }
      // fees
      for (const a of mine) {
        const lim = Object.assign({}, FEE_LIMITS[a.type] || {}, (settings.feeLimits || {})[a.type] || {});
        const nm = `${TYPE_LABEL[a.type] || 'קופה'} ${a.provider}`.trim();
        if (a.feeBalance != null && lim.balance != null && a.feeBalance > lim.balance + 1e-9) {
          const extra = a.balance * (a.feeBalance - lim.balance) / 100;
          out.push({ level: a.feeBalance > lim.balance * 2 ? 'bad' : 'warn', owner, title: `דמי ניהול גבוהים: ${nm}`, text: `${a.feeBalance}% מהצבירה, כשרמה סבירה היא עד ${lim.balance}%. העודף עולה כ־${ils(extra)} בשנה, והוא מצטבר לאורך השנים. אפשר לבקש הנחה מהגוף, או לעבור לגוף אחר.` });
        }
        if (a.feeDeposit != null && lim.deposit != null && a.feeDeposit > lim.deposit + 1e-9 && a.monthlyDeposit > 0) {
          const extra = a.monthlyDeposit * 12 * (a.feeDeposit - lim.deposit) / 100;
          out.push({ level: 'warn', owner, title: `דמי ניהול מהפקדה: ${nm}`, text: `${a.feeDeposit}% מכל הפקדה, כשרמה סבירה היא עד ${lim.deposit}%. העודף הוא כ־${ils(extra)} בשנה.` });
        }
        // deposits stopped
        if (a.active !== false && ['pension', 'hishtalmut'].includes(a.type) && a.lastDepositDate && daysBetween(a.lastDepositDate, t0) > 75)
          out.push({ level: 'bad', owner, title: `אין הפקדות: ${nm}`, text: `ההפקדה האחרונה הייתה ב־${a.lastDepositDate.split('-').reverse().join('/')}. אם הייתה החלפת עבודה או חופשה, ודאו מול המעסיק שההפקדות חודשו.` });
        // stale data
        if (a.asOf && daysBetween(a.asOf, t0) > 200) out.push({ level: 'info', owner, title: `נתונים ישנים: ${nm}`, text: `הנתונים נכונים ל־${a.asOf.split('-').reverse().join('/')}. כדאי לייבא דוח עדכני.` });
      }
      // several active pension funds
      const pens = mine.filter(a => a.type === 'pension' && a.balance > 0);
      if (pens.length > 1) out.push({ level: 'warn', owner, title: `${pens.length} קרנות פנסיה פתוחות ל${name}`, text: 'בכל קרן משלמים דמי ניהול וביטוחים נפרדים. בדרך כלל כדאי לאחד את הכול לקרן הפעילה. לפני האיחוד, בדקו מול הגוף שהכיסויים הביטוחיים יישארו.' });
      // inactive small accounts
      const idle = mine.filter(a => a.active === false && a.balance > 0);
      if (idle.length) out.push({ level: 'info', owner, title: idle.length === 1 ? 'קופה לא פעילה' : `${idle.length} קופות לא פעילות`, text: 'קופות לא פעילות עלולות לגבות דמי ניהול גבוהים. אפשר לאחד אותן לקופה פעילה.' });
      // hishtalmut presence
      if (!mine.some(a => a.type === 'hishtalmut')) out.push({ level: 'info', owner, title: `אין קרן השתלמות ל${name}`, text: 'זה החיסכון הכי משתלם לשכירים: המעסיק מפקיד 7.5%, העובד 2.5%, והכסף פטור ממס רווחי הון אחרי 6 שנים. שווה לבקש את זה מהמעסיק.' });
      // track vs age
      const age = people[owner].age;
      if (age && age < 45) for (const a of mine.filter(a => /סולידי|אג"ח|אג״ח|שקלי|כספי|50 ומעלה|60 ומעלה|גילאי 50|גילאי 60/.test(a.track) && a.balance > 0))
        out.push({ level: 'info', owner, title: `מסלול סולידי בגיל ${age}`, text: `${TYPE_LABEL[a.type]} ב${a.provider} במסלול "${a.track}". לטווח של 20 שנה ויותר, מסלול מנייתי או מסלול לפי גיל צפוי להניב יותר. זה מידע כללי ולא ייעוץ: את ההחלטה כדאי לבדוק מול יועץ פנסיוני.` });
    }
    // trading account concentration
    const trade = assets.filter(a => a.type === 'trade');
    const total = assets.reduce((s, a) => s + (a.balance || 0), 0);
    if (trade.length && total > 0) {
      const tr = trade.reduce((s, a) => s + a.balance, 0);
      if (tr / total > 0.5) out.push({ level: 'info', owner: '', title: 'רוב הכסף בתיק המסחר', text: `${Math.round(tr / total * 100)}% מהנכסים בתיק העצמאי. ודאו שהוא מפוזר, למשל בקרנות מחקות מדד, ולא מרוכז בכמה מניות.` });
    }
    const order = { bad: 0, warn: 1, info: 2, good: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  const TIPS = {
    flow: [
      'משלמים לעצמכם קודם: הוראת קבע לחיסכון ביום שאחרי המשכורת, ולא "מה שנשאר בסוף החודש".',
      'פעם בשנה בודקים את הביטוחים (רכב, דירה, בריאות, חיים) מול "הר הביטוח" ומבטלים כפל ביטוחי בריאות.',
      'תקציב עובד כשיש בו 5 עד 7 קטגוריות משתנות עם תקרה. קבועות כמו משכנתא וביטוחים מנהלים בבדיקה שנתית.',
      'עסקאות בתשלומים "נעלמות" מהתקציב. אם אין כסף לקנייה עכשיו, כנראה שגם בעוד 12 חודשים לא יהיה.',
      'פעם ברבעון כדאי לעבור על כל המנויים. מנוי של 30 ₪ בחודש עולה 360 ₪ בשנה.',
      'מינוס בעו"ש הוא ההלוואה היקרה ביותר. עדיף לסגור אותו מכרית החירום ולמלא אותה מחדש.',
      'משכנתא: כדאי לבדוק כדאיות מחזור כל שנתיים עד שלוש, ובמיוחד כשהריבית יורדת.',
    ],
    assets: [
      'דמי ניהול סבירים בקרן פנסיה מקיפה: עד כ־0.22% מהצבירה ועד כ־1.5% מההפקדה. בגמל ובהשתלמות: עד כ־0.7% מהצבירה. כל עשירית אחוז שווה הרבה כסף לאורך 30 שנה.',
      'קרן אחת פעילה לכל אחד. קרנות ישנות פתוחות משלמות דמי ניהול, ולפעמים גם ביטוחים כפולים.',
      'בגיל צעיר כדאי מסלול מנייתי או מסלול לפי גיל. הטווח הארוך מאפשר לעבור תנודות.',
      'קרן השתלמות היא אפיק חיסכון עם הטבת מס מצוינת, ואפשר למשוך ממנה אחרי 6 שנים.',
      'מורים בדרך כלל מקבלים קרן השתלמות דרך משרד החינוך. כדאי לוודא שהמסלול ודמי הניהול נבחרו ולא נשארו בברירת מחדל.',
      'קופה לכל ילד: כדאי להוסיף 57 ₪ בחודש מהקצבה ולבחור מסלול מנייתי. בגיל 18 זה סכום משמעותי.',
      'פעם בשנה כדאי לבדוק ב"הר הכסף" שלא נשכחו קופות, ולהוריד דוח מסלקה.',
    ],
  };

  const L = {
    CATEGORIES, CAT, DEFAULT_RULES, SOURCE_LABEL, TYPE_LABEL, FEE_LIMITS, TIPS,
    norm, hash, txId, merchantKey, parseDate, parseAmount, monthOf, addMonths,
    categorize, applyCategories, ruleFromFix, normalizeTx, mergeTransactions,
    rowsToTransactions, rowsToAssets, assetType,
    monthSummary, months, accountName, cardKey, markRecurring, flowInsights, assetInsights, ils,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.FinLib = L;
})(typeof globalThis !== 'undefined' ? globalThis : this);
