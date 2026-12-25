/**
 * Turns the official Electron bundle into "Nexium Studio.app" and zips it.
 *
 * Electron's binaries already carry ad-hoc signatures and are not modified here.
 * Sealing the whole bundle, notarizing and building a .dmg all require macOS.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeZip } from './archives.mjs';
import { file, readZip, under } from './entries.mjs';

const escapeXml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function setString(plist, key, value) {
  const existing = new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`);
  if (existing.test(plist)) {
    return plist.replace(existing, (_, open, close) => open + escapeXml(value) + close);
  }
  const added = `\t<key>${key}</key>\n\t<string>${escapeXml(value)}</string>\n</dict>\n</plist>`;
  return plist.replace(/<\/dict>\s*<\/plist>/, added);
}

const setStrings = (plist, values) =>
  Object.entries(values).reduce((result, [key, value]) => setString(result, key, value), plist);

export async function packageMac({ electron, resources, manifest, appId, arch, output }) {
  const name = manifest.productName;
  const bundle = `${name}.app`;
  const contents = `${bundle}/Contents`;

  const entries = (await readZip(electron))
    .filter((entry) => entry.path.startsWith('Electron.app/'))
    .filter((entry) => !/\/(default_app\.asar|electron\.icns)$/.test(entry.path))
    .map((entry) => ({
      ...entry,
      path: entry.path
        .replace('Electron.app', bundle)
        .replace(/Contents\/MacOS\/Electron$/, `Contents/MacOS/${name}`)
        .replace(/Electron Helper/g, `${name} Helper`),
    }));

  for (const entry of entries) {
    const helper = entry.path.match(/Frameworks\/([^/]+ Helper[^/]*)\.app\/Contents\/Info\.plist$/);
    if (entry.path === `${contents}/Info.plist`) {
      const plist = entry.data
        .toString()
        // Describes Electron's placeholder app, which has been removed.
        .replace(/\s*<key>ElectronAsarIntegrity<\/key>\s*<dict>[\s\S]*?<\/dict>\s*<\/dict>/, '');
      entry.data = Buffer.from(
        setStrings(plist, {
          CFBundleDisplayName: name,
          CFBundleName: name,
          CFBundleExecutable: name,
          CFBundleIdentifier: appId,
          CFBundleIconFile: 'icon.icns',
          CFBundleShortVersionString: manifest.version,
          CFBundleVersion: manifest.version,
          NSHumanReadableCopyright: `Copyright © ${manifest.author.name}`,
        }),
      );
    } else if (helper) {
      const suffix = helper[1]
        .slice(name.length)
        .match(/[A-Za-z]+/g)
        .join('.');
      entry.data = Buffer.from(
        setStrings(entry.data.toString(), {
          CFBundleName: helper[1],
          CFBundleExecutable: helper[1],
          CFBundleIdentifier: `${appId}.${suffix.toLowerCase()}`,
        }),
      );
    }
  }

  entries.push(
    ...under(`${contents}/Resources`, resources),
    file(`${contents}/Resources/icon.icns`, await readFile('build/icon.icns')),
  );

  const archive = join(output, `Nexium-Studio-${manifest.version}-macos-${arch}.zip`);
  await writeZip(entries, archive);
  return [archive];
}
