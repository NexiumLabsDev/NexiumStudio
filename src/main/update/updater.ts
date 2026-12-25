/** Looks for a newer release, and downloads and runs its installer. */
import { createHash } from 'node:crypto';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { UpdateState } from '../../shared/types';
import { newerRelease, type Installer, type Release } from './release';

export interface UpdaterOptions {
  version: string;
  arch: string;
  feed: string;
  /** Whether this copy of the app was put there by the Windows installer. */
  installable: boolean;
  /** Where downloads are kept. */
  directory: string;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  changed: (state: UpdateState | null) => void;
  /** Asks the app to quit, so that the installer can replace it. */
  quit: () => void;
}

export class Updater {
  private release: Release | null = null;
  private progress: number | null = null;
  private downloaded: { version: string; path: string } | null = null;
  private pending: string | null = null;

  constructor(private readonly options: UpdaterOptions) {}

  state(): UpdateState | null {
    if (!this.release) return null;
    return {
      version: this.release.version,
      page: this.release.page,
      canInstall: this.options.installable && this.release.installer !== null,
      progress: this.progress,
    };
  }

  async check(): Promise<UpdateState | null> {
    // A download in progress must not have its release swapped underneath it.
    if (this.progress !== null) return this.state();
    const response = await this.options.fetch(this.options.feed, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15_000),
    });
    // GitHub answers 404 while nothing has been published.
    if (!response.ok && response.status !== 404) {
      throw new Error(`Could not check for updates (HTTP ${response.status}).`);
    }
    const body: unknown = response.ok ? await response.json() : null;
    this.release = newerRelease(body, this.options.version, this.options.arch);
    this.options.changed(this.state());
    return this.state();
  }

  /** Downloads the installer, then quits. It runs once the app has closed. */
  async install(): Promise<void> {
    const { release } = this;
    if (!release?.installer || !this.options.installable || this.progress !== null) return;
    if (this.downloaded?.version !== release.version) {
      this.report(0);
      try {
        const path = await this.download(release.installer);
        this.downloaded = { version: release.version, path };
      } finally {
        this.report(null);
      }
    }
    this.pending = this.downloaded.path;
    this.options.quit();
  }

  /** The user chose to keep the app open. */
  cancel(): void {
    this.pending = null;
  }

  /** The installer to start now that the app is quitting. */
  takePending(): string | null {
    const path = this.pending;
    this.pending = null;
    return path;
  }

  private report(progress: number | null): void {
    this.progress = progress;
    this.options.changed(this.state());
  }

  private async download(installer: Installer): Promise<string> {
    const response = await this.options.fetch(installer.url);
    if (!response.ok || !response.body) {
      throw new Error(`Could not download the update (HTTP ${response.status}).`);
    }
    const folder = await mkdtemp(join(this.options.directory, 'nexium-update-'));
    const path = join(folder, installer.name);
    try {
      const hash = createHash('sha256');
      const file = await open(path, 'w');
      let received = 0;
      try {
        for await (const chunk of response.body) {
          hash.update(chunk);
          await file.writeFile(chunk);
          received += chunk.length;
          const percent = Math.min(99, Math.floor((received / installer.size) * 100));
          if (percent !== this.progress) this.report(percent);
        }
      } finally {
        await file.close();
      }
      if (received !== installer.size || hash.digest('hex') !== installer.sha256) {
        throw new Error('The downloaded update is damaged, so it was not installed.');
      }
      return path;
    } catch (error) {
      await rm(folder, { recursive: true, force: true });
      throw error;
    }
  }
}
