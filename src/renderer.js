const $ = (id) => document.getElementById(id);
(() => {
  const api = window.waApp;
  const maximize = $('windowMaximize');
  function renderMaximized(value) {
    document.body.classList.toggle('is-maximized', value);
    maximize.title = value ? '还原' : '最大化';
    maximize.setAttribute('aria-label', maximize.title);
  }
  $('windowMinimize').addEventListener('click', () => api.minimizeWindow().catch(console.error));
  maximize.addEventListener('click', () => api.toggleMaximizeWindow().catch(console.error));
  $('windowClose').addEventListener('click', () => api.closeWindow().catch(console.error));
  $('titlebar').addEventListener('dblclick', event => {
    if (!event.target.closest('.window-controls')) api.toggleMaximizeWindow().catch(console.error);
  });
  api.onMaximizedChanged(renderMaximized);
  api.isWindowMaximized().then(renderMaximized).catch(console.error);
  const lockButton = $('appLock');
  const refreshLockStatus = () => api.isLockEnabled().then(enabled => {
    lockButton.classList.toggle('is-enabled', enabled);
    lockButton.title = enabled ? '应用锁已启用' : '应用锁未启用';
    lockButton.setAttribute('aria-label', lockButton.title);
  }).catch(console.error);
  lockButton.addEventListener('click', () => api.showLockMenu().catch(console.error));
  window.addEventListener('focus', refreshLockStatus);
  refreshLockStatus();
})();

