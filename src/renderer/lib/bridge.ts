import type { NexiumBridge, RequestChannel, Requests } from '../../shared/ipc';

declare global {
  interface Window {
    nexium: NexiumBridge;
  }
}

export const platform = window.nexium.platform as 'win32' | 'darwin' | 'linux';
export const isMac = platform === 'darwin';
export const isWindows = platform === 'win32';

/** Calls the main process, with Electron's wrapper text removed from errors. */
export async function invoke<K extends RequestChannel>(
  channel: K,
  ...args: Parameters<Requests[K]>
): Promise<ReturnType<Requests[K]>> {
  try {
    return await window.nexium.invoke(channel, ...args);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''), {
      cause: error,
    });
  }
}

export const on: NexiumBridge['on'] = (channel, listener) => window.nexium.on(channel, listener);
