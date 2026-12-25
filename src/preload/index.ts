import { contextBridge, ipcRenderer, webFrame, webUtils } from 'electron';
import { eventChannels, type NexiumBridge } from '../shared/ipc';

const bridge: NexiumBridge = {
  platform: process.platform,

  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),

  on: (channel, listener) => {
    if (!eventChannels.includes(channel)) throw new Error(`Unknown event: ${channel}`);
    const handler = (_: unknown, payload: Parameters<typeof listener>[0]) => listener(payload);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },

  getPathForFile: (file) => webUtils.getPathForFile(file),

  zoom: (delta) => {
    const level = delta === 0 ? 0 : Math.min(4, Math.max(-3, webFrame.getZoomLevel() + delta));
    webFrame.setZoomLevel(level);
  },
};

contextBridge.exposeInMainWorld('nexium', bridge);
