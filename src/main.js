const { app, BrowserWindow, WebContentsView, ipcMain, shell, session, Menu, Notification, clipboard, safeStorage, net } = require('electron');
const path = require('node:path');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const { isValidAccountId, createAccountPartition, isAllowedPermission, isAllowedExternalUrl, isTrustedManagerUrl, parseWhatsAppUnreadCount, isRefreshShortcut } = require('./security');
const { shouldNotifyUnreadIncrease } = require('./notification-policy');
const { validateQuickReply, validateQuickReplyList } = require('./quick-replies');
const { parseAccountProxy, proxyIsEnabled, normalizeCredentials, publicAccount, proxyEndpoint } = require('./proxy-config');
const { createProxyRuntime } = require('./proxy-runtime');
const proxyRuntime = createProxyRuntime({ safeStorage, net, app });
const proxySaving = new Set();
let proxyTesting = false;
const publicAccounts = items => items.map(publicAccount);
const scanIncoming = require('./visible-incoming');
const { translateSpanishToChinese, buildTranslationInsertScript } = require('./local-translation');

const MAX_ACCOUNTS = 20;
const SIDEBAR_WIDTH = 224;

// User-origin fallback styles for translation panels attached to WhatsApp message nodes.
const TRANSLATION_FALLBACK_CSS = `
  #main .zq-translation-result {
    display: block !important;
    position: static !important;
    float: none !important;
    clear: both !important;
    box-sizing: border-box !important;
    width: fit-content !important;
    min-width: 0 !important;
    max-width: min(100%, 34rem, calc(100vw - 48px)) !important;
    margin-top: 5px !important;
    margin-bottom: 0 !important;
    padding: 6px 8px !important;
    white-space: normal !important;
    overflow-wrap: anywhere !important;
    word-break: break-word !important;
    flex: 0 1 auto !important;
  }
  #main .zq-translation-result[data-zq-direction="out"] {
    margin-left: auto !important;
    margin-right: 0 !important;
  }
  #main .zq-translation-result[data-zq-direction="in"] {
    margin-left: 0 !important;
    margin-right: auto !important;
  }
  #main .zq-translation-result .zq-translation-label {
    display: block !important;
    max-width: 100% !important;
    font-size: 10px !important;
    line-height: 1.4 !important;
    font-weight: 650 !important;
    opacity: .75 !important;
    margin-bottom: 3px !important;
  }
  #main .zq-translation-result .zq-translation-text {
    display: block !important;
    min-width: 0 !important;
    max-width: 100% !important;
    white-space: pre-wrap !important;
    overflow-wrap: anywhere !important;
    word-break: break-word !important;
  }
`;

// Keep each opened account WebContentsView alive until the user closes the app or deletes that account.
const WA_URL = 'https://web.whatsapp.com/';
const WA_ORIGIN = 'https://web.whatsapp.com';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

let managerWindow = null;
let activeView = null;
let activeAccountId = null;
let activeViewDetachedForDialog = false;
const accountViews = new Map();
// Dedicated account windows share the same persistent partition as the embedded account view.
const accountWindows = new Map();
const lastUnreadCounts = new Map();
const lastNotificationAtByAccount = new Map();
let lastGlobalNotificationAt = Number.NEGATIVE_INFINITY;
const GLOBAL_NOTIFICATION_THROTTLE_MS = 8000;
const ACCOUNT_NOTIFICATION_THROTTLE_MS = 12000;

