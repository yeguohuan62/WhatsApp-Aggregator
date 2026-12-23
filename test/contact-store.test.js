const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {saveContactPhone,getContactPhone} = require('../src/contact-store');

test('contact phone remains available after the WhatsApp info panel is closed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-contact-cache-'));
  try {
    const saved = saveContactPhone(dir, 'account_01', 's109 Pablo Coylla', '+54 9 2984 28-4340');
    assert.equal(saved.number, '+5492984284340');
    const restored = getContactPhone(dir, 'account_01', 'S109 PABLO COYLLA');
    assert.equal(restored.number, '+5492984284340');
    assert.equal(restored.region, '阿根廷');
    assert.equal(restored.zone, 'America/Argentina/Buenos_Aires');
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
  }
});

test('contact phone cache is isolated by account and invalid numbers are rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-contact-cache-'));
  try {
    saveContactPhone(dir, 'account_01', 'Pablo', '+54 9 2984 28-4340');
    assert.equal(getContactPhone(dir, 'account_02', 'Pablo'), null);
    assert.throws(() => saveContactPhone(dir, 'account_01', 'Pablo', 'not a phone'));
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
  }
});
