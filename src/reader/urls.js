import { defaultUrlTransform } from 'react-markdown'

const HAS_SCHEME = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i

/**
 * Decides what a link or picture in a document may point to. Everything that is
 * not covered here goes through react-markdown, which drops `javascript:` and
 * other active addresses.
 *
 * @param {string} url
 * @param {string} attribute "href" or "src".
 * @param {string | null} documentPath
 */
export function resolveUrl(url, attribute, documentPath) {
  if (attribute === 'src') {
    if (/^data:image\//i.test(url)) return url
    if (documentPath && url && !HAS_SCHEME.test(url)) return localImageUrl(documentPath, url)
  }
  return defaultUrlTransform(url)
}

// The page cannot read files. The main process serves this scheme and only for
// pictures that belong to an open document (electron/local-images.cjs).
function localImageUrl(documentPath, source) {
  return `folio-image://local/?${new URLSearchParams({ document: documentPath, source })}`
}
