/** Quotes one argument for cmd.exe on Windows or a POSIX shell elsewhere. */
export function quote(value: string, platform: NodeJS.Platform = process.platform): string {
  if (/^[\w./:@-]+$/.test(value)) return value;
  if (platform === 'win32') return `"${value.replaceAll('"', '""')}"`;
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
