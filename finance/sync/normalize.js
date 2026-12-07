'use strict';
// israeli-bank-scrapers result → the app's import format. Pure, so it is tested without a browser.

const SOURCE = { mizrahi: 'mizrahi', isracard: 'isracard', max: 'max' };

function scraperResultToImport(companyId, result, label) {
  const source = SOURCE[companyId];
  if (!source) throw new Error('ספק לא נתמך: ' + companyId);
  const transactions = [];
  const balances = [];
  const accountLabel = String(label || '').trim().slice(0, 40);
  for (const acc of (result && result.accounts) || []) {
    const account = String(acc.accountNumber || '').slice(-4);
    if (typeof acc.balance === 'number') balances.push({ source, account, accountLabel, balance: acc.balance, date: (acc.balanceDate || new Date().toISOString()).slice(0, 10) });
    for (const t of acc.txns || []) {
      if (typeof t.chargedAmount !== 'number' || !t.chargedAmount) continue;
      transactions.push({
        source,
        account,
        accountLabel,
        date: String(t.date || '').slice(0, 10),
        // bank rows: the money moves on the day itself; card rows: on the billing date
        processedDate: String((source === 'mizrahi' ? t.date : t.processedDate || t.date) || '').slice(0, 10),
        amount: t.chargedAmount,
        description: String(t.description || '').trim(),
        memo: String(t.memo || '').trim(),
        originalAmount: typeof t.originalAmount === 'number' ? t.originalAmount : null,
        originalCurrency: t.originalCurrency || 'ILS',
        installments: t.installments && t.installments.total > 1 ? `${t.installments.number}/${t.installments.total}` : '',
        identifier: t.identifier == null ? '' : String(t.identifier),
        pending: t.status === 'pending',
      });
    }
  }
  return { transactions, balances };
}

function buildImportFile(parts) {
  const out = { kind: 'family-finance', version: 1, createdAt: new Date().toISOString(), transactions: [], balances: [], assets: [] };
  for (const p of parts) {
    if (p.transactions) out.transactions.push(...p.transactions);
    if (p.balances) out.balances.push(...p.balances);
    if (p.assets) out.assets.push(...p.assets);
  }
  return out;
}

module.exports = { scraperResultToImport, buildImportFile };
