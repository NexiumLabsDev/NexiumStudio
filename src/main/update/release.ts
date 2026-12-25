/** Reads GitHub's answer about the latest release. */

export const RELEASES_PAGE = 'https://github.com/NexiumLabsDev/NexiumStudio/releases';
export const LATEST_RELEASE =
  'https://api.github.com/repos/NexiumLabsDev/NexiumStudio/releases/latest';

export interface Installer {
  name: string;
  url: string;
  size: number;
  sha256: string;
}

export interface Release {
  version: string;
  /** The page describing the release, with every download on it. */
  page: string;
  /** Null when the release has no Windows installer that can be verified. */
  installer: Installer | null;
}

interface Asset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
  digest?: unknown;
}

function numbers(version: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? match.slice(1).map(Number) : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const next = numbers(candidate);
  const now = numbers(current);
  if (!next || !now) return false;
  const index = next.findIndex((part, i) => part !== now[i]);
  return index !== -1 && next[index]! > now[index]!;
}

/** The release, if it is newer than the running version. */
export function newerRelease(body: unknown, current: string, arch: string): Release | null {
  const data = body as { tag_name?: unknown; assets?: unknown } | null;
  const tag = data?.tag_name;
  if (typeof tag !== 'string' || !isNewer(tag, current)) return null;

  const version = tag.replace(/^v/, '');
  const name = `Nexium-Studio-${version}-windows-${arch}-setup.exe`;
  const assets = Array.isArray(data?.assets) ? (data.assets as Asset[]) : [];
  return {
    version,
    page: `${RELEASES_PAGE}/tag/${tag}`,
    installer: installerFrom(assets.find((asset) => asset.name === name)),
  };
}

function installerFrom(asset: Asset | undefined): Installer | null {
  if (!asset) return null;
  const { name, browser_download_url: url, size, digest } = asset;
  const sha256 = typeof digest === 'string' ? /^sha256:([0-9a-f]{64})$/.exec(digest)?.[1] : null;
  if (typeof name !== 'string' || typeof url !== 'string' || typeof size !== 'number') return null;
  if (!sha256 || !url.startsWith('https://')) return null;
  return { name, url, size, sha256 };
}
