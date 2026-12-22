const { BrowserWindow, ipcMain, powerMonitor, Menu } = require('electron');
const path = require('node:path');

module.exports = function install(file, openManager) {
  const pins = require('./pin')(file);
  let panel, locked = false;
  function show(locking, parent) {
    if (panel && (!locking || locked)) return panel.focus();
    const previous = panel;
    locked = locking;
    const win = new BrowserWindow({
      width: 410, height: 515, resizable: false, parent, modal: !!parent,
      title: '应用锁', backgroundColor: '#10232b',
      webPreferences: { preload: path.join(__dirname, 'lock-preload.js'),
        sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false }
    });
    panel = win;
    win.removeMenu();
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.on('closed', () => { if (panel === win) panel = null; });
    previous?.destroy();
    if (locked) {
      for (const other of BrowserWindow.getAllWindows()) {
        if (other !== win && !other.isDestroyed()) other.destroy();
      }
    }
    win.loadFile(path.join(__dirname, 'lock.html'), {
      query: { mode: locked ? 'unlock' : pins.enabled ? 'edit' : 'setup',
        minutes: String(pins.enabled ? pins.minutes : 5) }
    });
  }
  function lock() { if (pins.enabled && !locked) show(true); }
  ipcMain.handle('pin:submit', (event, old, pin, minutes) => {
    if (!panel || event.sender !== panel.webContents || event.senderFrame !== event.sender.mainFrame) return '请求无效';
    try {
      if (locked) {
        pins.verify(old);
        locked = false;
        openManager();
      } else pins.configure(old, pin, minutes);
      panel.destroy();
      return '';
    } catch (err) { return err.code ? '无法读写锁屏配置' : err.message; }
  });
  powerMonitor.on('lock-screen', lock);
  powerMonitor.on('suspend', lock);
  setInterval(() => {
    if (pins.minutes && powerMonitor.getSystemIdleTime() >= pins.minutes * 60) lock();
  }, 1000).unref();
  return {
    get locked() { return locked; },
    start() { if (pins.enabled) show(true); else openManager(); },
    attach(win) {
      win.setMenu(Menu.buildFromTemplate([{ label: '应用锁', submenu: [
        { label: '立即锁屏', accelerator: 'Ctrl+Shift+L', click: () => pins.enabled ? lock() : show(false, win) },
        { label: '锁屏设置', click: () => show(false, win) }
      ] }]));
      win.setAutoHideMenuBar(false);
      win.setMenuBarVisibility(true);
    }
  };
};
