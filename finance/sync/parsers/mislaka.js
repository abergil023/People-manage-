'use strict';
// Pension report → assets.
// Excel / CSV tables go through FinLib.rowsToAssets (column names in Hebrew).
// XML in the clearing-house "uniform interface" format is parsed best-effort: tag names vary
// between versions, so each field has a list of candidates. If a real file does not match,
// run with --debug, which prints the tag names found, and add them to the lists below.
const L = require('../../app/lib.js');

const TAGS = {
  product: ['HEVRA', 'MUTZAR', 'PolisaOChesbon', 'HeshbonOPolisa', 'HESHBON-O-POLISA', 'Product'],
  type: ['SUG-MUTZAR', 'SugMutzar', 'SUG-KUPA', 'SugKupa'],
  provider: ['SHEM-YATZRAN', 'ShemYatzran', 'SHEM-HAGUF', 'ShemGuf', 'SHEM-METAFEL'],
  name: ['SHEM-TOCHNIT', 'ShemTochnit', 'SHEM-KUPA', 'ShemKupa'],
  track: ['SHEM-MASLUL-HASHKAA', 'ShemMaslulHashkaa', 'SHEM-MASLUL'],
  balance: ['TOTAL-CHISACHON-MTZBR', 'TotalChisachonMtzbr', 'SACH-TZVIRA', 'YITRAT-KASPEY-TAGMULIM', 'TOTAL-HISACHON-MITZTABER'],
  feeBalance: ['SHIUR-DMEI-NIHUL-TZVIRA', 'ShiurDmeiNihulTzvira', 'SHEUR-DMEI-NIHUL-TZVIRA'],
  feeDeposit: ['SHIUR-DMEI-NIHUL-HAFKADA', 'ShiurDmeiNihulHafkada', 'SHEUR-DMEI-NIHUL-HAFKADA'],
  asOf: ['TAARICH-ERECH-HATZVIROT', 'TaarichErechHatzvirot', 'TAARICH-NECHONUT', 'TAARICH-ERECH'],
  lastDep: ['TAARICH-HAFKADA-ACHARONA', 'TaarichHafkadaAcharona'],
  deposit: ['SACH-HAFKADA-ACHARONA', 'SCHUM-HAFKADA-ACHARONA', 'TOTAL-HAFKADOT-CHODSHIYOT'],
  status: ['STATUS-POLISA-O-CHESHBON', 'StatusPolisaOCheshbon', 'STATUS'],
};
const TYPE_CODES = { 1: 'pension', 2: 'pension', 3: 'gemel', 4: 'hishtalmut', 5: 'pension', 6: 'gemelInvest' };

const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();

function first(block, names) {
  for (const n of names) {
    const m = block.match(new RegExp(`<(?:[\\w-]+:)?${n}(?:\\s[^>]*)?>([^<]*)</(?:[\\w-]+:)?${n}>`));
    if (m && m[1].trim() !== '') return unxml(m[1]);
  }
  return '';
}

function blocks(xml) {
  for (const n of TAGS.product) {
    const re = new RegExp(`<(?:[\\w-]+:)?${n}(?:\\s[^>]*)?>[\\s\\S]*?</(?:[\\w-]+:)?${n}>`, 'g');
    const found = xml.match(re);
    if (found && found.length) return found;
  }
  return [];
}

function xmlToAssets(xml, owner) {
  const list = blocks(xml);
  const assets = [];
  for (const b of list) {
    const balance = L.parseAmount(first(b, TAGS.balance));
    if (isNaN(balance)) continue;
    const typeRaw = first(b, TAGS.type);
    const nameRaw = first(b, TAGS.name);
    const a = {
      owner,
      type: TYPE_CODES[+typeRaw] || L.assetType(typeRaw + ' ' + nameRaw),
      provider: first(b, TAGS.provider),
      name: nameRaw,
      track: first(b, TAGS.track),
      balance: Math.round(balance * 100) / 100,
      monthlyDeposit: L.parseAmount(first(b, TAGS.deposit)) || 0,
      feeBalance: numOrNull(first(b, TAGS.feeBalance)),
      feeDeposit: numOrNull(first(b, TAGS.feeDeposit)),
      asOf: L.parseDate(compactDate(first(b, TAGS.asOf))),
      lastDepositDate: L.parseDate(compactDate(first(b, TAGS.lastDep))),
      active: !/לא פעיל|מוקפא|inactive/i.test(first(b, TAGS.status)),
    };
    a.id = 'a' + L.hash([owner, a.provider, a.name, a.track, a.type].join('|'));
    assets.push(a);
  }
  return { assets, error: assets.length ? '' : `לא זוהו מוצרים בקובץ ה־XML (נמצאו ${list.length} בלוקים). הריצו עם --debug ושלחו את רשימת התגיות.` };
}

const numOrNull = s => { const n = L.parseAmount(s); return isNaN(n) ? null : n; };
// 20260930 → 2026-09-30
const compactDate = s => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);

function tagNames(xml) {
  return [...new Set([...xml.matchAll(/<([A-Za-z][\w:-]*)[\s>]/g)].map(m => m[1]))].slice(0, 300);
}

module.exports = { xmlToAssets, tagNames };
