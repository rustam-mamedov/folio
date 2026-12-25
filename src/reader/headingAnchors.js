/**
 * rehype plugin: gives every heading an id in the style of GitHub, so links such
 * as `#open-questions` work, and the source line the outline uses to find it.
 */
export function headingAnchors() {
  return (tree) => {
    const createId = createIdFactory()
    visitHeadings(tree, (heading) => {
      // The heading of the footnotes already has the id that its links refer to.
      heading.properties.id ??= createId(slugify(textOf(heading)))
      heading.properties.dataLine = heading.position?.start.line
    })
  }
}

/** Numbers repeated ids, and skips a number that another heading has taken. */
function createIdFactory() {
  const repeats = new Map()
  return (slug) => {
    let id = slug
    let count = repeats.get(slug) ?? 0
    while (repeats.has(id)) id = `${slug}-${++count}`
    repeats.set(slug, count)
    if (id !== slug) repeats.set(id, 0)
    return id
  }
}

export function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, '')
    .replace(/\s/g, '-')
}

function visitHeadings(node, visit) {
  if (/^h[1-6]$/.test(node.tagName ?? '')) visit(node)
  else node.children?.forEach((child) => visitHeadings(child, visit))
}

const textOf = (node) => node.value ?? node.children?.map(textOf).join('') ?? ''