// Glass capability state is renderer-only. The CSS surface remains available
// when GPU compositing is unavailable, but its blur and backdrop sampling are
// removed to keep the controls opaque and readable.
(() => {
  const root = document.documentElement;
  const reducedTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyPreferences = () => {
    root.classList.toggle('glass-reduced-transparency', reducedTransparency.matches);
    root.classList.toggle('glass-reduced-motion', reducedMotion.matches);
  };
  applyPreferences();
  reducedTransparency.addEventListener?.('change', applyPreferences);
  reducedMotion.addEventListener?.('change', applyPreferences);
  window.waApp.getGlassCapabilities().then(capabilities => {
    root.classList.toggle('glass-gpu-disabled', !capabilities?.gpuGlassAvailable);
    root.dataset.gpuCompositing = capabilities?.gpuCompositing || 'unknown';
  }).catch(() => {
    root.classList.add('glass-gpu-disabled');
    root.dataset.gpuCompositing = 'unknown';
  });
})();
let accounts = [];
let activeId = null;
const unreadAccounts = new Set();
let editingId = null;
let draggedAccountId = null;
let dragInProgress = false;
let dragEndedAt = 0;
let accountDialogSessionOpen = false;
let accountDialogClosePromise = Promise.resolve();

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const photos = new Map();
function avatarHtml(a) {
  const photo = photos.get(a.id);
  return photo ? '<img alt="" src="' + esc(photo) + '">' : '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/></svg>';
}
let proxyFormId = null;
let proxyFormSignature = '';
const proxyBusy = new Set();
const proxyFeedback = new Map();
function syncProxyPanel(force = false) {
  const account = accounts.find(item => item.id === activeId);
  const id = account?.id || null;
  const signature = JSON.stringify([id, account?.proxyUrl, account?.proxyEnabled, account?.hasProxyAuth, account?.browserTimezone, account?.environmentLocked]);
  const changed = signature !== proxyFormSignature;
  $('proxyAccountName').textContent = account?.name || '请选择账号';
  $('proxyBadge').textContent = !account ? '未选择' : account.proxyEnabled ? '已启用' : '系统';
  $('proxyBadge').classList.toggle('is-on', !!account?.proxyEnabled);
  $('proxyFields').disabled = !account || proxyBusy.has(id);
  if (!changed && !force) return;
  proxyFormId = id;
  proxyFormSignature = signature;
  $('proxyEnabled').checked = !!account?.proxyEnabled;
  let url;
  try { url = new URL(account?.proxyUrl || ''); } catch {}
  const kind = url?.protocol.slice(0, -1) || 'http';
  $('proxyProtocol').value = kind;
  $('proxyHost').value = url?.hostname || '';
  $('proxyPort').value = url ? url.port || (kind === 'https' ? '443' : '80') : '';
  $('proxyTimezone').value = account?.browserTimezone || '';
  $('environmentLocked').checked = account?.environmentLocked !== false;
  const keep = $('proxyAuthMode').querySelector('[value="keep"]');
  keep.disabled = !account?.hasProxyAuth;
  $('proxyAuthMode').value = account?.hasProxyAuth ? 'keep' : 'none';
  $('proxyUsername').value = '';
  $('proxyPassword').value = '';
  $('proxyCredentials').hidden = true;
  renderProxyStatus();
}
function renderProxyStatus() {
  const account = accounts.find(item => item.id === proxyFormId);
  const feedback = proxyFeedback.get(proxyFormId);
  const consistency = account?.proxyEnabled && account?.browserTimezone ? ' · 已固定时区' : '';
  $('proxyStatus').textContent = feedback?.text || (!account ? '请选择左侧账号' : account.proxyEnabled ? '已配置，尚未检测连接' + consistency : '使用系统代理设置');
  $('proxyStatus').dataset.state = feedback?.state || '';
}
function proxyPayload() {
  const host = $('proxyHost').value.trim();
  const port = $('proxyPort').value.trim();
  const protocol = $('proxyProtocol').value;
  const enabled = $('proxyEnabled').checked;
  if ((enabled || host || port) && (!host || !/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)) throw new Error('请输入服务器地址及有效端口');
  const cleanHost = host.includes(':') && !host.startsWith('[') ? '[' + host + ']' : host;
  return { id: proxyFormId, enabled, proxyUrl: host ? protocol + '://' + cleanHost + ':' + port : '',
    browserTimezone: $('proxyTimezone').value,
    environmentLocked: $('environmentLocked').checked,
    authMode: $('proxyAuthMode').value,
    username: $('proxyUsername').value, password: $('proxyPassword').value };
}
$('proxyAuthMode').addEventListener('change', () => {
  $('proxyCredentials').hidden = $('proxyAuthMode').value !== 'replace';
  if ($('proxyCredentials').hidden) { $('proxyUsername').value = ''; $('proxyPassword').value = ''; }
});
$('proxyForm').addEventListener('input', () => {
  proxyFeedback.delete(proxyFormId);
  $('proxyStatus').textContent = '配置未保存';
  $('proxyStatus').dataset.state = '';
});
async function runProxyAction(testOnly) {
  const id = proxyFormId;
  if (!id || proxyBusy.has(id)) return;
  let data;
  try { data = proxyPayload(); }
  catch (error) { proxyFeedback.set(id, { text: error.message, state: 'error' }); renderProxyStatus(); return; }
  proxyBusy.add(id);
  proxyFeedback.set(id, { text: testOnly ? '正在检测连接…' : '正在保存并应用…' });
  syncProxyPanel();
  renderProxyStatus();
  try {
    if (testOnly) {
      const result = await window.waApp.testProxy(data);
      proxyFeedback.set(id, { text: '检测通过 · ' + result.latency + ' ms（当前表单）', state: 'ok' });
    } else {
      const saved = await window.waApp.saveProxy(data);
      accounts = accounts.map(item => item.id === id ? saved : item);
      proxyFeedback.set(id, { text: saved.proxyEnabled ? '已保存并应用 · 建议检测连接' : '已保存 · 使用系统代理', state: 'ok' });
      if (proxyFormId === id) syncProxyPanel(true);
    }
  } catch (error) {
    proxyFeedback.set(id, { text: (error.message || '代理操作失败').replace(/^Error invoking remote method '[^']+': Error: /, ''), state: 'error' });
  } finally {
    proxyBusy.delete(id);
    syncProxyPanel();
    if (proxyFormId === id) renderProxyStatus();
  }
}
$('proxyForm').addEventListener('submit', event => { event.preventDefault(); runProxyAction(false); });
$('proxyTest').addEventListener('click', () => runProxyAction(true));

function render() {
  syncProxyPanel();
  $('totalCount').textContent = `${accounts.length}/20`;
  $('accountNav').innerHTML = accounts.map((a, i) => `
    <button class="nav-item ${activeId === a.id ? 'active' : ''}" data-id="${esc(a.id)}" draggable="true" title="拖动以调整顺序">\n      <span class="drag-handle" aria-hidden="true">⠿</span>
      <span class="nav-avatar">${avatarHtml(a)}</span>
      <span class="nav-label"><b>${esc(a.name)}</b><small>${esc(a.note || '独立 WhatsApp 会话')}</small></span>
      ${unreadAccounts.has(a.id) ? '<span class="nav-unread-dot" title="有未读消息" aria-label="有未读消息"></span>' : ''}
      <span class="nav-meta">${String(i + 1).padStart(2, '0')}</span>
      ${activeId === a.id ? '<span class="nav-state">当前</span>' : ''}
    </button>`).join('');
  $('accountNav').querySelectorAll('[data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (dragInProgress || Date.now() - dragEndedAt < 300) return;
      selectAccount(btn.dataset.id);
    });
    btn.addEventListener('contextmenu', async event => {
      event.preventDefault();
      $('accountContextMenu').hidden = true;
      try {
        await window.waApp.showAccountContextMenu({ id: btn.dataset.id, x: event.clientX, y: event.clientY });
      } catch (error) {
        alert(error.message || '无法打开账号菜单');
      }
    });
    btn.addEventListener('dragstart', event => {
      draggedAccountId = btn.dataset.id;
      dragInProgress = true;
      btn.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', draggedAccountId);
    });
    btn.addEventListener('dragover', event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const rect = btn.getBoundingClientRect();
      btn.classList.toggle('drag-over-top', event.clientY < rect.top + rect.height / 2);
      btn.classList.toggle('drag-over-bottom', event.clientY >= rect.top + rect.height / 2);
    });
    btn.addEventListener('dragleave', () => btn.classList.remove('drag-over-top', 'drag-over-bottom'));
    btn.addEventListener('drop', async event => {
      event.preventDefault();
      const targetId = btn.dataset.id;
      const sourceId = draggedAccountId || event.dataTransfer.getData('text/plain');
      dragInProgress = false;
      dragEndedAt = Date.now();
      draggedAccountId = null;
      btn.classList.remove('drag-over-top', 'drag-over-bottom');
      if (!sourceId || sourceId === targetId) return;
      const from = accounts.findIndex(item => item.id === sourceId);
      const to = accounts.findIndex(item => item.id === targetId);
      if (from < 0 || to < 0) return;
      const [moved] = accounts.splice(from, 1);
      const targetRect = btn.getBoundingClientRect();
      let insertAt = to;
      if (event.clientY >= targetRect.top + targetRect.height / 2) insertAt = to + (from < to ? 0 : 1);
      else insertAt = to - (from < to ? 1 : 0);
      accounts.splice(Math.max(0, Math.min(accounts.length, insertAt)), 0, moved);
      render();
      try {
        accounts = await window.waApp.reorderAccounts(accounts.map(item => item.id));
        render();
      } catch (error) {
        alert(error.message || '保存排序失败');
        await reload().catch(() => {});
      }
    });
    btn.addEventListener('dragend', () => {
      dragInProgress = false;
      dragEndedAt = Date.now();
      draggedAccountId = null;
      $('accountNav').querySelectorAll('.dragging,.drag-over-top,.drag-over-bottom').forEach(node => node.classList.remove('dragging','drag-over-top','drag-over-bottom'));
    });
  });
  
}
async function reload() {
  try {
    accounts = await window.waApp.listAccounts();
    render();
  } catch (error) {
    $('errorBox').textContent = error.message || '无法读取账号配置。为保护数据，程序没有清空或覆盖账号文件。';
    $('errorBox').hidden = false;
    throw error;
  }
}
document.addEventListener('click', event => { if (!event.target.closest('#accountContextMenu')) $('accountContextMenu').hidden = true; });
$('contextRefresh').addEventListener('click', async () => {
  const id = $('accountContextMenu').dataset.accountId;
  $('accountContextMenu').hidden = true;
  try {
    await window.waApp.refreshAccount(id);
  } catch (error) {
    alert(error.message || '刷新该账号页面失败');
  }
});
$('contextOpenWindow').addEventListener('click', async () => {
  const id = $('accountContextMenu').dataset.accountId;
  $('accountContextMenu').hidden = true;
  try {
    await window.waApp.openAccountWindow(id);
  } catch (error) {
    alert(error.message || '无法打开独立账号窗口');
  }
});
async function deleteActive(id) {
  const account = accounts.find(item => item.id === id);
  if (!account) return;
  const accepted = confirm(`确定删除账号“${account.name}”吗？删除后会关闭该账号的所有窗口、移除账号记录，并永久清除该账号的 WhatsApp 登录数据（Cookie、缓存和本地会话）。下次添加该账号时需要重新扫码登录。此操作无法撤销。`);
  if (!accepted) return;
  try {
    const updatedAccounts = await window.waApp.deleteAccount(id);
    accounts = Array.isArray(updatedAccounts) ? updatedAccounts : await window.waApp.listAccounts();
    if (activeId === id) {
      activeId = null;
      $('welcome').hidden = false;
      $('webPlaceholder').hidden = true;
      $('errorBox').hidden = true;
    }
    render();
  } catch (error) {
    alert(error.message || '删除账号失败');
  }
}

