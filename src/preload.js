const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waApp', {
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  reorderAccounts: (ids) => ipcRenderer.invoke('accounts:reorder', ids),
  addAccount: (data) => ipcRenderer.invoke('accounts:add', data),
  updateAccount: (data) => ipcRenderer.invoke('accounts:update', data),
  deleteAccount: (id) => ipcRenderer.invoke('accounts:delete', id),
  clearSessionData: (id) => ipcRenderer.invoke('accounts:clear-session', id),
  selectAccount: (id) => ipcRenderer.invoke('accounts:select', id),
  refreshActiveAccount: () => ipcRenderer.invoke('accounts:refresh-active'),
  openAccountWindow: (id) => ipcRenderer.invoke('accounts:open-window', id),
  openData: () => ipcRenderer.invoke('app:openData'),
  dialogOpen: () => ipcRenderer.invoke('ui:dialog-open'),
  dialogClose: () => ipcRenderer.invoke('ui:dialog-close'),
  onAccountsUpdated: (callback) => ipcRenderer.on('accounts:updated', (_event, items) => callback(items)),
  onAccountLoading: (callback) => ipcRenderer.on('account:loading', (_event, data) => callback(data)),
  onAccountLoaded: (callback) => ipcRenderer.on('account:loaded', (_event, data) => callback(data)),
  onAccountError: (callback) => ipcRenderer.on('account:error', (_event, data) => callback(data)),
  onAccountUnread: (callback) => ipcRenderer.on('account:unread', (_event, data) => callback(data))
});
