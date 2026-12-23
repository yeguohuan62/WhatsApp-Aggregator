const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('switching accounts retains their views past the former idle timeout', () => {
  const source = fs.readFileSync(require.resolve('../src/main.js'), 'utf8');
  const extract = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
  const timers = [];
  const closed = [];
  const views = new Map();
  let now = 0;
  const context = {
    accountViews: views,
    clearingAccounts: new Set(),
    appLock: {locked:false, attach() {}},
    activeView: null,
    activeAccountId: null,
    activeViewDetachedForDialog: false,
    isDestroyedSafely: value => !value || !!value.destroyed,
    getLiveWebContents: view => view?.webContents,
    clearUnreadState() {},
    updateActiveViewBounds() {},
    installRefreshShortcut() {},
    installLockShortcut() {},
    contentBounds: () => ({}),
    createAccountView(account) {
      const view = {setBounds() {}, webContents: {isCrashed: () => false,
        close: () => closed.push(account.id)}};
      views.set(account.id, view);
      return view;
    },
    setInterval(fn) {timers.push(fn); return {unref() {}};},
    clearInterval() {},
    Date: class extends Date { static now() { return now; } },
    __dirname: '/app',
    path: require('node:path'),
    BrowserWindow: class {
      constructor() {
        this.webContents = {send() {}, on() {}};
        this.contentView = {addChildView() {}, removeChildView() {}};
      }
      loadFile() {}
      setMenu() {}
      on() {}
      focus() {}
    }
  };
  vm.createContext(context);
  vm.runInContext(
    extract('function detachActiveView()', 'function updateActiveViewBounds()') +
    extract('function showAccountView(account)', 'function openAccountWindow(account)') +
    extract('function createManager()', 'for (const [channel, action]'), context);
  context.createManager();
  context.showAccountView({id:'first'});
  const first = views.get('first');
  context.showAccountView({id:'second'});
  now += 30 * 60 * 1000;
  for (const timer of timers) timer();
  context.showAccountView({id:'first'});
  assert.equal(views.get('first'), first);
  assert.equal(views.size, 2);
  assert.deepEqual(closed, []);
  assert.equal(timers.length, 0, 'manager must not schedule idle eviction');
  assert.doesNotMatch(source, /hibernateIdleViews|IDLE_VIEW_TTL_MS|accountLastUsed/);
  assert.equal((source.match(/backgroundThrottling:\s*false/g) || []).length, 2);
});
