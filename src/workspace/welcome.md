# Welcome to Folio

> A quiet place to read and write Markdown.

Folio turns a plain Markdown file into a well-set page. Open one or more files with **⌘O**, move between them in tabs, and find everything as you left it the next time you start the app.

## Two views of one document

- **Reader** (⌘1) sets the text as a page with an outline, tables and highlighted code
- **Source** (⌘2) is a plain Markdown editor with syntax highlighting

Unsaved text is kept between launches, so quitting never loses a draft.

## What it understands

| Syntax                        | Example                            |
| :---------------------------- | :--------------------------------- |
| Emphasis                      | _italic_, **bold**, ~~struck out~~ |
| Task lists                    | `- [x] done`                       |
| Links between documents       | `[Setup](docs/setup.md)`           |
| Pictures next to the document | `![Diagram](images/diagram.png)`   |

```javascript
export function readingTime(text, wordsPerMinute = 210) {
  const words = text.trim().split(/\s+/).length
  return Math.max(1, Math.ceil(words / wordsPerMinute))
}
```

---

Try the switch at the top right to see the source of this page.
