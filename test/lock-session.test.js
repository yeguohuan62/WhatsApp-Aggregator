const test = require('node:test');
const assert = require('node:assert/strict');
const Emitter = require('node:events');
const vm = require('node:vm');
const fs = require('node:fs');

test('lock retains windows and only restores them after PIN validation', () => {
  let submit, starts = 0, enabled = false;
  const windows = new Set();
  class Window extends Emitter {
    constructor() {
      super();
      this.visible = true;
      this.webContents = Object.assign(new Emitter(), { mainFrame: {}, setWindowOpenHandler() {} });
      windows.add(this);
    }
    static getAllWindows() { return [...windows]; }
    isVisible() { return this.visible; }
    isDestroyed() { return !windows.has(this); }
    isMinimized() { return false; }
    hide() { this.visible = false; }
    showInactive() { this.visible = true; this.emit('show'); }
    destroy() { windows.delete(this); this.emit('closed'); }
    loadFile() {}
    focus() {}
    removeMenu() {}
  }
  const powerMonitor = new Emitter();
  const electron = { BrowserWindow: Window, powerMonitor, ipcMain: { handle(_, fn) { submit = fn; } } };
  const pins = { get enabled() { return enabled; }, verify(pin) { if (pin !== '123456') throw Error('wrong'); } };
  const context = { module: {}, __dirname, setInterval: () => ({ unref() {} }),
    require: id => id === 'electron' ? electron : id === './pin' ? () => pins : require(id) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/lock'), 'utf8'), context);
  const lock = context.module.exports('', () => { starts++; new Window(); });
  lock.start();
  new Window();
  const original = [...windows];
  enabled = true;
  for (const trigger of ['lock-screen', 'suspend']) {
    powerMonitor.emit(trigger);
    const sender = [...windows].at(-1).webContents;
    const event = { sender, senderFrame: sender.mainFrame };
    original[0].showInactive();
    assert.equal(submit(event, '000000'), 'wrong');
    assert(original.every(w => !w.isVisible() && !w.isDestroyed()));
    assert.equal(submit(event, '123456'), '');
    assert(original.every(w => w.isVisible() && !w.listenerCount('show')));
    assert.equal(starts, 1);
    assert.equal(windows.size, 2);
  }
});
