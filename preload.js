// Mosaic Electron 预加载桥：只暴露白名单 IPC 通道，隔离 Node 权限
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function on(channel, cb) {
  if (typeof cb !== 'function') return () => {};
  const listener = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('mosaicHost', {
  isDesktop: true,
  onAlarmUpdate: (cb) => on('alarm:update', cb),
  onAlarmHide: (cb) => on('alarm:hide', () => cb()),
  onRemindersChanged: (cb) => on('reminders:changed', () => cb()),
  notifyPopupAction: () => ipcRenderer.send('alarm-popup:action-done'),
  reportPopupHeight: (height) => ipcRenderer.send('alarm-popup:resize', height),
});