function isDestroyedSafely(target) {
  if (!target || typeof target.isDestroyed !== 'function') return true;
  try { return target.isDestroyed(); } catch { return true; }
}
function getLiveWebContents(owner) {
  const contents = owner && owner.webContents;
  return contents && !isDestroyedSafely(contents) ? contents : null;
}
function configPath() {
  return path.join(app.getPath('userData'), 'accounts.json');
}
function accountEventsPath() { return path.join(app.getPath('userData'), 'account-events.jsonl'); }
function recordAccountEvent(accountId, type, details = {}) {
  const safe = {};
  for (const [key, value] of Object.entries(details || {})) {
    if (/(password|secret|token|cookie|auth)/i.test(key)) continue;
    safe[key] = String(value).slice(0, 300);
  }
  try { fs.appendFileSync(accountEventsPath(), JSON.stringify({ at: new Date().toISOString(), accountId, type, ...safe }) + '\n', { encoding: 'utf8', mode: 0o600 }); } catch {}
}
function normalizeAccountEnvironment(account) {
  const timezone = String(account.browserTimezone || '').trim();
  if (timezone && !/^[-A-Za-z0-9_+]+\/[A-Za-z0-9_+.-]+$/.test(timezone)) throw new Error('浏览器时区无效');
  return { browserTimezone: timezone, environmentLocked: account.environmentLocked !== false };
}
async function applyBrowserEnvironment(contents, account) {
  if (!contents || !account.browserTimezone || !contents.debugger) return;
  try {
    if (!contents.debugger.isAttached()) contents.debugger.attach('1.3');
    await contents.debugger.sendCommand('Emulation.setTimezoneOverride', { timezoneId: account.browserTimezone });
  } catch (error) { recordAccountEvent(account.id, 'environment-warning', { message: error.message }); }
}
function quickRepliesPath() {
  return path.join(app.getPath('userData'), 'quick-replies.json');
}
function readQuickReplies() {
  const filePath = quickRepliesPath();
  if (!fs.existsSync(filePath)) return [];
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch { throw new Error('快捷回复文件无法读取；原文件未修改'); }
  return validateQuickReplyList(parsed);
}
function writeQuickReplies(items) {
  const validated = validateQuickReplyList(items);
  const filePath = quickRepliesPath();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(validated, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
    throw new Error(`保存快捷回复失败：${error.message}`);
  }
  return validated;
}
function backupDirectory() {
  return path.join(app.getPath('userData'), 'account-backups');
}
function validateAccountData(data) {
  if (!Array.isArray(data) || data.length > MAX_ACCOUNTS) {
    throw new Error('账号配置格式无效或账号数量超出限制');
  }
  const ids = new Set();
  const names = new Set();
  const partitions = new Set();
  for (const item of data) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('账号配置中包含无效记录');
    }
    const id = String(item.id || '').trim();
    const name = String(item.name || '').trim();
    if (!isValidAccountId(id) || !name) throw new Error('账号配置包含无效 ID 或缺少名称');
    const normalizedName = name.toLocaleLowerCase();
    const partition = createAccountPartition(id);
    parseAccountProxy(item.proxyUrl || '');
    if (item.proxyEnabled === true && !item.proxyUrl) throw new Error('已启用的代理缺少地址');
    if (item.proxyAuth != null && (typeof item.proxyAuth !== 'string' || item.proxyAuth.length > 8192))
      throw new Error('代理认证配置无效');
    normalizeAccountEnvironment(item);
    if (ids.has(id) || names.has(normalizedName) || partitions.has(partition)) {
      throw new Error('账号配置包含重复的 ID 或名称');
    }
    ids.add(id);
    names.add(normalizedName);
    partitions.add(partition);
  }
  return data;
}
function parseAccountsFile(filePath) {
  return validateAccountData(JSON.parse(fs.readFileSync(filePath, 'utf8')));
}
function listAccountBackups() {
  const dir = backupDirectory();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(name => /^accounts-.*\.json$/i.test(name))
    .map(name => {
      const fullPath = path.join(dir, name);
      return { fullPath, modified: fs.statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.modified - a.modified);
}
function restoreLatestAccountBackup() {
  for (const backup of listAccountBackups()) {
    try {
      const items = parseAccountsFile(backup.fullPath);
      const target = configPath();
      const temp = `${target}.${process.pid}.restore.tmp`;
      fs.copyFileSync(backup.fullPath, temp);
      fs.renameSync(temp, target);
      return items;
    } catch {}
  }
  return null;
}
function readAccounts() {
  const filePath = configPath();
  if (!fs.existsSync(filePath)) {
    const restored = restoreLatestAccountBackup();
    return restored || [];
  }
  try {
    return parseAccountsFile(filePath);
  } catch (error) {
    if (error && error.code) {
      throw new Error(`账号配置文件无法读取（${error.code}），原文件未被修改：${error.message}`);
    }
    const corruptPath = `${filePath}.corrupt-${Date.now()}.json`;
    try {
      fs.renameSync(filePath, corruptPath);
    } catch (renameError) {
      throw new Error(`账号配置无法读取，且无法安全保留损坏文件：${renameError.message}`);
    }
    const restored = restoreLatestAccountBackup();
    if (restored) return restored;
    throw new Error(`账号配置文件已损坏，原文件已保留为 ${path.basename(corruptPath)}。未找到可用备份；为保护数据，程序不会创建空配置覆盖它。`);
  }
}
function pruneAccountBackups() {
  const backups = listAccountBackups();
  for (const backup of backups.slice(10)) {
    try { fs.unlinkSync(backup.fullPath); } catch {}
  }
}
function writeAccounts(items) {
  validateAccountData(items);
  const filePath = configPath();
  fs.mkdirSync(backupDirectory(), { recursive: true });
  if (fs.existsSync(filePath)) {
    // Back up only a verified account index. WhatsApp session partitions are
    // deliberately not copied, renamed, or modified by this backup routine.
    parseAccountsFile(filePath);
    const backupPath = path.join(backupDirectory(), `accounts-${Date.now()}-${process.pid}.json`);
    fs.copyFileSync(filePath, backupPath);
    pruneAccountBackups();
  }
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
    throw new Error(`保存账号配置失败，原有配置已保留：${error.message}`);
  }
}
function accountPartition(id) {
  return createAccountPartition(id);
}
function assertTrustedManager(event) {
  if (appLock?.locked) throw Error("应用已锁定");
  if (isDestroyedSafely(managerWindow) || isDestroyedSafely(managerWindow?.webContents) || event.sender !== managerWindow.webContents) {
    throw new Error('拒绝来自非管理窗口的 IPC 请求');
  }
  if (event.senderFrame !== event.sender.mainFrame) throw new Error('拒绝来自子页面的 IPC 请求');
  if (!isTrustedManagerUrl(event.senderFrame?.url || '', path.join(__dirname, 'index.html'))) {
    throw new Error('IPC 来源页面不受信任');
  }
}
function openSafeExternal(rawUrl) {
  if (!isAllowedExternalUrl(rawUrl)) return false;
  shell.openExternal(new URL(rawUrl).href).catch(error => console.warn('无法安全打开外部链接：', error.message));
  return true;
}

function installRefreshShortcut(webContents, getTarget = () => webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (!isRefreshShortcut(input)) return;
    event.preventDefault();
    const target = getTarget();
    if (isDestroyedSafely(target) || target.isCrashed()) return;
    target.reload();
  });
}
function installLockShortcut(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.control && input.shift && input.key.toLowerCase() === 'l') {
      event.preventDefault();
      if (!isDestroyedSafely(managerWindow)) appLock.lockNow(managerWindow);
    }
  });
}
function refreshAccountPage(webContents, accountId) {
  if (isDestroyedSafely(webContents) || webContents.isCrashed()) {
    throw new Error('当前账号页面不可用，请重新选择账号');
  }
  webContents.reload();
  return true;
}

