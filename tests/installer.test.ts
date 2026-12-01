import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const { manifest, installedFiles } = createRequire(__filename)('../scripts/after-pack.cjs') as {
  manifest(files: string[]): string
  installedFiles(dir: string): string[]
}
const { build, productName } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const nsh = readFileSync(join(ROOT, 'resources/installer.nsh'), 'utf8')

/** The names each macro of the generated file expands to. */
function macros(text: string): Record<string, string[]> {
  return Object.fromEntries(
    [...text.matchAll(/^!macro (\w+) DO\n([\s\S]*?)^!macroend$/gm)].map(([, name, body]) => [name, [...body.matchAll(/"(.*)"$/gm)].map((m) => m[1])])
  )
}

describe('the list of installed files', () => {
  const m = macros(manifest(['Copilot.exe', 'resources\\app.asar', 'resources\\unpacked\\a\\b.dll', 'locales\\ru.pak', 'a$b.txt']))

  it('has every packaged file and what the installer adds, the uninstaller last', () => {
    expect(m.copilotFiles).toEqual([
      'Copilot.exe',
      'a$$b.txt',
      'locales\\ru.pak',
      'resources\\app.asar',
      'resources\\unpacked\\a\\b.dll',
      'resources\\elevate.exe',
      `Uninstall ${productName}.exe`
    ])
  })

  it('creates folders from the top and removes them from the bottom', () => {
    expect(m.copilotDirs).toEqual(['locales', 'resources', 'resources\\unpacked', 'resources\\unpacked\\a'])
    expect(m.copilotDirsDeepFirst).toEqual([...m.copilotDirs].reverse())
  })

  it('knows the names Copilot has in its own folder', () => {
    expect(m.copilotTopNames).toEqual(['Copilot.exe', `Uninstall ${productName}.exe`, 'a$$b.txt', 'locales', 'resources'])
  })

  it('stops the build at a name NSIS would read as something else', () => {
    for (const f of ['a${INSTDIR}b.txt', '${x', 'resources\\$%TEMP%.txt', 'dir$\\next.txt']) {
      expect(() => manifest(['Copilot.exe', f]), f).toThrow(`"${f}": the NSIS uninstaller would look for another file`)
    }
    for (const f of ['$INSTDIR.txt', 'a$(x).txt', 'a$$b.txt', 'a$', '{x}%y%.txt']) manifest([f])
  })

  it('is read from the packaged folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-pack-'))
    try {
      mkdirSync(join(dir, 'resources', 'deep'), { recursive: true })
      writeFileSync(join(dir, 'Copilot.exe'), '')
      writeFileSync(join(dir, 'resources', 'deep', 'x.txt'), '')
      expect(installedFiles(dir).sort()).toEqual(['Copilot.exe', 'resources\\deep\\x.txt'])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('lists a file the installer would add only if it does: an uninstaller icon is not configured', () => {
    expect(build.nsis.uninstallerIcon).toBeUndefined()
  })
})

describe('the installer script', () => {
  it('is the one electron-builder uses', () => {
    expect(build.nsis.include).toBe('resources/installer.nsh')
    expect(build.afterPack).toBe('scripts/after-pack.cjs')
  })

  it('never deletes a folder with its contents', () => {
    const code = nsh.replace(/^\s*#.*$/gm, '')
    expect(code).toMatch(/^!macro customRemoveFiles$/m)
    expect(code).not.toMatch(/RMDir\s+\/r/i)
    expect(code).not.toMatch(/Delete\s.*\*/i)
  })

  it('keeps the uninstaller and stops while a file is left, so the removal can be repeated', () => {
    const code = nsh.replaceAll('\r\n', '\n').replace(/^\s*#.*\n/gm, '')
    expect(code).toMatch(/!macro copilotDelete NAME\s+Push "\$\{NAME\}"\s+Call un\.copilotDelete\s+!macroend/)
    expect(code).toMatch(
      /Function un\.copilotDelete\s+Exch \$R0\s+\$\{if\} \$copilotBusy == ""\s+\$\{orIf\} \$R0 != "\$\{UNINSTALL_FILENAME\}"\s+Delete "\$INSTDIR\\\$R0"/
    )
    const removal = /^!macro customRemoveFiles\n([\s\S]*?)^!macroend/m.exec(code)![1]
    // Abort is what keeps the registry entries and makes the exit code 2; RMDir comes after it.
    expect(removal).toMatch(
      /copilotFiles copilotDelete\s+\$\{ifNot\} \$\{isUpdated\}\s+\$\{andIf\} \$copilotBusy != ""[\s\S]*\n    Abort "\$R0"\n  \$\{endIf\}\n[\s\S]*RMDir "\$INSTDIR"/
    )
  })

  it('refuses a foreign folder both silently and in the wizard', () => {
    expect(nsh).toMatch(/!macro customInit[\s\S]*Call copilotCheckDir[\s\S]*SetErrorLevel 3\s+Quit/)
    expect(nsh).toMatch(/!macro customPageAfterChangeDir\s+Page custom copilotDirPage/)
  })
})
