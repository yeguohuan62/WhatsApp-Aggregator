const test = require('node:test');
const assert = require('node:assert/strict');
const { validateQuickReply, validateQuickReplyList } = require('../src/quick-replies');

test('validates and normalizes a quick reply', () => {
  assert.deepEqual(validateQuickReply({ title: ' Greeting ', shortcut: '/hi', text: ' Hello ', category: ' Sales ' }),
    { title: 'Greeting', shortcut: '/hi', text: 'Hello', category: 'Sales' });
});

test('rejects invalid shortcut, empty text and oversized content', () => {
  assert.throws(() => validateQuickReply({ title: 'Hi', shortcut: 'hi', text: 'Hello' }));
  assert.throws(() => validateQuickReply({ title: 'Hi', shortcut: '/hi', text: ' ' }));
  assert.throws(() => validateQuickReply({ title: 'Hi', shortcut: '/hi', text: 'x'.repeat(2001) }));
});

test('rejects duplicate IDs and shortcuts', () => {
  const item = { id: 'reply1', title: 'Hi', shortcut: '/hi', text: 'Hello' };
  assert.throws(() => validateQuickReplyList([item, { ...item, id: 'reply2' }]));
  assert.throws(() => validateQuickReplyList([item, { ...item, shortcut: '/bye' }]));
});
