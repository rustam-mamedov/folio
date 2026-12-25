// Serves pictures that a document refers to with a relative path. The page has
// no file access of its own, so it asks for
//   folio-image://local/?document=<path of the document>&source=<src from Markdown>
// and gets an answer only for documents the user has opened and only for images.
const fs = require('node:fs/promises')
const path = require('node:path')
const { decodeLinkPath } = require('./links.cjs')

const IMAGE_SCHEME = 'folio-image'
const IMAGE_TYPES = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

function createImageHandler(access) {
  return async (request) => {
    const query = new URL(request.url).searchParams
    const documentPath = query.get('document')
    const source = decodeLinkPath(query.get('source') ?? '')
    if (!source || !access.has(documentPath)) return new Response(null, { status: 403 })

    const imagePath = path.resolve(path.dirname(documentPath), source)
    const type = IMAGE_TYPES[path.extname(imagePath).toLowerCase()]
    if (!type) return new Response(null, { status: 415 })

    try {
      const headers = { 'content-type': type, 'cache-control': 'no-cache' }
      return new Response(await fs.readFile(imagePath), { headers })
    } catch {
      return new Response(null, { status: 404 })
    }
  }
}

module.exports = { IMAGE_SCHEME, createImageHandler }
