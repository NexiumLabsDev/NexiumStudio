/** Stands in for the Discord app, so that tests never change a real status. */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function frame(opcode, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  const header = Buffer.alloc(8);
  header.writeUInt32LE(opcode, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

export async function fakeDiscord() {
  const name = `nxd-${randomUUID().slice(0, 8)}-`;
  const prefix = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), name);
  const sockets = new Set();
  const discord = {
    /** Set as NEXIUM_DISCORD_PIPE for the app under test. */
    prefix,
    clientId: null,
    activities: [],
    get connections() {
      return sockets.size;
    },
    close() {
      for (const socket of sockets) socket.destroy();
      return new Promise((resolve) => server.close(resolve));
    },
  };

  const server = createServer((socket) => {
    let pending = Buffer.alloc(0);
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 8 && pending.length >= 8 + pending.readUInt32LE(4)) {
        const opcode = pending.readUInt32LE(0);
        const end = 8 + pending.readUInt32LE(4);
        const payload = JSON.parse(pending.subarray(8, end).toString());
        pending = pending.subarray(end);

        if (opcode === 0) {
          discord.clientId = payload.client_id;
          socket.write(frame(1, { cmd: 'DISPATCH', evt: 'READY', data: {} }));
        } else if (payload.cmd === 'SET_ACTIVITY') {
          discord.activities.push(payload.args.activity);
        }
      }
    });
  });

  await new Promise((resolve) => server.listen(`${prefix}0`, resolve));
  return discord;
}
