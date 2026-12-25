/**
 * rehype plugin: gives every heading an id in the style of GitHub, so links such
 * as `#open-questions` work, and the source line the outline uses to find it.
 */
export function headingAnchors() {
  return (tree) => {
    const used = new Map()
    visitHeadings(tree, (heading) => {
      const slug = slugify(textOf(heading))
      const count = used.get(slug) ?? 0
      used.set(slug, count + 1)
      heading.properties.id = count ? `${slug}-${count}` : slug
      heading.properties.dataLine = heading.position?.start.line
    })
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
