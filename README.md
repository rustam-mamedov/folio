<div align="center">
  <img src="build/icon.png" width="112" height="112" alt="" />
  <h1>Folio</h1>
  <p><strong>A quiet Markdown reader and editor for macOS.</strong></p>
  <p>
    Reports, notes and documentation open as typeset pages instead of raw text.<br />
    One keystroke shows the source, and everything stays on your Mac.
  </p>
</div>

![Folio in the dark theme: an article about order books with a depth chart, open documents on the left, the outline on the right](docs/images/reader.png)

## What it does

- **Reads.** GitHub Flavored Markdown with tables, task lists, local pictures and highlighted code, in a layout made for long texts.
- **Edits.** The source view is CodeMirror 6 with line numbers, Markdown highlighting and its own undo history for every tab.
- **Keeps your place.** Tabs, their order and unsaved drafts come back after a restart. Closing the window never asks you to decide about drafts first.
- **Finds things.** Search works in both views, the outline follows the headings, and links between documents open in tabs.
- **Behaves like a Mac app.** Finder associations, native menus and dialogs, light and dark themes, reduced motion.

<table>
  <tr>
    <td width="50%"><img src="docs/images/code.png" alt="A TypeScript code sample with syntax highlighting" /></td>
    <td width="50%"><img src="docs/images/source.png" alt="The source view of a decision record with an unsaved change" /></td>
  </tr>
  <tr>
    <td align="center">Highlighted code</td>
    <td align="center">Source view with an unsaved change</td>
  </tr>
  <tr>
    <td><img src="docs/images/search.png" alt="Search in release notes with 19 matches" /></td>
    <td><img src="docs/images/light.png" alt="A coffee recipe in the light theme" /></td>
  </tr>
  <tr>
    <td align="center">Search in the rendered page</td>
    <td align="center">The light theme</td>
  </tr>
</table>

The documents in these pictures are in [docs/demo](docs/demo).

## Install

Folio needs a Mac with Apple Silicon.

1. Download the DMG from the [latest release](https://github.com/rustam-mamedov/folio/releases/latest) and drag Folio to Applications.
2. Open it. The app is not notarized by Apple, so macOS stops the first launch. Allow it in **System Settings → Privacy & Security → Open Anyway**.

Or build it yourself with Node.js 22 or newer:

```bash
git clone https://github.com/rustam-mamedov/folio.git
cd folio
npm ci
npm run build   # creates release/mac-arm64/Folio.app
```

## Shortcuts

| Action                 | Keys        | Action                        | Keys            |
| ---------------------- | ----------- | ----------------------------- | --------------- |
| New document           | `⌘N`        | Reader                        | `⌘1`            |
| Open                   | `⌘O`        | Source                        | `⌘2`            |
| Reopen a recent file   | `⇧⌘T`       | Find                          | `⌘F`            |
| Save, Save As          | `⌘S`, `⇧⌘S` | Next, previous match          | `⌘G`, `⇧⌘G`     |
| Save all               | `⌥⌘S`       | Next, previous tab            | `⌃Tab`, `⇧⌃Tab` |
| Close document, window | `⌘W`, `⇧⌘W` | Show or hide library, outline | `⇧⌘L`, `⇧⌘O`    |

## How it is built

```mermaid
flowchart LR
  subgraph page["Page (sandboxed)"]
    ui["React components"] <--> store["workspace store"]
  end
  subgraph main["Main process"]
    ipc["ipc"] --> access["file access"]
    ipc --> documents["documents"]
    ipc --> session["session store"]
    images["folio-image:"] --> access
  end
  store <-->|"window.folio"| ipc
  ui -->|"local pictures"| images
  documents <--> files[("Markdown files")]
  session <--> json[("session.json")]
```

| Folder                                                   | What is inside                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| [electron](electron)                                     | windows, menus, file access, saving, the session file                      |
| [src/workspace](src/workspace)                           | tabs, drafts, saving and recent files as a plain store without React       |
| [src/reader](src/reader)                                 | Markdown to React elements, anchors, code highlighting, search in the page |
| [src/editor](src/editor)                                 | CodeMirror setup and theme                                                 |
| [src/components](src/components), [src/hooks](src/hooks) | the interface                                                              |

Some decisions worth a look:

**Documents are untrusted.** A Markdown file can come from anywhere, so the page that shows it gets as little as possible: sandbox, no Node.js, a strict Content-Security-Policy, no navigation, no new windows, no permissions. It reads and writes only files that the user has opened, plus the Markdown and text files that an open document links to ([file-access.cjs](electron/file-access.cjs)). Local pictures come through a protocol that serves only image types to open documents ([local-images.cjs](electron/local-images.cjs)). [One test](tests/e2e/security.test.js) opens a hostile document in the real app and tries to get past these limits.

**Saving never surprises.** Folio remembers a hash of the file it read. If another program has changed the file since, saving asks first. The new text goes into a temporary file that replaces the old one in a single step, with permissions and Finder tags kept. Windows line endings, UTF-16 and byte order marks are kept ([documents.cjs](electron/documents.cjs)).

**Drafts survive.** While you type, unsaved text is stored about once a second, and closing the window waits until it is on disk. A damaged session file is moved aside, not overwritten ([session-store.cjs](electron/session-store.cjs)).

**One queue decides what opens first.** A double click in Finder can start the app, and the file arrives before there is a window or a restored session. Files and menu commands wait in one queue until the page says it is ready ([main.cjs](electron/main.cjs)).

**Search does not touch the page.** Matches are ranges drawn with the CSS Custom Highlight API, so React's DOM stays as it is and a match may cross bold text or a link ([textRanges.js](src/reader/textRanges.js)).

## Development

```bash
npm run dev     # the app with hot reload and its own profile
npm run check   # formatting, lint, types, unit and end-to-end tests, all in parallel
npm run dist    # DMG and ZIP
```

The unit tests run on Node's own test runner. The end-to-end tests drive the real app through Playwright, each with a temporary profile and without showing a window. More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Apple Silicon only, not notarized, and no automatic updates.
- HTML inside Markdown is shown as text. Diagrams and formulas are not drawn.
- Pictures with an `https` address are loaded when a document contains them, so their server sees your IP address. Nothing else leaves your Mac.
- Files are read as UTF-8 or UTF-16. Text in other encodings opens with replacement characters, and saving creates a new file instead of damaging the original.
- A file that mixes Windows and Unix line endings is saved with the more common kind.
- Saving replaces the file, so other hard links to it keep the old text.
- The reader renders the whole document at once. Texts over a million characters open in the source view, and files over 20 MB do not open.
- Markdown made to be hard to parse, such as thousands of nested brackets, can block the window for several seconds. If it cannot be drawn at all, it opens in the source view.

## License

[MIT](LICENSE). The app bundles open-source packages and the DM Sans and Newsreader fonts; their licenses are in `Folio.app/Contents/Resources/THIRD_PARTY_NOTICES.txt`.
