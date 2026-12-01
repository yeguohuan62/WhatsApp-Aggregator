const { app, BrowserWindow, WebContentsView, ipcMain, shell, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const MAX_ACCOUNTS = 20;
// Keep only the six most recently used live WebContentsViews in memory.
// Each account's persistent session partition remains on disk after a view is closed.
const MAX_CACHED_VIEWS = 6;
const IDLE_HIBERNATION_MS = 20 * 60 * 1000;
const HIBERNATION_CHECK_MS = 60 * 1000;
const accountLastUsed = new Map();
const WA_URL = 'https://web.whatsapp.com/';
const WA_ORIGIN = 'https://web.whatsapp.com';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

let managerWindow = null;
let activeView = null;
let activeAccountId = null;
let activeViewDetachedForDialog = false;
const accountViews = new Map();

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
function sendAccounts() {
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.webContents.send('accounts:updated', readAccounts());
  }
}
function contentBounds() {
  const { width, height } = managerWindow.getContentBounds();
  return { x: 224, y: 0, width: Math.max(320, width - 224), height: Math.max(240, height) };
}
function detachActiveView() {
  if (!activeView || !managerWindow || managerWindow.isDestroyed()) return;
  try {
    managerWindow.contentView.removeChildView(activeView);
  } catch {}
}
function disposeAccountView(id) {
  const view = accountViews.get(id);
  if (!view) return;
  try {
    if (managerWindow && !managerWindow.isDestroyed()) {
      managerWindow.contentView.removeChildView(view);
    }
    view.webContents.close();
  } catch {}
  accountViews.delete(id);
  accountLastUsed.delete(id);
  if (activeAccountId === id) {
    activeView = null;
    activeAccountId = null;
    activeViewDetachedForDialog = false;
  }
}
function updateActiveViewBounds() {
  if (activeView && managerWindow && !managerWindow.isDestroyed() && !activeViewDetachedForDialog) {
    activeView.setBounds(contentBounds());
  }
}
function touchAccountView(id, view) {
  // Map insertion order is used as an LRU list: oldest entry first.
  accountViews.delete(id);
  accountViews.set(id, view);
  accountLastUsed.set(id, Date.now());
}
function trimAccountViewCache() {
  while (accountViews.size > MAX_CACHED_VIEWS) {
    const oldestId = accountViews.keys().next().value;
    if (oldestId === activeAccountId) {
      // The active page must never be evicted; move it to the newest position.
      const active = accountViews.get(oldestId);
      touchAccountView(oldestId, active);
      continue;
    }
    disposeAccountView(oldestId);
  }
}
function hibernateIdleViews() {
  const now = Date.now();
  for (const [id] of accountViews) {
    if (id === activeAccountId) continue;
    const lastUsed = accountLastUsed.get(id) || now;
    if (now - lastUsed >= IDLE_HIBERNATION_MS) {
      disposeAccountView(id);
    }
  }
}
function createAccountView(account) {
  const partition = accountPartition(account.id);
  const ses = session.fromPartition(partition);
  ses.setUserAgent(CHROME_UA, 'zh-CN,zh,en-US,en');
  // Only WhatsApp Web may request notifications. Camera, microphone,
  // media capture, geolocation, clipboard and all other permissions are denied.
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    let requestingOrigin = '';
    try {
      requestingOrigin = new URL(details?.requestingUrl || webContents.getURL()).origin;
    } catch {}
    callback(requestingOrigin === WA_ORIGIN && permission === 'notifications');
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    let origin = '';
    try { origin = new URL(requestingOrigin || webContents?.getURL() || '').origin; } catch {}
    return origin === WA_ORIGIN && permission === 'notifications';
  });

  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true,
    }
  });

  view.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && parsed.origin === WA_ORIGIN) return { action: 'allow' };
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.href);
      }
    } catch {}
    return { action: 'deny' };
  });
  // Keep top-level navigation inside WhatsApp Web. External HTTP(S) links
  // are opened in the system browser; non-web protocols are rejected.
  view.webContents.on('will-navigate', (event, targetUrl) => {
    let parsed;
    try { parsed = new URL(targetUrl); } catch { event.preventDefault(); return; }
    if (parsed.origin === WA_ORIGIN && parsed.protocol === 'https:') return;
    event.preventDefault();
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      shell.openExternal(parsed.href);
    }
  });
  view.webContents.on('page-title-updated', (event) => event.preventDefault());
  view.webContents.on('render-process-gone', (_event, details) => {
    if (managerWindow && !managerWindow.isDestroyed()) {
      managerWindow.webContents.send('account:error', {
        id: account.id,
        message: `WhatsApp 页面进程已退出（${details.reason}）。请重新选择该账号。`
      });
    }
  });
  accountViews.set(account.id, view);
  view.webContents.loadURL(WA_URL).then(() => {
    if (managerWindow && !managerWindow.isDestroyed()) {
      managerWindow.webContents.send('account:loading', { id: account.id, name: account.name });
    }
  }).catch((error) => {
    if (managerWindow && !managerWindow.isDestroyed()) {
      managerWindow.webContents.send('account:error', { id: account.id, message: error.message });
    }
  });
  return view;
}
function showAccountView(account) {
  if (!managerWindow || managerWindow.isDestroyed()) return;
  if (activeAccountId === account.id && activeView) {
    managerWindow.focus();
    return;
  }

  // Detach the previous view without closing it. Chromium automatically
  // throttles background rendering/timers for detached account views.
  detachActiveView();

  let view = accountViews.get(account.id);
  if (!view || view.webContents.isDestroyed()) {
    view = createAccountView(account);
  } else {
    managerWindow.webContents.send('account:loading', { id: account.id, name: account.name });
  }

  activeView = view;
  activeAccountId = account.id;
  activeViewDetachedForDialog = false;
  touchAccountView(account.id, view);
  managerWindow.contentView.addChildView(view);
  view.setBounds(contentBounds());
  // Evict least-recently-used inactive views after the new active view is attached.
  // Persistent per-account sessions keep login data for a later reload.
  trimAccountViewCache();
  managerWindow.focus();
}

