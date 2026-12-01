const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waApp', {
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  reorderAccounts: (ids) => ipcRenderer.invoke('accounts:reorder', ids),
  addAccount: (data) => ipcRenderer.invoke('accounts:add', data),
  updateAccount: (data) => ipcRenderer.invoke('accounts:update', data),
  deleteAccount: (id) => ipcRenderer.invoke('accounts:delete', id),
  selectAccount: (id) => ipcRenderer.invoke('accounts:select', id),
  openData: () => ipcRenderer.invoke('app:openData'),
  dialogOpen: () => ipcRenderer.invoke('ui:dialog-open'),
  dialogClose: () => ipcRenderer.invoke('ui:dialog-close'),
  onAccountsUpdated: (callback) => ipcRenderer.on('accounts:updated', (_event, items) => callback(items)),
  onAccountLoading: (callback) => ipcRenderer.on('account:loading', (_event, data) => callback(data)),
  onAccountError: (callback) => ipcRenderer.on('account:error', (_event, data) => callback(data)),
  getTranslationSettings: () => ipcRenderer.invoke('translation:get-settings'),
  saveTranslationSettings: (data) => ipcRenderer.invoke('translation:save-settings', data)
});
