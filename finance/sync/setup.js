'use strict';
// One-time setup: store the login details for Mizrahi, Isracard and Max in an encrypted file on this computer.
const fs = require('node:fs');
const path = require('node:path');
const { ask, yes } = require('./prompt');
const { writeVault, readVault } = require('./crypto');

const VAULT = path.join(__dirname, 'credentials.enc');

const PROVIDERS = [
  { id: 'mizrahi', name: 'מזרחי-טפחות', labels: ['עו"ש מזרחי משותף'], fields: [['username', 'שם משתמש'], ['password', 'סיסמה', true]] },
  { id: 'isracard', name: 'ישראכרט', labels: ['ישראכרט של שליו'], fields: [['id', 'תעודת זהות'], ['card6Digits', '6 הספרות האחרונות של הכרטיס'], ['password', 'סיסמה', true]] },
  { id: 'max', name: 'מקס', labels: ['מקס של שליו', 'מקס של רוני'], fields: [['username', 'שם משתמש'], ['password', 'סיסמה', true]] },
];

async function main() {
  console.log('\nהגדרת פרטי התחברות לסנכרון (קריאה בלבד).');
  console.log('הפרטים נשמרים מוצפנים בקובץ credentials.enc במחשב הזה בלבד. הם לא נשלחים לשום מקום חוץ מאתרי הבנק וחברות האשראי.\n');

  let vault = { accounts: [] };
  let master;
  if (fs.existsSync(VAULT)) {
    master = await ask('סיסמת־אב קיימת: ', { hidden: true });
    vault = readVault(VAULT, master);
    console.log('חשבונות שמורים: ' + (vault.accounts.map(a => `${a.label}`).join(', ') || 'אין'));
    if (await yes('למחוק את כולם ולהתחיל מחדש?')) vault.accounts = [];
  } else {
    for (;;) {
      master = await ask('בחרו סיסמת־אב (לפחות 10 תווים): ', { hidden: true });
      if (master.length < 10) { console.log('קצרה מדי.'); continue; }
      if (master !== await ask('שוב, לאימות: ', { hidden: true })) { console.log('לא תואם, נסו שוב.'); continue; }
      break;
    }
  }

  for (const p of PROVIDERS) {
    while (await yes(`להוסיף חשבון ${p.name}?`)) {
      const credentials = {};
      for (const [key, label, hidden] of p.fields) credentials[key] = await ask(`  ${label}: `, { hidden: !!hidden });
      const taken = vault.accounts.filter(a => a.provider === p.id).length;
      const suggested = p.labels[taken] || `${p.name} ${taken + 1}`;
      const label = (await ask(`  כינוי לחשבון (Enter = "${suggested}"): `)) || suggested;
      vault.accounts.push({ provider: p.id, label, credentials });
      console.log('  נשמר.');
    }
  }

  writeVault(VAULT, vault, master);
  console.log(`\nנשמרו ${vault.accounts.length} חשבונות ב־${VAULT}`);
  console.log('עכשיו מריצים: npm run sync');
}

main().catch(e => { console.error('שגיאה: ' + e.message); process.exit(1); });