function sendUnreadState(id, count) {
  if (appLock?.locked) return;
  if (isDestroyedSafely(managerWindow) || isDestroyedSafely(managerWindow?.webContents)) return;
  const previousCount = lastUnreadCounts.get(id);
  lastUnreadCounts.set(id, count);
  managerWindow.webContents.send('account:unread', { id, count, unread: count > 0 });

  // The first title observation establishes a baseline; it must not create a
  // burst of stale notifications while an account is initially opened.
  if (previousCount === undefined || !Notification.isSupported()) return;
  const accountWindow = accountWindows.get(id);
  const isActive = activeAccountId === id ||
    (!isDestroyedSafely(accountWindow) && accountWindow.isFocused());
  const now = Date.now();
  if (!shouldNotifyUnreadIncrease({
    previousCount,
    nextCount: count,
    isActive,
    now,
    lastGlobalAt: lastGlobalNotificationAt,
    lastAccountAt: lastNotificationAtByAccount.get(id) ?? Number.NEGATIVE_INFINITY,
    globalThrottleMs: GLOBAL_NOTIFICATION_THROTTLE_MS,
    accountThrottleMs: ACCOUNT_NOTIFICATION_THROTTLE_MS
  })) return;

  const account = readAccounts().find(item => item.id === id);
  if (!account) return;
  lastGlobalNotificationAt = now;
  lastNotificationAtByAccount.set(id, now);
  const notification = new Notification({
    title: `WhatsApp · ${account.name}`,
    body: `有 ${count} 条未读消息`,
    silent: false
  });
  notification.on('click', () => {
    if (appLock?.locked) return;
    const current = readAccounts().find(item => item.id === id);
    if (!current) return;
    const existing = accountWindows.get(id);
    if (!isDestroyedSafely(existing)) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    } else {
      showAccountView(current);
    }
  });
  notification.show();
}
function clearUnreadState(id) {
  lastUnreadCounts.set(id, 0);
  sendUnreadState(id, 0);
}
function installNavigationGuards(webContents, accountId) {
  webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' && target.origin === WA_ORIGIN) return { action: 'allow' };
      openSafeExternal(target.href);
    } catch {}
    return { action: 'deny' };
  });
  const guardNavigation = (event, targetUrl) => {
    let target;
    try { target = new URL(targetUrl); } catch { event.preventDefault(); return; }
    if (target.protocol === 'https:' && target.origin === WA_ORIGIN) return;
    event.preventDefault();
    openSafeExternal(target.href);
  };
  webContents.on('will-navigate', guardNavigation);
  webContents.on('will-redirect', guardNavigation);
  webContents.on('page-title-updated', (event, title) => {
    event.preventDefault();
    const unreadCount = parseWhatsAppUnreadCount(title);
    sendUnreadState(accountId, unreadCount);
  });
}
async function applyAccountProxy(ses, account) {
  return proxyRuntime.apply(ses, account);
}
function applyProxyRtcPolicy(contents, account) {
  contents?.setWebRTCIPHandlingPolicy(proxyIsEnabled(account) ? 'disable_non_proxied_udp' : 'default');
}
function configureWhatsAppSession(ses) {
  ses.setUserAgent(CHROME_UA, 'zh-CN,zh,en-US,en');
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    let origin = '';
    try { origin = new URL(details?.requestingUrl || webContents.getURL()).origin; } catch {}
    callback(isAllowedPermission(origin, permission, details?.mediaTypes));
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    let origin = '';
    try { origin = new URL(requestingOrigin || webContents?.getURL() || '').origin; } catch {}
    return isAllowedPermission(origin, permission);
  });
}
const clearingAccounts = new Set();
async function clearAccountSession(id, removeRecord = false) {
  if (clearingAccounts.has(id) || proxySaving.has(id)) throw new Error('账号正在处理，请稍候');
  clearingAccounts.add(id);
  try {
    await clearSessionData(id);
    if (!removeRecord) return true;
    const next = readAccounts().filter(x => x.id !== id);
    writeAccounts(next);
    sendAccounts();
    return publicAccounts(next);
  } finally {
    clearingAccounts.delete(id);
  }
}
async function clearSessionData(id) {
  const partition = accountPartition(id);
  const win = accountWindows.get(id);
  if (win && !isDestroyedSafely(win)) {
    if (typeof win.destroy !== 'function') throw new Error('账号窗口对象已失效，登录数据未清理');
    win.destroy();
    if (!isDestroyedSafely(win)) throw new Error('账号窗口未能关闭，登录数据未清理');
  }
  accountWindows.delete(id);

  const view = accountViews.get(id);
  if (view) {
    if (managerWindow && !isDestroyedSafely(managerWindow) && managerWindow.contentView) {
      try { managerWindow.contentView.removeChildView(view); } catch {}
    }
    const contents = getLiveWebContents(view);
    if (contents) {
      await require('./close-page')(contents);
    }
    accountViews.delete(id);
  }

  if (activeAccountId === id) {
    activeView = null;
    activeAccountId = null;
    activeViewDetachedForDialog = false;
  }

  const ses = session.fromPartition(partition);
  try {
    await ses.closeAllConnections();
    await ses.clearStorageData();
    await ses.clearCache();
    await ses.clearAuthCache();
    proxyRuntime.release(ses);
  } catch (error) {
    throw new Error(`账号登录数据清理失败，账号记录将保留以便重试：${error.message}`);
  }

  lastUnreadCounts.delete(id);
  lastNotificationAtByAccount.delete(id);
  return true;
}
function sendAccounts() {
  if (!isDestroyedSafely(managerWindow)) {
    managerWindow.webContents.send('accounts:updated', publicAccounts(readAccounts()));
  }
}
let managerLayoutWidths = { left: SIDEBAR_WIDTH, right: 260 };
let managerContentRect = null;
function contentBounds() {
  const { width, height } = managerWindow.getContentBounds();
  if (managerContentRect) {
    const x = Math.max(0, Math.min(width, Math.round(managerContentRect.x)));
    const y = Math.max(36, Math.min(height, Math.round(managerContentRect.y)));
    return { x, y, width: Math.max(0, Math.min(width - x, Math.round(managerContentRect.width))),
      height: Math.max(0, Math.min(height - y, Math.round(managerContentRect.height))) };
  }
  const leftRail = managerLayoutWidths.left;
  const rightRail = managerLayoutWidths.right === 0 ? 28 : managerLayoutWidths.right;
  return {
    x: leftRail,
    y: 36,
    width: Math.max(0, width - leftRail - rightRail),
    height: Math.max(0, height - 36)
  };
}
function detachActiveView() {
  if (!activeView || isDestroyedSafely(managerWindow)) return;
  try {
    managerWindow.contentView.removeChildView(activeView);
  } catch {}
}
function disposeAccountView(id) {
  const view = accountViews.get(id);
  if (!view) return;
  try {
    if (!isDestroyedSafely(managerWindow)) {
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
  if (activeView && !isDestroyedSafely(managerWindow) && !activeViewDetachedForDialog) {
    activeView.setBounds(contentBounds());
  }
}
function createAccountView(account) {
  const partition = accountPartition(account.id);
  const ses = session.fromPartition(partition);
  configureWhatsAppSession(ses);

  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      backgroundThrottling: false,
    }
  });

  applyProxyRtcPolicy(view.webContents, account);
  applyBrowserEnvironment(view.webContents, account);
  recordAccountEvent(account.id, 'session-opened', { proxy: proxyIsEnabled(account), timezone: account.browserTimezone || 'system' });
  view.__waFailed = false;
  view.__waLoaded = false;
  view.__zqTranslationCssInjected = false;
  view.__zqTranslationCssPending = false;
  view.__zqTranslationCssNavigation = 0;
  view.__zqTranslationCssKey = null;
  installNavigationGuards(view.webContents, account.id);
  view.webContents.on("did-navigate", () => {
    view.__zqTranslationCssNavigation++;
    view.__zqTranslationCssInjected = false;
    view.__zqTranslationCssPending = false;
    view.__zqTranslationCssKey = null;
  });
  view.webContents.on('did-finish-load', () => {
    const contents = getLiveWebContents(view);
    if (!contents || view.__zqTranslationCssInjected || view.__zqTranslationCssPending) return;
    if (!contents.getURL().startsWith(WA_URL)) return;
    view.__zqTranslationCssPending = true;
    const navigation = view.__zqTranslationCssNavigation;
    contents.insertCSS(TRANSLATION_FALLBACK_CSS, { cssOrigin: 'user' })
      .then(key => {
        if (view.__zqTranslationCssNavigation !== navigation || contents.isDestroyed()) return;
        view.__zqTranslationCssKey = key;
        view.__zqTranslationCssInjected = true;
      })
      .catch(error => console.warn('WhatsApp 翻译兜底样式注入失败：', error))
      .finally(() => {
        if (view.__zqTranslationCssNavigation === navigation) view.__zqTranslationCssPending = false;
      });
  });
  installRefreshShortcut(view.webContents);
  installLockShortcut(view.webContents);
  view.webContents.on('did-start-loading', () => {
    view.__waLoaded = false;
    if (!isDestroyedSafely(managerWindow)) {
      managerWindow.webContents.send('account:loading', { id: account.id });
    }
  });
  view.webContents.on('did-stop-loading', () => {
    if (view.__waLoaded) return;
    view.__waLoaded = true;
    if (!isDestroyedSafely(managerWindow)) managerWindow.webContents.send('account:loaded', { id: account.id });
  });
  view.webContents.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    view.__waFailed = true;
    recordAccountEvent(account.id, 'page-load-failed', { code: errorCode, message: errorDescription });
    if (!isDestroyedSafely(managerWindow)) {
      managerWindow.webContents.send('account:error', {
        id: account.id,
        message: `WhatsApp 页面加载失败（${errorDescription}）。再次点击账号可重试。`
      });
    }
  });
  view.webContents.on('render-process-gone', (_event, details) => {
    view.__waFailed = true;
    recordAccountEvent(account.id, 'render-process-gone', { reason: details.reason });
    disposeAccountView(account.id);
    if (!isDestroyedSafely(managerWindow)) {
      managerWindow.webContents.send('account:error', {
        id: account.id,
        message: `WhatsApp 页面进程已退出（${details.reason}）。再次点击账号可重新加载。`
      });
    }
  });
  accountViews.set(account.id, view);
  applyAccountProxy(ses, account).then(() => {
    const contents = getLiveWebContents(view);
    if (!contents) return false;
    return contents.loadURL(WA_URL).then(() => {
      view.__waFailed = false;
      if (!view.__waLoaded) {
        view.__waLoaded = true;
        if (!isDestroyedSafely(managerWindow)) managerWindow.webContents.send('account:loaded', { id: account.id });
      }
      return true;
    });
  }).catch((error) => {
    view.__waFailed = true;
    if (!isDestroyedSafely(managerWindow)) {
      managerWindow.webContents.send('account:error', { id: account.id, message: `账号代理或页面加载失败：${error.message}` });
    }
  });
  return view;
}
function showAccountView(account) {
  if (clearingAccounts.has(account.id)) return;
  if (appLock?.locked) return;
  clearUnreadState(account.id);
  if (!managerWindow || isDestroyedSafely(managerWindow)) return;
  const activeContents = getLiveWebContents(activeView);
  if (activeAccountId === account.id && activeView && !activeView.__waFailed && activeContents && !activeContents.isCrashed()) {
    managerWindow.focus();
    return;
  }
  if (activeAccountId === account.id && activeView) disposeAccountView(account.id);

  // Detach the previous view without closing it. The page and its timers remain active.
  detachActiveView();

  let view = accountViews.get(account.id);
  const existingContents = getLiveWebContents(view);
  if (view && (view.__waFailed || !existingContents || existingContents.isCrashed())) {
    disposeAccountView(account.id);
    view = null;
  }
  if (!view) {
    view = createAccountView(account);
  }

  activeView = view;
  activeAccountId = account.id;
  activeViewDetachedForDialog = false;
  managerWindow.contentView.addChildView(view);
  view.setBounds(contentBounds());
  if (view.__waLoaded && !isDestroyedSafely(managerWindow)) managerWindow.webContents.send('account:loaded', { id: account.id });
  managerWindow.focus();
}

