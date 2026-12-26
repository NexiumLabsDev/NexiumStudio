# Nexium Studio

A desktop code editor for Windows, macOS and Linux with a real terminal, one-key project
running and Git built in. There is no extension marketplace and nothing to configure
before you start: open a folder and write code.

![Nexium Studio editing a TypeScript file](docs/screenshot.png)

## What it does

- **Editor** based on Monaco: highlighting for most languages, completions for
  TypeScript, JavaScript, JSON, HTML and CSS, multiple cursors, split view, diffing and a
  live Markdown preview.
- **Terminal** tabs running your own shell (PowerShell, Command Prompt, Git Bash, zsh,
  bash, fish).
- **Run** with <kbd>F5</kbd>. Scripts and build targets are detected for npm, pnpm, Yarn,
  Bun, Cargo, Go, .NET, Python, Maven, Gradle, Make, CMake and Docker Compose.
  <kbd>Ctrl</kbd>+<kbd>F5</kbd> runs just the current file.
- **Search and replace** across a project, honouring `.gitignore`.
- **Source control**: stage, commit, diff, discard, branch, clone, pull and push.
- **Project templates** for websites, Node, React, Python, Discord bots and more, plus
  your own.
- **Color themes**, four dark and one light.
- **Quick open** and a command palette for everything else.
- **Discord Rich Presence** showing the project and file you are working on.

Nexium Studio collects no telemetry. While Discord is running, your Discord status shows
the project and file name. Turn that off, or hide just the names, under
**Settings › Discord**. To use your own Discord application in a fork, change
`CLIENT_ID` in [`src/main/discord/presence.ts`](src/main/discord/presence.ts).

## Install

| System                | File                                            |
| --------------------- | ----------------------------------------------- |
| Windows 10 and 11     | `-windows-x64-setup.exe`, or `-portable.exe`    |
| macOS 13+, M-series   | `-macos-arm64.zip` or `.dmg`                    |
| macOS 13+, Intel      | `-macos-x64.zip` or `.dmg`                      |
| Debian, Ubuntu, Mint  | `-linux-x64.deb`                                |
| Other Linux           | `-linux-x64.tar.gz`, or the `.AppImage`              |

The builds are not signed with a paid developer certificate, so the first launch needs one
extra step.

**Windows.** If SmartScreen appears, choose **More info**, then **Run anyway**.

**macOS.** Move the app to Applications, then clear the download quarantine flag:

```sh
xattr -cr "/Applications/Nexium Studio.app"
```

**Linux.** Install the Debian package with `sudo apt install ./Nexium-Studio-*.deb`. If the
tarball version reports a sandbox error, run this inside the extracted folder:

```sh
sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox
```

Source control uses the [Git](https://git-scm.com/downloads) installed on your computer,
and running code needs the matching toolchain (Node.js, Python, Rust and so on).

## Updates

Nexium Studio asks GitHub for the latest release when it starts and a few times a day, and
says when there is a newer one. The installed Windows version can download and install it
from that notice. Other downloads link to the release page. **Help › Check for Updates**
looks right away, and the automatic check can be turned off in **Settings › Updates**.

To publish an update, raise `version` in `package.json`, build, and create a GitHub release
tagged `v` plus that version. Attach the files with the names the build gave them: the
updater looks for `-windows-x64-setup.exe` and verifies it against GitHub's checksum.

## Custom run commands

Add `.nexium/tasks.json` to a project and its entries appear first in the Run view. The
first one is what <kbd>F5</kbd> starts.

```json
{
  "tasks": [
    { "name": "server", "command": "node server.js" },
    { "name": "web tests", "command": "npm test", "cwd": "web" }
  ]
}
```

## Project templates

Choose **New project** on the Welcome page. To add your own, open a folder and run
**File › Save Folder as Template**, or use **Add a folder as template** on the New Project
page. Dependencies, `.env` files and keys are left out. In any file,
`{{projectName}}` becomes the new project's name and `{{packageName}}` a version of it
that is safe for `package.json`.

## Themes

Pick one under **Settings › Theme** or **View › Color Theme**.

## Shortcuts

Open **Help › Keyboard Shortcuts** and click a shortcut to change it.

Use <kbd>Cmd</kbd> in place of <kbd>Ctrl</kbd> on macOS. These are the defaults.

| Action          | Keys                                               |
| --------------- | -------------------------------------------------- |
| Command palette | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>      |
| Go to file      | <kbd>Ctrl</kbd>+<kbd>P</kbd>                       |
| Search in files | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>      |
| Toggle terminal | <kbd>Ctrl</kbd>+<kbd>`</kbd>                       |
| Run project     | <kbd>F5</kbd>                                      |
| Stop            | <kbd>Shift</kbd>+<kbd>F5</kbd>                     |
| Settings        | <kbd>Ctrl</kbd>+<kbd>,</kbd>                       |

## Building from source

You need Node.js 22.12 or newer.

```sh
npm install
npm run dev        # development, with reload
npm start          # production build, run locally
```

| Command              | Result                                                |
| -------------------- | ----------------------------------------------------- |
| `npm run dist:win`   | Installer, portable exe and zip in `release/windows`  |
| `npm run dist:mac`   | `.dmg` and zip in `release/macos` (run on a Mac)      |
| `npm run dist:linux` | AppImage, deb and tarball in `release/linux` (on Linux) |
| `npm run dist:cross` | macOS zips and Linux deb/tarball from any system      |
| `npm run checksums`  | `release/SHA256SUMS.txt`                              |

The workflow in [`.github/workflows/build.yml`](.github/workflows/build.yml) builds every
platform natively on GitHub. See [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout
and tests.

## Current limits

- There is no extension system or language server support, so deep code intelligence is
  limited to what Monaco provides. Type errors are not reported for TypeScript.
- There is no debugger. Programs run in the terminal.
- Only the installed Windows version can update itself.

## License

[MIT](LICENSE). The Nexium Labs name and logo are not covered by that license; please
replace them if you publish a modified version.
