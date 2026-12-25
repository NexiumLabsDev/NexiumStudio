import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeActivity } from '../../src/main/discord/activity';
import { DiscordClient, socketPaths } from '../../src/main/discord/client';
import { fakeDiscord } from '../fake-discord.mjs';

const activity = (state: string) => ({ state, timestamps: { start: 1 } });

describe('activity text', () => {
  const context = { folder: 'my-app', file: 'index.ts', action: 'editing' as const };

  it('names the project and the file', () => {
    expect(describeActivity(context, true, 5)).toEqual({
      details: 'In my-app',
      state: 'Editing index.ts',
      timestamps: { start: 5 },
    });
  });

  it('can leave the names out', () => {
    expect(describeActivity(context, false, 5)).toMatchObject({
      details: 'In a project',
      state: 'Editing a file',
    });
  });

  it('covers windows with nothing open and very long names', () => {
    const empty = { folder: null, file: null, action: 'editing' as const };
    expect(describeActivity(empty, true, 0).details).toBe('Idle');
    const long = describeActivity({ ...context, file: 'x'.repeat(300) }, true, 0);
    expect(long.state).toHaveLength(128);
  });
});

describe('Discord client', () => {
  let discord: Awaited<ReturnType<typeof fakeDiscord>>;
  let client: DiscordClient;

  beforeEach(async () => {
    discord = await fakeDiscord();
    const paths = socketPaths({ NEXIUM_DISCORD_PIPE: discord.prefix }, process.platform);
    client = new DiscordClient({ clientId: '42', paths, updateInterval: 100, retryInterval: 50 });
  });

  afterEach(async () => {
    client.setActivity(null);
    await discord.close();
  });

  const states = () => discord.activities.map((item) => item.state);

  it('introduces itself and publishes the activity', async () => {
    client.setActivity(activity('one'));
    await vi.waitFor(() => expect(states()).toEqual(['one']));
    expect(discord.clientId).toBe('42');
  });

  it('sends only the latest of several quick changes', async () => {
    client.setActivity(activity('one'));
    await vi.waitFor(() => expect(states()).toEqual(['one']));
    client.setActivity(activity('two'));
    client.setActivity(activity('three'));
    await vi.waitFor(() => expect(states()).toEqual(['one', 'three']));
  });

  it('disconnects to clear the status', async () => {
    client.setActivity(activity('one'));
    await vi.waitFor(() => expect(discord.connections).toBe(1));
    client.setActivity(null);
    await vi.waitFor(() => expect(discord.connections).toBe(0));
  });
});

describe('socket paths', () => {
  it('looks in the sandboxed install folders on Linux', () => {
    const paths = socketPaths({ XDG_RUNTIME_DIR: '/run/user/1000' }, 'linux');
    expect(paths.map((path) => path.replaceAll('\\', '/'))).toContain(
      '/run/user/1000/app/com.discordapp.Discord/discord-ipc-0',
    );
  });
});
