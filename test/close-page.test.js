const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const closePage = require('../src/close-page');
test('wait for page destruction before clearing session', async () => {
  const page = new EventEmitter();
  page.isDestroyed = () => false;
  let closed = false;
  page.close = () => setImmediate(() => { closed = true; page.emit('destroyed'); });
  await closePage(page);
  assert.equal(closed, true);
});
test('failed or stalled close rejects and removes listeners', async () => {
  const page = new EventEmitter();
  page.isDestroyed = () => false;
  page.close = () => {};
  await assert.rejects(closePage(page, 5), /超时/);
  page.close = () => { throw Error('closed failed'); };
  await assert.rejects(closePage(page), /closed failed/);
  assert.equal(page.listenerCount('destroyed'), 0);
  await closePage({isDestroyed: () => true});
});
