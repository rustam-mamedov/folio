/**
 * Case-insensitive search that returns offsets into the original text.
 *
 * @param {string} text
 * @param {string} query
 * @returns {{ start: number, end: number }[]}
 */
export function findMatches(text, query) {
  const needle = foldCase(query)
  if (!needle) return []
  const haystack = foldCase(text)
  const matches = []
  for (
    let start = haystack.indexOf(needle);
    start !== -1;
    start = haystack.indexOf(needle, start + needle.length)
  ) {
    matches.push({ start, end: start + needle.length })
  }
  return matches
}

// Some letters grow when lowercased ("İ" becomes two characters), which would
// shift every offset after them. Those letters are left as they are.
function foldCase(text) {
  const folded = text.toLowerCase()
  if (folded.length === text.length) return folded
  return Array.from(text, (letter) => {
    const lower = letter.toLowerCase()
    return lower.length === letter.length ? lower : letter
  }).join('')
}
