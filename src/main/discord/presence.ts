/** Publishes what the most recently focused window is doing as a Discord status. */
import type { PresenceContext, Settings } from '../../shared/types';
import { describeActivity } from './activity';
import { DiscordClient, socketPaths } from './client';

/** The application registered at discord.com/developers. Forks should use their own. */
const CLIENT_ID = '1578874071255351438';

export class Presence {
  private readonly client = new DiscordClient({
    clientId: CLIENT_ID,
    paths: socketPaths(process.env, process.platform),
  });
  private readonly startedAt = Date.now();
  /** By window, ordered from least to most recently focused. */
  private readonly windows = new Map<number, PresenceContext>();

  constructor(private readonly settings: () => Settings) {}

  report(window: number, context: PresenceContext): void {
    // Keeps the window's place in the order.
    this.windows.set(window, context);
    this.refresh();
  }

  focus(window: number): void {
    const context = this.windows.get(window);
    if (!context) return;
    this.windows.delete(window);
    this.windows.set(window, context);
    this.refresh();
  }

  forget(window: number): void {
    if (this.windows.delete(window)) this.refresh();
  }

  /** Call after the settings change. */
  refresh(): void {
    const { discordPresence, discordShowNames } = this.settings();
    const context = [...this.windows.values()].at(-1);
    this.client.setActivity(
      discordPresence && context
        ? describeActivity(context, discordShowNames, this.startedAt)
        : null,
    );
  }

  dispose(): void {
    this.windows.clear();
    this.client.setActivity(null);
  }
}