function openAccountWindow(account) {
  if (clearingAccounts.has(account.id)) return;
  if (appLock?.locked) return;
  clearUnreadState(account.id);
  const existing = accountWindows.get(account.id);
  if (!isDestroyedSafely(existing)) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return existing;
  }

  const partition = accountPartition(account.id);
  const ses = session.fromPartition(partition);
  configureWhatsAppSession(ses);

  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    title: `WhatsApp — ${account.name}`,
    backgroundColor: '#111b21',
    autoHideMenuBar: true,
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      backgroundThrottling: false
    }
  });

  applyProxyRtcPolicy(win.webContents, account);
  applyBrowserEnvironment(win.webContents, account);
  recordAccountEvent(account.id, 'window-opened', { proxy: proxyIsEnabled(account), timezone: account.browserTimezone || 'system' });
  appLock.attach(win);
  installNavigationGuards(win.webContents, account.id);
  installRefreshShortcut(win.webContents);
  win.webContents.on('did-stop-loading', () => {
    if (!isDestroyedSafely(win)) win.setTitle(`WhatsApp — ${account.name}`);
  });
  win.on('closed', () => {
    if (accountWindows.get(account.id) === win) accountWindows.delete(account.id);
  });

  accountWindows.set(account.id, win);
  applyAccountProxy(ses, account).then(() => {
    if (!isDestroyedSafely(win)) return win.loadURL(WA_URL);
  }).catch(error => {
    if (!isDestroyedSafely(win)) {
      win.setTitle(`WhatsApp — ${account.name}（代理或加载失败）`);
      console.error(`独立账号窗口加载失败 [${account.id}]:`, error);
    }
  });
  return win;
}

