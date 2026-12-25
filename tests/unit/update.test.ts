import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isNewer, newerRelease } from '../../src/main/update/release';
import { Updater } from '../../src/main/update/updater';

const installer = Buffer.from('pretend installer');
const name = 'Nexium-Studio-1.2.0-windows-x64-setup.exe';

function release(digest = createHash('sha256').update(installer).digest('hex')) {
  return {
    tag_name: 'v1.2.0',
    assets: [
      {
        name,
        browser_download_url: `https://example.test/${name}`,
        size: installer.length,
        digest: `sha256:${digest}`,
      },
    ],
  };
}

describe('release', () => {
  it('compares versions by number', () => {
    expect(isNewer('v1.10.0', '1.9.0')).toBe(true);
    expect(isNewer('2.0.0', '1.9.9')).toBe(true);
    expect(isNewer('v1.0.0', '1.0.0')).toBe(false);
    expect(isNewer('v0.9.0', '1.0.0')).toBe(false);
    expect(isNewer('nightly', '1.0.0')).toBe(false);
  });

  it('offers the installer for this processor', () => {
    expect(newerRelease(release(), '1.0.0', 'x64')?.installer?.name).toBe(name);
    expect(newerRelease(release(), '1.0.0', 'arm64')?.installer).toBeNull();
    expect(newerRelease(release(), '1.2.0', 'x64')).toBeNull();
    expect(newerRelease(null, '1.0.0', 'x64')).toBeNull();
  });
});

describe('Updater', () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nexium-test-'));
  });
  afterEach(() => rm(directory, { recursive: true, force: true }));

  function updater(body: object, installable = true) {
    const quit = vi.fn();
    const fetch = vi.fn(async (url: string) =>
      url === 'feed' ? Response.json(body) : new Response(installer),
    );
    const instance = new Updater({
      version: '1.0.0',
      arch: 'x64',
      feed: 'feed',
      installable,
      directory,
      fetch,
      changed: () => {},
      quit,
    });
    return { instance, quit, fetch };
  }

  it('downloads the installer, then quits to run it', async () => {
    const { instance, quit } = updater(release());
    expect(await instance.check()).toMatchObject({ version: '1.2.0', canInstall: true });
    await instance.install();
    expect(quit).toHaveBeenCalledOnce();
    const path = instance.takePending()!;
    expect(await readFile(path)).toEqual(installer);
    expect(instance.takePending()).toBeNull();
  });

  it('does not run the installer after a cancelled quit, or download it twice', async () => {
    const { instance, fetch } = updater(release());
    await instance.check();
    await instance.install();
    instance.cancel();
    expect(instance.takePending()).toBeNull();
    await instance.install();
    expect(instance.takePending()).not.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refuses a download that does not match the checksum', async () => {
    const { instance, quit } = updater(release('0'.repeat(64)));
    await instance.check();
    await expect(instance.install()).rejects.toThrow('damaged');
    expect(quit).not.toHaveBeenCalled();
    expect(instance.takePending()).toBeNull();
    expect(instance.state()?.progress).toBeNull();
    expect(await readdir(directory)).toEqual([]);
  });

  it('leaves a portable copy alone', async () => {
    const { instance, quit } = updater(release(), false);
    expect(await instance.check()).toMatchObject({ canInstall: false });
    await instance.install();
    expect(quit).not.toHaveBeenCalled();
  });
});
