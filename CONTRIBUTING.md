# Contributing to Folio

Bug reports and small, focused pull requests are welcome. For anything larger, please open an issue first, so we can agree on the direction before you spend time on it.

## Set up

You need a Mac and Node.js 22 or newer.

```bash
npm ci
npm run dev
```

The development app has its own profile (`~/Library/Application Support/folio-md-dev`), so it does not touch the tabs and drafts of an installed Folio.

## Check your change

```bash
npm run check
```

CI runs the same checks, then packages the app and verifies its signature. Each part also works alone:

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm run format`    | formats all files with Prettier                                 |
| `npm run lint`      | ESLint, warnings count as errors                                |
| `npm run typecheck` | checks the JSDoc types with TypeScript                          |
| `npm test`          | unit tests: files, session, workspace, Markdown                 |
| `npm run test:e2e`  | builds the page and drives the real app with temporary profiles |

Please add a test with a bug fix. Rules about tabs, drafts and saving belong in `src/workspace` and `electron/documents.cjs`, where a test needs neither a window nor React.

To check a packaged app, run `npm run build` and open `release/mac-arm64/Folio.app`. It shares the profile with an installed Folio unless you start it with another one:

```bash
open -n release/mac-arm64/Folio.app --args --user-data-dir="$(mktemp -d)"
```

## Screenshots

The pictures in the README come from the real app and the documents in `docs/demo`. After a visual change, take them again:

```bash
npm run build:web && node scripts/screenshots.js
```

A capture of the page does not include the window buttons, so the script draws them. Everything else is the app itself.

## Pull requests

- Say what changes for the user and how you checked it. Add a picture for visual changes.
- Add a line to the _Unreleased_ section of `CHANGELOG.md` when users will notice the change.
- Leave out personal documents, keys and build output.
