/**
 * A minimal client for Discord's local IPC socket, which is all that Rich Presence
 * needs. Discord not running is normal, so failures are retried quietly.
 */
import { randomUUID } from 'node:crypto';
import { createConnection, type Socket } from 'node:net';
import { join } from 'node:path';

export interface Activity {
  details?: string;
  state?: string;
  timestamps: { start: number };
}

const Opcode = { handshake: 0, frame: 1, close: 2, ping: 3, pong: 4 } as const;
const HEADER_BYTES = 8;
const HANDSHAKE_TIMEOUT = 5000;

/** Each message is an opcode and a length, both 32-bit, followed by JSON. */
function encodeFrame(opcode: number, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload));
  const header = Buffer.alloc(HEADER_BYTES);
  header.writeUInt32LE(opcode, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

function readFrames(socket: Socket, onFrame: (opcode: number, payload: unknown) => void): void {
  let pending = Buffer.alloc(0);
  socket.on('data', (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= HEADER_BYTES) {
      const end = HEADER_BYTES + pending.readUInt32LE(4);
      if (pending.length < end) return;
      const opcode = pending.readUInt32LE(0);
      const body = pending.subarray(HEADER_BYTES, end).toString();
      pending = pending.subarray(end);
      try {
        onFrame(opcode, JSON.parse(body));
      } catch {
        socket.destroy();
      }
    }
  });
}

/** Where a running Discord client may be listening, most likely first. */
export function socketPaths(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  const numbered = (prefix: string) => Array.from({ length: 10 }, (_, index) => prefix + index);
  // Lets the tests stand in for Discord.
  if (env.NEXIUM_DISCORD_PIPE) return numbered(env.NEXIUM_DISCORD_PIPE);
  if (platform === 'win32') return numbered('\\\\?\\pipe\\discord-ipc-');

  const base = env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || '/tmp';
  // Flatpak and Snap builds of Discord keep the socket in their own folder.
  return ['', 'app/com.discordapp.Discord', 'snap.discord'].flatMap((folder) =>
    numbered(join(base, folder, 'discord-ipc-')),
  );
}

/** Connects to one socket and resolves once Discord has accepted the handshake. */
function handshake(path: string, clientId: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(path);
    const fail = () => {
      clearTimeout(timer);
      socket.destroy();
      reject(new Error('Discord is not available.'));
    };
    const timer = setTimeout(fail, HANDSHAKE_TIMEOUT);

    socket.on('error', fail);
    socket.on('close', fail);
    socket.on('connect', () => {
      socket.write(encodeFrame(Opcode.handshake, { v: 1, client_id: clientId }));
    });
    readFrames(socket, (opcode, payload) => {
      if (opcode === Opcode.ping) socket.write(encodeFrame(Opcode.pong, payload));
      else if (opcode === Opcode.close) fail();
      else if ((payload as { evt?: string }).evt === 'READY') {
        clearTimeout(timer);
        resolve(socket);
      }
    });
  });
}

export interface ClientOptions {
  clientId: string;
  paths: string[];
  /** Discord ignores updates that arrive faster than about one every four seconds. */
  updateInterval?: number;
  retryInterval?: number;
}

export class DiscordClient {
  private readonly clientId: string;
  private readonly paths: string[];
  private readonly updateInterval: number;
  private readonly retryInterval: number;

  private socket: Socket | null = null;
  private connecting = false;
  private wanted: Activity | null = null;
  private sent = '';
  private sentAt = 0;
  private timer: NodeJS.Timeout | undefined;

  constructor({ clientId, paths, updateInterval = 4000, retryInterval = 15000 }: ClientOptions) {
    this.clientId = clientId;
    this.paths = paths;
    this.updateInterval = updateInterval;
    this.retryInterval = retryInterval;
  }

  /** Shows `activity`, or disconnects when it is null, which removes the status. */
  setActivity(activity: Activity | null): void {
    this.wanted = activity;
    if (!activity) return this.disconnect();
    if (this.socket) this.flush();
    else void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.connecting) return;
    this.connecting = true;
    clearTimeout(this.timer);

    let socket: Socket | null = null;
    for (const path of this.paths) {
      socket = await handshake(path, this.clientId).catch(() => null);
      if (socket) break;
    }
    this.connecting = false;

    if (!this.wanted) {
      socket?.destroy();
    } else if (!socket) {
      this.schedule(this.retryInterval, () => void this.connect());
    } else {
      this.socket = socket;
      socket.on('close', () => this.handleClose(socket));
      this.flush();
    }
  }

  private flush(): void {
    clearTimeout(this.timer);
    const activity = JSON.stringify(this.wanted);
    if (!this.socket || !this.wanted || activity === this.sent) return;

    const wait = this.sentAt + this.updateInterval - Date.now();
    if (wait > 0) return this.schedule(wait, () => this.flush());

    this.sent = activity;
    this.sentAt = Date.now();
    this.socket.write(
      encodeFrame(Opcode.frame, {
        cmd: 'SET_ACTIVITY',
        args: { pid: process.pid, activity: this.wanted },
        nonce: randomUUID(),
      }),
    );
  }

  /** Discord quit or restarted. */
  private handleClose(socket: Socket): void {
    if (this.socket !== socket) return;
    this.socket = null;
    this.sent = '';
    if (this.wanted) this.schedule(this.retryInterval, () => void this.connect());
  }

  private disconnect(): void {
    clearTimeout(this.timer);
    this.socket?.destroy();
    this.socket = null;
    this.sent = '';
  }

  private schedule(delay: number, task: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(task, delay);
    this.timer.unref();
  }
}
