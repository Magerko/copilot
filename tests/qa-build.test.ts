import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { qaDataDir } from '../src/main/qaData'

const ROOT = join(__dirname, '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const { build } = pkg
const qa = createRequire(__filename)('../scripts/qa-builder.cjs')

describe('installing a QA build', () => {
  it('does not replace the release: the system takes it for another program', () => {
    // The registry keys and the installer's mutex come from appId.
    expect(qa.appId).toBe('app.copilot.qa')
    expect(qa.appId).not.toBe(build.appId)
    expect(qa.productName).not.toBe(build.productName)
    expect(qa.nsis.guid).toBeUndefined()
    // Both would otherwise overwrite the release's own.
    expect(qa.nsis.shortcutName).not.toBe(build.nsis.shortcutName)
    expect(qa.nsis.uninstallDisplayName).not.toBe(build.nsis.uninstallDisplayName)
    // The installer leaves a copy of itself in <name>-updater, the uninstaller may delete %APPDATA%/<name>.
    expect(qa.extraMetadata.name.toLowerCase()).not.toBe(pkg.name.toLowerCase())
    expect(qa.extraMetadata.productName.toLowerCase()).not.toBe(pkg.productName.toLowerCase())
  })

  it('goes to a folder of its own, with the same rules about foreign files', () => {
    const nsh = readFileSync(join(ROOT, qa.nsis.include), 'utf8')
    expect(/^!define APP_FILENAME "(.+)"/m.exec(nsh)?.[1]).toBe(qa.productName)
    expect(nsh).toContain('!include "${BUILD_RESOURCES_DIR}\\installer.nsh"')
    expect(existsSync(join(ROOT, build.directories.buildResources, 'installer.nsh'))).toBe(true)
  })

  it('keeps what the scenarios rely on', () => {
    expect(qa.win.executableName).toBe('Copilot')
    expect(qa.directories.output).toBe('release-qa')
  })

  it('leaves the release as it is', () => {
    expect(build.appId).toBe('app.copilot')
    expect(build.productName).toBe('Copilot')
    expect(build.extraMetadata).toBeUndefined()
    expect(build.nsis).toMatchObject({ include: 'resources/installer.nsh', shortcutName: 'Copilot', uninstallDisplayName: 'Copilot' })
    expect(pkg).toMatchObject({ name: 'copilot', productName: 'Copilot' })
  })
})

describe('the data of a QA build', () => {
  let root: string
  let own: string
  let test: string
  const roaming = (home: string) => join(home, 'AppData', 'Roaming')
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'copilot-qa-'))
    own = join(root, 'me')
    test = join(own, 'work', 'profile')
    mkdirSync(roaming(own), { recursive: true })
    mkdirSync(roaming(test), { recursive: true })
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it('is not the data of the installed Copilot', () => {
    expect(qaDataDir({ switched: '', appData: roaming(own), home: own, ownHome: own })).toBe(join(roaming(own), 'copilot-qa'))
    expect(qaDataDir({ switched: '', appData: roaming(own), home: own.toUpperCase() + '/', ownHome: own })).toBe(join(roaming(own), 'copilot-qa'))
  })

  it('is where --user-data-dir says', () => {
    const dir = join(root, 'elsewhere')
    expect(qaDataDir({ switched: dir, appData: roaming(own), home: own, ownHome: own })).toBe(dir)
    expect(qaDataDir({ switched: dir, appData: roaming(test), home: test, ownHome: own })).toBe(dir)
    expect(qaDataDir({ switched: 'rel', appData: roaming(own), home: own, ownHome: own })).toBe(resolve('rel'))
  })

  it('is where a release keeps it when the scenario brings a home folder of its own', () => {
    expect(qaDataDir({ switched: '', appData: roaming(test), home: test, ownHome: own })).toBeNull()
  })

  it('is not the installed one when only the home variable is changed', () => {
    expect(qaDataDir({ switched: '', appData: roaming(own), home: test, ownHome: own })).toBe(join(roaming(own), 'copilot-qa'))
    expect(qaDataDir({ switched: '', appData: roaming(own), home: join(root, 'none'), ownHome: own })).toBe(join(roaming(own), 'copilot-qa'))
  })

  it('is chosen by the app, which then leaves the folders of the release alone', () => {
    const code = readFileSync(join(ROOT, 'src/main/index.ts'), 'utf8')
    expect(code).toMatch(/const qaData = __COPILOT_QA__\s*\? qaDataDir\(/)
    expect(code).toMatch(/if \(!qaData && [^\n]*renameSync\(oldData, newData\)/)
    expect(code).toContain("app.setPath('userData', qaData ?? (existsSync(newData) ? newData : oldData))")
    expect(code).toContain("setAppUserModelId(__COPILOT_QA__ ? 'app.copilot.qa' : 'app.copilot')")
  })
})
