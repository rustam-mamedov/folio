const path = require('node:path')
const { DOCUMENT_EXTENSIONS } = require('./documents.cjs')

const EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])

/** True for links that may be handed to the default browser or mail client. */
function isExternalUrl(value) {
  if (typeof value !== 'string') return false
  try {
    return EXTERNAL_PROTOCOLS.has(new URL(value).protocol)
  } catch {
    return false
  }
}

/** Path part of a relative link; null for URLs, anchors and broken escapes. */
function decodeLinkPath(href) {
  if (typeof href !== 'string' || /^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('//')) return null
  try {
    return decodeURIComponent(href.replace(/[?#].*$/s, '')) || null
  } catch {
    return null
  }
}

/** Resolves a link from one document to another; null when it is something else. */
function resolveDocumentLink(documentPath, href) {
  const relative = decodeLinkPath(href)
  if (!relative) return null
  const extension = path.extname(relative).slice(1).toLowerCase()
  return DOCUMENT_EXTENSIONS.includes(extension) ? path.resolve(path.dirname(documentPath), relative) : null
}

module.exports = { decodeLinkPath, isExternalUrl, resolveDocumentLink }
