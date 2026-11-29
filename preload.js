'use strict';

/**
 * preload.js — Secure Electron Preload Bridge
 *
 * Runs before public/index.html loads.
 * Uses contextBridge to expose ONLY specific, safe IPC functions to renderer.js
 * via window.officeApp. Never exposes Node.js (fs, require) or raw ipcRenderer.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('officeApp', {
  listRequests: () => ipcRenderer.invoke('requests:list'),
  getRequestById: (id) => ipcRenderer.invoke('requests:get', id),
  createRequest: (payload) => ipcRenderer.invoke('requests:create', payload),
  updateRequestStatus: (id, status) =>
    ipcRenderer.invoke('requests:update-status', { id, status })
});
