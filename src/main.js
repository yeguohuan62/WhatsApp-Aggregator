const { app, BrowserWindow, ipcMain, shell, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const MAX_ACCOUNTS = 20;
const WA_URL = 'https://web.whatsapp.com/';
let managerWindow = null;
const accountWindows = new Map();

function dataRoot() {
  const dir = path.join(app.getPath('userData'), 'accounts');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function configPath() {
  return path.join(app.getPath('userData'), 'accounts.json');
}
function readAccounts() {
  try {
    const data = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return Array.isArray(data) ? data.slice(0, MAX_ACCOUNTS) : [];
  } catch {
    return [];
  }
}
function writeAccounts(items) {
  fs.writeFileSync(configPath(), JSON.stringify(items, null, 2), 'utf8');
}
function safeId(id) {
  return String(id).replace(/[^a-zA-Z0-9_-]/g, '');
}
function accountPartition(id) {
  return `persist:wa-${safeId(id)}`;
}

function createManager() {
  managerWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 620,
    title: 'WhatsApp 聚合多开',
    backgroundColor: '#111b21',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  managerWindow.loadFile(path.join(__dirname, 'index.html'));
  managerWindow.on('closed', () => { managerWindow = null; });
}

function openAccountWindow(account) {
  const id = safeId(account.id);
  const existing = accountWindows.get(id);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }

  const partition = accountPartition(id);
  const ses = session.fromPartition(partition);
  // Keep account storage isolated. Only ordinary WhatsApp Web navigation is loaded.
  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = ['notifications', 'media', ' microphone'];
    callback(allowed.includes(permission));
  });

  const win = new BrowserWindow({
    width: 1120,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    title: `WhatsApp · ${account.name}`,
    backgroundColor: '#111b21',
    autoHideMenuBar: true,
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  accountWindows.set(id, win);
  win.loadURL(WA_URL);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://web.whatsapp.com/')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('page-title-updated', (event, title) => {
    event.preventDefault();
    win.setTitle(`WhatsApp · ${account.name}`);
  });
  win.on('closed', () => accountWindows.delete(id));
}

function sendAccounts() {
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.webContents.send('accounts:updated', readAccounts());
  }
}

ipcMain.handle('accounts:list', () => readAccounts());
ipcMain.handle('accounts:add', (_event, payload) => {
  const items = readAccounts();
  if (items.length >= MAX_ACCOUNTS) throw new Error(`最多管理 ${MAX_ACCOUNTS} 个账号`);
  const name = String(payload?.name || '').trim();
  const group = String(payload?.group || '未分组').trim() || '未分组';
  const note = String(payload?.note || '').trim();
  if (!name) throw new Error('请输入账号名称');
  if (items.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('账号名称已存在');
  const item = { id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`, name, group, note };
  items.push(item);
  writeAccounts(items);
  sendAccounts();
  return items;
});
ipcMain.handle('accounts:update', (_event, payload) => {
  const items = readAccounts();
  const item = items.find(x => x.id === payload?.id);
  if (!item) throw new Error('找不到该账号');
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('账号名称不能为空');
  if (items.some(x => x.id !== item.id && x.name.toLowerCase() === name.toLowerCase())) throw new Error('账号名称已存在');
  item.name = name;
  item.group = String(payload.group || '未分组').trim() || '未分组';
  item.note = String(payload.note || '').trim();
  writeAccounts(items);
  sendAccounts();
  return items;
});
ipcMain.handle('accounts:delete', (_event, id) => {
  const items = readAccounts();
  const item = items.find(x => x.id === id);
  if (!item) return items;
  const win = accountWindows.get(safeId(id));
  if (win && !win.isDestroyed()) win.close();
  const next = items.filter(x => x.id !== id);
  writeAccounts(next);
  // Deliberately do not delete session files automatically; this avoids accidental loss.
  sendAccounts();
  return next;
});
ipcMain.handle('accounts:open', (_event, id) => {
  const item = readAccounts().find(x => x.id === id);
  if (!item) throw new Error('找不到该账号');
  openAccountWindow(item);
  return true;
});
ipcMain.handle('accounts:openMany', async (_event, ids) => {
  const items = readAccounts().filter(x => ids.includes(x.id));
  for (let i = 0; i < items.length; i++) {
    openAccountWindow(items[i]);
    if (i < items.length - 1) await new Promise(r => setTimeout(r, 1800));
  }
  return items.length;
});
ipcMain.handle('app:openData', () => shell.openPath(app.getPath('userData')));

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createManager();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createManager();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