$('contextDelete').addEventListener('click', async () => {
  const id = $('accountContextMenu').dataset.accountId;
  $('accountContextMenu').hidden = true;
  try { await deleteActive(id); } catch (error) { alert(error.message || '删除账号失败'); }
});
$('contextClearSession').addEventListener('click', async () => {
  const id = $('accountContextMenu').dataset.accountId;
  $('accountContextMenu').hidden = true;
  const account = accounts.find(item => item.id === id);
  if (!account) return;
  const accepted = confirm(`确定清除“${account.name}”的全部本地 WhatsApp 登录数据吗？这会退出该账号，并清除 Cookie、缓存和本地会话；账号名称和备注会保留。此操作无法撤销。`);
  if (!accepted) return;
  try {
    await window.waApp.clearSessionData(id);
    alert('该账号的本地登录数据已清除。下次打开需要重新扫码登录。');
    if (activeId === id) {
      activeId = null;
      $('welcome').hidden = false;
      $('webPlaceholder').hidden = true;
    }
  } catch (error) { alert(error.message || '清除登录数据失败'); }
});
$('contextEdit').addEventListener('click', () => {
  const id = $('accountContextMenu').dataset.accountId;
  $('accountContextMenu').hidden = true;
  const account = accounts.find(item => item.id === id);
  if (account) showDialog(account);
});
window.addEventListener('blur', () => { $('accountContextMenu').hidden = true; });
async function selectAccount(id) {
  try {
    if (proxyBusy.has(id)) return;
    unreadAccounts.delete(id);
    activeId = id;
    $('engineError').hidden = true;
    $('translationStatus').textContent = '等待聊天文字';
    requestAnimationFrame(()=>$('accountNav').querySelector('.active')?.scrollIntoView({inline:'nearest',block:'nearest'}));
    manuallyParsedPhone = null;
    showContact(null);
    render();
    $('welcome').hidden = true;
    $('errorBox').hidden = true;
    $('webPlaceholder').hidden = false;
    await window.waApp.selectAccount(id);
  } catch (e) {
    $('webPlaceholder').hidden = true;
    $('errorBox').textContent = e.message;
    $('errorBox').hidden = false;
  }
}
async function showDialog(account = null) {
  // The embedded WhatsApp WebContentsView sits above the manager page.
  // Temporarily detach it so the HTML dialog can appear above the whole workspace.
  await window.waApp.dialogOpen();
  accountDialogSessionOpen = true;
  editingId = account?.id || null;
  $('dialogTitle').textContent = account ? '编辑账号' : '添加账号';
  $('accountId').value = account?.id || '';
  $('accountName').value = account?.name || '';
  $('accountNote').value = account?.note || '';
  $('accountDialog').showModal();
  $('accountName').focus();
}
$('addBtn').addEventListener('click', () => accounts.length >= 20 ? alert('最多管理 20 个账号') : showDialog());
$('welcomeAddBtn').addEventListener('click', () => $('addBtn').click());
async function closeDialog() {
  if ($('accountDialog').open) $('accountDialog').close();
  await accountDialogClosePromise;
}
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('accountDialog').addEventListener('close', () => {
  if (!accountDialogSessionOpen) return;
  accountDialogSessionOpen = false;
  accountDialogClosePromise = window.waApp.dialogClose().catch(error => console.error('恢复 WhatsApp 页面失败：', error));
});
$('accountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = { id: editingId, name: $('accountName').value, note: $('accountNote').value };
  try {
    if (editingId) await window.waApp.updateAccount(data);
    else await window.waApp.addAccount(data);
    await closeDialog();
    const wasNew = !editingId;
    await reload();
    if (wasNew && accounts.length) await selectAccount(accounts[accounts.length - 1].id);
    else {}
  } catch (err) { alert(err.message); }
});
$('openDataBtn').addEventListener('click', () => window.waApp.openData());
window.waApp.onAccountsUpdated(items => { accounts = items; render(); });
window.waApp.onAccountContextAction(data => {
  if (!data?.id || !data?.action) return;
  const menu = $('accountContextMenu');
  menu.dataset.accountId = data.id;
  const buttons = { refresh: 'contextRefresh', 'open-window': 'contextOpenWindow', edit: 'contextEdit', delete: 'contextDelete', 'clear-session': 'contextClearSession' };
  const buttonId = buttons[data.action];
  if (buttonId) $(buttonId).click();
});
window.waApp.onAccountLoading(data => {
  if (data.id !== activeId) return;
  $('webPlaceholder').hidden = false;
  $('errorBox').hidden = true;
});
window.waApp.onAccountLoaded(data => {
  if (data.id !== activeId) return;
  $('webPlaceholder').hidden = true;
  $('errorBox').hidden = true;
});
window.waApp.onAccountUnread(data => {
  if (!data?.id) return;
  if (data.unread && data.id !== activeId) unreadAccounts.add(data.id);
  else unreadAccounts.delete(data.id);
  render();
});