function createManager() {
  if (appLock?.locked) return;
  managerWindow = new BrowserWindow({
    width: 1320,
    height: 850,
    minWidth: 980,
    minHeight: 650,
    frame: false,
    resizable: true,
    title: '卓子强WhatsApp聚合多开 V6',
    backgroundColor: '#111b21',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false
    }
  });
  appLock.attach(managerWindow, { menu: false });
  managerWindow.setMenu(null);
  installRefreshShortcut(managerWindow.webContents, () => activeView?.webContents);
  installLockShortcut(managerWindow.webContents);
  managerWindow.loadFile(path.join(__dirname, 'index.html'));
  managerWindow.on('resize', () => { managerContentRect = null; updateActiveViewBounds(); });
  const reportMaximized = () => {
    if (!isDestroyedSafely(managerWindow)) managerWindow.webContents.send('window:maximized-changed', managerWindow.isMaximized());
  };
  managerWindow.on('maximize', reportMaximized);
  managerWindow.on('unmaximize', reportMaximized);
  managerWindow.on('closed', () => {
    for (const id of [...accountViews.keys()]) disposeAccountView(id);
    accountViews.clear();
    activeView = null;
    activeAccountId = null;
    activeViewDetachedForDialog = false;
    managerContentRect = null;
    managerWindow = null;
  });
}

for (const [channel, action] of Object.entries({
  'window:minimize': win => win.minimize(),
  'window:toggle-maximize': win => win.isMaximized() ? win.unmaximize() : win.maximize(),
  'window:close': win => win.close(),
  'window:is-maximized': win => win.isMaximized()
})) {
  ipcMain.handle(channel, event => { assertTrustedManager(event); return action(managerWindow); });
}

ipcMain.handle('glass:capabilities', event => {
  assertTrustedManager(event);
  let gpu = {};
  try { gpu = app.getGPUFeatureStatus(); } catch (error) { gpu = { error: error.message }; }
  const compositing = String(gpu.compositing || '').toLowerCase();
  return {
    platform: process.platform,
    gpuCompositing: compositing,
    gpuGlassAvailable: compositing === 'enabled',
    cssBackdropSupported: true
  };
});

ipcMain.handle('lock:menu', (event) => {
  assertTrustedManager(event);
  const win = managerWindow;
  Menu.buildFromTemplate([
    { label: '立即锁屏', click: () => appLock.lockNow(win) },
    { label: '锁屏设置', click: () => appLock.configure(win) }
  ]).popup({ window: win });
});
ipcMain.handle('lock:status', event => { assertTrustedManager(event); return appLock.enabled; });

ipcMain.handle('ui:set-content-bounds', (event, rect) => {
  assertTrustedManager(event);
  if (!rect || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key])) ||
      rect.width < 0 || rect.height < 0 || rect.y < 36) throw new Error('窗口内容区域无效');
  managerContentRect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  updateActiveViewBounds();
});

ipcMain.handle('ui:set-layout-widths', (event, widths) => {
  assertTrustedManager(event);
  if (!widths || !Number.isFinite(widths.left) || !Number.isFinite(widths.right)) {
    throw new Error('窗口宽度参数无效');
  }
  managerLayoutWidths = {
    left: Math.round(Math.min(420, Math.max(92, widths.left))),
    right: widths.right === 0 ? 0 : Math.round(Math.min(420, Math.max(200, widths.right)))
  };
  updateActiveViewBounds();
  return { ...managerLayoutWidths };
});

