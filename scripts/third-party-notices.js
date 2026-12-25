import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Vite plugin: collects the licences of every package that ends up in the
 * bundle, fonts included, into THIRD_PARTY_NOTICES.txt. Most of them ask for
 * their notice to be kept with copies, and the packaged app is one.
 */
export function thirdPartyNotices() {
  return {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle() {
      const folders = new Set()
      for (const id of this.getModuleIds()) {
        const folder = packageFolder(id)
        if (folder) folders.add(folder)
      }
      const notices = [...folders].sort().map(readNotice)
      this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.txt', source: notices.join('\n\n') })
    },
  }
}

function packageFolder(moduleId) {
  return moduleId.match(/^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/?]+)/)?.[1]
}

function readNotice(folder) {
  const manifest = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'))
  const file = readdirSync(folder).find((name) => /^licen[cs]e/i.test(name))
  if (!file) {
    throw new Error(`${manifest.name} has no licence file: check that it may be redistributed`)
  }
  const title = `${manifest.name} ${manifest.version} (${manifest.license})`
  return `${title}\n${'-'.repeat(title.length)}\n\n${readFileSync(path.join(folder, file), 'utf8').trim()}`
}