// Google translates received text. The bundled engine handles failures.

window.waApp.bundled().then(ready => {
  if (!ready) return;
  $('installTranslationEngine').style.display = 'none';
  $('translationStatus').textContent = '本地备用就绪';
  document.querySelector('.translation-local-note').textContent = '收发正文发往 Google';
});
$('installTranslationEngine').addEventListener('click', async () => {
  const button = $('installTranslationEngine');
  const status = $('translationStatus');
  button.disabled = true;
  button.textContent = '正在安装…';
  if (status) status.textContent = '准备本地模型';
  try {
    const result = await window.waApp.setupLocalTranslation();
    button.textContent = '本地引擎已安装';
    if (status) status.textContent = '本地备用就绪';
    if (result?.message) button.title = result.message;
  } catch (error) {
    button.textContent = '重新安装本地翻译引擎';
    if (status) status.textContent = '安装失败';
    alert(error.message || '安装本地翻译引擎失败');
  } finally {
    button.disabled = false;
  }
});

async function pollTranslations() {
  let delay = 850;
  try {
    if (!activeId) return;
    const id = activeId;
    const provider = await window.waApp.scanIncoming();
    if (provider === 'empty' && activeId === id) {
      $('translationStatus').textContent = '未识别到消息';
    } else if (provider && activeId === id) {
      $('translationStatus').textContent = provider + ' 已翻译';
      $('translationStatus').title = '';
      $('engineError').hidden = true;
      delay = 100;
    }
  } catch (error) {
    if (!String(error.message).includes('应用已锁定')) {
      $('translationStatus').textContent = '翻译失败，将重试';
      $('translationStatus').title = error.message;
      $('engineError').textContent = error.message.replace(/^.*?Error: /,'').slice(0,200);
      $('engineError').hidden = false;
    }
    delay = 5000;
  } finally {
    setTimeout(pollTranslations, delay);
  }
}
setTimeout(pollTranslations, 1000);


