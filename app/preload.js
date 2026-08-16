'use strict';
// 桌宠渲染进程桥：只暴露白名单 API。
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  getState: () => ipcRenderer.invoke('pet:get-state'),
  moveBy: (dx, dy) => ipcRenderer.send('pet:move-by', dx, dy),
  savePos: () => ipcRenderer.send('pet:save-pos'),
  showMenu: () => ipcRenderer.send('pet:show-menu'),
  onMenu: (cb) => ipcRenderer.on('pet:menu', (_e, cmd, arg) => cb(cmd, arg)),
  onProgress: (cb) => ipcRenderer.on('pet:progress', (_e, data) => cb(data)),
  onLayout: (cb) => ipcRenderer.on('pet:set-layout', (_e, data) => cb(data)),
});