ipcMain.handle('ui:dialog-open', (event) => {
  assertTrustedManager(event);
  if (activeView && !isDestroyedSafely(managerWindow) && !activeViewDetachedForDialog) {
    managerWindow.contentView.removeChildView(activeView);
    activeViewDetachedForDialog = true;
  }
  return true;
});
ipcMain.handle('ui:dialog-close', (event) => {
  assertTrustedManager(event);
  if (activeView && !isDestroyedSafely(managerWindow) && activeViewDetachedForDialog) {
    managerWindow.contentView.addChildView(activeView);
    updateActiveViewBounds();
    activeViewDetachedForDialog = false;
  }
  return true;
});

ipcMain.handle('accounts:show-context-menu', (event, payload) => {
  assertTrustedManager(event);
  const id = String(payload?.id || '');
  if (!isValidAccountId(id) || !readAccounts().some(item => item.id === id)) throw new Error('找不到该账号');
  const x = Number(payload?.x);
  const y = Number(payload?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('右键菜单位置无效');
  const menu = Menu.buildFromTemplate([
    { label: '刷新页面', click: () => managerWindow?.webContents.send('account:context-action', { id, action: 'refresh' }) },
    { label: '在独立窗口打开', click: () => managerWindow?.webContents.send('account:context-action', { id, action: 'open-window' }) },
    { label: '编辑账号', click: () => managerWindow?.webContents.send('account:context-action', { id, action: 'edit' }) },
    { type: 'separator' },
    { label: '删除账号', click: () => managerWindow?.webContents.send('account:context-action', { id, action: 'delete' }) },
    { label: '清除登录数据', click: () => managerWindow?.webContents.send('account:context-action', { id, action: 'clear-session' }) }
  ]);
  menu.popup({ window: managerWindow, x: Math.round(x), y: Math.round(y) });
  return true;
});

ipcMain.handle('accounts:list', (event) => {
  assertTrustedManager(event);
  return publicAccounts(readAccounts());
});

const {readyChat, runInChat} = require('./chat-page');
const contactPhoneStore = require('./contact-store');
const photoRefresh = new WeakMap();
ipcMain.handle('contact:read', async event => {
  assertTrustedManager(event);
  const contents = getLiveWebContents(activeView);
  const account = activeAccountId;
  if (!contents || !account || !readyChat(contents)) return null;
  const {readContact, details} = require('./contact');
  const refresh = (photoRefresh.get(contents) || 0) <= Date.now();
  const info = await runInChat(contents,'(' + readContact.toString() + ')('+refresh+')');
  if (!info || contents !== getLiveWebContents(activeView) || appLock.locked) return null;
  if (!info.photo && info.crop) {
    const {x,y,width,height} = info.crop;
    const bounds = activeView.getBounds();
    if ([x,y,width,height].every(Number.isInteger) && x >= 0 && x+width <= 76 &&
        y >= bounds.height-100 && y+height <= bounds.height && width >= 18 && width <= 52 && height === width) {
      const picture = await contents.capturePage({x,y,width,height});
      if (!picture.isEmpty()) info.photo = 'data:image/jpeg;base64,' + picture.toJPEG(86).toString('base64');
    }
  }
  if (contents !== getLiveWebContents(activeView) || appLock.locked || account !== activeAccountId) return null;
  if (refresh) photoRefresh.set(contents,Date.now()+(info.photo ? 60000 : 7000));
  const current = details(info);
  // Persist only a number already visible in WhatsApp's open contact-information panel.
  let saveError = '';
  if (current.number && current.name) {
    try { contactPhoneStore.saveContactPhone(app.getPath('userData'), account, current.name, current.number); }
    catch (error) { saveError = error.message || '保存号码失败'; }
  }
  let saved = null;
  try {
    saved = current.name
      ? contactPhoneStore.getContactPhone(app.getPath('userData'), account, current.name)
      : null;
  } catch (error) { saveError = saveError || error.message || '读取已保存号码失败'; }
  const resolved = details({ ...info, number: current.number || saved?.number || '' });
  return {account, ...resolved, phoneSaved: !!(current.number || saved?.number), phoneSaveError: saveError};
});
ipcMain.handle('contact:parse-phone', (event, value) => {
  assertTrustedManager(event);
  return require('./contact').parseManualPhone(value);
});
ipcMain.handle('contact:save-phone', (event, payload) => {
  assertTrustedManager(event);
  const account = activeAccountId;
  if (!account || payload?.account !== account || !readAccounts().some(item => item.id === account)) {
    throw new Error('当前聊天已切换，请重新选择联系人后保存号码');
  }
  const name = String(payload?.name || '').trim();
  if (!name || name.length > 100) throw new Error('联系人名称无效，无法保存号码');
  return contactPhoneStore.saveContactPhone(app.getPath('userData'), account, name, payload?.number);
});
ipcMain.handle('translation:bundled', event => {
  assertTrustedManager(event);
  return require('./local-translation').hasBundle();
});
ipcMain.handle('translation:setup', async (event) => {
  assertTrustedManager(event);
  const targetDir = path.join(app.getPath('userData'), 'translation');
  fs.mkdirSync(targetDir, { recursive: true });
  const scriptPath = path.join(targetDir, 'setup-local-translation.ps1');
  fs.copyFileSync(path.join(__dirname, 'setup-local-translation.ps1'), scriptPath);
  const modelSetupSource = path.join(__dirname, 'install-translation-models.py');
  const modelSetupTarget = path.join(targetDir, 'install-translation-models.py');
  fs.copyFileSync(modelSetupSource, modelSetupTarget);
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-UserDataPath', app.getPath('userData')], {
      windowsHide: true, timeout: 30 * 60 * 1000, maxBuffer: 2 * 1024 * 1024
    }, (error, stdout, stderr) => {
      if (error) {
        const details = [stderr, stdout, error.message, error.code ? '退出代码：' + error.code : '']
          .filter(Boolean).join('\n').trim().slice(0, 2400);
        reject(new Error(details || '本地翻译引擎安装失败，请检查网络连接后重试。'));
        return;
      }
      resolve({ message: String(stdout || '本地翻译引擎安装完成').trim() });
    });
  });
});

