const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waApp', {
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  translateIncomingMessage: (payload) => ipcRenderer.invoke('translation:translate', payload),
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
  onAccountsUpdated: (callback) => ipcRenderer.on('accounts:updated', (_event, items) => callback(items)),
  onAccountLoading: (callback) => ipcRenderer.on('account:loading', (_event, data) => callback(data)),
  onAccountError: (callback) => ipcRenderer.on('account:error', (_event, data) => callback(data)),
  onAccountUnread: (callback) => ipcRenderer.on('account:unread', (_event, data) => callback(data)),
  onIncomingMessageForTranslation: (callback) => ipcRenderer.on('translation:incoming-message', (_event, data) => callback(data))
});