function createManager() {
  managerWindow = new BrowserWindow({
    width: 1320,
    height: 850,
    minWidth: 980,
    minHeight: 650,
    title: 'WhatsApp 聚合多开 V2',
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
  managerWindow.on('resize', updateActiveViewBounds);
  managerWindow.on('closed', () => {
    for (const [id, view] of accountViews) {
      try { view.webContents.close(); } catch {}
    }
    accountViews.clear();
    activeView = null;
    activeAccountId = null;
    managerWindow = null;
  });
}

ipcMain.handle('ui:dialog-open', () => {
  if (activeView && managerWindow && !managerWindow.isDestroyed() && !activeViewDetachedForDialog) {
    managerWindow.contentView.removeChildView(activeView);
    activeViewDetachedForDialog = true;
  }
  return true;
});
ipcMain.handle('ui:dialog-close', () => {
  if (activeView && managerWindow && !managerWindow.isDestroyed() && activeViewDetachedForDialog) {
    managerWindow.contentView.addChildView(activeView);
    updateActiveViewBounds();
    activeViewDetachedForDialog = false;
  }
  return true;
});

ipcMain.handle('accounts:list', () => readAccounts());
ipcMain.handle('accounts:reorder', (_event, orderedIds) => {
  if (!Array.isArray(orderedIds) || orderedIds.length > MAX_ACCOUNTS) throw new Error('账号排序数据无效');
  const items = readAccounts();
  const currentIds = new Set(items.map(item => item.id));
  const requestedIds = orderedIds.map(id => String(id));
  if (requestedIds.length !== items.length || new Set(requestedIds).size !== items.length || requestedIds.some(id => !currentIds.has(id))) {
    throw new Error('账号列表已变化，请刷新后重试');
  }
  const byId = new Map(items.map(item => [item.id, item]));
  const reordered = requestedIds.map(id => byId.get(id));
  writeAccounts(reordered);
  sendAccounts();
  return reordered;
});

ipcMain.handle('accounts:add', (_event, payload) => {
  const items = readAccounts();
  if (items.length >= MAX_ACCOUNTS) throw new Error(`最多管理 ${MAX_ACCOUNTS} 个账号`);
  const name = String(payload?.name || '').trim();
  const group = String(payload?.group || '未分组').trim() || '未分组';
  const note = String(payload?.note || '').trim();
  if (!name) throw new Error('请输入账号名称');
  if (items.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('账号名称已存在');
  items.push({ id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`, name, group, note });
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
  // Preserve any legacy group metadata without exposing group management in the UI.
  item.note = String(payload.note || '').trim();
  writeAccounts(items);
  sendAccounts();
  return items;
});
ipcMain.handle('accounts:delete', (_event, id) => {
  const items = readAccounts();
  if (!items.some(x => x.id === id)) return items;
  if (activeAccountId === id) detachActiveView();
  disposeAccountView(id);
  const next = items.filter(x => x.id !== id);
  writeAccounts(next);
  sendAccounts();
  return next;
});
ipcMain.handle('accounts:select', (_event, id) => {
  const account = readAccounts().find(x => x.id === id);
  if (!account) throw new Error('找不到该账号');
  showAccountView(account);
  return true;
});
ipcMain.handle('app:openData', () => shell.openPath(app.getPath('userData')));

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createManager();
  setInterval(hibernateIdleViews, HIBERNATION_CHECK_MS);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createManager();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
