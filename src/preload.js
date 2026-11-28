'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('flowamp', {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (partial) => ipcRenderer.invoke('state:save', partial),

  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    close: () => ipcRenderer.invoke('window:close'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
    setShade: (shaded) => ipcRenderer.invoke('window:set-shade', shaded),
    setCompact: (compact) => ipcRenderer.invoke('window:set-compact', compact)
  },

  flow: {
    getAuthStatus: () => ipcRenderer.invoke('flow:get-auth-status'),
    reportDomAuth: (signedIn) => ipcRenderer.invoke('flow:report-dom-auth', Boolean(signedIn)),
    openAuth: (url) => ipcRenderer.invoke('flow:open-auth', url),
    signOut: () => ipcRenderer.invoke('flow:sign-out'),
    fetchExploreFeed: () => ipcRenderer.invoke('flow:fetch-explore-feed'),
    importUrl: (url) => ipcRenderer.invoke('flow:import-url', url),
    onAuthChanged: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('flow:auth-changed', listener);
      return () => ipcRenderer.removeListener('flow:auth-changed', listener);
    },
    onAuthCompleted: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('flow:auth-completed', listener);
      return () => ipcRenderer.removeListener('flow:auth-completed', listener);
    },
    onExternalAuthOpened: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('flow:external-auth-opened', listener);
      return () => ipcRenderer.removeListener('flow:external-auth-opened', listener);
    }
  },

  files: {
    openAudioFiles: () => ipcRenderer.invoke('dialog:open-audio-files'),
    importPaths: (filePaths) => ipcRenderer.invoke('files:import-paths', filePaths),
    getPathForFile: (file) => {
      try {
        return webUtils && typeof webUtils.getPathForFile === 'function' ? webUtils.getPathForFile(file) : '';
      } catch {
        return '';
      }
    },
    exportM3U: (filename, content) => ipcRenderer.invoke('dialog:export-m3u', { filename, content })
  },

  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url)
  }
});
