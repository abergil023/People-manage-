'use strict';
// Credentials vault: AES-256-GCM, key from scrypt(master password). The file never leaves this computer.
const crypto = require('node:crypto');
const fs = require('node:fs');

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function deriveKey(password, salt) {
  return crypto.scryptSync(String(password).normalize('NFC'), salt, 32, SCRYPT);
}

function encrypt(obj, password) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(password, salt);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
}

function decrypt(text, password) {
  const box = JSON.parse(text);
  if (box.v !== 1) throw new Error('גרסת קובץ לא מוכרת');
  const key = deriveKey(password, Buffer.from(box.salt, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  d.setAuthTag(Buffer.from(box.tag, 'base64'));
  try {
    return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8'));
  } catch {
    throw new Error('סיסמת־האב שגויה או שהקובץ פגום');
  }
}

function writeVault(path, obj, password) {
  fs.writeFileSync(path, encrypt(obj, password), { mode: 0o600 });
}

function readVault(path, password) {
  return decrypt(fs.readFileSync(path, 'utf8'), password);
}

module.exports = { encrypt, decrypt, writeVault, readVault };
