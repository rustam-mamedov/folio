# Security policy

Folio opens Markdown files from anywhere, so a document that runs code, reads other files or sends data out is a security bug.

## Supported versions

Fixes go into the latest release.

## Report a vulnerability

Please use [private vulnerability reporting](https://github.com/rustam-mamedov/folio/security/advisories/new) and not a public issue. Tell us the version, the steps to reproduce and what an attacker gains. A small Markdown file that shows the problem helps most. You can expect an answer within seven days.

## What Folio protects against

- The page that shows a document runs in Chromium's sandbox without Node.js, under a Content-Security-Policy that allows only bundled scripts.
- The page can read and write only files that the user has opened or that a stored session names. The main process checks every request.
- Links open in the default browser, and only `http`, `https` and `mailto` links do. The page itself never navigates and cannot open windows.
- The packaged app does not accept `NODE_OPTIONS`, `ELECTRON_RUN_AS_NODE` or inspector switches, and it refuses to start when its code archive was changed.

## Known limits

- A document can show pictures from the web over `https`. Their server learns that the document was opened.
- A document can show images from any folder that its relative path reaches. They are displayed and not sent anywhere.
- Releases have an ad-hoc signature and are not notarized. Compare the download with `SHA256SUMS.txt` in the release.
- The log in `~/Library/Application Support/folio-md/logs` contains names of opened files. It stays on your Mac.
