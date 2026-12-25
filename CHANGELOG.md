# Changelog

All notable changes to Folio are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.6.0] - 2026-12-25

### Added

- Links to other Markdown files open in a tab, and relative pictures next to a document are shown.
- A file changed by another program is reloaded when you return to it. If it also has unsaved changes, Folio asks before it saves.
- UTF-16 files and byte order marks are read and written back unchanged.
- Unit and end-to-end tests, type checks and formatting run in CI.

### Changed

- The interface is in English.
- The project is open source under the MIT license.
- Closing the window or quitting no longer stops at unsaved changes. Drafts are stored and come back at the next start.
- Outline entries move to the heading in the current view, also in the source.
- Save All asks for a place for untitled documents instead of skipping them.
- Code blocks without a language are no longer coloured by a guess.
- Files over 20 MB are refused, and very long documents open in the source view first.
- Tab indents in the source view. Press Escape first to leave the editor with Tab.
- The theme follows macOS until you choose the other one.
- Secondary text has more contrast in both themes.

### Fixed

- Typing in the editor while the find bar was open mixed up the text.
- Saving turned Windows line endings into Unix ones.
- Saving a file in an unsupported encoding destroyed its text. Such a file can now only be saved as a new one.
- An interrupted save could leave a half-written file. The new text now replaces the old file in one step.
- Text typed while a file was being saved was marked as saved.
- Edits in the welcome document were lost.
- A damaged session file was overwritten. It is now kept aside.
- Undo history was lost after a visit to another tab.
- The outline listed comments from code blocks as headings, and repeated headings led to the first one.
- Long documents were rendered again at every scroll step.
- Italic text was shown upright, and code lines were too far apart.
- A document with thousands of nested quotes or brackets left the window empty, also after a restart. It now opens in the source view.
- A search with a very large number of matches failed.
- Switching tabs with the find bar open moved the page away from where you were reading.

### Security

- Documents are shown in a sandboxed page with a strict Content-Security-Policy.
- The page cannot navigate away, open windows or ask for permissions. Web links open in the default browser.
- The page can read and write only files that the user has opened, and Markdown or text files that an open document links to.
- The packaged app ignores Node.js switches and checks the integrity of its code.
- Updated Electron and other dependencies with known vulnerabilities.

## [0.5.0] - 2026-09-03

### Added

- Search in the active document with `⌘F`, with highlighted matches in the reader and in the source editor, and steps to the next and previous match.

### Fixed

- A document opened from Finder after the window was closed creates a new window instead of waiting in the queue.

## [0.4.0] - 2026-09-03

### Added

- A quiet button that returns to the top of a long document. It appears after some scrolling, works from the keyboard and respects reduced motion.

### Fixed

- A newly opened document no longer inherits the scroll position of the previous one. Open tabs keep theirs.
- Long documents scroll to the very end, including the end mark.
- The outline of a large document scrolls on its own and no longer stretches the window.

## [0.3.0] - 2026-09-01

### Added

- Entries can be removed from Recent. The file and its tab stay as they are, and Undo puts the entry back in its place.
- One log for the main process, the preload script and the page in `logs/folio.log`, rotated at 1 MB.

### Fixed

- A file that starts Folio with a double click is no longer replaced by the last document of the previous session.
- The window buttons are centred in the dark rail again on macOS 26.

## [0.2.2] - 2026-08-31

### Changed

- The top of the window is one 52 px toolbar shared by the library and the document.
- The name, icon and folder of the document fit on one line.
- Tabs are smaller and appear only when two or more documents are open.
- Reading progress moved to the top edge of the document.

### Fixed

- The empty strip under the window buttons is gone. One open document now takes 52 px of toolbars instead of 168 px, several take 86 px.

## [0.2.1] - 2026-08-31

### Fixed

- The window buttons have their own title bar and no longer overlap the interface.
- The second pair of reader and source switches is gone from the rail.
- Line numbers, the active line and the placeholder share one baseline in the editor.
- The editor fills the whole height and has separate palettes for the light and dark themes.
- Code blocks in the light theme no longer show dark text on a dark background.
- Local and CI builds get the same ad-hoc signature.

## [0.2.0] - 2026-08-31

### Added

- A strip of open documents with quick switching and drag and drop.
- A collapsible library with open and recent files, a filter and Show in Finder.
- New documents, and opening several files at once.
- The active tab, the order of tabs, view modes and unsaved drafts come back after a restart.
- New, Reopen Last Closed, Save All, Next and Previous Document and Toggle Library in the menu.

### Changed

- Every document keeps its own view mode and unsaved state.
- Closing one tab no longer affects the others.

## [0.1.0] - 2026-08-31

### Added

- A reader with editorial typography.
- A source editor based on CodeMirror 6.
- GitHub Flavored Markdown with tables, task lists and code highlighting.
- Open, Save and Save As for local documents.
- Outline, statistics and reading progress.
- Light and dark themes.
- Native menus, shortcuts and Markdown file associations.
- DMG and ZIP builds for Apple Silicon.

[Unreleased]: https://github.com/rustam-mamedov/folio/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/rustam-mamedov/folio/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/rustam-mamedov/folio/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/rustam-mamedov/folio/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/rustam-mamedov/folio/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/rustam-mamedov/folio/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/rustam-mamedov/folio/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/rustam-mamedov/folio/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/rustam-mamedov/folio/releases/tag/v0.1.0
