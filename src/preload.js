const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waApp', {
  listAccounts: () => ipcRenderer.invoke('accounts:list'),
  addAccount: (data) => ipcRenderer.invoke('accounts:add', data),
  updateAccount: (data) => ipcRenderer.invoke('accounts:update', data),
  deleteAccount: (id) => ipcRenderer.invoke('accounts:delete', id),
  openAccount: (id) => ipcRenderer.invoke('accounts:open', id),
  openMany: (ids) => ipcRenderer.invoke('accounts:openMany', ids),
  openData: () => ipcRenderer.invoke('app:openData'),
  onAccountsUpdated: (callback) => ipcRenderer.on('accounts:updated', (_event, items) => callback(items))
});
