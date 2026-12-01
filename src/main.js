const { app, BrowserWindow, WebContentsView, ipcMain, shell, session, Menu, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const MAX_ACCOUNTS = 20;
const WA_URL = 'https://web.whatsapp.com/';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

let managerWindow = null;
let activeView = null;
let activeAccountId = null;
let activeViewDetachedForDialog = false;
const accountViews = new Map();
const translationCache = new Map();

function translationSettingsPath() {
  return path.join(app.getPath('userData'), 'translation-settings.json');
}
function readTranslationSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(translationSettingsPath(), 'utf8'));
    return {
      apiKeyEncrypted: data.apiKeyEncrypted || '',
      autoTranslate: data.autoTranslate !== false,
      targetLanguage: data.targetLanguage || 'Chinese (Simplified)'
    };
  } catch {
    return { apiKeyEncrypted: '', autoTranslate: true, targetLanguage: 'Chinese (Simplified)' };
  }
}
function publicTranslationSettings() {
  const settings = readTranslationSettings();
  return {
    hasApiKey: Boolean(settings.apiKeyEncrypted),
    autoTranslate: settings.autoTranslate,
    targetLanguage: settings.targetLanguage
  };
}
function getTranslationApiKey() {
  const encrypted = readTranslationSettings().apiKeyEncrypted;
  if (!encrypted) return '';
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows 安全存储不可用，无法安全读取 API Key');
  return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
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
function sendAccounts() {
  if (managerWindow && !managerWindow.isDestroyed()) {
    managerWindow.webContents.send('accounts:updated', readAccounts());
  }
}
function contentBounds() {
  const { width, height } = managerWindow.getContentBounds();
  return { x: 246, y: 76, width: Math.max(320, width - 246), height: Math.max(240, height - 76) };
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
function createAccountView(account) {
  const partition = accountPartition(account.id);
  const ses = session.fromPartition(partition);
  ses.setUserAgent(CHROME_UA, 'zh-CN,zh,en-US,en');
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(['notifications', 'media', 'audioCapture', 'videoCapture'].includes(permission));
  });

  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'wa-preload.js')
    }
  });

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://web.whatsapp.com/')) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  view.webContents.on('page-title-updated', (event) => event.preventDefault());
  view.webContents.on('dom-ready', () => injectTranslationAgent(view));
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
function translationAgentSource() {
  return `(() => {
    if (window.__waTranslateAgentInstalled) return;
    window.__waTranslateAgentInstalled = true;
    let settings = { autoTranslate: true, targetLanguage: 'Chinese (Simplified)' };
    const style = document.createElement('style');
    style.textContent = '.wa-translation-box{margin:4px 0 2px;padding:5px 8px;border-left:2px solid #20c46b;background:rgba(32,196,107,.08);border-radius:5px;color:#d7f7e5;font-size:12px;line-height:1.5;white-space:pre-wrap;max-width:100%;overflow-wrap:anywhere}.wa-translation-label{font-size:10px;color:#20c46b;margin-bottom:2px}.wa-translation-button{border:0;background:transparent;color:#20c46b;font-size:10px;cursor:pointer;padding:2px 0}.wa-translation-error{color:#ffb5a8;font-size:10px}';
    (document.head || document.documentElement).appendChild(style);
    const groupWords = /participants?|participantes?|成员|位成员|群组|群聊|group info|informaci[oó]n del grupo/i;
    function activeChatIsGroup() {
      const header = document.querySelector('#main header');
      if (!header) return true;
      const headerText = (header.innerText || '') + ' ' + [...header.querySelectorAll('[aria-label],[title],[data-icon]')].map(n => [n.getAttribute('aria-label'),n.getAttribute('title'),n.getAttribute('data-icon')].join(' ')).join(' ');
      if (groupWords.test(headerText)) return true;
      const groupIcon = header.querySelector('[data-icon*="group"],[data-testid*="group"]');
      if (groupIcon) return true;
      return false;
    }
    function messageText(node) {
      const parts = [...node.querySelectorAll('[data-testid="selectable-text"],.selectable-text')];
      const text = (parts.length ? parts.map(n => n.innerText || n.textContent || '').join(' ') : '').trim();
      return text.slice(0, 3000);
    }
    async function translateNode(node, box, text) {
      if (box.dataset.busy === '1' || box.dataset.done === '1') return;
      box.dataset.busy = '1';
      box.innerHTML = '<span class="wa-translation-label">正在翻译…</span>';
      try {
        const result = await window.waTranslate.translate(text);
        box.innerHTML = '<div class="wa-translation-label">中文翻译</div><div></div>';
        box.lastElementChild.textContent = result;
        box.dataset.done = '1';
      } catch (err) {
        box.innerHTML = '';
        const error = document.createElement('span');
        error.className = 'wa-translation-error';
        error.textContent = err.message || '翻译失败';
        box.appendChild(error);
      } finally { box.dataset.busy = '0'; }
    }
    function processMessages() {
      if (activeChatIsGroup()) {
        document.querySelectorAll('#main .wa-translation-box').forEach(box => box.remove());
        document.querySelectorAll('#main [data-wa-translation-ready]').forEach(node => delete node.dataset.waTranslationReady);
        return;
      }
      const nodes = document.querySelectorAll('#main .message-in, #main .message-out');
      for (const node of nodes) {
        if (node.dataset.waTranslationReady === '1') continue;
        const text = messageText(node);
        if (!text || text.length < 2) continue;
        if (settings.targetLanguage.startsWith('Chinese') && /[\\u3400-\\u9fff]/.test(text)) continue;
        node.dataset.waTranslationReady = '1';
        const box = document.createElement('div');
        box.className = 'wa-translation-box';
        const button = document.createElement('button');
        button.className = 'wa-translation-button';
        button.textContent = '翻译';
        button.addEventListener('click', () => translateNode(node, box, text));
        box.appendChild(button);
        node.appendChild(box);
        if (settings.autoTranslate) translateNode(node, box, text);
      }
    }
    window.addEventListener('wa-translation-settings', event => {
      settings = { ...settings, ...(event.detail || {}) };
      if (settings.autoTranslate) processMessages();
    });
    const observer = new MutationObserver(() => {
      clearTimeout(window.__waTranslateTimer);
      window.__waTranslateTimer = setTimeout(processMessages, 500);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(processMessages, 2500);
    window.__waTranslateRefresh = processMessages;
    processMessages();
  })();`;
}
function injectTranslationAgent(view) {
  if (!view || view.webContents.isDestroyed()) return;
  view.webContents.executeJavaScript(translationAgentSource()).then(() => {
    if (!view.webContents.isDestroyed()) view.webContents.send('translation:settings', publicTranslationSettings());
  }).catch(() => {});
}
function broadcastTranslationSettings() {
  const settings = publicTranslationSettings();
  for (const view of accountViews.values()) {
    if (!view.webContents.isDestroyed()) view.webContents.send('translation:settings', settings);
  }
}
function extractResponseText(data) {
  if (typeof data.output_text === 'string') return data.output_text.trim();
  const parts = [];
  for (const item of data.output || []) {
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) parts.push(content.text);
    }
  }
  return parts.join('\\n').trim();
}
ipcMain.handle('translation:get-settings', () => publicTranslationSettings());
ipcMain.handle('translation:save-settings', (_event, payload) => {
  const old = readTranslationSettings();
  const next = {
    apiKeyEncrypted: old.apiKeyEncrypted,
    autoTranslate: payload?.autoTranslate !== false,
    targetLanguage: String(payload?.targetLanguage || 'Chinese (Simplified)').slice(0, 40)
  };
  const apiKey = String(payload?.apiKey || '').trim();
  if (apiKey) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows 安全存储不可用，无法安全保存 API Key');
    next.apiKeyEncrypted = safeStorage.encryptString(apiKey).toString('base64');
  }
  fs.writeFileSync(translationSettingsPath(), JSON.stringify(next, null, 2), 'utf8');
  broadcastTranslationSettings();
  return publicTranslationSettings();
});
ipcMain.handle('translation:translate', async (event, payload) => {
  const sourceText = String(payload?.text || '').trim();
  if (!sourceText || sourceText.length > 3000) throw new Error('消息为空或超过 3000 个字符');
  const senderIsAccount = [...accountViews.values()].some(view => !view.webContents.isDestroyed() && view.webContents.id === event.sender.id);
  if (!senderIsAccount) throw new Error('无权执行此翻译请求');
  const settings = readTranslationSettings();
  const apiKey = getTranslationApiKey();
  if (!apiKey) throw new Error('请先在软件的翻译设置中填写 OpenAI API Key');
  const cacheKey = settings.targetLanguage + ':' + sourceText;
  if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: 'gpt-6.2-sol',
      instructions: 'Translate the user-provided chat message into ' + settings.targetLanguage + '. Preserve meaning, tone, names, emojis and line breaks. Return only the translation, with no explanation. If the text is already in the target language, return it unchanged.',
      input: sourceText,
      max_output_tokens: 700
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || ('OpenAI API 请求失败：HTTP ' + response.status));
  const translated = extractResponseText(data);
  if (!translated) throw new Error('API 没有返回翻译结果');
  translationCache.set(cacheKey, translated);
  if (translationCache.size > 500) translationCache.delete(translationCache.keys().next().value);
  return translated;
});

function showAccountView(account) {
  if (!managerWindow || managerWindow.isDestroyed()) return;
  if (activeAccountId === account.id && activeView) {
    managerWindow.focus();
    return;
  }

  // Detach the previous view without closing it. Each account keeps its live
  // WhatsApp Web renderer and persistent session, so switching is immediate.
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
  managerWindow.contentView.addChildView(view);
  view.setBounds(contentBounds());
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
  item.group = String(payload.group || '未分组').trim() || '未分组';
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
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createManager();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