let localQueue = Promise.resolve();
const translateIncoming = require('./translation-router').createRouter(text => {
  const job = localQueue.then(() => translateSpanishToChinese({text, userDataPath:app.getPath('userData')}));
  localQueue = job.catch(()=>{});
  return job;
});
const {translateHistory} = require('./history');
let translating = false;
ipcMain.handle('translation:scan', async event => {
  assertTrustedManager(event);
  const contents = getLiveWebContents(activeView);
  if (!contents || translating || !readyChat(contents)) return false;
  translating = true;
  try {
    const scan = await runInChat(contents,'(() => { const items = (' + scanIncoming.toString() + ')(true); return {items,count:globalThis.__zqQueue.count}; })()');
    if (scan?.count === 0) return 'empty';
    const items = scan?.items;
    if (!Array.isArray(items) || !items.length) return false;
    const active = () => !appLock.locked && contents === getLiveWebContents(activeView) && readyChat(contents);
    const results = await Promise.allSettled(items.map(async item => {
      if (!item || typeof item.text !== 'string' || !item.text.trim() ||
          typeof item.messageId !== 'string' || item.messageId.length > 256) return false;
      const translated = await translateHistory(contents,item.text,translateIncoming,active);
      if (!translated || !active()) return false;
      const inserted = await runInChat(contents, buildTranslationInsertScript(item.messageId, translated.text, item.text, translated.provider));
      return inserted ? translated.provider : false;
    }));
    const failed = results.find(r=>r.status==='rejected');
    if (failed) throw failed.reason;
    return results.find(r=>r.value)?.value || false;
  } finally {
    translating = false;
  }
});
ipcMain.handle('accounts:reorder', (event, orderedIds) => {
  assertTrustedManager(event);
  if (!Array.isArray(orderedIds) || orderedIds.length > MAX_ACCOUNTS ||
      !orderedIds.every(id => typeof id === 'string' && isValidAccountId(id))) throw new Error('账号排序数据无效');
  const items = readAccounts();
  const currentIds = new Set(items.map(item => item.id));
  const requestedIds = orderedIds;
  if (requestedIds.length !== items.length || new Set(requestedIds).size !== items.length || requestedIds.some(id => !currentIds.has(id))) {
    throw new Error('账号列表已变化，请刷新后重试');
  }
  const byId = new Map(items.map(item => [item.id, item]));
  const reordered = requestedIds.map(id => byId.get(id));
  writeAccounts(reordered);
  sendAccounts();
  return publicAccounts(reordered);
});

