const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldNotifyUnreadIncrease } = require('../src/notification-policy');

const base = {
  previousCount: 1,
  nextCount: 2,
  isActive: false,
  now: 30000,
  lastGlobalAt: 0,
  lastAccountAt: 0
};

test('notifies only when unread count increases for a background account', () => {
  assert.equal(shouldNotifyUnreadIncrease(base), true);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, nextCount: 1 }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, nextCount: 0 }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, isActive: true }), false);
});

test('throttles notification bursts globally and per account', () => {
  assert.equal(shouldNotifyUnreadIncrease({ ...base, now: 5000 }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, now: 11000, lastAccountAt: 5000 }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, now: 13000, lastAccountAt: 0 }), true);
});

test('rejects invalid counters and timestamps', () => {
  assert.equal(shouldNotifyUnreadIncrease({ ...base, previousCount: -1 }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, nextCount: Number.NaN }), false);
  assert.equal(shouldNotifyUnreadIncrease({ ...base, now: Number.NaN }), false);
});