window.waApp.onAccountError(data => {
  if (accounts.find(item => item.id === data.id)?.proxyEnabled) {
    proxyFeedback.set(data.id, { text: '页面连接失败，请检测代理', state: 'error' });
    if (proxyFormId === data.id) renderProxyStatus();
  }
  if (data.id !== activeId) return;
  $('webPlaceholder').hidden = true;
  $('errorBox').textContent = data.message;
  $('errorBox').hidden = false;
});
reload();


// Local quick replies: copy-only workflow; sending remains an explicit user action in WhatsApp.
let quickReplies = [];
let editingQuickReplyId = null;
function renderQuickReplies() {
  const list = $('quickRepliesList');
  if (!list) return;
  if (!quickReplies.length) {
    list.innerHTML = '<div class="quick-replies-empty">还没有保存话术。你可以在下方添加第一条。</div>';
    return;
  }
  list.innerHTML = quickReplies.map(item => `
    <article class="quick-reply-item">
      <div class="quick-reply-copy"><div class="quick-reply-heading"><b>${esc(item.title)}</b><code>${esc(item.shortcut)}</code><span>${esc(item.category)}</span></div><p>${esc(item.text)}</p></div>
      <div class="quick-reply-actions"><button type="button" data-copy-reply="${esc(item.id)}" class="secondary">复制</button><button type="button" data-edit-reply="${esc(item.id)}" class="secondary">编辑</button><button type="button" data-delete-reply="${esc(item.id)}" class="secondary">删除</button></div>
    </article>`).join('');
}
async function refreshQuickReplies() {
  quickReplies = await window.waApp.listQuickReplies();
  renderQuickReplies();
}
function resetQuickReplyForm() {
  editingQuickReplyId = null;
  $('quickReplyForm').reset();
  $('quickReplyFormTitle').textContent = '新增话术';
  $('cancelQuickReplyEdit').textContent = '清空';
}
async function closeQuickRepliesDialog() {
  $('quickRepliesDialog').close();
  await window.waApp.dialogClose();
}
$('quickRepliesBtn').addEventListener('click', async () => {
  try {
    await window.waApp.dialogOpen();
    await refreshQuickReplies();
    resetQuickReplyForm();
    $('quickRepliesDialog').showModal();
  } catch (error) { alert(error.message || '无法打开快捷回复'); await window.waApp.dialogClose(); }
});
$('closeQuickReplies').addEventListener('click', closeQuickRepliesDialog);
$('quickRepliesDialog').addEventListener('close', () => { window.waApp.dialogClose(); });
$('cancelQuickReplyEdit').addEventListener('click', resetQuickReplyForm);
$('quickReplyForm').addEventListener('submit', async event => {
  event.preventDefault();
  const payload = {
    id: editingQuickReplyId,
    title: $('quickReplyTitle').value,
    shortcut: $('quickReplyShortcut').value,
    category: $('quickReplyCategory').value || '通用',
    text: $('quickReplyText').value
  };
  try {
    quickReplies = await window.waApp.saveQuickReply(payload);
    resetQuickReplyForm();
    renderQuickReplies();
  } catch (error) { alert(error.message || '保存快捷回复失败'); }
});
$('quickRepliesList').addEventListener('click', async event => {
  const copyButton = event.target.closest('[data-copy-reply]');
  const editButton = event.target.closest('[data-edit-reply]');
  const deleteButton = event.target.closest('[data-delete-reply]');
  try {
    if (copyButton) {
      await window.waApp.copyQuickReply(copyButton.dataset.copyReply);
      copyButton.textContent = '已复制';
      setTimeout(() => { if (copyButton.isConnected) copyButton.textContent = '复制'; }, 1200);
    } else if (editButton) {
      const item = quickReplies.find(reply => reply.id === editButton.dataset.editReply);
      if (!item) return;
      editingQuickReplyId = item.id;
      $('quickReplyTitle').value = item.title;
      $('quickReplyShortcut').value = item.shortcut;
      $('quickReplyCategory').value = item.category;
      $('quickReplyText').value = item.text;
      $('quickReplyFormTitle').textContent = '编辑话术';
      $('quickReplyTitle').focus();
    } else if (deleteButton) {
      const item = quickReplies.find(reply => reply.id === deleteButton.dataset.deleteReply);
      if (!item || !confirm(`确定删除快捷回复“${item.title}”吗？`)) return;
      quickReplies = await window.waApp.deleteQuickReply(item.id);
      if (editingQuickReplyId === item.id) resetQuickReplyForm();
      renderQuickReplies();
    }
  } catch (error) { alert(error.message || '快捷回复操作失败'); }
});

