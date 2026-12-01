const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('waTranslate', {
  translate: (text) => ipcRenderer.invoke('translation:translate', { text })
});
ipcRenderer.on('translation:settings', (_event, settings) => {
  // Deliver settings to the page without exposing the API key.
  window.dispatchEvent(new CustomEvent('wa-translation-settings', { detail: settings }));
});
