import type { DocumentFormat, FileOnDisk } from './workspace/documents.js'

/** What a save reports back. */
interface SavedFile {
  filePath: string
  name: string
  revision: string
}

/**
 * Everything the page may ask of the main process: `window.folio`, defined in
 * electron/preload.cjs and answered in electron/ipc.cjs. A `filePath` is accepted
 * only for files the user has opened. Failures reject with a readable message.
 */
export interface Bridge {
  /** Shows the open dialog; an empty list when it was cancelled. */
  chooseFiles(): Promise<string[]>
  readFile(filePath: string): Promise<FileOnDisk>
  /** Null when the link does not lead to a document. */
  openLink(documentPath: string, href: string): Promise<FileOnDisk | null>
  /** Null when the user decided not to overwrite a file that changed meanwhile. */
  saveFile(request: {
    filePath: string
    content: string
    format?: DocumentFormat
    revision: string | null
  }): Promise<SavedFile | null>
  /** Null when the dialog was cancelled. */
  saveFileAs(request: {
    filePath: string | null
    content: string
    format?: DocumentFormat
    suggestedName: string
    /** Refuses to write over `filePath` itself. */
    keepOriginal: boolean
  }): Promise<SavedFile | null>
  revealFile(filePath: string): Promise<void>
  confirmClose(name: string): Promise<'save' | 'cancel' | 'discard'>

  /** The stored session as is: it may come from an older version. */
  loadSession(): Promise<any>
  /** Moves a session that could not be restored out of the way and returns its new name. */
  setSessionAside(): Promise<string>
  saveSession(session: object): Promise<void>
  /** Blocks until the session is on disk. False when the window has to stay open. */
  saveSessionNow(session: object): boolean

  setTitle(title: string): Promise<void>
  showAbout(): Promise<void>
  openExternal(url: string): Promise<void>

  /** Tells the main process that the subscriptions below are in place. */
  ready(): Promise<void>
  onMenuCommand(listener: (command: string) => void): () => void
  onOpenPath(listener: (filePath: string) => void): () => void
}

declare global {
  interface Window {
    folio: Bridge
  }
}
