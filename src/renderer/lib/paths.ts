import { isWindows } from './bridge';

const separator = isWindows ? '\\' : '/';
const untitledPrefix = 'untitled:';

export const isUntitled = (path: string) => path.startsWith(untitledPrefix);
export const untitledPath = (index: number) => `${untitledPrefix}Untitled-${index}`;

function lastSeparator(path: string): number {
  return Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
}

export function basename(path: string): string {
  if (isUntitled(path)) return path.slice(untitledPrefix.length);
  const trimmed = path.replace(/[\\/]+$/, '');
  return trimmed.slice(lastSeparator(trimmed) + 1) || trimmed;
}

export function dirname(path: string): string {
  const index = lastSeparator(path);
  if (index < 0) return path;
  const parent = path.slice(0, index);
  // Keep the separator on filesystem roots such as "/" and "C:\".
  if (parent === '' || /^[A-Za-z]:$/.test(parent)) return parent + separator;
  return parent;
}

export function join(directory: string, name: string): string {
  const relative = isWindows ? name.replaceAll('/', '\\') : name;
  return directory.replace(/[\\/]+$/, '') + separator + relative;
}

export function extension(path: string): string {
  const name = basename(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function isWithin(path: string, directory: string): boolean {
  return path === directory || path.startsWith(directory.replace(/[\\/]+$/, '') + separator);
}

/** The path below `root`, with forward slashes. Paths outside are returned whole. */
export function relativeTo(root: string | null, path: string): string {
  if (!root || !isWithin(path, root) || path === root) return path;
  return path.slice(root.replace(/[\\/]+$/, '').length + 1).replaceAll('\\', '/');
}

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);

export const isImage = (path: string) => imageExtensions.has(extension(path));
export const isMarkdown = (path: string) => ['md', 'markdown', 'mdx'].includes(extension(path));
