const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { isValidAccountId, createAccountPartition, isAllowedPermission, isAllowedExternalUrl, isTrustedManagerUrl, parseWhatsAppUnreadCount, isRefreshShortcut } = require('../src/security');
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

test('IPC accepts only the exact local manager document', () => {
  const expected = path.join(__dirname, '..', 'src', 'index.html');
  const trusted = pathToFileURL(expected).href;
  assert.equal(isTrustedManagerUrl(trusted, expected), true);
  assert.equal(isTrustedManagerUrl('https://web.whatsapp.com/', expected), false);
  assert.equal(isTrustedManagerUrl('file:///C:/other/index.html', expected), false);
  assert.equal(isTrustedManagerUrl(trusted + '?untrusted=1', expected), false);
  assert.equal(isTrustedManagerUrl('javascript:alert(1)', expected), false);
});

test('WhatsApp title unread counters are detected without false positives', () => {
  assert.equal(parseWhatsAppUnreadCount('(3) WhatsApp'), 3);
  assert.equal(parseWhatsAppUnreadCount('WhatsApp (12)'), 12);
  assert.equal(parseWhatsAppUnreadCount('2 unread messages'), 2);
  assert.equal(parseWhatsAppUnreadCount('WhatsApp'), 0);
  assert.equal(parseWhatsAppUnreadCount('WhatsApp Web'), 0);
  assert.equal(parseWhatsAppUnreadCount('(0) WhatsApp'), 0);
  assert.equal(parseWhatsAppUnreadCount(''), 0);
});

test('refresh shortcuts are recognized only for F5 and Ctrl/Cmd+R keydown', () => {
  assert.equal(isRefreshShortcut({ type: 'keyDown', key: 'F5' }), true);
  assert.equal(isRefreshShortcut({ type: 'keyDown', key: 'r', control: true }), true);
  assert.equal(isRefreshShortcut({ type: 'keyDown', key: 'r', meta: true }), true);
  assert.equal(isRefreshShortcut({ type: 'keyDown', key: 'r', alt: true, control: true }), false);
  assert.equal(isRefreshShortcut({ type: 'keyUp', key: 'F5' }), false);
  assert.equal(isRefreshShortcut({ type: 'keyDown', key: 'a', control: true }), false);
});
