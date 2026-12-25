/** Packages the Linux app as a portable tarball and a Debian package. */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deb, tarGz } from './archives.mjs';
import { file, readZip, symlink, under, withDirectories } from './entries.mjs';

const EXECUTABLE = 'nexium-studio';
const ICON_SIZES = [16, 32, 48, 64, 128, 256, 512];
const DEB_ARCHITECTURES = { x64: 'amd64', arm64: 'arm64' };

const DEPENDENCIES = [
  'libgtk-3-0',
  'libnss3',
  'libnotify4',
  'libxss1',
  'libxtst6',
  'libatspi2.0-0',
  'libuuid1',
  'libsecret-1-0',
  'xdg-utils',
];

/** The application folder: Electron, renamed, with our resources in place. */
async function applicationFiles(electron, resources) {
  const entries = (await readZip(electron))
    .filter((entry) => !['resources/default_app.asar', 'version'].includes(entry.path))
    .filter((entry) => !entry.path.startsWith('locales/') || entry.path === 'locales/en-US.pak')
    .map((entry) => {
      if (entry.path === 'electron') return { ...entry, path: EXECUTABLE };
      if (entry.path === 'LICENSE') return { ...entry, path: 'LICENSE.electron.txt' };
      return entry;
    });

  return [...entries, ...under('resources', resources), file('LICENSE', await readFile('LICENSE'))];
}

const desktopEntry = (manifest) => `[Desktop Entry]
Type=Application
Name=${manifest.productName}
GenericName=Code Editor
Comment=${manifest.description}
Exec=/opt/${EXECUTABLE}/${EXECUTABLE} %F
Icon=${EXECUTABLE}
Terminal=false
Categories=Development;TextEditor;
MimeType=text/plain;inode/directory;
StartupWMClass=${manifest.productName}
`;

async function debianPackage(files, manifest, arch) {
  const installed = files.map((entry) => {
    // Chromium's sandbox helper only works when it is setuid root.
    const mode = entry.path === 'chrome-sandbox' ? entry.mode | 0o4000 : entry.mode;
    return { ...entry, mode, path: `opt/${EXECUTABLE}/${entry.path}` };
  });

  const icons = await Promise.all(
    ICON_SIZES.map(async (size) =>
      file(
        `usr/share/icons/hicolor/${size}x${size}/apps/${EXECUTABLE}.png`,
        await readFile(`build/icons/${size}x${size}.png`),
      ),
    ),
  );

  const data = [
    ...installed,
    ...icons,
    file(`usr/share/applications/${EXECUTABLE}.desktop`, desktopEntry(manifest)),
    symlink(`usr/bin/${EXECUTABLE}`, `/opt/${EXECUTABLE}/${EXECUTABLE}`),
  ];
  const size = data.reduce((total, entry) => total + entry.data.length, 0);

  const control = [
    `Package: ${EXECUTABLE}`,
    `Version: ${manifest.version}`,
    `Architecture: ${DEB_ARCHITECTURES[arch]}`,
    `Maintainer: ${manifest.author.name} <${manifest.author.email}>`,
    `Installed-Size: ${Math.ceil(size / 1024)}`,
    `Depends: ${DEPENDENCIES.join(', ')}`,
    'Recommends: git',
    'Section: devel',
    'Priority: optional',
    `Homepage: ${manifest.homepage}`,
    `Description: ${manifest.description}`,
    '',
  ].join('\n');

  return deb({ control, data: withDirectories(data) });
}

export async function packageLinux({ electron, resources, manifest, arch, output }) {
  const files = await applicationFiles(electron, resources);
  const base = `Nexium-Studio-${manifest.version}-linux-${arch}`;

  const tarball = join(output, `${base}.tar.gz`);
  await writeFile(
    tarball,
    tarGz(withDirectories(under(`${EXECUTABLE}-${manifest.version}`, files))),
  );

  const debian = join(output, `${base}.deb`);
  await writeFile(debian, await debianPackage(files, manifest, arch));

  return [tarball, debian];
}