// Appearance preference: local to this manager window; no account/session data is touched.
const THEME_KEY = 'wa-aggregator-theme';
function applyTheme(theme) {
  const selected = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = selected;
  const toggle = $('themeToggle');
  if (toggle) {
    const isLight = selected === 'light';
    toggle.setAttribute('aria-label', isLight ? '切换深色主题' : '切换浅色主题');
    toggle.title = isLight ? '切换深色主题' : '切换浅色主题';
    toggle.querySelector('.theme-icon').textContent = isLight ? '☾' : '☼';
    toggle.querySelector('.theme-label').textContent = isLight ? '深色外观' : '浅色外观';
    toggle.querySelector('.theme-state').textContent = isLight ? 'ON' : 'OFF';
  }
}
function loadTheme() {
  try { applyTheme(localStorage.getItem(THEME_KEY) || 'dark'); }
  catch { applyTheme('dark'); }
}
$('themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch {}
});
loadTheme();


// Resizable left and right rails. Widths are persisted locally and mirrored to the
// main process so the native WhatsApp WebContentsView always matches the visible workspace.
(() => {
  const shell = document.querySelector('.shell');
  const utilityToggle = document.getElementById('toggleUtilityRail');
  const COLLAPSE_KEY = 'wa-utility-rail-collapsed';

  const root = document.documentElement;
  const contentEl = document.querySelector('.workspace');
  let boundsFrame = 0;
  function sendBounds() {
    cancelAnimationFrame(boundsFrame);
    boundsFrame = requestAnimationFrame(() => {
      const rect = contentEl.getBoundingClientRect();
      window.waApp.setContentBounds({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }).catch(() => {});
    });
  }
  new ResizeObserver(sendBounds).observe(contentEl);
  const minLeft = 210, maxLeft = 420, minRight = 318, maxRight = 420;
  let compact = localStorage.getItem("compactAccounts")==="1";
  let leftWidth = 212, rightWidth = 344;
  let utilityCollapsed = false;
  try {
    const saved = JSON.parse(localStorage.getItem('wa-layout-widths') || '{}');
    if (Number.isFinite(saved.left)) leftWidth = Math.min(maxLeft, Math.max(minLeft, saved.left));
    if (Number.isFinite(saved.right)) rightWidth = Math.min(maxRight, Math.max(minRight, saved.right));
    utilityCollapsed = localStorage.getItem(COLLAPSE_KEY) === 'true';
  } catch {}
  const apply = () => {
    // Keep a usable center workspace even when both rails are expanded.
    const availableRails = Math.max(minLeft + minRight, window.innerWidth - 332);
    let effectiveLeft = leftWidth;
    let effectiveRight = rightWidth;
    const overflow = effectiveLeft + effectiveRight - availableRails;
    if (overflow > 0) {
      const leftRoom = effectiveLeft - minLeft;
      const rightRoom = effectiveRight - minRight;
      const totalRoom = leftRoom + rightRoom;
      if (totalRoom > 0) {
        const leftReduction = Math.min(leftRoom, overflow * leftRoom / totalRoom);
        const rightReduction = Math.min(rightRoom, overflow - leftReduction);
        effectiveLeft -= leftReduction;
        effectiveRight -= rightReduction;
      }
    }
    effectiveLeft = compact ? 92 : Math.round(effectiveLeft);
    shell.classList.toggle('compact',compact);
    const ctl = $('compactAccounts');
    ctl.textContent = compact ? '»' : '«';
    ctl.title = compact ? '展开账号栏' : '收起账号栏';
    ctl.setAttribute('aria-label',ctl.title);
    effectiveRight = Math.round(effectiveRight);
    root.style.setProperty('--left-rail-width', effectiveLeft + 'px');
    root.style.setProperty('--right-rail-width', (utilityCollapsed ? 0 : effectiveRight) + 'px');
    shell.classList.toggle('utility-collapsed', utilityCollapsed);
    utilityToggle.setAttribute('aria-expanded', String(!utilityCollapsed));
    utilityToggle.setAttribute('aria-label', utilityCollapsed ? '展开右侧功能栏' : '收起右侧功能栏');
    utilityToggle.title = utilityCollapsed ? '展开右侧功能栏' : '收起右侧功能栏';
    window.waApp.setLayoutWidths({ left: effectiveLeft, right: utilityCollapsed ? 0 : effectiveRight }).catch(() => {});
    sendBounds();
  };
  const persist = () => {
    try { localStorage.setItem('wa-layout-widths', JSON.stringify({left:leftWidth,right:rightWidth})); } catch {}
  };
  $('compactAccounts').onclick = () => {
    compact = !compact;
    localStorage.setItem('compactAccounts',compact?'1':'0');
    apply();
  };
  utilityToggle.addEventListener('click', () => {
    utilityCollapsed = !utilityCollapsed;
    try { localStorage.setItem(COLLAPSE_KEY, String(utilityCollapsed)); } catch {}
    apply();
  });
  apply();
  window.addEventListener('resize', apply);
  for (const handle of document.querySelectorAll('.layout-splitter')) {
    const side = handle.dataset.split;
    const min = side === 'left' ? minLeft : minRight;
    const max = side === 'left' ? maxLeft : maxRight;
    const get = () => side === 'left' ? leftWidth : rightWidth;
    const set = value => {
      if (side === 'left') leftWidth = value;
      else rightWidth = value;
      apply();
    };
    let startX = 0, startWidth = 0;
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      startX = event.clientX;
      startWidth = get();
      handle.setPointerCapture(event.pointerId);
      handle.classList.add('dragging');
      document.body.classList.add('is-resizing-columns');
      event.preventDefault();
    });
    handle.addEventListener('pointermove', event => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const delta = event.clientX - startX;
      const adjusted = side === 'left' ? startWidth + delta : startWidth - delta;
      set(Math.round(Math.min(max, Math.max(min, adjusted))));
    });
    const finish = event => {
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      handle.classList.remove('dragging');
      document.body.classList.remove('is-resizing-columns');
      persist();
    };
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
    handle.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      let value = get();
      if (event.key === 'Home') value = min;
      else if (event.key === 'End') value = max;
      else value += (event.key === 'ArrowRight' ? 12 : -12) * (side === 'left' ? 1 : -1);
      set(Math.round(Math.min(max, Math.max(min, value))));
      persist();
    });
  }
})();


