import type { Activity } from '../src/main/discord/client';

export function fakeDiscord(): Promise<{
  prefix: string;
  clientId: string | null;
  activities: Activity[];
  readonly connections: number;
  close(): Promise<void>;
}>;
