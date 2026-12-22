const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('submitPin', (old, pin, minutes) =>
  ipcRenderer.invoke('pin:submit', old, pin, minutes));
