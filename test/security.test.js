const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidAccountId, createAccountPartition, isAllowedPermission, isAllowedExternalUrl } = require('../src/security');
test('account IDs reject path tricks, invalid characters and overlong IDs', () => {
  assert.equal(isValidAccountId('1733000000000_ab12cd'), true);
  assert.equal(isValidAccountId('work-account_2'), true);
  for (const id of ['', '../escape', 'id:other', 'a'.repeat(65), 'has space', 'é']) {
    assert.equal(isValidAccountId(id), false);
    assert.throws(() => createAccountPartition(id));
  }
});
test('each valid account receives its own persistent partition', () => {
  assert.equal(createAccountPartition('account_1'), 'persist:wa-account_1');
  assert.notEqual(createAccountPartition('account_1'), createAccountPartition('account1'));
});
test('only WhatsApp notifications and audio/video media are permitted', () => {
  assert.equal(isAllowedPermission('https://web.whatsapp.com', 'notifications'), true);
  assert.equal(isAllowedPermission('https://web.whatsapp.com', 'media', ['audio', 'video']), true);
  assert.equal(isAllowedPermission('https://web.whatsapp.com', 'media'), true);
  assert.equal(isAllowedPermission('https://web.whatsapp.com', 'media', ['geolocation']), false);
  assert.equal(isAllowedPermission('https://example.com', 'notifications'), false);
  assert.equal(isAllowedPermission('https://web.whatsapp.com', 'clipboard-read'), false);
});
test('external navigation only allows public HTTPS URLs', () => {
  assert.equal(isAllowedExternalUrl('https://example.com/path'), true);
  for (const url of ['http://example.com', 'javascript:alert(1)', 'file:///C:/Windows/win.ini',
    'https://localhost', 'https://127.0.0.1', 'https://192.168.1.10',
    'https://user:pass@example.com', 'https://example.com:8443']) assert.equal(isAllowedExternalUrl(url), false, url);
});
