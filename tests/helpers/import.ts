import { extract } from '../../src/main/context/extract'
import { readDocument } from '../../src/main/context/importers'

/** The same import without the process around the parser: vitest has no Electron. */
export const importDoc = (path: string) => readDocument(path, extract)
export const extractText = async (path: string) => (await importDoc(path)).text
