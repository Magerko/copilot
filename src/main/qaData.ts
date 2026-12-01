import { realpathSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'

export interface QaStart {
  /** The value of --user-data-dir. */
  switched: string
  appData: string
  /** The home folder as the environment gives it, and as the system knows it. */
  home: string
  ownHome: string
}

function real(dir: string): string {
  try {
    dir = realpathSync.native(dir)
  } catch {
    // It is compared as it is.
  }
  return resolve(dir).toLowerCase()
}

function inside(dir: string, parent: string): boolean {
  const r = relative(real(parent), real(dir))
  return r !== '' && !r.startsWith('..') && !isAbsolute(r)
}

/**
 * The data folder of a QA build: never the one of the Copilot installed beside it. Null when a scenario started it with
 * a home folder of its own: there it behaves like a release, and the scenario finds its data where a release keeps it.
 */
export function qaDataDir(s: QaStart): string | null {
  if (s.switched) return resolve(s.switched)
  if (real(s.home) !== real(s.ownHome) && inside(s.appData, s.home)) return null
  return join(s.appData, 'copilot-qa')
}