ipcMain.handle('accounts:add', (event, payload) => {
  assertTrustedManager(event);
  const items = readAccounts();
  if (items.length >= MAX_ACCOUNTS) throw new Error(`最多管理 ${MAX_ACCOUNTS} 个账号`);
  const name = String(payload?.name || '').trim();
  const group = String(payload?.group || '未分组').trim() || '未分组';
  const note = String(payload?.note || '').trim();
  if (!name) throw new Error('请输入账号名称');
  if (items.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('账号名称已存在');
  items.push({ id: `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`, name, group, note, proxyUrl: '', browserTimezone: '', environmentLocked: true });
  writeAccounts(items);
  sendAccounts();
  return publicAccounts(items);
});
ipcMain.handle('accounts:update', (event, payload) => {
  assertTrustedManager(event);
  const items = readAccounts();
  const item = items.find(x => x.id === payload?.id);
  if (!item) throw new Error('找不到该账号');
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('账号名称不能为空');
  if (items.some(x => x.id !== item.id && x.name.toLowerCase() === name.toLowerCase())) throw new Error('账号名称已存在');
  item.name = name;
  item.note = String(payload.note || '').trim();
  normalizeAccountEnvironment(item);
  writeAccounts(items);
  sendAccounts();
  return publicAccounts(items);
});

function proxyDraft(account, payload) {
  if (typeof payload?.enabled !== 'boolean') throw new Error('代理启用状态无效');
  const { proxyUrl } = parseAccountProxy(payload.proxyUrl);
  if (payload.enabled && !proxyUrl) throw new Error('请填写代理地址和端口');
  let proxyAuth;
  if (payload.authMode === 'keep') {
    if (proxyUrl !== account.proxyUrl || !account.proxyAuth) throw new Error('代理地址已变更，请重新输入认证信息');
    proxyAuth = account.proxyAuth;
  } else if (payload.authMode === 'replace') {
    if (!proxyUrl) throw new Error('请先填写代理地址');
    proxyAuth = proxyRuntime.encrypt(normalizeCredentials(payload.username, payload.password, proxyEndpoint(proxyUrl).protocol));
  } else if (payload.authMode !== 'none') throw new Error('认证设置无效');
  const next = { ...account, proxyUrl, proxyEnabled: payload.enabled, proxyAuth,
    browserTimezone: String(payload.browserTimezone || account.browserTimezone || '').trim(),
    environmentLocked: payload.environmentLocked !== false };
  normalizeAccountEnvironment(next);
  return next;
}
ipcMain.handle('proxy:save', async (event, payload) => {
  assertTrustedManager(event);
  const items = readAccounts();
  const index = items.findIndex(item => item.id === payload?.id);
  if (index < 0) throw new Error('找不到该账号');
  const id = items[index].id;
  if (proxySaving.has(id) || clearingAccounts.has(id)) throw new Error('账号正在处理，请稍候');
  const next = proxyDraft(items[index], payload);
  const previous = items[index];
  const changed = next.proxyUrl !== previous.proxyUrl || next.proxyAuth !== previous.proxyAuth ||
    proxyIsEnabled(next) !== proxyIsEnabled(previous) || next.browserTimezone !== previous.browserTimezone || next.environmentLocked !== previous.environmentLocked;
  items[index] = next;
  // Persist first. If application fails, close only the affected pages and keep
  // the saved proxy selected; never silently reconnect over the system route.
  writeAccounts(items);
  proxySaving.add(id);
  try {
    if (changed) {
      const ses = session.fromPartition(accountPartition(id));
      const live = [getLiveWebContents(accountViews.get(id)), getLiveWebContents(accountWindows.get(id))].filter(Boolean);
      for (const contents of live) { applyProxyRtcPolicy(contents, next); applyBrowserEnvironment(contents, next); }
      if (live.length) {
        await applyAccountProxy(ses, next);
        for (const contents of live) if (!isDestroyedSafely(contents)) contents.loadURL(WA_URL).catch(() => {});
      } else proxyRuntime.release(ses);
    }
    recordAccountEvent(id, 'proxy-updated', { enabled: proxyIsEnabled(next), timezone: next.browserTimezone || 'system' });
    return publicAccount(next);
  } catch {
    disposeAccountView(id);
    const win = accountWindows.get(id);
    if (!isDestroyedSafely(win)) win.destroy();
    if (!isDestroyedSafely(managerWindow)) managerWindow.webContents.send('account:error', { id, message: '代理已保存，但应用失败。请检查代理后重新打开账号。' });
    throw new Error('代理已保存，但连接设置失败；已关闭该账号页面，登录数据未清除');
  } finally {
    proxySaving.delete(id);
    sendAccounts();
  }
});
ipcMain.handle('proxy:test', async (event, payload) => {
  assertTrustedManager(event);
  const account = readAccounts().find(item => item.id === payload?.id);
  if (!account) throw new Error('找不到该账号');
  if (proxyTesting) throw new Error('已有连接检测正在进行');
  const next = proxyDraft(account, payload);
  if (!proxyIsEnabled(next)) throw new Error('请先启用并填写独立代理');
  proxyTesting = true;
  const ses = session.fromPartition('proxy-connectivity-test');
  try {
    await applyAccountProxy(ses, next);
    return await proxyRuntime.check(ses);
  } finally {
    try { await ses.closeAllConnections(); await ses.clearAuthCache(); } catch {}
    proxyRuntime.release(ses);
    proxyTesting = false;
  }
});
ipcMain.handle('accounts:delete', async (event, id) => {
  assertTrustedManager(event);
  const items = readAccounts();
  if (!items.some(x => x.id === id)) return publicAccounts(items);

  // Delete the account's isolated WhatsApp session before removing its account record.
  // If clearing fails, keep the record so the user can retry instead of silently
  // leaving orphaned login data behind.
  return clearAccountSession(id, true);
});
ipcMain.handle('accounts:clear-session', async (event, id) => {
  assertTrustedManager(event);
  if (!readAccounts().some(account => account.id === id)) throw new Error('找不到该账号');
  await clearAccountSession(id);
  return true;
});
ipcMain.handle('accounts:open-window', (event, id) => {
  assertTrustedManager(event);
  if (proxySaving.has(id)) throw new Error('正在应用代理，请稍候');
  const account = readAccounts().find(x => x.id === id);
  if (!account) throw new Error('找不到该账号');
  openAccountWindow(account);
  return true;
});
ipcMain.handle('accounts:select', (event, id) => {
  assertTrustedManager(event);
  if (proxySaving.has(id)) throw new Error('正在应用代理，请稍候');
  const account = readAccounts().find(x => x.id === id);
  if (!account) throw new Error('找不到该账号');
  showAccountView(account);
  return true;
});
ipcMain.handle('accounts:refresh', (event, id) => {
  assertTrustedManager(event);
  const account = readAccounts().find(item => item.id === id);
  if (!account) throw new Error('找不到该账号');
  const accountWindow = accountWindows.get(id);
  if (!isDestroyedSafely(accountWindow)) {
    return refreshAccountPage(accountWindow.webContents, id);
  }
  const view = accountViews.get(id);
  const viewContents = getLiveWebContents(view);
  if (viewContents && !viewContents.isCrashed()) {
    return refreshAccountPage(view.webContents, id);
  }
  throw new Error('这个账号页面还没有打开，请先点击账号进入 WhatsApp，再使用右键刷新');
});
ipcMain.handle('app:openData', (event) => {
  assertTrustedManager(event);
  return shell.openPath(app.getPath('userData'));
});
ipcMain.handle('quick-replies:list', (event) => {
  assertTrustedManager(event);
  return readQuickReplies();
});
ipcMain.handle('quick-replies:save', (event, payload) => {
  assertTrustedManager(event);
  const items = readQuickReplies();
  const clean = validateQuickReply(payload);
  const id = String(payload?.id || '').trim();
  if (id) {
    const index = items.findIndex(item => item.id === id);
    if (index < 0) throw new Error('找不到这条快捷回复');
    items[index] = { id, ...clean };
  } else {
    if (items.length >= 200) throw new Error('最多保存200条快捷回复');
    items.push({ id: `reply_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`, ...clean });
  }
  return writeQuickReplies(items);
});
ipcMain.handle('quick-replies:delete', (event, id) => {
  assertTrustedManager(event);
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('快捷回复 ID 无效');
  return writeQuickReplies(readQuickReplies().filter(item => item.id !== id));
});
ipcMain.handle('quick-replies:copy', (event, id) => {
  assertTrustedManager(event);
  const item = readQuickReplies().find(reply => reply.id === id);
  if (!item) throw new Error('找不到这条快捷回复');
  clipboard.writeText(item.text);
  return true;
});

let appLock;
if (!app.requestSingleInstanceLock()) app.quit();
else
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  appLock = require("./lock")(path.join(app.getPath("userData"), "app-lock.json"), createManager);
  appLock.start();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) appLock.start();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
