const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') throw new TypeError('事件回调必须是函数');
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  let subscribed = true;
  return () => { if (!subscribed) return; subscribed = false; ipcRenderer.removeListener(channel, listener); };
}

contextBridge.exposeInMainWorld('waApp', {
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  getGlassCapabilities: () => ipcRenderer.invoke('glass:capabilities'),
  onMaximizedChanged: callback => subscribe('window:maximized-changed', callback),
  showLockMenu: () => ipcRenderer.invoke('lock:menu'),
  isLockEnabled: () => ipcRenderer.invoke('lock:status'),
  setContentBounds: bounds => ipcRenderer.invoke('ui:set-content-bounds', bounds),
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  saveProxy: data => ipcRenderer.invoke('proxy:save', data),
  testProxy: data => ipcRenderer.invoke('proxy:test', data),
  showAccountContextMenu: (payload) => ipcRenderer.invoke('accounts:show-context-menu', payload),
  contact: () => ipcRenderer.invoke('contact:read'),
  parsePhone: phone => ipcRenderer.invoke('contact:parse-phone', phone),
  saveContactPhone: data => ipcRenderer.invoke('contact:save-phone', data),
  scanIncoming: () => ipcRenderer.invoke('translation:scan'),
  bundled: () => ipcRenderer.invoke('translation:bundled'),
  setupLocalTranslation: () => ipcRenderer.invoke('translation:setup'),
  reorderAccounts: (ids) => ipcRenderer.invoke('accounts:reorder', ids),
  addAccount: (data) => ipcRenderer.invoke('accounts:add', data),
  updateAccount: (data) => ipcRenderer.invoke('accounts:update', data),
  deleteAccount: (id) => ipcRenderer.invoke('accounts:delete', id),
  clearSessionData: (id) => ipcRenderer.invoke('accounts:clear-session', id),
  selectAccount: (id) => ipcRenderer.invoke('accounts:select', id),
  refreshAccount: (id) => ipcRenderer.invoke('accounts:refresh', id),
  openAccountWindow: (id) => ipcRenderer.invoke('accounts:open-window', id),
  openData: () => ipcRenderer.invoke('app:openData'),
  listQuickReplies: () => ipcRenderer.invoke('quick-replies:list'),
  saveQuickReply: (data) => ipcRenderer.invoke('quick-replies:save', data),
  deleteQuickReply: (id) => ipcRenderer.invoke('quick-replies:delete', id),
  copyQuickReply: (id) => ipcRenderer.invoke('quick-replies:copy', id),
  setLayoutWidths: (widths) => ipcRenderer.invoke('ui:set-layout-widths', widths),
  dialogOpen: () => ipcRenderer.invoke('ui:dialog-open'),
  dialogClose: () => ipcRenderer.invoke('ui:dialog-close'),
  onAccountsUpdated: (callback) => subscribe('accounts:updated', callback),
  onAccountContextAction: (callback) => subscribe('account:context-action', callback),
  onAccountLoading: (callback) => subscribe('account:loading', callback),
  onAccountLoaded: (callback) => subscribe('account:loaded', callback),
  onAccountError: (callback) => subscribe('account:error', callback),
  onAccountUnread: (callback) => subscribe('account:unread', callback),
  onIncomingMessageForTranslation: (callback) => subscribe('translation:incoming-message', callback),
});
