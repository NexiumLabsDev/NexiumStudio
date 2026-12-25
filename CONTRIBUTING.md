# Contributing

Bug reports and pull requests are welcome. For anything larger than a fix, open an issue
first so we can agree on the approach.

## Setup

```sh
npm install
npm run dev
```

Before opening a pull request:

```sh
npm run typecheck
npm run lint
npm run format
npm test            # unit tests
npm run test:e2e    # drives the real app
```

## Layout

```
src/
  main/       Electron main process: files, search, Git, terminals, run detection
  preload/    The only bridge between the page and the main process
  renderer/   The interface (React, Monaco, xterm)
  shared/     Types, the IPC contract and the command list
scripts/      Build, development server, icons and packaging
tests/        unit/ (Vitest) and e2e/ (Playwright)
```

## Conventions

- **The page has no system access.** Anything touching the disk or starting a process
  belongs in `src/main` and is declared in `src/shared/ipc.ts`.
- **Commands live in one place.** Add them to `src/shared/commands.ts`, then handle them in
  `src/renderer/commands/handlers.ts`. Menus, the palette and shortcuts follow from that.
- **Never build shell strings from unquoted input.** Use `quote` from
  `src/main/run/quote.ts`, or pass an argument array.
- **Colours and spacing come from `styles/tokens.css`.**
- Comments explain why something is done, not what the next line does.
