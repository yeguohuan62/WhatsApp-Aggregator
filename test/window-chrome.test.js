const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const main = fs.readFileSync(require.resolve('../src/main.js'), 'utf8');
const preload = fs.readFileSync(require.resolve('../src/preload.js'), 'utf8');

test('window controls accept only trusted manager events and toggle maximize', () => {
  const handlers = {};
  const actions = [];
  const win = {
    maximized: false,
    minimize() { actions.push('minimize'); },
    maximize() { this.maximized = true; actions.push('maximize'); },
    unmaximize() { this.maximized = false; actions.push('unmaximize'); },
    close() { actions.push('close'); },
    isMaximized() { return this.maximized; }
  };
  const context = {
    managerWindow: win,
    ipcMain: {handle(name, handler) {handlers[name] = handler;}},
    assertTrustedManager(event) {if (!event.trusted) throw Error('untrusted');}
  };
  const snippet = main.slice(main.indexOf("for (const [channel, action]"), main.indexOf("ipcMain.handle('lock:menu'"));
  vm.runInNewContext(snippet, context);
  for (const handler of Object.values(handlers)) assert.throws(() => handler({}), /untrusted/);
  const event = {trusted:true};
  handlers['window:minimize'](event);
  handlers['window:toggle-maximize'](event);
  assert.equal(handlers['window:is-maximized'](event), true);
  handlers['window:toggle-maximize'](event);
  assert.equal(handlers['window:is-maximized'](event), false);
  handlers['window:close'](event);
  assert.deepEqual(actions, ['minimize', 'maximize', 'unmaximize', 'close']);
  assert.match(main, /event\.senderFrame !== event\.sender\.mainFrame/);
  assert.doesNotMatch(preload, /exposeInMainWorld\([^\n]*ipcRenderer/);
});

test('native view remains below titlebar and is clipped to content bounds', () => {
  const snippet = main.slice(main.indexOf('let managerLayoutWidths ='), main.indexOf('function detachActiveView()'));
  const context = {SIDEBAR_WIDTH:224, managerWindow:{getContentBounds:()=>({width:1000,height:700})}};
  vm.runInNewContext(snippet + '\nthis.getBounds = contentBounds; this.setRect = value => { managerContentRect = value; };', context);
  assert.equal(context.getBounds().y, 36);
  context.setRect({x:210,y:36,width:900,height:800});
  const bounds = context.getBounds();
  assert.equal(bounds.x,210);
  assert.equal(bounds.y,36);
  assert.equal(bounds.width,790);
  assert.equal(bounds.height,664);
});

test('lock shortcut works while the WhatsApp view has focus', () => {
  let listener, prevented = false, lockedWindow;
  const managerWindow = {};
  const context = {
    managerWindow,
    isDestroyedSafely: () => false,
    appLock: {lockNow(win) {lockedWindow = win;}}
  };
  const start = main.indexOf('function installLockShortcut(');
  const end = main.indexOf('\n}', start) + 2;
  vm.runInNewContext(main.slice(start, end) + '\nthis.install = installLockShortcut;', context);
  context.install({on(_name, fn) {listener = fn;}});
  listener({preventDefault() {prevented = true;}}, {type:'keyDown',control:true,shift:true,key:'L'});
  assert.equal(prevented, true);
  assert.equal(lockedWindow, managerWindow);
});