let noteKey = '', currentZone = '', profileSignature = '', manuallyParsedPhone = null, manualPhoneExpanded = true;
function tickClock() {
  $('clientTime').textContent = currentZone ? new Intl.DateTimeFormat('zh-CN', {
    timeZone: currentZone, month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).format(new Date()) : '—';
}
setInterval(tickClock, 10000);
function showContact(info) {
  const signature = JSON.stringify([activeId,info?.id,info?.number,info?.name,info?.group,info?.selected]);
  if (signature === profileSignature) return;
  profileSignature = signature;
  const i = info || {};
  noteKey = i.id ? 'client:'+activeId+':'+i.id : '';
  $('chatKind').textContent = i.group ? (i.selected ? '群成员' : '群聊') : i.name ? '个人聊天' : '等待会话';
  $('clientName').textContent = i.name || i.number || '请选择聊天';
  const phoneInfo = manuallyParsedPhone || (i.number ? i : null);
  $('clientPhone').textContent = phoneInfo?.number || '暂未读取';
  manualPhoneExpanded = !phoneInfo?.number;
  $('manualPhoneForm').hidden = !manualPhoneExpanded;
  $('manualPhoneToggle').textContent = manualPhoneExpanded ? '收起手动输入' : '手动修改/解析';
  $('phoneStatus').textContent = i.phoneSaveError ? '号码已读取，但本机保存失败' : i.phoneSaved ? '号码已保存到本机' : phoneInfo ? '号码已解析' : '暂未读取';
  $('clientRegion').textContent = phoneInfo?.region || '暂未读取';
  $('clientHint').textContent = phoneInfo?.region ? '时间按号码地区或所选时区估算' : '号码未提供，请手动输入';
  if (i.id?.startsWith('name:')) $('clientHint').textContent = '按会话名称保存，同名会话共享笔记';
  const note = $('clientNote');
  note.disabled = !noteKey;
  note.value = noteKey ? localStorage.getItem(noteKey) || '' : '';
  $('noteStatus').textContent = noteKey ? '本机自动保存' : '等待识别联系人';
  const zones = phoneInfo?.zones || [];
  const picker = $('clientZone');
  picker.hidden = !noteKey || zones.length < 2 || !!i.zone;
  picker.replaceChildren(new Option('请选择当地时区',''), ...zones.map(z=>new Option(z.replaceAll('_',' '), z)));
  currentZone = phoneInfo?.zone || (noteKey && localStorage.getItem(noteKey+':zone')) || '';
  picker.value = currentZone;
  tickClock();
}
$('manualPhoneToggle').addEventListener('click', () => {
  manualPhoneExpanded = !manualPhoneExpanded;
  $('manualPhoneForm').hidden = !manualPhoneExpanded;
  $('manualPhoneToggle').textContent = manualPhoneExpanded ? '收起手动输入' : '手动修改/解析';
  if (manualPhoneExpanded) $('manualPhone').focus();
});

$('manualPhoneForm').addEventListener('submit', async event => {
  event.preventDefault();
  const raw = $('manualPhone').value.trim();
  if (!raw) return;
  const name = $('clientName').textContent.trim();
  if (!activeId || !name || name === '请选择聊天') {
    $('phoneStatus').textContent = '请先打开一个联系人聊天';
    return;
  }
  try {
    const parsed = await window.waApp.parsePhone(raw);
    if (!parsed) throw new Error('号码无效，请输入含国家区号的号码');
    manuallyParsedPhone = await window.waApp.saveContactPhone({
      account: activeId, name, number: parsed.number
    });
    $('manualPhone').value = '';
    manualPhoneExpanded = false;
    $('manualPhoneForm').hidden = true;
    $('manualPhoneToggle').textContent = '手动修改/解析';
    profileSignature = '';
    await refreshContact();
  } catch (error) {
    manuallyParsedPhone = null;
    $('phoneStatus').textContent = error.message || '号码解析或保存失败';
  }
});
$('clientZone').onchange = e => {
  currentZone = e.target.value;
  tickClock();
  if (noteKey) localStorage.setItem(noteKey+':zone',currentZone);
};
$('clientNote').oninput = e => {
  if (!noteKey) return;
  try {
    localStorage.setItem(noteKey,e.target.value);
    $('noteStatus').textContent = '已保存到本机';
  } catch { $('noteStatus').textContent = '保存失败'; }
};
async function refreshContact() {
  try {
    const id = activeId;
    const info = id && await window.waApp.contact();
    if (id !== activeId || (info && info.account !== id)) return;
    if (info?.photo && photos.get(id) !== info.photo) {
      photos.set(id,info.photo);
      const row = [...$('accountNav').querySelectorAll('[data-id]')].find(el => el.dataset.id === id);
      if (row) row.querySelector('.nav-avatar').innerHTML = avatarHtml({id});
    }
    showContact(info);
  } catch { showContact(null); }
  finally { setTimeout(refreshContact,1200); }
}
refreshContact();

