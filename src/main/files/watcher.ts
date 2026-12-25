import { watch, type FSWatcher } from 'node:fs';

const DEBOUNCE_MS = 150;

/**
 * Watches only the directories the UI is showing. This stays cheap on every
 * platform, where watching a whole project (node_modules included) would not.
 */
export class DirectoryWatcher {
  private readonly watchers = new Map<string, FSWatcher>();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly onChange: (directory: string) => void) {}

  set(directories: string[]): void {
    const wanted = new Set(directories);
    for (const [directory, watcher] of this.watchers) {
      if (!wanted.has(directory)) {
        watcher.close();
        this.watchers.delete(directory);
      }
    }
    for (const directory of wanted) {
      if (!this.watchers.has(directory)) this.add(directory);
    }
  }

  dispose(): void {
    this.set([]);
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private add(directory: string): void {
    try {
      const watcher = watch(directory, () => this.schedule(directory));
      watcher.on('error', () => {
        watcher.close();
        this.watchers.delete(directory);
        this.schedule(directory);
      });
      this.watchers.set(directory, watcher);
      // Catches anything that changed between listing the directory and watching it.
      this.schedule(directory);
    } catch {
      // The directory may have been removed between listing and watching.
    }
  }

  private schedule(directory: string): void {
    clearTimeout(this.timers.get(directory));
    this.timers.set(
      directory,
      setTimeout(() => {
        this.timers.delete(directory);
        this.onChange(directory);
      }, DEBOUNCE_MS),
    );
  }
}
